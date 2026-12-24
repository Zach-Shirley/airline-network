// All rules of the game. No page code here, so tests and simulated players use exactly what the player gets.

export const TICK = .1;             // seconds of game time per step
export const MONTH = 15;            // seconds per month
export const MAX_PLANES = 6;        // per route
export const SEATS = [12, 20, 32, 50, 80, 120, 180, 260];
export const SPEEDS = 6;
export const PATIENCE = 60;         // seconds an airport may stay overcrowded
export const STARS = 5;
const CHANGE = 3;                   // seconds of dislike for each extra flight
const SLACK = 4;                    // a traveller takes a flight at most this much worse than the best way
const WAITCAP = 25;

export const OFFICE = [
  { id: 'fuel', name: 'Fuel saving', text: 'Every flight costs 10% less', max: 4, cost: 4000 },
  { id: 'room', name: 'Better seating', text: 'Every terminal holds 15% more people', max: 4, cost: 5000 },
  { id: 'board', name: 'Faster boarding', text: 'Planes spend 15% less time at the gate', max: 4, cost: 3500 },
  { id: 'speed', name: 'Better engines', text: 'Every plane flies 10% faster', max: 4, cost: 6000 },
  { id: 'fare', name: 'Comfort', text: 'Fares are 8% higher', max: 4, cost: 7000 },
  { id: 'calm', name: 'Customer service', text: 'Crowded airports last 20% longer before closing', max: 3, cost: 5000 },
  { id: 'mTerm', name: 'Terminal manager', text: 'Expands terminals before they overflow', max: 1, cost: 12000, manager: true },
  { id: 'mFleet', name: 'Fleet manager', text: 'Adds seats and planes to packed routes', max: 1, cost: 20000, manager: true },
  { id: 'mPlan', name: 'Route planner', text: 'Connects each new airport to a good nearby one', max: 1, cost: 15000, manager: true },
];
const LEVELCOST = 2.6;

export function fareFor(km) { return 6 + .3 * Math.pow(km, .62); }
export function planePrice(seat, km) { return Math.round(260 * Math.pow(SEATS[seat] / 12, 1.22) + .15 * km); }
const round5 = v => Math.round(v / 5) * 5;

// Binary heap over fixed arrays; it is emptied and refilled hundreds of times a second.
class Heap {
  constructor(n) { this.k = new Float64Array(n); this.v = new Int32Array(n); this.n = 0; this.top = 0; }
  push(k, v) { const K = this.k, V = this.v; let i = this.n++; while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.k, V = this.v, out = V[0], n = --this.n; this.top = K[0]; if (n) { const k = K[n], v = V[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return out; }
}

export class Game {
  constructor(world, opts = {}) {
    this.world = world;
    const N = this.N = world.cities.length;
    this.city = world.cities.map(([name, iata, c, lat, lon, pop], id) => ({ id, name, iata, c, lat, lon, pop, size: Math.max(.5, Math.min(3, Math.pow(pop / 1e6, .4))) }));
    this.vec = new Float64Array(N * 3); for (const c of this.city) { const a = c.lat * Math.PI / 180, o = c.lon * Math.PI / 180; this.vec.set([Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)], c.id * 3); }
    this.byCountry = world.countries.map(() => []); for (const c of this.city) this.byCountry[c.c].push(c.id);
    this.opts = { mode: 'career', seed: 1, start: null, cash: 1500, demand: 1, growth: 1, openEvery: 1, ...opts };
    this.rs = (this.opts.seed * 2654435761) >>> 0 || 1;
    this.time = 0; this.tick = 0; this.cash = this.opts.cash; this.stars = STARS; this.starTimer = 0; this.over = null; this.redTime = 0; this.calmUntil = 0;
    this.open = new Uint8Array(N); this.level = new Uint8Array(N); this.total = new Int32Array(N); this.crowd = new Float32Array(N); this.grace = new Float32Array(N); this.born = new Float32Array(N); this.acc = new Float32Array(N); this.ptr = new Int32Array(N);
    this.W = new Int32Array(N * N); this.F = new Float64Array(N * N);
    this.D = new Float32Array(N * N).fill(Infinity); this.next = new Int32Array(N * N).fill(-1);
    this.stuck = new Int32Array(N);  // waiting people with no way to their destination
    this.ports = []; this.adj = Array.from({ length: N }, () => []); // adj[u] = route ids
    this.comp = new Int32Array(N).fill(-1); this.comps = new Map();
    this.routes = []; this.freeR = []; this.routeCount = 0;
    this.pl = []; // planes
    this.owned = []; this.has = new Uint8Array(world.countries.length); this.unopened = world.countries.map((_, i) => this.byCountry[i].slice());
    this.upcoming = null; this.office = {}; for (const o of OFFICE) this.office[o.id] = 0; this.managerOn = { mTerm: true, mFleet: true, mPlan: true }; this.reserve = 1000;
    this.stat = { made: 0, delivered: 0, left: 0, legs: 0, flights: 0, earned: 0, flightCost: 0, spent: 0, closures: 0, km: 0, cross: 0 };
    this.perMin = { t: 0, earned: 0, cost: 0, pax: 0, incomeRate: 0, costRate: 0, paxRate: 0 };
    this.dirty = []; this.dirtyMark = new Uint8Array(N); this.refresh = 0; this.qref = 0;
    this.event = null; this.eventAt = 90; this.log = []; this.version = 0; // version changes when the network's shape changes
    this.heap = new Heap(20000); this.near = new Float64Array(N); this.via = new Int32Array(N);
    this.want = Array.from({ length: N }, () => []); this.listed = new Uint8Array(N * N); // want[u]: destinations people at u may be waiting for
    this.edge = new Float64Array(256); // cost of each route from its a end and its b end
    if (opts.start != null) this.begin(opts.start);
  }
  rnd() { let t = this.rs = (this.rs + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  say(type, data) { this.log.push({ type, t: this.time, ...data }); if (this.log.length > 60) this.log.shift(); this.onEvent?.(type, data); }

  // ---------- setup ----------
  begin(starts) { for (const c of [].concat(starts)) { this.take(c); } this.schedule(); }
  take(c) { this.has[c] = 1; this.owned.push(c); const n = Math.min(2, this.unopened[c].length); for (let i = 0; i < n; i++) this.openPort(this.unopened[c].shift()); }
  openPort(id) {
    if (this.open[id]) return; this.open[id] = 1; this.born[id] = this.time; this.ports.push(id); this.version++;
    this.relabel(); this.markAll(); this.say('open', { city: id }); this.acc[id] = 4; // a small opening-day crowd
    if (this.office.mPlan && this.managerOn.mPlan) this.planSoon = (this.planSoon || []).concat(id);
  }
  schedule() {
    const left = this.owned.filter(c => this.unopened[c].length); if (!left.length) { this.upcoming = null; return; }
    // Bigger remaining lists come up more often; the next airport is announced ahead so it can be planned for.
    let sum = 0; for (const c of left) sum += Math.sqrt(this.unopened[c].length); let r = this.rnd() * sum, c = left[0]; for (const x of left) { r -= Math.sqrt(this.unopened[x].length); if (r <= 0) { c = x; break; } }
    const list = this.unopened[c], i = Math.floor(this.rnd() * Math.min(3, list.length));
    const wait = Math.max(5, 24 / (1 + .12 * (left.length - 1))) * this.opts.openEvery;
    this.upcoming = { city: list[i], at: this.time + wait };
  }

  // ---------- prices ----------
  countryPrice(c) { const n = this.byCountry[c].length; if (!n) return Infinity; return Math.round(550 * Math.pow(n, .75) * Math.pow(1 + .45 * Math.max(0, this.owned.length - 1), 2.2) / 50) * 50; }
  km(a, b) { const v = this.vec, i = a * 3, j = b * 3, x = v[i] - v[j], y = v[i + 1] - v[j + 1], z = v[i + 2] - v[j + 2]; return 12742 * Math.asin(Math.min(1, Math.sqrt(x * x + y * y + z * z) / 2)); }
  routePrice(a, b) { const km = this.km(a, b); return round5((120 + .22 * km) * (this.city[a].c === this.city[b].c ? 1 : 1.3) + planePrice(0, km)); }
  planeCost(r) { return round5(planePrice(r.seat, r.km)); }
  seatCost(r) { return r.seat + 1 >= SEATS.length ? Infinity : round5(100 + r.n * 1.1 * (planePrice(r.seat + 1, r.km) - planePrice(r.seat, r.km))); }
  speedCost(r) { return r.spd + 1 >= SPEEDS ? Infinity : round5((120 + .05 * r.km) * (r.spd + 1) + r.n * 60 * Math.pow(SEATS[r.seat] / 12, .7) * (r.spd + 1)); }
  roomAt(l) { return Math.round(40 * Math.pow(1.45, l) * (1 + .15 * this.office.room)); }
  room(id) { return this.roomAt(this.level[id]); }
  roomCost(id) { return this.level[id] >= 14 ? Infinity : round5(170 * Math.pow(1.78, this.level[id])); }
  officeCost(id) { const o = OFFICE.find(x => x.id === id), l = this.office[id]; return l >= o.max ? Infinity : Math.round(o.cost * Math.pow(LEVELCOST, l) / 100) * 100; }
  pay(v) { if (!(v <= this.cash)) return false; this.cash -= v; this.stat.spent += v; return true; }

  // ---------- player actions (each returns true when it happened) ----------
  buyCountry(c) { if (this.has[c] || this.opts.fixed || !this.pay(this.countryPrice(c))) return false; this.take(c); if (!this.upcoming) this.schedule(); this.say('country', { c }); return true; }
  routeBetween(a, b) { for (const r of this.adj[a]) { const R = this.routes[r]; if (R.a === b || R.b === b) return R; } return null; }
  allowed(a, b) { return a !== b && !!this.open[a] && !!this.open[b] && !this.routeBetween(a, b) && !this.ruleBlocks(a, b); }
  ruleBlocks(a, b) { // scenario rules; returns the reason in words, or ''
    const R = this.opts.rule; if (R === 'hub' && a !== this.ports[0] && b !== this.ports[0]) return `Every route here must touch ${this.city[this.ports[0]].name}`;
    if (R === 'long' && this.km(a, b) < 1000) return 'Routes here must be at least 1,000 km'; return ''; }
  addRoute(a, b, free) {
    if (!this.allowed(a, b)) return null; const cost = this.routePrice(a, b); if (!free && !this.pay(cost)) return null;
    const id = this.freeR.length ? this.freeR.pop() : this.routes.length, km = this.km(a, b);
    const r = { id, a, b, km, n: 0, seat: 0, spd: 0, load: .6, q: [0, 0], w: [0, 0], carried: 0, spent: cost, made: this.time };
    this.routes[id] = r; this.adj[a].push(id); this.adj[b].push(id); this.routeCount++; this.version++;
    this.newPlane(r); this.setWait(r, 0); this.setWait(r, 1); this.relabel(); this.markAll(); return r;
  }
  newPlane(r) { const end = r.n % 2; r.n++; this.pl.push({ r: r.id, dir: end, t: 0, st: 1, wait: .4, held: 0, n: 0, d: [], c: [], f: [] }); }
  buyPlane(r) { if (r.n >= MAX_PLANES || !this.pay(this.planeCost(r))) return false; r.spent += planePrice(r.seat, r.km); this.newPlane(r); this.setWait(r, 0); this.setWait(r, 1); return true; }
  sellPlane(r) { if (r.n < 2) return false; const i = this.pl.findIndex(p => p.r === r.id); this.unload(this.pl[i], r); this.pl.splice(i, 1); r.n--; this.cash += round5(this.planeCost(r) * .5); return true; }
  buySeats(r) { const c = this.seatCost(r); if (!this.pay(c)) return false; r.seat++; r.spent += c; return true; }
  buySpeed(r) { const c = this.speedCost(r); if (!this.pay(c)) return false; r.spd++; r.spent += c; this.setWait(r, 0); this.setWait(r, 1); this.markAll(); return true; }
  buyRoom(id) { if (!this.open[id] || !this.pay(this.roomCost(id))) return false; this.level[id]++; return true; }
  buyOffice(id) { if (!this.pay(this.officeCost(id))) return false; this.office[id]++; if (id === 'speed' || id === 'board') for (const r of this.routes) if (r) { this.setWait(r, 0); this.setWait(r, 1); } if (id === 'mPlan') this.planSoon = this.ports.filter(p => !this.adj[p].length); return true; }
  refund(r) { return round5(r.spent * .4); }
  unload(p, r) { const to = p.st ? (p.dir ? r.b : r.a) : (p.dir ? r.a : r.b); for (let i = 0; i < p.d.length; i++) this.arrive(to, p.d[i], p.c[i], p.f[i]); p.d.length = p.c.length = p.f.length = 0; p.n = 0; }
  removeRoute(r) {
    if (this.routes[r.id] !== r) return false; this.cash += this.refund(r);
    this.pl = this.pl.filter(p => { if (p.r !== r.id) return true; this.unload(p, r); return false; });
    for (const e of [r.a, r.b]) this.adj[e].splice(this.adj[e].indexOf(r.id), 1);
    this.routes[r.id] = null; this.freeR.push(r.id); this.routeCount--; this.version++;
    // Every direction through this route is wrong at once, so recompute before anyone boards.
    this.relabel(); this.markAll(); this.flushRouting(); return true;
  }

  // ---------- routing: one shortest-path table per destination ----------
  flightTime(r) { return 1 + r.km / (250 * (1 + .25 * r.spd) * (1 + .1 * this.office.speed)); }
  gateTime() { return 1.6 * Math.pow(.85, this.office.board); }
  flightCost(r) { return (8 + .072 * r.km) * Math.pow(SEATS[r.seat] / 12, .82) * (1 - .1 * this.office.fuel); }
  perSec(r) { return r.n * SEATS[r.seat] / (2 * (this.flightTime(r) + this.gateTime())); } // seats per second, each way
  setWait(r, dir) { r.pace = 1 / this.flightTime(r); const cyc = 2 * (this.flightTime(r) + this.gateTime()), target = Math.min(WAITCAP, cyc / r.n / 2 + r.q[dir] / this.perSec(r)); r.w[dir] += (target - r.w[dir]) * (r.w[dir] ? .3 : 1);
    if (this.edge.length < r.id * 2 + 2) { const e = new Float64Array(this.edge.length * 2); e.set(this.edge); this.edge = e; } this.edge[r.id * 2 + dir] = this.cost(r, dir ? r.b : r.a); }
  cost(r, from) { return this.flightTime(r) + CHANGE + r.w[r.a === from ? 0 : 1]; }
  relabel() {
    const { comp, ports } = this; for (const p of ports) comp[p] = -1; this.comps = new Map(); let k = 0;
    for (const s of ports) if (comp[s] < 0) {
      const list = [s]; comp[s] = k; for (let i = 0; i < list.length; i++) for (const rid of this.adj[list[i]]) { const r = this.routes[rid], v = r.a === list[i] ? r.b : r.a; if (comp[v] < 0) { comp[v] = k; list.push(v); } }
      this.comps.set(k++, this.weigh(list));
    }
    this.all = this.weigh(ports.slice());
  }
  weigh(list) { const cum = new Float64Array(list.length); let s = 0; for (let i = 0; i < list.length; i++) cum[i] = s += this.city[list[i]].size; return { list, cum, sum: s }; }
  markAll() { for (const p of this.ports) this.mark(p); }
  mark(d) { if (!this.dirtyMark[d]) { this.dirtyMark[d] = 1; this.dirty.push(d); } }
  flushRouting() { while (this.dirty.length) { const d = this.dirty.pop(); this.dirtyMark[d] = 0; this.route(d); } }
  route(d) { // Dijkstra outwards from the destination
    const { N, D, next, heap, ports, adj, routes, near, via, edge } = this, n = ports.length;
    for (let i = 0; i < n; i++) { near[ports[i]] = Infinity; via[ports[i]] = -1; }
    near[d] = 0; heap.n = 0; heap.push(0, d);
    while (heap.n) {
      const v = heap.pop(), dv = near[v]; if (heap.top > dv) continue;
      const A = adj[v]; for (let i = 0; i < A.length; i++) { const id = A[i], r = routes[id], fromA = r.a !== v, u = fromA ? r.a : r.b, nd = dv + edge[id * 2 + (fromA ? 0 : 1)]; if (nd < near[u] - 1e-9) { near[u] = nd; via[u] = id; heap.push(nd, u); } }
    }
    for (let i = 0; i < n; i++) { const u = ports[i], k = u * N + d; D[k] = near[u]; next[k] = via[u]; }
  }
  // May people at u bound for d board route r (to v)? The remaining journey must get strictly shorter, so nobody can go in circles.
  accepts(r, u, v, d) { if (v === d) return true; const N = this.N, a = this.D[v * N + d], b = this.D[u * N + d]; return a < b && a + this.edge[r.id * 2 + (r.a === u ? 0 : 1)] <= b + SLACK; }

  // ---------- people ----------
  add(u, d, n, f) { const k = u * this.N + d; this.W[k] += n; this.F[k] += f; this.total[u] += n; if (!this.listed[k]) { this.listed[k] = 1; this.want[u].push(d); } }
  arrive(u, d, n, f) {
    if (u === d) { this.cash += f; const s = this.stat, m = this.perMin; s.delivered += n; s.earned += f; m.earned += f; m.pax += n; this.gain?.(u, f); } else this.add(u, d, n, f);
  }
  rate(id) { // new people per second
    const c = this.city[id], age = (this.time - this.born[id]) / 60, y = this.time / 60;
    let r = .34 * c.size * this.opts.demand * Math.min(1, .5 + age * .35) * (1 + .05 * this.opts.growth * y + .0055 * this.opts.growth * y * y);
    const e = this.event; if (e?.kind === 'festival' && e.on && e.city === id) r *= 2; return r;
  }
  pick(u) {
    let g = this.comps.get(this.comp[u]); if (g.list.length < 2) g = this.all; if (g.list.length < 2) return -1;
    const e = this.event; if (e?.kind === 'festival' && e.on && e.city !== u && this.comp[e.city] === this.comp[u] && this.rnd() < Math.min(.3, 2.5 / Math.sqrt(g.list.length))) return e.city;
    let d = -1;
    for (let t = 0; t < 6; t++) {
      const x = this.rnd() * g.sum; let lo = 0, hi = g.list.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (g.cum[m] > x) hi = m; else lo = m + 1; }
      const c = g.list[lo]; if (c === u) continue; d = c; if (this.rnd() < 1 / (1 + Math.pow(this.km(u, c) / 2500, 1.2))) break;
    }
    if (d < 0) d = g.list[0] === u ? g.list[1] : g.list[0]; return d;
  }
  spawn(u, dt) {
    if (this.total[u] > this.room(u) * 1.6) return; let a = this.acc[u] + this.rate(u) * dt;
    while (a >= 1) { a--; const d = this.pick(u); if (d < 0) break; this.add(u, d, 1, fareFor(this.km(u, d)) * (1 + .08 * this.office.fare)); this.stat.made++; } this.acc[u] = a;
  }
  board(p, r) { // fill from everyone who accepts this flight, starting where the last flight stopped so nobody is skipped for ever
    const u = p.dir ? r.b : r.a, v = p.dir ? r.a : r.b, { N, W, F, listed } = this, L = this.want[u], cap = SEATS[r.seat]; let i = this.ptr[u];
    for (let left = L.length; left > 0 && p.n < cap; left--) {
      if (i >= L.length) i = 0;
      const d = L[i], k = u * N + d, w = W[k];
      if (!w) { listed[k] = 0; L[i] = L[L.length - 1]; L.pop(); continue; }
      if (this.accepts(r, u, v, d)) { const take = Math.min(w, cap - p.n), f = take === w ? F[k] : F[k] * take / w; W[k] -= take; F[k] = take === w ? 0 : F[k] - f; this.total[u] -= take; const j = p.d.indexOf(d); if (j < 0) { p.d.push(d); p.c.push(take); p.f.push(f); } else { p.c[j] += take; p.f[j] += f; } p.n += take; if (take < w) break; }
      i++;
    }
    this.ptr[u] = i;
  }
  countQueues(u) { // which route each waiting person wants
    const { N, W, next, routes, adj } = this, A = adj[u], L = this.want[u]; for (let i = 0; i < A.length; i++) { const r = routes[A[i]]; r.q[r.a === u ? 0 : 1] = 0; }
    let stuck = 0; for (let i = 0; i < L.length; i++) { const k = u * N + L[i], w = W[k]; if (w) { const r = routes[next[k]]; if (next[k] < 0 || !r) stuck += w; else r.q[r.a === u ? 0 : 1] += w; } }
    this.stuck[u] = stuck; for (const id of A) this.setWait(routes[id], routes[id].a === u ? 0 : 1);
  }
  // Travellers give up and go home. Returns how many left.
  giveUp(u, keep) { let gone = 0; const { N, W, F } = this; for (const d of this.want[u]) { const k = u * N + d, w = W[k]; if (!w) continue; const g = Math.ceil(w * (1 - keep)); F[k] *= (w - g) / w; W[k] -= g; gone += g; } this.total[u] -= gone; this.stat.left += gone; return gone; }

  // ---------- one step ----------
  step() {
    if (this.over) return; const dt = TICK; this.tick++; this.time += dt;
    for (let i = 0, k = Math.max(8, this.dirty.length >> 3); i < k && this.dirty.length; i++) { const d = this.dirty.pop(); this.dirtyMark[d] = 0; this.route(d); }
    const P = this.ports, n = P.length;
    for (let i = 0, k = Math.ceil(n / 6); i < k; i++) this.countQueues(P[this.qref++ % n]);
    if (this.tick % 2 === 0) for (let i = 0, k = Math.ceil(n / 60); i < k; i++) this.mark(P[this.refresh++ % n]);
    if (this.upcoming && this.time >= this.upcoming.at) { const id = this.upcoming.city, l = this.unopened[this.city[id].c]; l.splice(l.indexOf(id), 1); this.openPort(id); this.schedule(); }
    this.crowds(dt); this.fly(dt); this.events();
    if (this.tick % 10 === 0) this.managers();
    this.money(dt);
  }
  crowds(dt) {
    const limit = this.patience(), calm = this.time < this.calmUntil ? .3 : 1; // after a closure the others hold on longer, so stars don't go all at once
    for (const u of this.ports) {
      this.spawn(u, dt); if (this.grace[u] > 0) { this.grace[u] -= dt; continue; }
      const full = this.total[u] / this.room(u);
      if (full > 1) { this.crowd[u] += dt * calm * Math.min(1.6, .6 + .4 * full); if (this.crowd[u] >= limit) this.close(u); } else if (this.crowd[u] > 0) this.crowd[u] = Math.max(0, this.crowd[u] - dt * 2);
    }
    if (this.stars < STARS && this.opts.mode !== 'relaxed') { this.starTimer += dt; if (this.starTimer >= 6 * MONTH) { this.starTimer = 0; this.stars++; this.say('star', {}); } }
  }
  patience() { return PATIENCE * (1 + .2 * this.office.calm); }
  close(u) {
    this.crowd[u] = 0; this.grace[u] = 25; this.calmUntil = this.time + 25; const gone = this.giveUp(u, .35); this.stat.closures++; if (this.opts.mode !== 'relaxed') { this.stars--; this.starTimer = 0; } this.say('closed', { city: u, gone });
    if (this.stars <= 0) this.end('crowds');
  }
  end(why) { this.over = why; this.say('over', { why }); }
  fly(dt) {
    const gate = this.gateTime(), storm = this.event?.kind === 'storm' && this.event.on;
    for (let i = 0; i < this.pl.length; i++) {
      const p = this.pl[i], r = this.routes[p.r];
      if (p.st) {
        if ((p.wait -= dt) > 0) continue; this.board(p, r); const cap = SEATS[r.seat];
        // A nearly empty plane holds a while for more people, unless people wait at the other end.
        if (p.n < cap * .35 && p.held < 8 && !(r.q[p.dir ? 0 : 1] > cap * .6)) { p.held += .5; p.wait = .5; continue; }
        p.held = 0; p.st = 0; p.t = 0; const c = this.flightCost(r); this.cash -= c; this.stat.flightCost += c; this.perMin.cost += c; this.stat.flights++; this.stat.legs += p.n; this.stat.km += r.km; r.carried += p.n; r.load += (p.n / cap - r.load) * .15;
      } else if ((p.t += dt * r.pace * (storm ? this.weather(r) : 1)) >= 1) { const to = p.dir ? r.a : r.b; for (let j = 0; j < p.d.length; j++) this.arrive(to, p.d[j], p.c[j], p.f[j]); p.d.length = p.c.length = p.f.length = 0; p.n = 0; p.dir ^= 1; p.t = 0; p.st = 1; p.wait = gate; }
    }
  }
  money(dt) {
    const m = this.perMin; m.t += dt; if (m.t >= 5) { const k = m.incomeRate || m.costRate ? .3 : 1; m.incomeRate += (m.earned * 60 / m.t - m.incomeRate) * k; m.costRate += (m.cost * 60 / m.t - m.costRate) * k; m.paxRate += (m.pax * 60 / m.t - m.paxRate) * k; m.t = m.earned = m.cost = m.pax = 0; }
    if (this.cash < 0) { this.redTime += dt; if (this.redTime > 60) { this.redTime = 0; this.cash = 800; if (this.opts.mode !== 'relaxed') { this.stars--; this.starTimer = 0; } this.say('bailout', {}); if (this.stars <= 0) this.end('money'); } } else this.redTime = 0;
  }

  // ---------- events: always announced 20 seconds ahead ----------
  weather(r) { const e = this.event; return e?.kind === 'storm' && e.on && (this.city[r.a].c === e.c || this.city[r.b].c === e.c) ? .6 : 1; }
  events() {
    const e = this.event; if (e) { if (!e.on && this.time >= e.from) { e.on = true; this.say('eventOn', { e }); } if (this.time >= e.to) { this.event = null; this.eventAt = this.time + 60 + this.rnd() * 50; } return; }
    if (this.time < this.eventAt || this.ports.length < 5 || this.opts.noEvents) return;
    const from = this.time + 20, u = this.ports[Math.floor(this.rnd() * this.ports.length)];
    this.event = this.rnd() < .6 && this.adj[u].length ? { kind: 'festival', city: u, from, to: from + 40, on: false } : { kind: 'storm', c: this.city[u].c, from, to: from + 25, on: false };
    this.say('eventSoon', { e: this.event });
  }

  // ---------- managers ----------
  hubScore(u, p) { return this.routePrice(u, p) * (1 + .6 * Math.max(0, this.total[p] / this.room(p) - .5)) / (1 + .25 * Math.min(8, this.adj[p].length)); }
  bestLink(u) { let best = -1, bs = Infinity; const big = Math.max(...[...this.comps.values()].map(c => c.list.length)); for (const p of this.ports) { if (p === u || !this.allowed(u, p) || this.comps.get(this.comp[p]).list.length < Math.min(big, 2)) continue; const s = this.hubScore(u, p); if (s < bs) { bs = s; best = p; } } return best; }
  managers() {
    const o = this.office, on = this.managerOn;
    if (o.mPlan && on.mPlan && this.planSoon?.length) { const u = this.planSoon[0]; if (this.adj[u].length) this.planSoon.shift(); else { const v = this.bestLink(u); if (v < 0) this.planSoon.shift(); else if (this.cash - this.routePrice(u, v) > this.reserve * .3) { this.addRoute(u, v); this.planSoon.shift(); } } }
    if (o.mTerm && on.mTerm) { let left = 3; for (const u of this.ports) { if (left && this.total[u] > this.room(u) * .75 && this.cash - this.roomCost(u) > this.reserve && this.stuck[u] < this.total[u] * .5) { this.buyRoom(u); left--; } } }
    if (o.mFleet && on.mFleet) { let left = 3; for (const r of this.routes) if (r && left && this.pressure(r) > 1.6) { if (this.improve(r, this.reserve)) left--; } }
  }
  // Waiting people compared with the seats that leave each end; above about 1.5 a queue is growing.
  pressure(r) { const s = SEATS[r.seat] * Math.max(1, r.n / 2); return Math.max(r.q[0], r.q[1]) / s; }
  // Cheapest useful way to add seats to a route.
  nextFix(r) { const add = r.n < MAX_PLANES ? this.planeCost(r) / SEATS[r.seat] : Infinity, seat = r.seat + 1 < SEATS.length ? this.seatCost(r) / (r.n * (SEATS[r.seat + 1] - SEATS[r.seat])) : Infinity, spd = r.spd + 1 < SPEEDS ? this.speedCost(r) / (r.n * SEATS[r.seat] * .2 * r.km / (r.km + 700)) : Infinity, m = Math.min(add, seat, spd); if (m === Infinity) return null; return m === add ? ['plane', this.planeCost(r)] : m === seat ? ['seats', this.seatCost(r)] : ['speed', this.speedCost(r)]; }
  improve(r, keep = 0) { const f = this.nextFix(r); if (!f || this.cash - f[1] < keep) return false; return f[0] === 'plane' ? this.buyPlane(r) : f[0] === 'seats' ? this.buySeats(r) : this.buySpeed(r); }

  // ---------- questions the screen asks ----------
  waiting() { let s = 0; for (const p of this.ports) s += this.total[p]; return s; }
  aboard() { let s = 0; for (const p of this.pl) s += p.n; return s; }
  date() { const m = Math.floor(this.time / MONTH); return { month: m % 12, year: 1 + Math.floor(m / 12) }; }
  path(u, d) { const out = [u]; let c = u; for (let i = 0; i < 60 && c !== d; i++) { const r = this.routes[this.next[c * this.N + d]]; if (!r) return null; c = r.a === c ? r.b : r.a; out.push(c); } return c === d ? out : null; }
  explain(u) { // where the crowd wants to go, by route
    this.countQueues(u); const list = this.adj[u].map(id => { const r = this.routes[id], e = r.a === u ? 0 : 1; return { r, to: e ? r.a : r.b, n: r.q[e], seats: this.perSec(r) }; }).sort((a, b) => b.n - a.n); return { stuck: this.stuck[u], list };
  }

  // ---------- saving ----------
  save() {
    const W = []; for (const u of this.ports) for (const d of this.ports) { const k = u * this.N + d; if (this.W[k]) W.push(u, d, this.W[k], Math.round(this.F[k] * 100) / 100); }
    const pick = a => this.ports.map(p => Math.round(a[p] * 1000) / 1000);
    return { v: 1, cities: this.N, opts: this.opts, rs: this.rs, time: this.time, tick: this.tick, cash: this.cash, stars: this.stars, starTimer: this.starTimer, over: this.over, redTime: this.redTime, ports: this.ports.map(p => this.city[p].iata), level: pick(this.level), crowd: pick(this.crowd), grace: pick(this.grace), born: pick(this.born), acc: pick(this.acc),
      W, routes: this.routes.map(r => r && [this.ports.indexOf(r.a), this.ports.indexOf(r.b), r.seat, r.spd, +r.load.toFixed(3), r.carried, r.spent, r.made]), pl: this.pl.map(p => [p.r, p.dir, +p.t.toFixed(4), p.st, +p.wait.toFixed(2), p.held, p.d, p.c, p.f.map(f => Math.round(f * 100) / 100)]),
      owned: this.owned.map(c => this.world.countries[c].code), upcoming: this.upcoming, office: this.office, managerOn: this.managerOn, reserve: this.reserve, stat: this.stat, perMin: this.perMin, event: this.event, eventAt: this.eventAt, calmUntil: this.calmUntil, extra: this.extra };
  }
  static load(world, s) {
    if (!s || s.v !== 1 || !Array.isArray(s.ports)) throw Error('This is not an Airline Network save.');
    const g = new Game(world, { ...s.opts, start: null }), id = new Map(g.city.map(c => [c.iata, c.id])), cc = new Map(world.countries.map((c, i) => [c.code, i]));
    if (s.cities !== g.N) throw Error('This save was made with a different world map.');
    for (const k of ['rs', 'time', 'tick', 'cash', 'stars', 'starTimer', 'over', 'redTime', 'upcoming', 'reserve', 'event', 'eventAt', 'extra', 'calmUntil']) g[k] = s[k] ?? g[k]; g.opts.start = s.opts.start;
    Object.assign(g.office, s.office); Object.assign(g.managerOn, s.managerOn); Object.assign(g.stat, s.stat); Object.assign(g.perMin, s.perMin);
    g.owned = s.owned.map(c => cc.get(c)); for (const c of g.owned) g.has[c] = 1; g.ports = s.ports.map(p => id.get(p)); if (g.ports.includes(undefined)) throw Error('This save names an airport that is not on the map.');
    g.ports.forEach((p, i) => { g.open[p] = 1; for (const k of ['level', 'crowd', 'grace', 'born', 'acc']) g[k][p] = s[k][i]; }); g.unopened = g.unopened.map(l => l.filter(c => !g.open[c]));
    for (let i = 0; i < s.W.length; i += 4) g.add(s.W[i], s.W[i + 1], s.W[i + 2], s.W[i + 3]);
    s.routes.forEach((x, i) => { if (!x) { g.routes[i] = null; g.freeR.push(i); return; } const a = g.ports[x[0]], b = g.ports[x[1]]; g.routes[i] = { id: i, a, b, km: g.km(a, b), n: 0, seat: x[2], spd: x[3], load: x[4], q: [0, 0], w: [0, 0], carried: x[5], spent: x[6], made: x[7] }; g.adj[a].push(i); g.adj[b].push(i); g.routeCount++; });
    g.pl = s.pl.map(x => { g.routes[x[0]].n++; return { r: x[0], dir: x[1], t: x[2], st: x[3], wait: x[4], held: x[5], d: x[6].slice(), c: x[7].slice(), f: x[8].slice(), n: x[7].reduce((a, b) => a + b, 0) }; });
    for (const r of g.routes) if (r) { g.setWait(r, 0); g.setWait(r, 1); } g.relabel(); g.markAll(); g.flushRouting(); for (const p of g.ports) g.countQueues(p); return g;
  }
}

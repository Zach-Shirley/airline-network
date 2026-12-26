import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Game, SEATS } from '../src/sim.js'; import { haversine } from '../src/geo.js';
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'));
const C = n => world.countries.findIndex(c => c.name === n);
const rng = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6D2B79F5 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
function randomNet(seed, ports = 40, extra = 30, opt = {}) {
  const g = new Game(world, { start: null, seed, cash: 1e12, mode: 'relaxed', ...opt }), r = rng(seed);
  for (const c of ['Japan', 'United Kingdom', 'Brazil', 'Madagascar', 'India', 'Canada']) { const i = C(c); g.has[i] = 1; g.owned.push(i); }
  const pool = g.owned.flatMap(c => g.byCountry[c]); while (g.ports.length < ports) { const p = pool[Math.floor(r() * pool.length)]; if (!g.open[p]) { g.unopened[g.city[p].c] = g.unopened[g.city[p].c].filter(x => x !== p); g.openPort(p); } }
  for (let i = 1; i < ports; i++) g.addRoute(g.ports[i], g.ports[Math.floor(r() * i)]);
  for (let i = 0; i < extra; i++) g.addRoute(g.ports[Math.floor(r() * ports)], g.ports[Math.floor(r() * ports)]);
  for (const x of g.routes) { while (r() < .5) g.buyPlane(x); while (r() < .4) g.buySeats(x); while (r() < .3) g.buySpeed(x); } return g;
}
const people = g => g.waiting() + g.aboard() + g.stat.delivered + g.stat.left;
test('distances are right', () => { assert.ok(Math.abs(haversine(51.47, -.4543, 40.6398, -73.7789) - 5540) < 25); const g = new Game(world); for (let i = 0; i < 500; i++) { const a = g.city[i * 2], b = g.city[1200 - i]; assert.ok(Math.abs(g.km(a.id, b.id) - haversine(a.lat, a.lon, b.lat, b.lon)) < .01); } });
test('every table matches a brute-force shortest path', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = randomNet(seed); for (let i = 0; i < 300; i++) g.step(); g.markAll(); g.flushRouting();
    const P = g.ports, n = P.length, d = P.map((_, i) => P.map((_, j) => i === j ? 0 : Infinity)); // Floyd-Warshall
    for (const r of g.routes) if (r) { const a = P.indexOf(r.a), b = P.indexOf(r.b); d[a][b] = Math.min(d[a][b], g.cost(r, r.a)); d[b][a] = Math.min(d[b][a], g.cost(r, r.b)); }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const got = g.D[P[i] * g.N + P[j]]; assert.ok(Math.abs(got - d[i][j]) < .01, `seed ${seed}: ${got} vs ${d[i][j]}`);
      if (i !== j) { const path = g.path(P[i], P[j]); assert.ok(path && new Set(path).size === path.length); } }
  }
});
test('every flight a traveller accepts brings the journey strictly nearer its end', () => {
  const g = randomNet(5, 50, 60); for (let i = 0; i < 400; i++) g.step(); let n = 0;
  for (const r of g.routes) if (r) for (const [u, v] of [[r.a, r.b], [r.b, r.a]]) for (const d of g.ports) if (d !== u && g.accepts(r, u, v, d)) { n++; assert.ok(g.D[v * g.N + d] < g.D[u * g.N + d]); }
  assert.ok(n > 1000);
  g.markAll(); g.flushRouting(); for (const u of g.ports) for (const d of g.ports) if (u !== d) { const r = g.routes[g.next[u * g.N + d]]; assert.ok(g.accepts(r, u, r.a === u ? r.b : r.a, d), 'best way must be accepted'); }
});
test('nobody and no fare money is lost while the network changes', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = randomNet(seed), r = rng(seed + 99);
    for (let i = 0; i < 6000; i++) {
      g.step(); if (i % 40 === 0) { const x = g.routes[Math.floor(r() * g.routes.length)]; if (x) { const k = r(); if (k < .3) g.removeRoute(x); else if (k < .5) g.sellPlane(x); else g.buyPlane(x); } }
      if (i % 25 === 0) g.addRoute(g.ports[Math.floor(r() * g.ports.length)], g.ports[Math.floor(r() * g.ports.length)]);
      if (i % 500 === 0) { assert.equal(people(g), g.stat.made); for (const p of g.ports) { let s = 0; for (const d of g.ports) { const w = g.W[p * g.N + d]; assert.ok(w >= 0); s += w; if (w) assert.ok(g.want[p].includes(d)); } assert.equal(s, g.total[p]); } }
    }
    for (const p of g.pl) assert.ok(p.n <= SEATS[g.routes[p.r].seat] && p.n === p.c.reduce((a, b) => a + b, 0));
    assert.ok(g.stat.delivered > 1000);
  }
});
test('everyone with a way there arrives once demand stops', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = randomNet(seed); for (let i = 0; i < 2000; i++) g.step(); g.close = () => {}; g.rate = () => 0; g.upcoming = null; g.opts.noEvents = true;
    for (let i = 0; i < 40000 && g.waiting() + g.aboard(); i++) g.step(); assert.equal(g.waiting() + g.aboard(), 0, 'seed ' + seed); assert.equal(g.stat.delivered + g.stat.left, g.stat.made);
  }
});
test('few wasted flights: with room for everyone, travellers fly at most 20% more legs than the best way', () => {
  const g = randomNet(3, 50, 50); for (const p of g.ports) g.level[p] = 14; for (const x of g.routes) if (x) { g.buyPlane(x); while (x.seat < 4) g.buySeats(x); } g.flushRouting();
  let want = 0, n = 0; const pick = g.pick; g.pick = function (u) { const d = pick.call(this, u), p = d >= 0 && this.path(u, d); if (p) { want += p.length - 1; n++; } return d; };
  for (let i = 0; i < 9000; i++) g.step(); assert.equal(g.stat.left, 0);
  assert.ok(g.stat.legs / g.stat.delivered < want / n * 1.2, `${g.stat.legs / g.stat.delivered} vs ${want / n}`);
});
test('people in separate networks do not ask for impossible trips', () => {
  const g = new Game(world, { start: [C('Japan'), C('United Kingdom')], cash: 1e6, openEvery: 1e9, noEvents: true }); const [a, b, c, d] = g.ports; g.addRoute(a, b); g.addRoute(c, d); for (let i = 0; i < 3000; i++) g.step(); assert.ok(g.stat.delivered > 100); assert.equal([a, b, c, d].reduce((s, p) => s + g.stuck[p], 0), 0);
});
test('same seed, same game; a saved game carries on', () => {
  const play = g => { for (let i = 0; i < 3000; i++) g.step(); return g; };
  const a = play(randomNet(4)), b = play(randomNet(4)); assert.equal(a.cash, b.cash); assert.equal(a.stat.delivered, b.stat.delivered);
  const s = JSON.parse(JSON.stringify(a.save())), l = Game.load(world, s); assert.equal(l.waiting(), a.waiting()); assert.equal(l.aboard(), a.aboard()); assert.equal(l.routeCount, a.routeCount); play(l); assert.equal(people(l), l.stat.made); assert.throws(() => Game.load(world, { v: 9 }));
});
test('an ignored airport closes, and five closures end a career but not a relaxed game', () => {
  const run = mode => { const g = new Game(world, { start: C('Madagascar'), mode }); for (let i = 0; i < 20000 && !g.over; i++) g.step(); return g; };
  assert.equal(run('career').over, 'crowds'); const g = run('relaxed'); assert.equal(g.over, null); assert.ok(g.stat.closures > 5);
});
test('every country limit is respected', () => { const g = new Game(world, { start: C('Madagascar'), mode: 'relaxed' }); for (let i = 0; i < 12000; i++) g.step(); assert.equal(g.ports.length, 11); assert.equal(g.upcoming, null); });
test('airports waiting for the Route planner are remembered in a save, and worked out for older saves', () => {
  const g = new Game(world, { start: C('Japan'), cash: 1e9, noEvents: true }), saved = g => JSON.parse(JSON.stringify(g.save())); assert.ok(g.buyOffice('mPlan')); assert.deepEqual(g.planSoon, g.ports); assert.ok(g.planSoon.length);
  assert.deepEqual(Game.load(world, saved(g)).planSoon, g.planSoon); const old = saved(g); delete old.planSoon; assert.deepEqual(Game.load(world, old).planSoon, g.planSoon);
  g.planSoon.length = 0; assert.deepEqual(Game.load(world, saved(g)).planSoon, []); const none = new Game(world, { start: C('Japan') }); assert.ok(!Game.load(world, saved(none)).planSoon);
});
test('undoing a route puts people in the air back where they boarded; closing one sets them down at the far end', () => {
  for (const back of [true, false]) {
    const g = new Game(world, { start: C('Japan'), cash: 1e6, openEvery: 1e9, noEvents: true }), [a, b] = g.ports, r = g.addRoute(a, b), p = g.pl[0]; g.add(a, b, 5, 500); g.stat.made += 5;
    for (let i = 0; i < 2000 && !(p.n && !p.st); i++) g.step(); assert.ok(p.n && !p.st, 'in the air with people aboard'); const from = p.dir ? b : a, n = p.n, home = g.total[from], done = g.stat.delivered, all = people(g);
    g.removeRoute(r, back); assert.equal(g.stat.delivered, done + (back ? 0 : n)); assert.equal(g.total[from], home + (back ? n : 0)); assert.equal(people(g), all);
  }
});

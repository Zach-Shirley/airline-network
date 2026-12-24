import { Game, TICK, SEATS, SPEEDS, MAX_PLANES, STARS, OFFICE, fareFor } from './sim.js';
import { View, COL } from './render.js';
import { GOALS, MODES, SCENARIOS, checkGoals, newGame, findCountry, medal } from './goals.js';
import { writeSave, readSave, listSaves, clearSave, pref } from './store.js';
import { play, setSound } from './audio.js';
import { esc, int, money, short, plural, icon, star, put } from './ui.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)'), calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
let world, view, g = null, speed = 1, held = 0, last = 0, panel = null, hover = -1, drag = null, connect = null, slot = 'career', choosing = null, search = '', tab = 'trouble', undo = null, marks = [], modalOpen = false, saveAt = 0, slowUI = 0, countryOrder = [], problems = 0;
const D = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const cname = c => world.countries[c].name, city = p => g.city[p].name, phone = () => innerWidth <= 760;

// ---------- start ----------
(async () => {
  try {
    world = await (await fetch('data/world.json')).json(); await Promise.race([document.fonts.load('700 13px B612'), new Promise(r => setTimeout(r, 1500))]);
    view = new View($('map'), $('labels'), world); view.onLost = () => { speed = 0; toast('The graphics card dropped the map. Bringing it back…', true); }; view.onBack = () => toast('Map is back. The game is paused.');
    countryOrder = world.countries.map((_, i) => i).sort((a, b) => world.countries[b].area - world.countries[a].area);
  } catch (e) { $('load').textContent = e.message || 'The map could not load.'; throw e; }
  setSound(pref('sound') !== false); $('load').hidden = true; showTitle(); requestAnimationFrame(frame);
  Object.assign(window, { airline: { get game() { return g; }, set game(v) { begin(v, slot); }, view, begin, Game, world, newGame, get speed() { return speed; }, set speed(v) { speed = v; }, refresh } });
})();

// ---------- title ----------
let titleTab = 'main';
async function showTitle() {
  if (g) await save(); view.lift = 0; g = null; choosing = null; panel = null; connect = drag = null; view.game = null; view.own = null; $('game').hidden = true; $('title').hidden = false; $('title').className = ''; closeModal(); toast('');
  view.flyTo(phone() ? .55 : .38, .42, view.minZ * 1.05); const saves = await listSaves(), best = pref('best') || {}, t = $('title');
  const cont = saves.filter(([, d]) => !d.over).sort((a, b) => (b[1].when || 0) - (a[1].when || 0));
  const label = k => MODES[k]?.name || SCENARIOS.find(s => s.id === k)?.name || k;
  if (titleTab === 'main') t.innerHTML = `<h1>Airline<br>Network</h1><p>Join real airports with routes. Everyone who turns up wants to go somewhere, and your planes have to get them there.</p>
    <div class="pick">${cont.slice(0, 2).map(([k, d], i) => `<button class="${i ? '' : 'main'}" data-do="continue" data-v="${k}">Continue ${label(k)}<small>${plural(d.ports.length, 'airport')}, ${money(d.cash)}</small></button>`).join('')}
    ${Object.entries(MODES).map(([k, m], i) => `<button class="${!cont.length && !i ? 'main' : ''}" data-do="mode" data-v="${k}">${cont.length ? 'New ' : ''}${cont.length ? m.name.toLowerCase() + ' game' : m.name}<small>${m.text}</small></button>`).join('')}
    <button data-do="titletab" data-v="sc">Scenarios<small>${plural(SCENARIOS.length, 'challenge')} with medals</small></button></div>
    <div class="chips"><button class="quiet" data-do="import">Load a save file</button><button class="quiet" data-do="sound">${pref('sound') === false ? 'Turn sound on' : 'Turn sound off'}</button></div>
    <footer>Map: Natural Earth. Airports: OurAirports. Both public domain.<br>Airports are real; the airline, prices and passenger numbers are invented.</footer>`;
  else t.innerHTML = `<h1>Scenarios</h1><p>Each has one aim. Finish sooner for a better medal.</p><div class="pick">${SCENARIOS.map(s => `<button class="sc" data-do="scenario" data-v="${s.id}"><span>${s.name}<br><small>${s.text}</small></span>${best[s.id] ? `<b class="medal ${medal(s, best[s.id])}">${best[s.id].toFixed(1)} min</b>` : ''}</button>`).join('')}</div><div class="chips"><button data-do="titletab" data-v="main">Back</button></div>`;
}
const PICKS = ['United Kingdom', 'Japan', 'Brazil', 'Kenya', 'Madagascar', 'Italy', 'Indonesia', 'United States'];
function showChoose(mode) {
  choosing = mode; view.lift = phone() ? innerHeight * .24 : 0; const t = $('title'); t.className = 'choose'; search = ''; t.innerHTML = `<h1>Where do you start?</h1><p>${touch.matches ? 'Tap' : 'Click'} any country on the map. Two of its airports open straight away.</p><input type="search" id="find" placeholder="Find a country" autocomplete="off"><div class="pick chips" id="found"></div><div class="chips"><button class="quiet" data-do="home">Back</button></div>`;
  found(); $('find').oninput = e => { search = e.target.value; found(); }; view.flyTo(phone() ? .52 : .4, phone() ? .36 : .42, view.minZ * 1.1);
}
function found() { const q = search.trim().toLowerCase(), l = q ? world.countries.filter(c => c.n > 1 && c.name.toLowerCase().includes(q)).slice(0, 8) : PICKS.map(n => world.countries[findCountry(world, n)]); $('found').innerHTML = l.map(c => `<button data-do="start" data-v="${world.countries.indexOf(c)}">${esc(c.name)}<small>${c.n} airports</small></button>`).join('') || '<p class="note">No country with two airports matches.</p>'; }
async function startMode(mode, c) { const k = SCENARIOS.some(s => s.id === mode) ? 'scenario' : mode; const old = await readSave(k).catch(() => null); const go = () => begin(newGame(Game, world, mode, c, 1 + Math.floor(Math.random() * 1e9)), k, true); if (old && !old.over && old.time > 120) modal(`<h2>Replace your saved game?</h2><p>You have a ${k} game with ${plural(old.ports.length, 'airport')}. Starting a new one replaces it.</p>`, [['Start new', go, true], ['Keep it', closeModal]]); else go(); }
function begin(game, k, fresh) {
  closeModal(); view.lift = 0; search = ''; g = game; slot = k; choosing = null; hover = -1; panel = null; connect = drag = undo = null; marks = []; view.attach(g); $('title').hidden = true; $('game').hidden = false; speed = 1; held = 0; saveAt = performance.now() + 15000; g.extra ||= { goal: 0, won: null };
  g.onEvent = onEvent; g.gain = gain; const pts = g.ports.map(p => [view.pos[p * 2], view.pos[p * 2 + 1]]); if (g.upcoming) pts.push([view.pos[g.upcoming.city * 2], view.pos[g.upcoming.city * 2 + 1]]); if (g.opts.kind === 'two' && fresh) view.flyTo(.6, .33, view.minZ); else view.fit(pts, phone() ? 70 : 150, phone() ? { t: 150, b: 120, l: 0, r: 0 } : undefined);
  const sc = SCENARIOS.find(s => s.id === g.opts.kind); if (fresh && sc) modal(`<h2>${sc.name}</h2><p>${sc.text}</p><p class="note">Gold in ${sc.gold} minutes, silver in ${sc.silver}. The clock stops while paused.</p>`, [['Start', closeModal, true]]); refresh(true);
}

// ---------- things that happen ----------
function onEvent(t, d) {
  if (t === 'open') { play('open'); if (g.tick > 5 && !(g.office.mPlan && g.managerOn.mPlan)) toast(`${city(d.city)} is open. Join it to your network.`); }
  if (t === 'closed') { play('closed'); toast(`${city(d.city)} closed for a while: too crowded. ${plural(d.gone, 'person').replace('persons', 'people')} went home${g.opts.mode === 'relaxed' ? '.' : ', and you lost a star.'}`, true); }
  if (t === 'bailout') { play('closed'); toast(`Out of money for a minute. The bank stepped in${g.opts.mode === 'relaxed' ? '.' : ' and took a star.'}`, true); }
  if (t === 'star') toast('Six good months. You earned a star back.');
  if (t === 'eventSoon') toast(d.e.kind === 'festival' ? `Festival in ${city(d.e.city)} in 20 seconds. Expect crowds going there.` : `Storm over ${cname(d.e.c)} in 20 seconds. Flights will slow down.`);
  if (t === 'over') { play('closed'); setTimeout(showOver, 700); }
}
const pending = new Map(); function gain(p, f) { pending.set(p, (pending.get(p) || 0) + f); }
function flushGains(now) { if (g.ports.length < 26) for (const [p, f] of pending) if (f >= 1) marks.push({ x: view.pos[p * 2], y: view.pos[p * 2 + 1], text: '+' + money(f), t: now }); pending.clear(); marks = marks.filter(m => now - m.t < 1100); }
function showOver() {
  if (!g) return; speed = 0; save(); const d = g.date(); modal(`<h2>${g.over === 'money' ? 'The money ran out' : 'The crowds won'}</h2><p>Your airline ran for ${d.year > 1 ? plural(d.year - 1, 'year') + ' and ' : ''}${plural(d.month + 1, 'month')}.</p><div class="facts num"><div><span>People flown</span>${int(g.stat.delivered)}</div><div><span>Airports</span>${g.ports.length}</div><div><span>Countries</span>${g.owned.length}</div><div><span>Routes</span>${g.routeCount}</div></div>`, [['Try again', () => startAgain(), true], ['Main menu', () => { titleTab = 'main'; showTitle(); }]]);
}
function startAgain() { const k = g.opts.kind, s = g.opts.start; begin(newGame(Game, world, k, Array.isArray(s) ? s[0] : s, 1 + Math.floor(Math.random() * 1e9)), slot, true); }
let toastT, waitT, holdUntil = 0; function toast(text, bad, act) {
  // Errors and Undo stay readable for a moment; ordinary news waits its turn.
  clearTimeout(waitT); const now = performance.now(); if (text && !bad && !act && now < holdUntil) { waitT = setTimeout(() => g && toast(text), holdUntil - now); return; } holdUntil = text && (bad || act) ? now + 3200 : 0; clearTimeout(toastT); const t = $('toast'); t.hidden = !text; if (!text) return; t.className = bad ? 'bad' : ''; t.innerHTML = `<span>${esc(text)}</span>${act ? `<button data-do="${act[1]}">${act[0]}</button>` : ''}`; toastT = setTimeout(() => t.hidden = true, act ? 6000 : 4200); }
function modal(html, btns, wasRunning = true) { modalOpen = true; $('modal').hidden = false; $('modal').innerHTML = `<div role="dialog" aria-modal="true">${html}<div class="btns">${btns.map((b, i) => `<button data-m="${i}" class="${b[2] ? 'main' : ''}">${b[0]}</button>`).join('')}</div></div>`; $('modal')._b = btns; $('modal').querySelector('button')?.focus({ preventScroll: true }); }
function closeModal() { modalOpen = false; $('modal').hidden = true; }
const no = why => { play('no'); toast(why, true); };
const poor = cost => no(`That costs ${money(cost)}. You have ${money(g.cash)}.`);

// ---------- actions ----------
function build(a, b) {
  if (a === b) return; if (!g.open[b]) return no(`${city(b)} isn’t open yet.`); const old = g.routeBetween(a, b); if (old) { select('route', old.id); return; } const rule = g.ruleBlocks(a, b); if (rule) return no(rule + '.');
  const cost = g.routePrice(a, b); if (g.cash < cost) return poor(cost); const r = g.addRoute(a, b); play('build'); undo = { id: r.id, made: r.made, cost, until: performance.now() + 6000 }; if (panel?.kind === 'join') panel = null; toast(`${city(a)} to ${city(b)}, ${money(cost)}`, false, ['Undo', 'undo']); connect = null; refresh(true);
}
const say = (ok, cost) => { if (ok) play('buy'); else cost === Infinity ? no('Already at the top level.') : poor(cost); refresh(true); };
const packed = () => g.routes.filter(r => r && g.pressure(r) > 1.2 && g.nextFix(r)).sort((a, b) => g.pressure(b) - g.pressure(a));
const fullTerms = () => g.ports.filter(p => g.total[p] > g.room(p) * .75 && g.adj[p].length).sort((a, b) => g.total[b] / g.room(b) - g.total[a] / g.room(a));
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const ACT = {
  continue: async k => { const d = await readSave(k); try { begin(Game.load(world, d), k); } catch (e) { try { const b = await readSave(k + ':backup'); begin(Game.load(world, b), k); toast('That save was damaged, so the one before it was loaded.', true); } catch { no('That save could not be opened.'); } } },
  mode: v => showChoose(v), scenario: v => startMode(v), start: v => startMode(choosing, +v), home: () => { titleTab = 'main'; showTitle(); }, titletab: v => { titleTab = v; showTitle(); },
  import: () => $('file').click(), sound: () => { const on = pref('sound') === false; pref('sound', on); setSound(on); play('tap'); if (g) menu(); else showTitle(); },
  export: async () => { const d = g.save(); d.slot = slot; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })); a.download = `airline-network-${g.opts.kind}-${g.ports.length}-airports.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  speed: v => { speed = +v; play('tap'); }, menu: () => menu(), dock: v => { play('tap'); if (v === 'connect') { if (connect) connect = null; else { connect = { from: -1 }; panel = null; } } else { connect = null; panel = panel?.kind === v ? null : { kind: v }; } },
  close: () => { panel = null; }, port: v => { if (connect?.from >= 0 && +v !== connect.from) return build(connect.from, +v); select('port', +v); go(+v); }, route: v => { select('route', +v); goRoute(g.routes[+v]); }, country: v => { select('country', +v); const c = world.countries[+v]; const pts = g.byCountry[+v].map(p => [view.pos[p * 2], view.pos[p * 2 + 1]]); view.fit(pts.length ? pts : [[c.x / 65535, c.y / 65535]], 120, inset()); },
  from: v => { connect = { from: +v }; panel = phone() ? null : { kind: 'join', id: +v }; }, join: v => build(connect?.from ?? panel.id, +v), room: v => say(g.buyRoom(+v), g.roomCost(+v)), plane: v => { const r = g.routes[+v]; r.n >= MAX_PLANES ? no('Six planes is the most a route can take.') : say(g.buyPlane(r), g.planeCost(r)); }, sell: v => { g.sellPlane(g.routes[+v]); play('tap'); }, seats: v => { const r = g.routes[+v], c = g.seatCost(r); say(g.buySeats(r), c); }, fast: v => { const r = g.routes[+v], c = g.speedCost(r); say(g.buySpeed(r), c); },
  fix: v => { const r = g.routes[+v], f = g.nextFix(r); if (f) say(g.improve(r), f[1]); }, buy: v => { const c = g.countryPrice(+v); if (g.buyCountry(+v)) { play('country'); toast(`${cname(+v)} is yours. Two airports opened.`); } else poor(c); },
  closeroute: v => { const r = g.routes[+v]; modal(`<h2>Close this route?</h2><p>${esc(city(r.a))} to ${esc(city(r.b))}. You get ${money(g.refund(r))} back, and people waiting for it look for another way.</p>`, [['Close route', () => { closeModal(); g.removeRoute(r); panel = null; play('tap'); refresh(true); }, true], ['Keep it', closeModal]]); },
  undo: () => { const r = undo && g?.routes[undo.id]; if (r && r.made === undo.made && performance.now() < undo.until + 500) { const back = undo.cost - g.refund(r); g.removeRoute(r); g.cash += back; if (panel?.kind === 'route') panel = null; } undo = null; toast(''); refresh(true); },
  office: v => { const c = g.officeCost(v); if (g.buyOffice(v)) play('goal'); else poor(c); }, manager: v => { g.managerOn[v] = !g.managerOn[v]; play('tap'); }, reserve: v => { g.reserve = Math.max(0, +v); play('tap'); }, tab: v => { tab = v; },
  fixall: () => { const l = packed(); let n = 0; for (const r of l) if (g.improve(r)) n++; n ? play('buy') : 0; toast(n ? `Improved ${plural(n, 'route')}${n < l.length ? `. ${l.length - n} still need money` : ''}.` : 'Not enough money yet.', !n); }, roomall: () => { const l = fullTerms(); let n = 0; for (const p of l) if (g.buyRoom(p)) n++; n ? play('buy') : 0; toast(n ? `Expanded ${plural(n, 'terminal')}${n < l.length ? `. ${l.length - n} still need money` : ''}.` : 'Not enough money yet.', !n); },
  world: () => fitAll(),
};
function select(kind, id) { connect = null; panel = { kind, id }; if (kind === 'port' && phone()) { const y = view.toScreen(view.pos[id * 2], view.pos[id * 2 + 1])[1]; if (y > innerHeight * .44) view.flyTo(view.x, view.y + (y - innerHeight * .32) * 2.2 / view.z); } search = kind === 'countries' ? search : ''; refresh(true); }
const inset = () => phone() ? { t: 110, b: innerHeight * .5, l: 0, r: 0 } : { l: 0, r: 380, t: 60, b: 60 };
function go(p) { const i = inset(), z = Math.max(view.z, 3200); view.flyTo(view.pos[p * 2] + (i.r - i.l) / 2 / z, view.pos[p * 2 + 1] + (i.b - i.t) / 2 * 2.2 / z, z); }
function goRoute(r) { view.fit([r.a, r.b].map(p => [view.pos[p * 2], view.pos[p * 2 + 1]]), 70, inset()); }
function fitAll() { view.fit(g.ports.map(p => [view.pos[p * 2], view.pos[p * 2 + 1]]), 70, { t: 60, b: 60, l: 0, r: 0 }); }
function menu() { const was = speed; speed = 0; modal(`<h2>Paused</h2><p class="note">Saved automatically in this browser.</p>`, [['Keep playing', () => { closeModal(); speed = was || 1; }, true], ['How it works', () => help(was)], [pref('sound') === false ? 'Sound on' : 'Sound off', () => { ACT.sound(); }], ['Save to a file', ACT.export], ['Load a file', ACT.import], ['Main menu', () => { titleTab = 'main'; showTitle(); }]]); }
function help(was) { modal(`<h2>How it works</h2><p>Drag from one airport to another to open a route. People find their own way through your network and change planes when they must.</p><p>The ring round an airport shows how full its terminal is. When it turns red, a timer runs. If it runs out, the airport closes for a while and you lose a star.</p><p>Route colours: blue has room, amber is filling, red has more people waiting than its planes can carry.</p><p>Fares depend on how far people want to go, not on how you get them there. Detours cost you money. Bigger planes and terminals get expensive, so one giant hub is rarely the answer.</p><p class="note">Keys: Space pauses, 1 to 3 set the speed, C connects, N network, M countries, H head office, G goals, F shows everything, Esc closes.</p>`, [['Back', () => { closeModal(); speed = was || 1; }, true]]); }

// ---------- panels ----------
const cls = f => f > 1 ? 'packed' : f > .75 ? 'busy' : '', bar = (f, tone = cls(f)) => `<div class="meter"><i class="${tone}" style="transform:scaleX(${Math.min(1, f).toFixed(3)})"></i></div>`, pips = (n, of) => `<span class="pips" aria-label="level ${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const head = (t, s) => `<header><div><h2>${t}</h2><small>${s || ''}</small></div><button class="x quiet" data-do="close" aria-label="Close panel">${icon('x')}</button></header>`;
const price = c => c === Infinity ? 'Top level' : money(c), can = c => g.cash >= c ? '' : 'disabled';
const fixText = f => f[0] === 'plane' ? 'Add a plane' : f[0] === 'seats' ? 'More seats' : 'Faster planes';
const state = r => { const p = g.pressure(r); return p > 1.8 ? ['Too many people for its planes', 'bad'] : p > .95 ? ['Filling up', 'warnt'] : r.load < .35 ? ['Flying half empty', 'note'] : ['Keeping up', 'note']; };
const PANEL = {
  join({ id }) { // the nearest airports as buttons, so a route never needs a mouse
    const l = g.ports.filter(p => p !== id && !g.routeBetween(id, p) && !g.ruleBlocks(id, p)).map(p => [p, g.km(id, p)]).sort((a, b) => a[1] - b[1]).slice(0, 14);
    return head(`New route from ${esc(city(id))}`, 'Choose on the map, or from the nearest here') + `<div class="body"><div>${l.map(([p, km]) => { const c = g.routePrice(id, p); return `<div class="item row" data-key="${p}"><div><b>${esc(city(p))}</b><small>${int(km)} km, ${plural(g.adj[p].length, 'route')} there</small></div><button data-do="join" data-v="${p}" ${can(c)} aria-label="Join ${esc(city(p))} for ${money(c)}">Join ${money(c)}</button></div>`; }).join('') || '<p class="note">It already joins every airport it can.</p>'}</div></div>`;
  },
  port({ id }) {
    const c = g.city[id]; if (!g.open[id]) { if (g.upcoming?.city !== id) { panel = null; return ''; } return head(esc(c.name), `${c.iata}, ${esc(cname(c.c))}`) + `<div class="body"><p>Opens in ${Math.ceil(g.upcoming.at - g.time)} seconds. Plan a route for it now.</p></div>`; }
    const room = g.room(id), t = g.total[id], e = g.explain(id), left = Math.ceil((g.patience() - g.crowd[id])), top = e.list[0]; let why = '';
    if (!g.adj[id].length) why = `<p class="warnt">No routes yet, so nobody can leave. Join it to your network.</p>`; else if (t > room) why = `<p class="bad">${g.grace[id] > 0 ? 'Reopening after a closure.' : `Closes in about ${left} s.`} ${top && g.pressure(top.r) > 1.2 ? `Most people are waiting for the plane to ${esc(city(top.to))}, and it can’t carry them all.` : 'The terminal is too small for this many people changing planes.'}</p>`; else if (e.stuck) why = `<p class="warnt">${e.stuck} people have no way to where they’re going.</p>`;
    return head(esc(c.name), `${c.iata}, ${esc(cname(c.c))}`) + `<div class="body"><div><div class="row num"><span>${plural(t, 'person').replace('persons', 'people')} waiting</span><span class="note">room for ${int(room)}</span></div>${bar(t / room)}</div>${why}
      <div class="act"><b>Bigger terminal</b><small>Room for ${int(g.roomAt(g.level[id] + 1))}</small><button data-do="room" data-v="${id}" ${can(g.roomCost(id))}>${price(g.roomCost(id))}</button></div><button class="main wide" data-do="from" data-v="${id}">New route from here</button>
      ${e.list.length ? `<div><h3>Who’s waiting for what</h3>${e.list.slice(0, 40).map(x => { const f = g.nextFix(x.r), hot = g.pressure(x.r) > 1.2; return `<div class="item row"><div><button class="link" data-do="route" data-v="${x.r.id}">${esc(city(x.to))}</button><small class="${hot ? 'bad' : ''}">${x.n} waiting, ${SEATS[x.r.seat]} seats a plane</small></div>${hot && f ? `<button data-do="fix" data-v="${x.r.id}" ${can(f[1])}>${fixText(f)} ${money(f[1])}</button>` : ''}</div>`; }).join('')}</div>` : ''}</div>`;
  },
  route({ id }) {
    const r = g.routes[id]; if (!r) { panel = null; return ''; } const [st, sc] = state(r), full = fareFor(r.km) * (1 + .08 * g.office.fare) * SEATS[r.seat], cost = g.flightCost(r);
    return head(`${esc(city(r.a))} to ${esc(city(r.b))}`, `${int(r.km)} km, ${g.flightTime(r).toFixed(1)} s in the air`) + `<div class="body"><div><div class="row"><span class="${sc}">${st}</span><span class="note num">${Math.round(r.load * 100)}% full lately</span></div>${bar(r.load, g.pressure(r) > 1.8 ? 'packed' : g.pressure(r) > .95 ? 'busy' : '')}</div>
      <div class="facts num"><div><span>Waiting at ${esc(city(r.a))}</span>${int(r.q[0])}</div><div><span>Waiting at ${esc(city(r.b))}</span>${int(r.q[1])}</div><div><span>Cost of a flight</span>${money(cost)}</div><div><span>Fares on a full plane</span>about ${money(full)}</div></div>
      <div class="act"><b>Planes ${pips(r.n, MAX_PLANES)}</b><small>${plural(r.n, 'plane')} flying here</small><button data-do="plane" data-v="${id}" ${r.n >= MAX_PLANES ? 'disabled' : can(g.planeCost(r))}>${r.n >= MAX_PLANES ? 'Full' : 'Add ' + money(g.planeCost(r))}</button></div>
      <div class="act"><b>Seats ${pips(r.seat + 1, SEATS.length)}</b><small>${SEATS[r.seat]} a plane${r.seat + 1 < SEATS.length ? `, next ${SEATS[r.seat + 1]}` : ''}</small><button data-do="seats" data-v="${id}" ${can(g.seatCost(r))}>${price(g.seatCost(r))}</button></div>
      <div class="act"><b>Speed ${pips(r.spd + 1, SPEEDS)}</b><small>Quicker trips, so more of them</small><button data-do="fast" data-v="${id}" ${can(g.speedCost(r))}>${price(g.speedCost(r))}</button></div>
      <div class="row"><button class="quiet" data-do="sell" data-v="${id}" ${r.n < 2 ? 'disabled' : ''}>Sell a plane</button><button class="quiet" data-do="closeroute" data-v="${id}">Close route</button></div></div>`;
  },
  network() {
    const P = packed(), T = fullTerms(), cP = sum(P, r => g.nextFix(r)[1]), cT = sum(T, p => g.roomCost(p)); let list;
    if (tab === 'trouble') list = `${P.length ? `<div class="act"><b>${plural(P.length, 'packed route')}</b><small>One upgrade each, worst first</small><button data-do="fixall">Upgrade ${money(cP)}</button></div>` : ''}${T.length ? `<div class="act"><b>${plural(T.length, 'crowded terminal')}</b><small>One size bigger each, worst first</small><button data-do="roomall">Expand ${money(cT)}</button></div>` : ''}${P.length + T.length ? '' : '<p class="note">Nobody is stuck. A good time to grow.</p>'}<div>${T.slice(0, 12).map(p => `<div class="item row"><div><button class="link" data-do="port" data-v="${p}">${esc(city(p))}</button><small class="${g.total[p] > g.room(p) ? 'bad' : ''}">${int(g.total[p])} waiting, room for ${int(g.room(p))}</small></div><button data-do="room" data-v="${p}" ${can(g.roomCost(p))}>Expand ${money(g.roomCost(p))}</button></div>`).join('')}${P.slice(0, 20).map(rowR).join('')}</div>`;
    else if (tab === 'routes') list = `<div>${g.routes.filter(Boolean).sort((a, b) => a.load - b.load).slice(0, 60).map(r => `<div class="item row"><div><button class="link" data-do="route" data-v="${r.id}">${esc(city(r.a))} to ${esc(city(r.b))}</button><small>${Math.round(r.load * 100)}% full, ${plural(r.n, 'plane')}, ${int(r.km)} km</small></div></div>`).join('') || '<p class="note">No routes yet.</p>'}</div>`;
    else list = `<div>${g.ports.slice().sort((a, b) => g.total[b] / g.room(b) - g.total[a] / g.room(a)).slice(0, 80).map(p => `<div class="item"><div class="row"><button class="link" data-do="port" data-v="${p}">${esc(city(p))}</button><small class="num">${int(g.total[p])} of ${int(g.room(p))}</small></div>${bar(g.total[p] / g.room(p))}</div>`).join('')}</div>`;
    return head('Network', `${plural(g.ports.length, 'airport')}, ${plural(g.routeCount, 'route')}, ${plural(g.pl.length, 'plane')}`) + `<div class="body"><div class="tabs">${[['trouble', 'Trouble'], ['routes', 'Quiet routes'], ['airports', 'Airports']].map(([k, n]) => `<button data-do="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${list}</div>`;
  },
  countries() {
    const q = search.trim().toLowerCase(), l = world.countries.map((c, i) => i).filter(i => !g.has[i] && world.countries[i].n && (!q || cname(i).toLowerCase().includes(q))).map(i => [i, g.countryPrice(i), near(i)]).sort((a, b) => q ? 0 : worth(a) - worth(b));
    return head('Countries', `You have ${g.owned.length}. Buy any country, near or far.`) + `<div class="body">${g.opts.fixed ? '<p class="note">No countries are for sale in this scenario.</p>' : `<input type="search" id="csearch" placeholder="Find a country" autocomplete="off"><div>${l.slice(0, 30).map(([i, p, d]) => `<div class="item row" data-key="${i}"><div><button class="link" data-do="country" data-v="${i}">${esc(cname(i))}</button><small>${plural(world.countries[i].n, 'airport')}, ${int(d)} km away</small></div><button data-do="buy" data-v="${i}" ${can(p)}>${money(p)}</button></div>`).join('') || '<p class="note">Nothing matches.</p>'}</div>`}</div>`;
  },
  country({ id }) {
    const c = world.countries[id], n = g.byCountry[id], open = n.filter(p => g.open[p]).length; return head(esc(c.name), esc(c.region)) + `<div class="body">${g.has[id] ? `<div><div class="row"><span>${open} of ${plural(c.n, 'airport')} open</span></div>${bar(open / c.n, '')}</div><p class="note">${open === c.n ? 'Every airport here is open. Buy another country to keep growing.' : 'The rest open one at a time.'}</p>` : !c.n ? '<p class="note">No airport here in this game.</p>' : g.opts.fixed ? '<p class="note">Not for sale in this scenario.</p>' : `<p>Up to ${plural(c.n, 'airport')}. ${esc(g.city[n[0]].name)}${n[1] != null ? ' and ' + esc(g.city[n[1]].name) + ' open' : ' opens'} straight away.</p><p class="note">${int(near(id))} km from your nearest airport. A route that long costs about ${money((8 + .072 * near(id)) * (1 - .1 * g.office.fuel))} a flight.</p><button class="main wide" data-do="buy" data-v="${id}" ${can(g.countryPrice(id))}>Buy for ${money(g.countryPrice(id))}</button>`}</div>`;
  },
  office() {
    const row = o => { const l = g.office[o.id], c = g.officeCost(o.id); return `<div class="item act"><b>${o.name} ${o.max > 1 ? pips(l, o.max) : ''}</b><small>${o.text}</small>${o.manager && l ? `<button class="switch ${g.managerOn[o.id] ? 'on' : ''}" data-do="manager" data-v="${o.id}" aria-pressed="${g.managerOn[o.id]}">${g.managerOn[o.id] ? 'On' : 'Off'}</button>` : `<button data-do="office" data-v="${o.id}" ${can(c)}>${c === Infinity ? 'Done' : money(c)}</button>`}</div>`; };
    const mine = OFFICE.filter(o => o.manager), any = mine.some(o => g.office[o.id]); return head('Head Office', 'Improvements for the whole airline') + `<div class="body"><div><h3>Managers do routine work for you</h3>${mine.map(row).join('')}${any ? `<div class="item"><small>Cash managers must leave alone</small><div class="tabs">${[0, 1000, 10000, 100000, 1000000].map(v => `<button data-do="reserve" data-v="${v}" class="${g.reserve === v ? 'on' : ''}">${v ? '$' + (v >= 1e6 ? '1M' : v / 1000 + 'K') : 'None'}</button>`).join('')}</div></div>` : ''}</div><div><h3>Improvements</h3>${OFFICE.filter(o => !o.manager).map(row).join('')}</div></div>`;
  },
  goals() {
    const sc = SCENARIOS.find(s => s.id === g.opts.kind); if (sc) return head(sc.name, g.extra.won ? `Finished in ${g.extra.won.toFixed(1)} minutes` : `${(g.time / 60).toFixed(1)} minutes so far`) + `<div class="body"><p>${sc.text}</p>${sc.goals.map(([t, n, f]) => `<div><div class="row num"><span>${t}</span><span>${int(Math.min(n, f(g)))} of ${int(n)}</span></div>${bar(f(g) / n, '')}</div>`).join('')}<p class="note">Gold in ${sc.gold} minutes, silver in ${sc.silver}.</p></div>`;
    const i = g.extra.goal, G = GOALS[i]; return head('Goals', `${i} of ${GOALS.length} done`) + `<div class="body">${G ? `<div><b>${G.text}</b><div class="row num"><span class="note">${int(Math.max(0, Math.min(G.need, G.now(g))))} of ${int(G.need)}</span><span>${G.reward ? 'Pays ' + money(G.reward) : ''}</span></div><div class="meter"><i style="transform:scaleX(${Math.max(0, Math.min(1, G.now(g) / G.need))})"></i></div></div>` : '<p>Every goal is done. The whole world flies with you.</p>'}<div>${GOALS.map((x, k) => k > i && k < i + 5 ? `<div class="item"><span>${x.text}</span>${x.reward ? `<small>Pays ${money(x.reward)}</small>` : ''}</div>` : '').join('')}</div>${i ? `<div><h3>Done</h3>${GOALS.slice(0, i).reverse().map(x => `<div class="item done">${x.text}</div>`).join('')}</div>` : ''}</div>`;
  },
};
const worth = ([i, p, d]) => p / world.countries[i].n + d * .35;
const rowR = r => { const f = g.nextFix(r); return `<div class="item row"><div><button class="link" data-do="route" data-v="${r.id}">${esc(city(r.a))} to ${esc(city(r.b))}</button><small class="${g.pressure(r) > 1.8 ? 'bad' : ''}">${int(Math.max(...r.q))} waiting at ${esc(city(r.q[0] > r.q[1] ? r.a : r.b))}</small></div><button data-do="fix" data-v="${r.id}" ${can(f[1])}>${fixText(f)} ${money(f[1])}</button></div>`; };
const nearCache = new Map(); function near(c) { const k = c + ':' + g.owned.length + ':' + g.opts.seed; let v = nearCache.get(k); if (v == null) { v = Infinity; for (const a of g.byCountry[c].slice(0, 3)) for (const o of g.owned) for (const b of g.byCountry[o]) v = Math.min(v, g.km(a, b)); nearCache.set(k, v); } return v; }

function refresh(force) {
  if (!g) return; const d = g.date(), net = g.perMin.incomeRate - g.perMin.costRate, wait = g.waiting(); const P = packed(), T = fullTerms(); problems = P.length + T.length;
  put($('stats'), `<div class="${g.cash < 0 ? 'neg' : ''}"><b class="num">${money(g.cash)}</b><span>${g.cash < 0 ? `bank steps in: ${Math.ceil(60 - g.redTime)} s` : 'cash'}</span></div><div class="${net < 0 ? 'neg' : ''}"><b class="num">${net >= 0 ? '+' : ''}${money(net)}</b><span>a minute</span></div><div><b class="num">${short(g.stat.delivered)}</b><span>people flown</span></div><div class="opt"><b class="num">${short(wait)}</b><span>waiting</span></div><div class="opt"><b>${D[d.month]}, year ${d.year}</b><span>${plural(g.ports.length, 'airport')}</span></div>${g.opts.mode === 'relaxed' ? '' : `<div class="stars" role="img" aria-label="${g.stars} of ${STARS} stars">${Array.from({ length: STARS }, (_, i) => star(i < g.stars)).join('')}</div>`}`);
  put($('speed'), [[0, icon('pause'), 'Pause'], [1, '1×', 'Normal speed'], [2, '2×', 'Double speed'], [4, '4×', 'Four times speed']].map(([v, t, l]) => `<button data-do="speed" data-v="${v}" class="${speed === v ? 'on' : ''}" aria-label="${l}" title="${l}">${t}</button>`).join('') + `<button data-do="menu" aria-label="Menu" title="Menu">${icon('menu')}</button>`);
  put($('dock'), [['connect', 'link', 'Connect'], ['network', 'list', 'Network'], ['countries', 'globe', 'Countries'], ['office', 'office', 'Head Office'], ['goals', 'flag', 'Goals']].map(([k, i, t]) => `<button data-do="dock" data-v="${k}" class="${(k === 'connect' ? connect : panel?.kind === k) ? 'on' : ''}">${icon(i)}<span>${t}</span>${k === 'network' && problems ? `<i>${problems > 99 ? '99+' : problems}</i>` : ''}</button>`).join(''));
  const A = []; for (const p of g.ports) if (g.crowd[p] > 0 && g.total[p] > g.room(p)) A.push([g.patience() - g.crowd[p], 'bad', 'port', p, `${city(p)} is overcrowded`, `Closes in about ${Math.ceil(g.patience() - g.crowd[p])} s`]); for (const p of g.ports) if (!g.adj[p].length) A.push([100, 'warn', 'port', p, `${city(p)} has no routes`, 'Drag to another airport']); A.sort((a, b) => a[0] - b[0]);
  const e = g.event; if (e) A.push([200, '', e.kind === 'festival' ? 'port' : 'country', e.kind === 'festival' ? e.city : e.c, e.kind === 'festival' ? `Festival in ${city(e.city)}` : `Storm over ${cname(e.c)}`, e.on ? `${Math.ceil(e.to - g.time)} s left` : `Starts in ${Math.ceil(e.from - g.time)} s`]); if (!g.upcoming && !g.opts.fixed && A.length < 3 && g.time > 5) A.push([300, '', 'countries', '', 'Every airport is open', 'Buy a country to keep growing']);
  const more = A.length - 4; put($('alerts'), A.slice(0, more > 0 ? 3 : 4).map(a => `<button class="${a[1]}" data-do="${a[2] === 'countries' ? 'dock' : a[2]}" data-v="${a[2] === 'countries' ? 'countries' : a[3]}"><i class="dot"></i><span><b>${esc(a[4])}</b><small>${esc(a[5])}</small></span></button>`).join('') + (more > 0 ? `<button data-do="dock" data-v="network"><i class="dot"></i><span>${more + 1} more</span></button>` : ''));
  if (panel?.kind === 'join' && !(connect?.from >= 0)) panel = null;
  if (panel) { const key = panel.kind + ':' + (panel.id ?? ''), h = PANEL[panel.kind](panel); if (panel) { const el = $('panel'); if (el._k !== key) { el._k = key; el._h = null; el.innerHTML = ''; } el.hidden = false; put(el, h); const s = $('csearch'); if (s && !s._on) { s._on = true; s.value = search; s.oninput = () => { search = s.value; refresh(true); }; } } } if (!panel) $('panel').hidden = true;
  hint();
}
function hint() {
  let t = ''; if (connect) t = connect.from < 0 ? 'Choose the first airport.' : `From ${city(connect.from)}. Now choose where to.`;
  else if (g.extra.goal === 0 && !g.routeCount && g.ports.length > 1) t = `Drag from ${city(g.ports[0])} to ${city(g.ports[1])} to open your first route.`;
  else if (!pref('told') && g.opts.kind !== 'scenario' && g.routeCount === 1 && g.time < 40 && g.upcoming) t = `Dashed circles are airports about to open. ${city(g.upcoming.city)} is next.`; else if (!pref('told') && g.routeCount > 2) pref('told', 1);
  const h = $('hint'); h.hidden = !t || (!!panel && phone()); if (t) h.textContent = t;
}
document.addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (m) { play('tap'); $('modal')._b[+m.dataset.m][1](); return; } const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; ACT[b.dataset.do]?.(b.dataset.v); if (e.detail) b.blur(); refresh(true); });
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const d = JSON.parse(await f.text()), game = Game.load(world, d); begin(game, ['career', 'relaxed', 'rush', 'scenario'].includes(d.slot) ? d.slot : 'career'); toast('Save loaded.'); } catch (err) { no(err instanceof SyntaxError ? 'That file isn’t a save.' : err.message); } };

// ---------- map input ----------
const el = $('map'), ptr = new Map(); let down = null, pinch = null;
const portAt = (x, y, reach) => { let b = -1, bd = reach; const all = g.upcoming ? [...g.ports, g.upcoming.city] : g.ports; for (const p of all) { const [a, c] = view.toScreen(view.pos[p * 2], view.pos[p * 2 + 1]), d = Math.hypot(a - x, c - y); if (d < bd) { bd = d; b = p; } } return b; };
function routeAt(x, y) { let b = null, bd = touch.matches ? 16 : 9; for (const r of g.routes) if (r) { const c = view.curves[r.id]; if (!c?.p) continue; let px, py; for (let i = 0; i <= c.n; i++) { const [a, d] = view.toScreen(c.p[i * 2], c.p[i * 2 + 1]); if (i && Math.abs(a - px) < view.z / 2) { const dx = a - px, dy = d - py, t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1))), q = Math.hypot(px + dx * t - x, py + dy * t - y); if (q < bd) { bd = q; b = r; } } px = a; py = d; } } return b; }
function aim(x, y, from) { const to = portAt(x, y, touch.matches ? 34 : 26); drag = { from, x, y, to: to === from ? -1 : to, ok: true, text: `From ${city(from)}` }; if (drag.to >= 0) { const o = g.routeBetween(from, to), rule = g.open[to] && g.ruleBlocks(from, to), c = g.routePrice(from, to); drag.ok = !!g.open[to] && !o && !rule && g.cash >= c; drag.text = !g.open[to] ? `${city(to)} isn’t open yet` : o ? 'Already joined' : rule || `${city(to)}, ${int(g.km(from, to))} km, ${money(c)}`; } }
el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, [e.clientX, e.clientY]); document.activeElement?.blur?.(); if (ptr.size === 2) { drag = down = null; const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; } if (ptr.size > 1) return; const p = g && e.button !== 2 ? portAt(e.clientX, e.clientY, touch.matches ? 30 : 20) : -1; down = { x: e.clientX, y: e.clientY, p: p >= 0 && g.open[p] ? p : -1, moved: false }; });
el.addEventListener('pointermove', e => {
  const q = ptr.get(e.pointerId); if (!q) { if (e.pointerType === 'mouse') { if (connect?.from >= 0) aim(e.clientX, e.clientY, connect.from); if (choosing || (g && !connect)) { const c = !g || view.z > 900 ? view.countryAt(e.clientX, e.clientY) : -1; hover = choosing ? (c >= 0 && world.countries[c].n > 1 ? c : -1) : (c >= 0 && !g.has[c] && world.countries[c].n ? c : -1); } el.style.cursor = (g ? portAt(e.clientX, e.clientY, 20) >= 0 || connect : hover >= 0) ? 'pointer' : 'default'; } return; }
  const ox = q[0], oy = q[1]; q[0] = e.clientX; q[1] = e.clientY; if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; view.pan(x - pinch.x, y - pinch.y); view.zoomAt(x, y, d / (pinch.d || d)); pinch = { d, x, y }; return; }
  if (!down) return; if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (touch.matches ? 9 : 5)) return; down.moved = true; if (down.p >= 0) aim(e.clientX, e.clientY, down.p); else view.pan(e.clientX - ox, e.clientY - oy);
});
const up = e => {
  const had = ptr.delete(e.pointerId); if (pinch) { if (ptr.size < 2) { pinch = null; down = null; } return; } if (!had || !down) return; const d = down; down = null; if (e.type === 'pointercancel') { drag = null; return; }
  if (d.moved) { if (drag) { const t = drag.to; drag = null; if (t >= 0) build(d.p, t); } return; }
  const x = e.clientX, y = e.clientY; if (choosing) { const c = view.countryAt(x, y); if (c >= 0) { if (world.countries[c].n > 1) startMode(choosing, c); else toast(`${cname(c)} has too few airports to start in.`); } return; } if (!g) return;
  const p = portAt(x, y, touch.matches ? 30 : 20); if (connect) { drag = null; if (p < 0) { connect = null; refresh(true); return; } if (connect.from < 0) { if (g.open[p]) { connect.from = p; play('tap'); } } else if (p !== connect.from) build(connect.from, p); refresh(true); return; }
  if (p >= 0) { play('tap'); select('port', p); return; } const r = routeAt(x, y); if (r) { play('tap'); select('route', r.id); return; } const c = view.countryAt(x, y); if (c >= 0 && panel?.id !== c) { select('country', c); } else { panel = null; refresh(true); }
};
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
el.addEventListener('wheel', e => { e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? .008 : .0022))); }, { passive: false });
addEventListener('resize', () => view?.resize());
let before = 1; addEventListener('keydown', e => {
  if (!g || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.key === 'Escape') { if (modalOpen) { if (!g.over) { closeModal(); if (!speed) speed = before; } } else if (connect || drag) { connect = drag = null; } else if (panel) panel = null; else menu(); refresh(true); return; } if (modalOpen || e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase(), m = { c: 'connect', n: 'network', m: 'countries', h: 'office', g: 'goals' }[k]; if (e.key === ' ') { e.preventDefault(); if (speed) { before = speed; speed = 0; } else speed = before || 1; } else if (k === '1' || k === '2' || k === '3') speed = [1, 2, 4][k - 1]; else if (m) ACT.dock(m); else if (k === 'f') fitAll(); else if (k === '+' || k === '=') view.zoomAt(innerWidth / 2, innerHeight / 2, 1.3); else if (k === '-') view.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.3); else if (e.key.startsWith('Arrow')) view.pan(k === 'arrowleft' ? 120 : k === 'arrowright' ? -120 : 0, k === 'arrowup' ? 120 : k === 'arrowdown' ? -120 : 0); else return; refresh(true);
});

// ---------- saving and the loop ----------
let saving = false; async function save(backup) { if (!g || saving) return; saving = true; try { const d = g.save(); d.when = Date.now(); await writeSave(slot, d, backup); } catch { toast('This browser isn’t letting the game save. Use Menu, then Save to a file.', true); } saving = false; }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else last = 0; }); addEventListener('pagehide', () => save());
let goalAt = 0, gainAt = 0, savesDone = 0; export const perf = { frames: [], sim: 0, draw: 0, ui: 0 }; window.airlinePerf = perf;
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) return; if (now - last < 12.5 && last) return; const dt = Math.min(.1, (now - (last || now)) / 1000); if (last) { perf.frames.push(now - last); if (perf.frames.length > 1200) perf.frames.shift(); } last = now; let t0 = performance.now();
  if (g && speed && !modalOpen && !g.over) { held += dt * speed; let n = 0; while (held >= TICK && n++ < 8 && performance.now() - t0 < 7) { /* a slow computer runs the clock slower rather than stuttering */ g.step(); held -= TICK; if (g.over) break; } if (held > TICK) held = TICK; }
  let t1 = performance.now(); perf.sim = perf.sim * .95 + (t1 - t0) * .05;
  view.glide(dt); view.draw(now, g && !g.over ? Math.min(TICK, held) : 0, { hover: panel?.kind === 'country' ? panel.id : hover, port: panel?.kind === 'port' ? panel.id : connect?.from >= 0 ? connect.from : null, route: panel?.kind === 'route' ? g?.routes[panel.id] : null, drag, countryOrder, marks, still: calmMotion.matches });
  let t2 = performance.now(); perf.draw = perf.draw * .95 + (t2 - t1) * .05; if (!g) return;
  if (now - slowUI > 250) { slowUI = now; refresh(); perf.ui = perf.ui * .9 + (performance.now() - t2) * .1; if ([...g.ports].some(p => g.crowd[p] > g.patience() * .5) && speed && !modalOpen) play('warn'); }
  if (now - gainAt > 900) { gainAt = now; flushGains(now); }
  if (now - goalAt > 1000 && !modalOpen) { goalAt = now; const r = checkGoals(g); if (r?.goal) { play('goal'); toast(`Goal done: ${r.goal.text}.${r.goal.reward ? ` You earned ${money(r.goal.reward)}.` : ''}`); } if (r?.won) { play('goal'); const best = pref('best') || {}, m = g.extra.won, was = best[r.won.id]; if (!was || m < was) { best[r.won.id] = m; pref('best', best); } modal(`<h2>${r.won.name}: ${r.medal}</h2><p>Done in ${m.toFixed(1)} minutes.${was ? ` Your best was ${was.toFixed(1)}.` : ''}</p>`, [['Keep playing', closeModal, true], ['Scenarios', () => { titleTab = 'sc'; showTitle(); }]]); } }
  if (now > saveAt && !g.over) { saveAt = now + (g.ports.length > 150 ? 60000 : 20000); save(++savesDone % 3 === 0); }
}

// Lasting upgrades, contracts and hub closures.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Game, SHUT_SIZE } from '../src/sim.js'; import { newGame, findCountry, SCENARIOS } from '../src/goals.js'; import { SKILLS, bank, fresh, free, learn, medalPoints, runPoints } from '../src/skills.js';
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8')), all = Object.fromEntries(SKILLS.map(s => [s.id, s.max]));
const start = (mode = 'career', perks, seed = 5) => newGame(Game, world, mode, findCountry(world, 'United States'), seed, perks);
const grow = n => { const g = start('career'); g.cash = 1e9; for (const c of ['Canada', 'Mexico']) g.take(findCountry(world, c)); while (g.ports.length < n) { const c = g.owned.find(c => g.unopened[c].length); g.openPort(g.unopened[c].shift()); } for (const u of g.ports.slice(1)) g.addRoute(g.ports[0], u); for (const r of g.routes) for (let i = 0; i < 4; i++) g.buySeats(r); g.upcoming = null; return g; };
const run = (g, s) => { for (let i = 0; i < s * 10 && !g.over; i++) g.step(); }, people = g => g.waiting() + g.aboard() + g.stat.delivered + g.stat.left;

test('lasting upgrades change Career and Rush, never scenarios or Relaxed', () => {
  const a = start(), b = start('career', all); assert.equal(b.cash, a.cash + 1800); assert.equal(b.stars, 6); assert.equal(b.ports.length, 3); assert.ok(b.room(b.ports[0]) > a.room(a.ports[0])); assert.ok(b.routePrice(a.ports[0], a.ports[1]) < a.routePrice(a.ports[0], a.ports[1])); assert.ok(b.officeCost('mTerm') < a.officeCost('mTerm')); assert.ok(b.countryPrice(0) < a.countryPrice(0)); assert.ok(b.gateTime() < a.gateTime());
  for (const m of ['relaxed', SCENARIOS[1].id]) { const g = newGame(Game, world, m, findCountry(world, 'United States'), 5, all); assert.equal(g.maxStars, 5); assert.equal(g.perk.cash, 0); }
  const c = Game.load(world, JSON.parse(JSON.stringify(b.save()))); assert.equal(c.maxStars, 6); assert.equal(c.room(c.ports[0]), b.room(b.ports[0]));
});
test('each game pays its know-how once, however often it is reloaded', () => {
  const p = fresh(null), g = start(); g.extra.goal = 4; assert.equal(bank(p, g), 4); assert.equal(bank(p, g), 0); g.extra.goal = 2; assert.equal(bank(p, g), 0); g.extra.goal = 5; g.extra.know = 3; assert.equal(bank(p, g), 4);
  const h = start('rush', null, 6); h.extra.goal = 2; assert.equal(bank(p, h), 2); assert.equal(bank(p, g), 0); assert.equal(p.runs, 10);
  const r = start('relaxed'); r.extra.goal = 9; assert.equal(runPoints(r), 0); assert.equal(medalPoints({ hub: 1, two: 999 }), 4);
  assert.ok(learn(p, {}, 'cash')); assert.equal(free(p, {}), 8); assert.ok(learn(p, {}, 'cash')); assert.equal(free(p, {}), 4); assert.ok(!learn(p, {}, 'cash')); assert.equal(p.has.cash, 2);
});
test('contracts pay when kept, and a failed one sends its crowd home', () => {
  for (const size of [1, 2]) { const g = grow(30); g.opts.shuts = false; run(g, 20); g.offer(); assert.ok(g.deal && !g.deal.on); assert.ok(!g.accept(3)); g.deal.kind = 'lift'; g.deal.c = g.owned[0]; g.deal.city = undefined; const pay = g.deal.pay; assert.ok(g.accept(size)); let end; g.onEvent = (t, d) => { if (t === 'dealEnd') end = d; }; const stop = g.deal.until - g.time; for (const p of g.ports) g.level[p] = 14; run(g, stop + 1); assert.ok(end.won); assert.equal(end.d.pay * end.d.size2, pay * (size === 2 ? 3 : 1)); assert.equal(g.extra.know, size === 2 ? 3 : 1); assert.equal(people(g), g.stat.made); }
  const g = grow(30); run(g, 20); g.offer(); g.accept(2); run(g, 30); const cash = g.cash, before = g.waiting(); let won; g.onEvent = (t, d) => { if (t === 'dealEnd') won = d.won; }; g.close(g.ports[1]); g.step(); assert.equal(won, false); assert.equal(g.deal, null); assert.ok(g.waiting() < before); assert.ok(g.cash < cash + 1e5); assert.equal(people(g), g.stat.made); assert.equal(g.extra.know || 0, 0);
  const n = grow(30); run(n, 5); n.offer(); const w = n.cash; n.refuse(); assert.equal(n.deal, null); assert.equal(n.cash, w); assert.ok(n.dealAt > n.time);
});
test('a hub closure is announced, grounds its planes, sends people round it, and ends', () => {
  const g = grow(SHUT_SIZE + 5), hub = g.ports[0]; g.opts.deals = false; const seen = []; g.onEvent = t => { if (t.startsWith('shut')) seen.push(t); }; while (!g.shut) g.step(); assert.equal(g.shut.city, hub); assert.ok(g.shut.from - g.time > 29);
  // a way round the hub: two spokes joined to each other
  const [a, b, c] = g.ports.slice(1); g.addRoute(a, b); g.addRoute(b, c); while (!g.shut.on) g.step(); g.flushRouting(); assert.deepEqual(g.path(a, c), [a, b, c]); assert.ok(!g.buyRoom(hub)); assert.ok(g.room(hub) < g.roomAt(g.level[hub]));
  run(g, 20); const f = g.pl.filter(p => { const r = g.routes[p.r]; return (r.a === hub || r.b === hub) && !p.st; }); assert.equal(f.length, 0); assert.equal(people(g), g.stat.made);
  const s = Game.load(world, JSON.parse(JSON.stringify(g.save()))); assert.equal(s.shut.city, hub); g.over = null; g.stars = 5; while (g.shut) { g.stars = 5; g.over = null; g.step(); } assert.deepEqual(seen, ['shutSoon', 'shutOn', 'shutEnd']); assert.equal(g.room(hub), g.roomAt(g.level[hub])); assert.ok(g.buyRoom(hub));
});
test('small airlines never see a hub closure, and scenarios have neither closures nor contracts', () => {
  const g = grow(SHUT_SIZE - 5); for (const p of g.ports) g.level[p] = 14; g.opts.deals = false; run(g, 60); assert.equal(g.shut, null);
  const s = newGame(Game, world, 'africa', null, 3); assert.ok(!s.opts.deals && !s.opts.shuts);
});
test('a game saved in the middle of a contract carries on the same', () => {
  const g = grow(30); g.opts.shuts = false; for (const p of g.ports) g.level[p] = 14; run(g, 20); g.offer(); g.accept(1); run(g, 30); const h = Game.load(world, JSON.parse(JSON.stringify(g.save()))); assert.deepEqual(h.deal, JSON.parse(JSON.stringify(g.deal))); const end = []; for (const x of [g, h]) { x.onEvent = (t, d) => { if (t === 'dealEnd') end.push(d.won); }; run(x, 120); assert.equal(people(x), x.stat.made); } assert.equal(end.length, 2); assert.equal(end[0], end[1]);
});

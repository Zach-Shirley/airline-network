// Pacing, waiting planes, destinations, starts everyone can afford, and the money list.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Game, GAP, HOLD, fareFor } from '../src/sim.js'; import { newGame, findCountry, checkGoals, MODES } from '../src/goals.js'; import { makeBot } from '../tools/bots.mjs';
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8')), C = n => findCountry(world, n), run = (g, s) => { for (let i = 0; i < s * 10; i++) g.step(); };
const pair = (o = {}) => { const g = new Game(world, { start: C('Japan'), cash: 1e6, openEvery: 1e9, noEvents: true, ...o }); g.rate = () => 0; g.acc.fill(0); return [g, g.addRoute(g.ports[0], g.ports[1])]; };

test('every country with two airports can pay for its first route in every mode', () => {
  for (const mode of Object.keys(MODES)) world.countries.forEach((c, i) => { if (c.n < 2) return; const g = newGame(Game, world, mode, i, 1); assert.ok(g.routePrice(g.ports[0], g.ports[1]) <= g.cash * .75, `${c.name} ${mode}`); });
});
test('after an airport opens there is a pause before the next is announced; scenarios keep their pace', () => {
  const g = newGame(Game, world, 'relaxed', C('Germany'), 3); while (g.ports.length < 3) g.step(); assert.equal(g.upcoming, null); const t = g.time; while (!g.upcoming) g.step(); assert.ok(Math.abs(g.time - t - GAP) < .3); assert.ok(g.upcoming.at - g.time > 20);
  const l = newGame(Game, world, 'relaxed', C('Germany'), 3); while (l.ports.length < 3) l.step(); const k = Game.load(world, JSON.parse(JSON.stringify(l.save()))); run(k, GAP + 1); assert.ok(k.upcoming, 'a save made during the pause carries on');
  const s = newGame(Game, world, 'islands', null, 3); while (s.ports.length < 3) s.step(); assert.ok(s.upcoming);
});
test('an empty plane stays put, a nearly empty one waits, a full one leaves at once', () => {
  const [g, r] = pair(), p = g.pl[0]; run(g, 60); assert.equal(g.stat.flights, 0); assert.equal(p.held, 0);
  const [a, b] = [r.a, r.b]; g.add(a, b, 1, 10); let t = g.time; while (!g.stat.flights) g.step(); assert.ok(g.time - t >= HOLD - 1 && g.time - t < HOLD + 2, 'waited ' + (g.time - t));
  const [h, q] = pair(); h.add(q.a, q.b, 30, 300); t = h.time; while (!h.stat.flights) h.step(); assert.ok(h.time - t < 1);
});
test('an empty plane still fetches people stranded at the other end', () => {
  const [g, r] = pair(); run(g, 5); g.add(r.b, r.a, 1, 10); run(g, HOLD * 2 + 20); assert.equal(g.stat.delivered, 1);
  const [h, q] = pair(); run(h, 5); h.buyPlane(q); assert.deepEqual(q.at, [1, 1]); h.add(q.b, q.a, 2, 10); while (!h.stat.flights) h.step(); assert.deepEqual(q.at, [2, 0], 'the plane already there takes them');
});
test('planes at each end are counted right through selling, saving and loading', () => {
  const g = newGame(Game, world, 'relaxed', C('Japan'), 4), bot = makeBot('person', 4); for (let i = 0; i < 6000; i++) { g.step(); if (i % 5 === 0) bot(g); if (i % 900 === 0) { const r = g.routes.find(r => r && r.n > 1); if (r) g.sellPlane(r); } }
  for (const x of [g, Game.load(world, JSON.parse(JSON.stringify(g.save())))]) for (const r of x.routes) if (r) { const at = [0, 0]; for (const p of x.pl) if (p.r === r.id) at[p.st ? p.dir : p.dir ^ 1]++; assert.deepEqual(r.at, at); }
});
test('the destination list adds up, and shortcuts are real detours without a route', () => {
  const g = newGame(Game, world, 'relaxed', C('Germany'), 2); g.cash = 1e6; while (g.ports.length < 9) g.step(); for (const u of g.ports.slice(1)) g.addRoute(g.ports[0], u); run(g, 90);
  for (const u of g.ports) { const w = g.wanted(u); assert.equal(w.reduce((s, x) => s + x.n, 0), g.total[u]); }
  const m = g.missing(); assert.ok(m.length > 3); for (const x of m) { assert.ok(!g.routeBetween(x.a, x.b) && x.trip.km > x.km && x.trip.path.length === 3); } const x = m[0], r = g.addRoute(x.a, x.b); g.flushRouting(); assert.ok(r && g.wanted(x.a).every(w => w.d !== x.b || w.direct)); assert.ok(!g.missing().some(y => y.a === x.a && y.b === x.b));
});
test('the money list explains every dollar', () => {
  const g = newGame(Game, world, 'relaxed', C('United Kingdom'), 6), bot = makeBot('person', 6), cash = g.cash; for (let i = 0; i < 9000; i++) { g.step(); if (i % 5 === 0) bot(g); if (i % 10 === 0) checkGoals(g); }
  const s = g.stat; assert.ok(Math.abs(s.spent - (s.bRoute + s.bFleet + s.bRoom + s.bLand + s.bOffice)) < .01); assert.ok(Math.abs(cash + s.earned + s.prize - s.flightCost - s.spent - g.cash) < 1); assert.ok(s.prize > 0);
});
test('long trips pay more, and a longer trip never pays less', () => { for (let k = 100; k < 18000; k += 100) assert.ok(fareFor(k + 100) > fareFor(k)); assert.ok(fareFor(3000) > 1.5 * fareFor(1000)); });
test('a broken fare or cost never reaches the cash, and is reported once', () => {
  const said = [], was = console.error; console.error = m => said.push(m);
  try {
    const [g, r] = pair(); g.add(r.a, r.b, 5, NaN); g.F[r.b * g.N + r.a] = NaN; g.W[r.b * g.N + r.a] = 0; g.add(r.b, r.a, 5, 50); g.add(r.a, r.b, 20, 200); run(g, 60); assert.ok(g.stat.delivered >= 25); assert.ok(Number.isFinite(g.cash) && Number.isFinite(g.perMin.incomeRate)); assert.equal(said.length, 1); assert.match(said[0], /fare added/); assert.equal(Game.load(world, structuredClone(g.save())).broken.where, 'fare added');
    const [h, q] = pair(); h.office.fuel = undefined; h.add(q.a, q.b, 12, 120); run(h, 20); assert.ok(Number.isFinite(h.cash)); assert.match(said[1], /flight cost/);
  } finally { console.error = was; }
  const ok = newGame(Game, world, 'relaxed', C('Japan'), 4), bot = makeBot('person', 4); for (let i = 0; i < 6000; i++) { ok.step(); if (i % 5 === 0) bot(ok); } assert.equal(ok.broken, undefined);
});

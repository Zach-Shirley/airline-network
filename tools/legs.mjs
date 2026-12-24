import fs from 'node:fs'; import { Game } from '../src/sim.js';
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url)));
for (const dem of [.2, 1, 3]) {
  const g = new Game(world, { start: null, seed: 3, cash: 1e12, mode: 'relaxed', demand: dem, noEvents: true }); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (const n of ['Japan', 'United Kingdom', 'Brazil', 'Madagascar', 'India', 'Canada']) { const i = world.countries.findIndex(c => c.name === n); g.has[i] = 1; g.owned.push(i); for (const p of g.byCountry[i].slice(0, 9)) g.openPort(p); }
  for (const p of g.ports) g.level[p] = 14; const n = g.ports.length; for (let i = 1; i < n; i++) g.addRoute(g.ports[i], g.ports[Math.floor(r() * i)]); for (let i = 0; i < 50; i++) g.addRoute(g.ports[Math.floor(r() * n)], g.ports[Math.floor(r() * n)]);
  for (const x of g.routes) if (x) { g.buyPlane(x); for (let k = 0; k < 3; k++) g.buySeats(x); } g.flushRouting(); let want = 0, base = 0; const add = g.add; g.made0 = 0; const pick = g.pick; g.pick = function (u) { const d = pick.call(this, u); if (d >= 0 && this.time > 300) { const p = this.path(u, d); if (p) { want += p.length - 1; base++; } } return d; };
  for (let i = 0; i < 3000; i++) g.step(); const a = { ...g.stat }; for (let i = 0; i < 12000; i++) g.step();
  console.log(dem, 'planned legs', (want / base).toFixed(2), 'flown per arrival', ((g.stat.legs - a.legs) / (g.stat.delivered - a.delivered)).toFixed(2), 'gave up', g.stat.left - a.left, 'of', g.stat.made - a.made);
}

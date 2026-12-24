// node tools/sim.mjs [seeds] [minutes] [style|all] [startCountry]
import fs from 'node:fs';
import os from 'node:os';
import { Game } from '../src/sim.js';
import { makeBot, STYLES } from './bots.mjs';
try { os.setPriority(10); } catch {} // below normal: gives way to the user's programs, but idle priority gets no time at all on a busy PC
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'));
const [seeds = 3, mins = 40, only, start] = process.argv.slice(2);
const starts = start ? [start] : ['Madagascar', 'Japan', 'United Kingdom', 'Colombia', 'Kenya', 'Germany'];
const AT = [1, 3, 5, 10, 20, 30, 45, 60, 90];
for (const style of only && only !== 'all' ? only.split(',') : Object.keys(STYLES)) {
  for (let s = 1; s <= +seeds; s++) {
    const name = starts[(s - 1) % starts.length];
    const g = new Game(world, { start: world.countries.findIndex(c => c.name === name), seed: s }), bot = makeBot(style, s), t0 = performance.now(), marks = [];
    let m = 0;
    while (!g.over && g.time < mins * 60 && performance.now() - t0 < 7000) { // 7 s of real time at most; shown as 'cut'
      g.step(); if (g.tick % 5 === 0) bot(g);
      if (g.time >= AT[m] * 60) { marks.push(`${AT[m]}m:${g.ports.length}ap/${g.owned.length}c/$${Math.round(g.cash / 1000)}k/+${Math.round((g.perMin.incomeRate - g.perMin.costRate) / 100) / 10}k`); m++; }
    }
    console.log(style.padEnd(9), name.padEnd(14), (g.over || (g.time < mins * 60 ? 'cut' : 'alive')).padEnd(6), (g.time / 60).toFixed(1) + 'min', `ap ${g.ports.length} c ${g.owned.length} r ${g.routeCount} pl ${g.pl.length} stars ${g.stars} closed ${g.stat.closures} pax ${g.stat.delivered} legs ${(g.stat.legs / g.stat.delivered).toFixed(2)} cost% ${Math.round(g.stat.flightCost / g.stat.earned * 100)} ${Math.round(performance.now() - t0)}ms`, marks.join(' '));
  }
}

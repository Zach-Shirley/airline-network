// node tools/sim.mjs [seeds] [minutes] [style|all] [startCountry]
import fs from 'node:fs';
import os from 'node:os';
import { Game } from '../src/sim.js';
import { makeBot, STYLES } from './bots.mjs'; import { newGame, checkGoals } from '../src/goals.js'; import { runPoints } from '../src/skills.js';
try { os.setPriority(10); } catch {} // below normal: gives way to the user's programs, but idle priority gets no time at all on a busy PC
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2), perks = args.includes('perks') ? { cash: 3, route: 3, gate: 3, room: 3, land: 3, boss: 2, third: 1, star: 1 } : null, plain = args.includes('plain'); const [seeds = 3, mins = 40, only, start] = args.filter(a => a !== 'perks' && a !== 'plain'); // perks: every lasting upgrade; plain: no hub closures or contracts
const starts = start ? [start] : ['Madagascar', 'Japan', 'United Kingdom', 'Colombia', 'Kenya', 'Germany'];
const AT = [1, 3, 5, 10, 20, 30, 45, 60, 90];
for (const style of only && only !== 'all' ? only.split(',') : Object.keys(STYLES)) {
  for (let s = 1; s <= +seeds; s++) {
    const name = starts[(s - 1) % starts.length];
    const g = newGame(Game, world, 'career', world.countries.findIndex(c => c.name === name), s, perks), D = [0, 0], lost = [], bot = makeBot(style, s), t0 = performance.now(), marks = [];
    if (plain) g.opts.shuts = g.opts.deals = false; g.onEvent = (t, d) => { if (t === 'dealEnd') D[d.won ? 0 : 1]++; if (t === 'closed') lost.push((g.time / 60).toFixed(0) + (g.shut?.on ? 's' : g.deal?.on ? 'd' : '')); };
    let m = 0;
    while (!g.over && g.time < mins * 60 && performance.now() - t0 < 7000) { // 7 s of real time at most; shown as 'cut'
      g.step(); if (g.tick % 5 === 0) bot(g); if (g.tick % 10 === 0) checkGoals(g);
      if (g.time >= AT[m] * 60) { marks.push(`${AT[m]}m:${g.ports.length}ap/${g.owned.length}c/$${Math.round(g.cash / 1000)}k/+${Math.round((g.perMin.incomeRate - g.perMin.costRate) / 100) / 10}k`); m++; }
    }
    console.log(style.padEnd(9), name.padEnd(14), (g.over || (g.time < mins * 60 ? 'cut' : 'alive')).padEnd(6), (g.time / 60).toFixed(1) + 'min', `know ${runPoints(g)} deals ${D.join('/')} ap ${g.ports.length} c ${g.owned.length} r ${g.routeCount} pl ${g.pl.length} stars ${g.stars} closed ${g.stat.closures} [${lost.slice(0, 14)}] pax ${g.stat.delivered} legs ${(g.stat.legs / g.stat.delivered).toFixed(2)} cost% ${Math.round(g.stat.flightCost / g.stat.earned * 100)} ${Math.round(performance.now() - t0)}ms`, marks.join(' '));
  }
}

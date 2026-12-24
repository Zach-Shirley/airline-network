// node tools/profile.mjs [style] [seconds of real time] : how fast one game runs, and where it is after that long.
import fs from 'node:fs'; import { Game } from '../src/sim.js'; import { makeBot } from './bots.mjs';
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8')), [style = 'hub', secs = 15] = process.argv.slice(2);
const g = new Game(world, { start: world.countries.findIndex(c => c.name === 'Madagascar'), seed: 1 }), bot = makeBot(style, 1), t0 = performance.now(); let tb = 0, last = t0;
while (!g.over && g.time < 2400 && performance.now() - t0 < secs * 1000) { g.step(); const a = performance.now(); if (g.tick % 5 === 0) bot(g); tb += performance.now() - a; if (performance.now() - last > secs * 250) { last = performance.now(); console.log(`t=${(g.time / 60).toFixed(1)}min ports ${g.ports.length} countries ${g.owned.length} routes ${g.routeCount} planes ${g.pl.length} cash ${Math.round(g.cash)} waiting ${g.waiting()} botms ${Math.round(tb)}`); } }
console.log('end', (g.time / 60).toFixed(1), g.over, 'ports', g.ports.length, 'ms', Math.round(performance.now() - t0), 'bot', Math.round(tb), 'closures', g.stat.closures);

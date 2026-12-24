// node tools/hot.mjs : run a command's newest .cpuprofile in shots/prof and list where the time went
import fs from 'node:fs'; const d = 'shots/prof/', f = fs.readdirSync(d).map(f => [fs.statSync(d + f).mtimeMs, f]).sort((a, b) => b[0] - a[0])[0][1], p = JSON.parse(fs.readFileSync(d + f)), by = new Map(p.nodes.map(n => [n.id, n])), t = {};
p.samples.forEach((s, i) => { const c = by.get(s).callFrame, k = c.functionName + ':' + c.lineNumber; t[k] = (t[k] || 0) + p.timeDeltas[i]; });
console.log(Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ' ' + Math.round(v / 1000) + 'ms').join('\n'));

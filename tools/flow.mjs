// Title flow without pictures; prints page memory as it goes. Stops itself after 25 seconds.
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import os from 'node:os';
const srv = spawn(process.execPath, ['tools/serve.mjs', '5595'], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise(r => setTimeout(r, 400));
const b = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), t0 = Date.now(), bye = m => { console.log(m, Date.now() - t0, 'free MB', Math.round(os.freemem() / 1e6)); b.close().finally(() => process.exit()); setTimeout(() => process.exit(), 2000); };
setTimeout(() => bye('time up'), 25000); p.on('pageerror', e => console.log('ERR', e.message)); p.on('crash', () => bye('CRASH')); const cdp = await p.context().newCDPSession(p);
const look = async n => { const m = await cdp.send('Runtime.getHeapUsage').catch(() => null); console.log(n, Date.now() - t0, m && Math.round(m.usedSize / 1e6) + 'MB js, buffers ' + Math.round((m.backingStorageSize || 0) / 1e6) + 'MB', 'free', Math.round(os.freemem() / 1e6)); };
await p.goto('http://127.0.0.1:5595/'); await p.waitForSelector('#title h1'); await look('title'); await p.waitForTimeout(800); await p.click('[data-do=mode][data-v=career]'); await look('choose'); await p.fill('#find', 'madag'); await p.click('[data-do=start]');
for (let i = 0; i < 5; i++) { await p.waitForTimeout(500); await look('game'); }
await p.evaluate(() => { const g = airline.game; g.addRoute(g.ports[0], g.ports[1]); }); for (let i = 0; i < 8; i++) { await p.waitForTimeout(700); await look('route'); } bye('done');

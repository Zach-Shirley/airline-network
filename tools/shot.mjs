// Plays the opening with a real mouse, at desktop and phone size, and saves pictures to shots/.
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import os from 'node:os';
try { os.setPriority(10); } catch {}
const port = 5395 + (process.argv[2] === 'phone' ? 100 : 0), srv = spawn(process.execPath, ['tools/serve.mjs', port], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 500));
process.on('exit', () => srv.kill()); const phone = process.argv[2] === 'phone', b = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } }), p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await c.addInitScript(() => localStorage.setItem('airline-network:sound', 'false')); const t0 = Date.now(); setTimeout(() => { console.log('time up', errs); process.exit(1); }, 40000); p.on('crash', () => console.log('CRASH', Date.now() - t0));
const n = phone ? 'p' : 'd', shot = async s => { const a = Date.now(); await p.screenshot({ path: `shots/${n}-${s}.png` }); console.log(s, 'at', a - t0, 'took', Date.now() - a); };
try {
  await p.goto(`http://127.0.0.1:${port}/`); await p.waitForSelector('#title h1', { timeout: 20000 }); await p.waitForTimeout(1200); await shot('1title');
  await p.click('[data-do=mode][data-v=career]'); await p.waitForTimeout(700); await shot('2choose'); await p.fill('#find', 'madag'); await p.click('[data-do=start]'); await p.waitForTimeout(1800); await shot('3start');
  const pos = await p.evaluate(() => { const { game: g, view: v } = airline; return g.ports.map(i => v.toScreen(v.pos[i * 2], v.pos[i * 2 + 1])); });
  await p.mouse.move(...pos[0]); await p.mouse.down(); await p.mouse.move((pos[0][0] + pos[1][0]) / 2, (pos[0][1] + pos[1][1]) / 2, { steps: 4 }); await p.mouse.move(...pos[1], { steps: 4 }); await p.waitForTimeout(200); await shot('4drag'); await p.mouse.up(); await p.waitForTimeout(500);
  console.log('routes', await p.evaluate(() => airline.game.routeCount)); await p.waitForTimeout(2500);
  await p.mouse.click(...(await p.evaluate(() => { const { game: g, view: v } = airline, i = g.ports[0]; return v.toScreen(v.pos[i * 2], v.pos[i * 2 + 1]); }))); await p.waitForTimeout(700); await shot('5airport');
  for (const k of ['network', 'countries', 'office', 'goals']) { await p.click(`[data-do=dock][data-v=${k}]`); await p.waitForTimeout(350); await shot('6' + k); }
  console.log('sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), 'errors', errs);
} catch (e) { console.log('FAILED', e.message.split('\n')[0], errs); await shot('fail'); } finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 3000))]); process.exit(); }

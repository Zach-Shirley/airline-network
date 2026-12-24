import { open } from './browser.mjs'; const t = Date.now();
const b = await open('quiet', ...process.argv.slice(2)); const p = await b.newPage();
console.log(Date.now() - t, 'ms launch', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return g ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none'; }), Date.now() - t); await b.close();

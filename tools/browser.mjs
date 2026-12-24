// The one way these tools open a test browser: muted, and at Idle priority so the PC stays usable.
// open('measure') keeps normal priority for frame rates, and only runs during a turn:
//   bash ../render-turn.sh airline node tools/big.mjs 500
import { chromium } from 'playwright'; import fs from 'node:fs'; import os from 'node:os';
import { QUIET_ARGS, quiet } from '../../quiet-chrome.mjs';
const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
os.setPriority(19);
process.prependListener('exit', () => os.setPriority(0)); // at Idle on a busy PC, closing the browser can take minutes
export async function open(kind, ...more) {
  if (kind !== 'measure') return quiet(await chromium.launch({ channel: 'chromium', args: [...QUIET_ARGS, ...GPU, ...more] }));
  let owner = ''; try { owner = fs.readFileSync('../.render-lock/owner.txt', 'utf8'); } catch {}
  if (!/^project: airline$/m.test(owner)) { console.log('Speed runs need a turn: bash ../render-turn.sh airline node ' + process.argv.slice(1).map(a => a.replace(/^.*[\\/]tools[\\/]/, 'tools/')).join(' ')); process.exit(2); }
  os.setPriority(0);
  return chromium.launch({ channel: 'chromium', args: ['--mute-audio', ...GPU, ...more] });
}

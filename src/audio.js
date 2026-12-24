// Short, soft interface sounds. No music.
let ctx, out, on = true; const last = {};
export function setSound(v) { on = v; if (out) out.gain.value = v ? .5 : 0; }
function ready() { if (!on) return false; ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (!out) { out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return true; }
function tone(f, t, len, vol, type = 'sine', to = f) { const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + .02); }
const S = {
  tap: () => tone(520, 0, .05, .12, 'triangle', 380), build: () => { tone(196, 0, .16, .25, 'triangle', 262); tone(392, .06, .22, .12); }, buy: () => { tone(330, 0, .09, .16, 'triangle'); tone(440, .07, .16, .14, 'triangle'); },
  no: () => tone(170, 0, .14, .2, 'triangle', 130), open: () => { tone(587, 0, .5, .12); tone(440, .18, .6, .12); }, warn: () => { tone(311, 0, .16, .18, 'triangle'); tone(311, .24, .16, .18, 'triangle'); },
  closed: () => { tone(220, 0, .5, .25, 'triangle', 110); }, goal: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * .09, .4, .13)), country: () => [262, 330, 392].forEach((f, i) => tone(f, i * .1, .5, .14, 'triangle')),
};
export function play(n) { const now = performance.now(); if (now - (last[n] || 0) < (n === 'warn' ? 6000 : 60)) return; last[n] = now; try { if (ready()) S[n]?.(); } catch {} }

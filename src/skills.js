// Know-how: what a player keeps between games. Pure rules, no page code.
// Career and Rush goals, contracts and scenario medals earn points; points buy lasting upgrades for Career and Rush.
import { SCENARIOS, medal } from './goals.js';
export const SKILLS = [
  { id: 'cash', name: 'Backers', text: 'Start with $600 more', max: 3, cost: 2 },
  { id: 'route', name: 'Good contacts', text: 'New routes cost 6% less', max: 3, cost: 3 },
  { id: 'gate', name: 'Practised crews', text: 'Planes spend 7% less time at the gate', max: 3, cost: 3 },
  { id: 'room', name: 'Clever terminals', text: 'Every terminal holds 8% more people', max: 3, cost: 4 },
  { id: 'land', name: 'Negotiators', text: 'Countries cost 7% less', max: 3, cost: 4 },
  { id: 'boss', name: 'Old colleagues', text: 'Managers cost 25% less', max: 2, cost: 5 },
  { id: 'third', name: 'Head start', text: 'Begin with a third airport open', max: 1, cost: 8 },
  { id: 'star', name: 'Good name', text: 'Hold one more star', max: 1, cost: 15 },
];
export const skillCost = (s, level) => level >= s.max ? Infinity : s.cost * (level + 1);
const MEDAL = { gold: 3, silver: 2, bronze: 1 };
export const medalPoints = best => SCENARIOS.reduce((n, s) => n + (best?.[s.id] ? MEDAL[medal(s, best[s.id])] : 0), 0);
export const runPoints = g => ['career', 'rush'].includes(g.opts.kind) ? (g.extra.goal || 0) + (g.extra.know || 0) : 0;
export const fresh = p => ({ runs: 0, id: null, got: 0, has: {}, ...p });
// Counts each game once however often it is reloaded: only points above what this game already gave are new.
export function bank(p, g) { const n = runPoints(g), id = g.opts.seed; if (p.id !== id) { if (!n) return 0; p.id = id; p.got = 0; p.old = { ...p.old }; p.got = p.old[id] || 0; } const add = Math.max(0, n - p.got); if (add) { p.got = n; p.runs += add; const o = { ...p.old, [id]: n }, k = Object.keys(o); for (const x of k.slice(0, Math.max(0, k.length - 40))) if (x !== String(id)) delete o[x]; p.old = o; } return add; }
export const spent = p => SKILLS.reduce((n, s) => { let t = 0; for (let l = 0; l < (p.has[s.id] || 0); l++) t += skillCost(s, l); return n + t; }, 0);
export const free = (p, best) => p.runs + medalPoints(best) - spent(p);
export function learn(p, best, id) { const s = SKILLS.find(x => x.id === id), c = skillCost(s, p.has[id] || 0); if (!(c <= free(p, best))) return false; p.has = { ...p.has, [id]: (p.has[id] || 0) + 1 }; return true; }

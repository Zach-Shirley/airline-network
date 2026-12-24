// Saves live in IndexedDB, with the previous save kept as a backup. Small settings live in localStorage.
const DB = 'airline-network', K = 'airline-network:';
let db; const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('saves'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('saves', mode), q = f(t.objectStore('saves')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export async function writeSave(slot, data, backup) { if (backup) { const old = await run('readonly', s => s.get(slot)); if (old) await run('readwrite', s => s.put(old, slot + ':backup')); } return run('readwrite', s => s.put(data, slot)); }
export const readSave = slot => run('readonly', s => s.get(slot));
export const clearSave = slot => run('readwrite', s => { s.delete(slot + ':backup'); return s.delete(slot); });
export const SLOTS = ['s1', 's2', 's3'];
// Saves used to be kept one per mode. Each moves to a free slot, newest first; one that finds no room stays where it is and is still listed.
export async function moveOldSaves() {
  const all = await listSaves(), used = new Set(all.filter(([k, d]) => SLOTS.includes(k) && !d.over).map(x => x[0])), old = all.filter(([k, d]) => !SLOTS.includes(k) && !d.over).sort((a, b) => (b[1].when || 0) - (a[1].when || 0));
  for (const [k, d] of old) { const to = SLOTS.find(s => !used.has(s)); if (!to) return; used.add(to); const back = await readSave(k + ':backup'); await run('readwrite', s => { s.put(d, to); if (back) s.put(back, to + ':backup'); else s.delete(to + ':backup'); s.delete(k + ':backup'); return s.delete(k); }); }
}
export async function listSaves() { try { const keys = await run('readonly', s => s.getAllKeys()), out = []; for (const k of keys) if (!k.endsWith(':backup')) { const d = await readSave(k); if (d) out.push([k, d]); } return out; } catch { return []; } }
export const pref = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(K + k)); localStorage.setItem(K + k, JSON.stringify(v)); } catch { return null; } };

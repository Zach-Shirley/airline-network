// Turns Natural Earth and OurAirports downloads (raw/) into data/world.json.
import fs from 'node:fs';
import { project, haversine } from '../src/geo.js';
const read = f => JSON.parse(fs.readFileSync(new URL('../raw/' + f, import.meta.url), 'utf8'));
function csv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  const head = rows.shift(); return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const Q = 65535, q = (lon, lat) => { const [x, y] = project(lon, lat); return [Math.round(x * Q), Math.round(y * Q)]; };
const countriesRaw = read('ne_50m_admin_0_countries.geojson').features;
const placesRaw = read('ne_10m_populated_places_simple.geojson').features.map(f => ({ ...f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
const airports = csv(fs.readFileSync(new URL('../raw/airports.csv', import.meta.url), 'utf8'))
  .filter(a => /^(large|medium)_airport$/.test(a.type) && a.iata_code)
  .map(a => ({ lat: +a.latitude_deg, lon: +a.longitude_deg, iata: a.iata_code, iso: a.iso_country, large: a.type[0] === 'l', sched: a.scheduled_service === 'yes' }));
// Countries whose airports have no scheduled flights today (Ukraine) still get their main airports.
const flies = new Set(airports.filter(a => a.sched).map(a => a.iso));
const byIso = new Map(); for (const a of airports) if (a.sched || !flies.has(a.iso)) (byIso.get(a.iso) || byIso.set(a.iso, []).get(a.iso)).push(a);

function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * Math.PI / 180 * (2 + Math.sin(r[j][1] * Math.PI / 180) + Math.sin(r[i][1] * Math.PI / 180)); return Math.abs(s * 6371 * 6371 / 2); }
const clean = r => { const out = []; for (const [lon, lat] of r) { const p = q(lon, Math.max(-60, Math.min(83.6, lat))); const l = out.length; if (l && out[l - 2] === p[0] && out[l - 1] === p[1]) continue; out.push(p[0], p[1]); } const l = out.length; if (l > 2 && out[0] === out[l - 2] && out[1] === out[l - 1]) out.length = l - 2; return out; };

const countries = [], cities = [], rings = [], polys = [];
const seen = new Set();
for (const f of countriesRaw.sort((a, b) => a.properties.NAME_EN < b.properties.NAME_EN ? -1 : 1)) {
  const p = f.properties; if (p.ADM0_A3 === 'ATA') continue;
  const geo = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const area = geo.reduce((s, g) => s + ringArea(g[0]) - g.slice(1).reduce((t, h) => t + ringArea(h), 0), 0);
  let iso = p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : p.ISO_A2; if (p.ADM0_A3 === 'KOS') iso = 'XK';
  const list = [];
  const used = new Set();
  const mine = placesRaw.filter(c => c.adm0_a3 === p.ADM0_A3 && c.pop_max > 0).sort((a, b) => b.pop_max - a.pop_max);
  for (const c of mine) {
    if (list.some(o => haversine(o.clat, o.clon, c.lat, c.lon) < 70)) continue;
    let best = null, bs = 1e9;
    for (const a of byIso.get(iso) || []) { if (used.has(a.iata)) continue; const d = haversine(a.lat, a.lon, c.lat, c.lon); const s = d - (a.large ? 45 : 0); if (d < 75 && s < bs) { bs = s; best = a; } }
    if (!best || list.some(o => haversine(o.lat, o.lon, best.lat, best.lon) < 60)) continue;
    used.add(best.iata);
    const name = /^[\u0020-\u017f]*$/.test(c.name) ? c.name : c.nameascii;
    list.push({ name: name.replace(/\s+/g, ' '), iata: best.iata, lat: best.lat, lon: best.lon, clat: c.lat, clon: c.lon, pop: c.pop_max });
  }
  const id = countries.length, popM = p.POP_EST / 1e6;
  const limit = Math.min(list.length, 40, Math.max(1, Math.round(2 + .75 * Math.sqrt(popM) + .22 * Math.sqrt(area / 1000))));
  const lab = q(p.LABEL_X, p.LABEL_Y);
  countries.push({ name: p.NAME_LONG.length > 24 ? p.NAME : p.NAME_LONG, code: p.ADM0_A3, region: p.SUBREGION, pop: Math.round(p.POP_EST), area: Math.round(area), x: lab[0], y: lab[1], n: limit });
  if (seen.has(p.ADM0_A3)) throw Error('dup ' + p.ADM0_A3); seen.add(p.ADM0_A3);
  for (const c of list.slice(0, limit)) cities.push([c.name, c.iata, id, +c.lat.toFixed(3), +c.lon.toFixed(3), c.pop]);
  for (const g of geo) { const rs = g.map(clean).filter(r => r.length >= 6); if (!rs.length || clean(g[0]).length < 6) continue; polys.push([id, rs.length]); for (const r of rs) { rings.push(r); } }
}
// lakes as their own polygons, country -1
for (const f of read('ne_50m_lakes.geojson').features) { if ((f.properties.scalerank ?? 9) > 2) continue; const geo = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; for (const g of geo) { const r = clean(g[0]); if (r.length >= 6) { polys.push([-1, 1]); rings.push(r); } } }
const flat = Uint16Array.from(rings.flat());
const out = { countries, cities, polys: polys.flat(), ringLen: rings.map(r => r.length / 2), xy: Buffer.from(flat.buffer).toString('base64') };
fs.writeFileSync(new URL('../data/world.json', import.meta.url), JSON.stringify(out));
console.log({ countries: countries.length, cities: cities.length, points: flat.length / 2, bytes: JSON.stringify(out).length });
const none = countries.filter(c => !c.n).map(c => c.name); console.log('no airport:', none.length, none.join(', '));
for (const n of ['Madagascar', 'Japan', 'United Kingdom', 'United States', 'France', 'Norway', 'Kosovo', 'India']) { const i = countries.findIndex(c => c.name === n); console.log(n, countries[i]?.n, cities.filter(c => c[2] === i).slice(0, 12).map(c => c[0] + ' ' + c[1]).join(', ')); }

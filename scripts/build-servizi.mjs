// Bagni e altri servizi per la ricerca (richiesta 49, misura «Tutto»): bagni, farmacie, bancomat, alimentari, treni, autobus,
// defibrillatori, benzinai, ricariche, ospedali, negozi di sport. Funivie e uffici turistici ci sono già nell'elenco dei nomi.
// Uso: node scripts/build-servizi.mjs  (legge maps-build/data/nord-est-latest.osm.pbf, meno di un minuto)
// Esito: public/data/servizi-nordest.json, dati © OpenStreetMap contributors (ODbL).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readOsm } from '../maps-build/pbf.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PBF = path.join(ROOT, 'maps-build/data/nord-est-latest.osm.pbf');
const BBOX = { south: 44.75, west: 10.25, north: 47.25, east: 13.25 }; // come scripts/build-poi-data.mjs
/** Tipo dell'app (services/publicServices.ts) → tag di OpenStreetMap */
const KINDS = {
  toilets: ['amenity', 'toilets'], pharmacy: ['amenity', 'pharmacy'], bank: ['amenity', 'atm', 'bank'],
  groceries: ['shop', 'supermarket', 'convenience', 'bakery', 'greengrocer', 'butcher', 'deli', 'general', 'farm'],
  train: ['railway', 'station', 'halt'], bus: ['highway', 'bus_stop'], defibrillator: ['emergency', 'defibrillator'],
  fuel: ['amenity', 'fuel'], charging: ['amenity', 'charging_station'], hospital: ['amenity', 'hospital'], sports: ['shop', 'sports', 'outdoor'],
};
/** Quello che si legge nella scheda */
const KEPT = ['fee', 'wheelchair', 'access', 'opening_hours', 'phone', 'website', 'operator', 'location', 'capacity', 'drinking_water'];
const METERS = 111195;

const rules = Object.values(KINDS).flatMap(([key, ...values]) => [{ type: 'node', key, values }, { type: 'way', key, values }]);
const { ways, nodes, points } = await readOsm(PBF, rules, () => []);
const kindOf = t => Object.entries(KINDS).find(([, [key, ...v]]) => v.includes(t[key]))?.[0];
const all = points.map(n => ({ lat: n.lat, lng: n.lon, tags: n.tags, id: `n${n.id}` }));
for (const w of ways.values()) {
  const at = w.refs.map(r => nodes.get(r)).filter(Boolean);
  if (at.length) all.push({ lat: at.reduce((s, p) => s + p[1], 0) / at.length, lng: at.reduce((s, p) => s + p[0], 0) / at.length, tags: w.tags, id: `w${w.id}` });
}
const out = Object.fromEntries(Object.keys(KINDS).map(k => [k, []])), skipped = { fuori: 0, privati: 0, chiusi: 0, doppi: 0 };
for (const x of all) {
  const t = x.tags, kind = kindOf(t);
  if (!kind) continue;
  if (x.lat < BBOX.south || x.lat > BBOX.north || x.lng < BBOX.west || x.lng > BBOX.east) { skipped.fuori++; continue; }
  if (['private', 'no'].includes(t.access)) { skipped.privati++; continue; }
  if (t.disused === 'yes' || t.abandoned === 'yes' || (kind === 'train' && (t.station === 'miniature' || t.usage === 'tourism'))) { skipped.chiusi++; continue; }
  const name = (t.name ?? t.brand ?? '').trim(), extra = {};
  for (const k of KEPT) { const v = t[k] ?? t[`contact:${k}`]; if (v) extra[k] = String(v).slice(0, 160); }
  if (kind === 'bank' && t.amenity === 'atm') extra.atm = 1; else if (kind === 'bank' && t.atm === 'yes') extra.atm = 1;
  out[kind].push([Math.round(x.lat * 1e5) / 1e5, Math.round(x.lng * 1e5) / 1e5, name, x.id, extra]);
}
// Le due direzioni della stessa fermata, o lo stesso posto segnato come punto e come edificio: uno solo
for (const [kind, list] of Object.entries(out)) {
  const near = kind === 'bus' ? 120 : 40, cells = new Map(), kept = [];
  list.sort((a, b) => Object.keys(b[4]).length - Object.keys(a[4]).length || (a[3] < b[3] ? -1 : 1));
  for (const p of list) {
    const cy = Math.floor(p[0] / 0.002), cx = Math.floor(p[1] / 0.002);
    let twin = false;
    for (let dy = -1; dy <= 1 && !twin; dy++) for (let dx = -1; dx <= 1 && !twin; dx++) twin = (cells.get(`${cy + dy},${cx + dx}`) ?? []).some(q =>
      q[2] === p[2] && (p[2] || kind !== 'bus') && Math.hypot((q[0] - p[0]) * METERS, (q[1] - p[1]) * METERS * Math.cos((p[0] * Math.PI) / 180)) < (p[2] ? near : 8));
    if (twin) { skipped.doppi++; continue; }
    const key = `${cy},${cx}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(p); kept.push(p);
  }
  out[kind] = kept.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(p => (Object.keys(p[4]).length ? p : p.slice(0, 4)));
}
const meta = { source: 'OpenStreetMap', license: 'ODbL', osmDate: fs.statSync(PBF).mtime.toISOString(), bbox: BBOX };
const file = path.join(ROOT, 'public/data/servizi-nordest.json');
fs.writeFileSync(file, JSON.stringify({ meta, kinds: out }));
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length} (con nome ${v.filter(p => p[2]).length})`).join('\n'));
console.log('saltati', JSON.stringify(skipped), `file ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);

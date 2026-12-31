// Bagni e altri servizi per la ricerca (richiesta 49, misura «Tutto»): bagni, farmacie, bancomat, alimentari, treni, autobus,
// defibrillatori, benzinai, ricariche, ospedali, negozi di sport, parcheggi. Funivie e uffici turistici ci sono già nell'elenco dei nomi.
// Più i posti che la mappa disegna e che non hanno un nome, quindi mancano da quell'elenco (difetto 235): tavoli da picnic, ricoveri...
// Uso: node scripts/build-servizi.mjs  (legge maps-build/data/nord-est-latest.osm.pbf, meno di un minuto)
// Esito: public/data/servizi-nordest.json e, a parte perché sono tanti, parcheggi-nordest.json e icone-nordest.json (panchine, cartelli, croci...); dati © OpenStreetMap contributors (ODbL).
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
  parking: ['amenity', 'parking'],
  picnic: ['leisure', 'picnic_table'], shelter: ['amenity', 'shelter'], church: ['amenity', 'place_of_worship'], cave: ['natural', 'cave_entrance'], lift: ['aerialway', 'station'],
  restaurant: ['amenity', 'restaurant'], bar: ['amenity', 'bar', 'pub', 'biergarten'], hotel: ['tourism', 'hotel', 'guest_house', 'hostel', 'chalet', 'apartment'], camp: ['tourism', 'camp_site', 'caravan_site'],
  cafe: ['amenity', 'cafe'], bench: ['amenity', 'bench'], guidepost: ['information', 'guidepost'], board: ['information', 'board', 'map'], sos: ['emergency', 'phone'],
  cross: ['historic', 'wayside_cross', 'wayside_shrine'], crossTop: ['man_made', 'cross'], tower: ['man_made', 'mast', 'communications_tower'], climbing: ['sport', 'climbing'], takeoff: ['free_flying:site', 'takeoff'],
};
/** Come nella mappa (maps-build/montagna.yml): di questi solo i punti, non le aree e le linee */
const POINTS = ['picnic', 'cave', 'bench', 'guidepost', 'board', 'sos', 'cross', 'crossTop', 'tower', 'climbing', 'takeoff'];
/** Di questi solo chi non ha un nome: gli altri sono già nell'elenco dei nomi. I rifugi e i bivacchi hanno il loro archivio */
const UNNAMED = ['picnic', 'shelter', 'church', 'cave', 'lift', 'restaurant', 'bar', 'hotel', 'camp'];
/** Già fra i punti dell'app */
const inApp = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/poi-nordest.json'), 'utf8')).elements.map(e => `${e.type[0]}${e.id}`));
const ICONS = ['cafe', 'bench', 'guidepost', 'board', 'sos', 'cross', 'tower', 'climbing', 'takeoff'];
const FILES = { 'parcheggi-nordest.json': ['parking'], 'icone-nordest.json': ICONS };
/** Quello che si legge nella scheda */
const KEPT = ['fee', 'wheelchair', 'access', 'opening_hours', 'phone', 'website', 'operator', 'location', 'capacity', 'drinking_water', 'parking', 'maxstay'];
/** Valori che non dicono niente a chi legge */
const PLAIN = { access: 'yes', parking: 'surface', maxstay: 'unlimited' };
const METERS = 111195;

const rules = Object.values(KINDS).flatMap(([key, ...values]) => [{ type: 'node', key, values }, { type: 'way', key, values }]); // le vie dei soli punti si tolgono dopo
const { ways, nodes, points } = await readOsm(PBF, rules, () => []);
const kindOf = t => Object.entries(KINDS).find(([, [key, ...v]]) => v.includes(t[key]))?.[0];
/** Il punto che la mappa mette dentro un'area (JTS InteriorPointArea): a metà altezza, nel mezzo del pezzo più largo */
function inside(ring) {
  const y = la => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)), p = ring.map(([lng, lat]) => [lng, y(lat)]), ys = p.map(q => q[1]), mid = (Math.min(...ys) + Math.max(...ys)) / 2;
  const at = (Math.max(...ys.filter(v => v <= mid)) + Math.min(...ys.filter(v => v > mid))) / 2, cut = [];
  for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; if (a[1] > at !== b[1] > at) cut.push(a[0] + ((at - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
  cut.sort((a, b) => a - b);
  let best = null; for (let i = 1; i < cut.length; i += 2) if (!best || cut[i] - cut[i - 1] > best[1] - best[0]) best = [cut[i - 1], cut[i]];
  return best && { lat: (Math.atan(Math.exp(at)) * 360) / Math.PI - 90, lng: (best[0] + best[1]) / 2 };
}
const all = points.map(n => ({ lat: n.lat, lng: n.lon, tags: n.tags, id: `n${n.id}` }));
for (const w of ways.values()) {
  const at = w.refs.map(r => nodes.get(r)).filter(Boolean);
  const area = at.length > 3 && w.refs[0] === w.refs[w.refs.length - 1] ? inside(at) : null;
  if (at.length) all.push({ ...(area ?? { lat: at.reduce((s, p) => s + p[1], 0) / at.length, lng: at.reduce((s, p) => s + p[0], 0) / at.length }), tags: w.tags, id: `w${w.id}` });
}
const out = Object.fromEntries(Object.keys(KINDS).filter(k => k !== 'crossTop').map(k => [k, []])), skipped = { 'già nell\'app': 0, fuori: 0, privati: 0, chiusi: 0, doppi: 0 };
for (const x of all) {
  const t = x.tags, found = kindOf(t), kind = found === 'crossTop' ? 'cross' : found;
  if (!kind || (POINTS.includes(found) && x.id[0] === 'w')) continue;
  if (x.lat < BBOX.south || x.lat > BBOX.north || x.lng < BBOX.west || x.lng > BBOX.east) { skipped.fuori++; continue; }
  if (['private', 'no'].includes(t.access)) { skipped.privati++; continue; }
  if (t.disused === 'yes' || t.abandoned === 'yes' || (kind === 'train' && (t.station === 'miniature' || t.usage === 'tourism'))) { skipped.chiusi++; continue; }
  if (kind === 'cafe' && /^(Malga|Casera) |Alm$|eralm/.test(t.name ?? '')) continue; // sulla mappa è un «Ristoro» (utils/placeKind.ts)
  if (UNNAMED.includes(kind) && (t.name || inApp.has(x.id) || ['alpine_hut', 'wilderness_hut'].includes(t.tourism))) { skipped['già nell\'app']++; continue; }
  const name = (t.name ?? t.brand ?? '').trim(), extra = {};
  for (const k of KEPT) { const v = t[k] ?? t[`contact:${k}`]; if (v && v !== PLAIN[k]) extra[k] = String(v).slice(0, 160); }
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
const sizes = [];
const save = (name, kinds) => { const file = path.join(ROOT, 'public/data', name); fs.writeFileSync(file, JSON.stringify({ meta, kinds })); sizes.push(`${name} ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`); };
const own = Object.values(FILES).flat();
save('servizi-nordest.json', Object.fromEntries(Object.entries(out).filter(([k]) => !own.includes(k))));
for (const [name, kinds] of Object.entries(FILES)) save(name, Object.fromEntries(kinds.map(k => [k, out[k]])));
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length} (con nome ${v.filter(p => p[2]).length})`).join('\n'));
console.log('saltati', JSON.stringify(skipped), sizes.join(', '));

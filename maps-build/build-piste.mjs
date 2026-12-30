// Itinerari invernali per la mappa offline: legge il file OpenStreetMap e scrive data/piste.geojson, che
// montagna.yml mette nello strato `piste`. Serve perché Planetiler con lo schema YAML vede solo le singole vie:
// molti itinerari (scialpinismo, ciaspole, fondo) sono descritti come relazione, spesso con il nome solo lì.
// Uso: node maps-build/build-piste.mjs   (lo lancia npm run maps:build; circa 20 secondi)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readOsm } from './pbf.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const KINDS = ['downhill', 'nordic', 'skitour', 'hike'];

// Le relazioni multipolygon sono i bordi delle aree sciabili: non sono itinerari
const { ways, routes, nodes } = await readOsm(path.join(DATA, 'nord-est-latest.osm.pbf'), [{ key: 'piste:type' }], rels => rels.filter(r => r.tags.type === 'route'));

const kindsOf = tags => (tags['piste:type'] || '').split(/[;,]/).map(s => s.trim()).filter(k => KINDS.includes(k));
const features = new Map(); // «tipo/via» -> proprietà
const add = (kind, way, name, difficulty) => {
  const f = features.get(`${kind}/${way.id}`) ?? { kind, way };
  f.name ||= name; f.difficulty ||= difficulty;
  features.set(`${kind}/${way.id}`, f);
};
for (const w of ways.values()) for (const k of kindsOf(w.tags ?? {})) add(k, w, w.tags['piste:name'], w.tags['piste:difficulty']);
for (const r of routes) for (const k of kindsOf(r.tags)) for (const m of r.members) {
  const w = m.type === 'way' && ways.get(m.ref); if (!w) continue;
  const t = w.tags ?? {}, own = t['piste:type'];
  if (t.aerialway) continue; // l'impianto fa parte della relazione ma ha già il suo strato
  if (k === 'downhill' && own && !kindsOf(t).includes('downhill')) continue; // raccordi e snowpark
  add(k, w, r.tags['piste:name'] || r.tags.name, r.tags['piste:difficulty']);
}

const out = [];
for (const { kind, way, name, difficulty } of features.values()) {
  const c = way.refs.map(n => nodes.get(n)).filter(Boolean);
  // Le aree (area=yes) non si disegnano come linea, come faceva Planetiler
  if (c.length < 2 || (way.tags?.area === 'yes' && way.refs[0] === way.refs.at(-1))) continue;
  out.push({ type: 'Feature', properties: { kind, ...(name && { name }), ...(difficulty && { difficulty }) }, geometry: { type: 'LineString', coordinates: c } });
}
fs.writeFileSync(path.join(DATA, 'piste.geojson'), JSON.stringify({ type: 'FeatureCollection', features: out }));
console.log(`piste.geojson: ${KINDS.map(k => `${k} ${out.filter(f => f.properties.kind === k).length}`).join(', ')} (${routes.length} relazioni)`);

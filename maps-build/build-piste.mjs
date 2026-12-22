// Itinerari invernali per la mappa offline: legge il file OpenStreetMap e scrive data/piste.geojson, che
// montagna.yml mette nello strato `piste`. Serve perché Planetiler con lo schema YAML vede solo le singole vie:
// molti itinerari (scialpinismo, ciaspole, fondo) sono descritti come relazione, spesso con il nome solo lì.
// Uso: node maps-build/build-piste.mjs   (lo lancia npm run maps:build; circa 20 secondi)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parse } from 'osm-pbf-parser-node/parser.js';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const PBF = path.join(DATA, 'nord-est-latest.osm.pbf');
const KINDS = ['downhill', 'nordic', 'skitour', 'hike'];

/** Campi di un messaggio protobuf piatto (basta per BlobHeader e Blob). */
function fields(b) {
  const out = {}; let i = 0;
  const varint = () => { let r = 0, m = 1, c; do { c = b[i++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
  while (i < b.length) {
    const key = varint(), wire = key & 7;
    if (wire === 0) out[key >>> 3] = varint();
    else if (wire === 2) { const len = varint(); out[key >>> 3] = b.subarray(i, i + len); i += len; }
    else throw new Error(`file OSM non riconosciuto (campo ${wire})`);
  }
  return out;
}

if (!isMainThread) {
  const fd = fs.openSync(PBF, 'r');
  parentPort.on('message', ({ round, blocks, ids }) => {
    const want = ids && new Set(ids), found = [];
    for (const { offset, size, index } of blocks) {
      const buf = Buffer.alloc(size); fs.readSync(fd, buf, 0, size, offset);
      const blob = fields(buf);
      if (!blob[3] && !blob[1]) throw new Error('compressione del file OSM non supportata');
      const items = parse(blob[3] ? zlib.inflateSync(blob[3]) : blob[1], { withTags: true, withInfo: false });
      // Ogni blocco del file contiene un solo tipo di elementi
      if (round === 'piste') {
        found.push({ block: index, blockType: items[0]?.type });
        for (const x of items) if (x.type !== 'node' && x.tags?.['piste:type']) found.push(x);
      } else for (const x of items) if (want.has(x.id)) found.push(x);
    }
    parentPort.postMessage(found);
  });
} else {
  const fd = fs.openSync(PBF, 'r'), end = fs.fstatSync(fd).size, blocks = [];
  for (let p = 0; p < end;) {
    const len = Buffer.alloc(4); fs.readSync(fd, len, 0, 4, p);
    const head = Buffer.alloc(len.readUInt32BE(0)); fs.readSync(fd, head, 0, head.length, p + 4);
    const h = fields(head), offset = p + 4 + head.length;
    if (h[1].toString() === 'OSMData') blocks.push({ offset, size: h[3], index: blocks.length });
    p = offset + h[3];
  }
  const workers = Array.from({ length: Math.max(1, Math.min(10, os.cpus().length - 2)) }, () => new Worker(fileURLToPath(import.meta.url)));
  const scan = async (round, list, ids) => {
    let next = 0; const all = [];
    await Promise.all(workers.map(w => new Promise((done, fail) => {
      const more = () => {
        if (next >= list.length) { w.off('message', got); w.off('error', fail); done(); return; }
        w.postMessage({ round, blocks: list.slice(next, next += 8), ids });
      };
      const got = m => { for (const x of m) all.push(x); more(); };
      w.on('message', got); w.once('error', fail); more();
    })));
    return all;
  };

  const first = await scan('piste', blocks);
  const typeOf = new Map(first.filter(x => 'block' in x).map(x => [x.block, x.blockType]));
  const ofType = t => blocks.filter(b => typeOf.get(b.index) === t);
  const ways = new Map(first.filter(x => x.type === 'way').map(w => [w.id, w]));
  // Le relazioni multipolygon sono i bordi delle aree sciabili: non sono itinerari
  const routes = first.filter(x => x.type === 'relation' && x.tags.type === 'route');
  const missing = new Set(routes.flatMap(r => r.members.filter(m => m.type === 'way' && !ways.has(m.ref)).map(m => m.ref)));
  for (const w of await scan('vie', ofType('way'), [...missing])) ways.set(w.id, w);
  const nodeIds = new Set([...ways.values()].flatMap(w => w.refs));
  const nodes = new Map((await scan('nodi', ofType('node'), [...nodeIds])).map(n => [n.id, [n.lon, n.lat]]));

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
  process.exit(0);
}

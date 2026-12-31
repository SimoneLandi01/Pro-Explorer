// Lettura del file OpenStreetMap con più processi insieme. La usano build-piste.mjs e build-sentieri.mjs:
// Planetiler con lo schema YAML vede solo le singole vie, mentre itinerari e numeri dei sentieri stanno sulle relazioni.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parse } from 'osm-pbf-parser-node/parser.js';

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

/** Regola (per i nodi `type` è obbligatorio): { type?, key, values?, any? }: l'elemento ha `key` (con uno dei `values`) e almeno uno dei campi `any`. */
const matches = (x, r) => (!r.type || x.type === r.type) && x.tags?.[r.key] && (!r.values || r.values.includes(x.tags[r.key]))
  && (!r.any || r.any.some(k => x.tags[k]));

if (!isMainThread && workerData?.pbf) {
  const fd = fs.openSync(workerData.pbf, 'r');
  let want = null;
  parentPort.on('message', ({ rules, blocks, ids }) => {
    if (ids) { want = new Set(ids); return; } // una volta sola: un milione di numeri a ogni messaggio erano minuti
    const found = [];
    for (const { offset, size, index } of blocks) {
      const buf = Buffer.alloc(size); fs.readSync(fd, buf, 0, size, offset);
      const blob = fields(buf);
      if (!blob[3] && !blob[1]) throw new Error('compressione del file OSM non supportata');
      const items = parse(blob[3] ? zlib.inflateSync(blob[3]) : blob[1], { withTags: true, withInfo: false });
      if (!rules) { for (const x of items) if (want.has(x.id)) found.push(x); continue; }
      // Ogni blocco del file contiene un solo tipo di elementi
      found.push({ block: index, blockType: items[0]?.type });
      for (const x of items) if (rules.some(r => (x.type !== 'node' || r.type === 'node') && matches(x, r))) found.push(x); // nodi solo se chiesti
    }
    parentPort.postMessage(found);
  });
}

/** Vie e relazioni che rispettano le regole, più le vie delle relazioni scelte da `routesOf`, con le coordinate dei nodi. points: i nodi scelti. */
export async function readOsm(pbf, rules, routesOf) {
  const fd = fs.openSync(pbf, 'r'), end = fs.fstatSync(fd).size, blocks = [];
  for (let p = 0; p < end;) {
    const len = Buffer.alloc(4); fs.readSync(fd, len, 0, 4, p);
    const head = Buffer.alloc(len.readUInt32BE(0)); fs.readSync(fd, head, 0, head.length, p + 4);
    const h = fields(head), offset = p + 4 + head.length;
    if (h[1].toString() === 'OSMData') blocks.push({ offset, size: h[3], index: blocks.length });
    p = offset + h[3];
  }
  fs.closeSync(fd);
  const workers = Array.from({ length: Math.max(1, Math.min(10, os.cpus().length - 2)) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { pbf } }));
  const scan = async (list, rules, ids) => {
    let next = 0; const all = [];
    if (ids) for (const w of workers) w.postMessage({ ids });
    await Promise.all(workers.map(w => new Promise((done, fail) => {
      const more = () => {
        if (next >= list.length) { w.off('message', got); w.off('error', fail); done(); return; }
        w.postMessage({ rules, blocks: list.slice(next, next += 8) });
      };
      const got = m => { for (const x of m) all.push(x); more(); };
      w.on('message', got); w.once('error', fail); more();
    })));
    return all;
  };
  try {
    const first = await scan(blocks, rules);
    const typeOf = new Map(first.filter(x => 'block' in x).map(x => [x.block, x.blockType]));
    const byId = (type, ids) => scan(blocks.filter(b => typeOf.get(b.index) === type), null, Float64Array.from(ids));
    const ways = new Map(first.filter(x => x.type === 'way').map(w => [w.id, w]));
    const routes = routesOf(first.filter(x => x.type === 'relation'));
    const missing = new Set(routes.flatMap(r => r.members.filter(m => m.type === 'way' && !ways.has(m.ref)).map(m => m.ref)));
    for (const w of await byId('way', missing)) ways.set(w.id, w);
    const nodeIds = new Set(); for (const w of ways.values()) for (const n of w.refs) nodeIds.add(n);
    const nodes = new Map((await byId('node', nodeIds)).map(n => [n.id, [n.lon, n.lat]]));
    return { ways, routes, nodes, points: first.filter(x => x.type === 'node') };
  } finally { await Promise.all(workers.map(w => w.terminate())); }
}

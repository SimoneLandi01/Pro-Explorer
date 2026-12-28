// Costruisce la "rete dei sentieri" per il calcolo dei percorsi senza rete (planner offline).
// Legge l'estratto OSM (data/nord-est-latest.osm.pbf) e il rilievo già scaricato (data/rilievo/12),
// tiene sentieri, carrarecce, ferrate e strade minori del riquadro, e scrive out/sentieri-nordest.bin.gz.
//
// Formato del file (little-endian), letto da services/trailGraph.ts:
//   header   "PXRN", u32 versione, u32 nodi, u32 tratti, u32 punti intermedi, u32 byte tabella ref
//   i32 latNodo[N], i32 lonNodo[N]                       (gradi × 1e6)
//   u32 da[E], u32 a[E], u32 inizioPunti[E+1]
//   i32 punti[2P]                                        (lat, lon alternati, punti intermedi semplificati)
//   u16 lunghezza m[E], u16 salita m[E], u16 discesa m[E] (nel verso da -> a), u16 ref[E]
//   u8 attributi[E]                                      (bit 0-2 tipo, 3-5 SAC, 6-7 fondo)
//   JSON con i numeri dei sentieri (indice 0 = nessuno)
//
// Uso: node maps-build/build-trails.mjs [file di uscita]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createOSMStream } from 'osm-pbf-parser-node';
import { PNG } from 'pngjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PBF = path.join(HERE, 'data', 'nord-est-latest.osm.pbf');
const DEM_DIR = path.join(HERE, 'data', 'rilievo', '12');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(HERE, 'out', 'rilievo', 'sentieri-nordest.bin.gz');
const BBOX = [10.25, 44.75, 13.25, 47.25];
const SIMPLIFY_M = 0.5; // come la mappa disegnata: con 4 m percorsi e tracce riparate tagliavano le curve (difetto 129)

// Tipo: 0 sentiero, 1 carrareccia, 2 strada minore, 3 strada principale, 4 via ferrata
const KIND = {
  path: 0, footway: 0, bridleway: 0, steps: 0,
  track: 1,
  unclassified: 2, residential: 2, service: 2, living_street: 2, pedestrian: 2, cycleway: 2,
  tertiary: 3, secondary: 3, tertiary_link: 3, secondary_link: 3,
  via_ferrata: 4,
};
const SAC = {
  hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3,
  alpine_hiking: 4, demanding_alpine_hiking: 5, difficult_alpine_hiking: 6,
};
// Fondo: 0 sconosciuto, 1 asfalto, 2 sterrato, 3 roccia/ghiaione
const PAVED = new Set(['asphalt', 'paved', 'concrete', 'paving_stones', 'sett', 'cobblestone', 'concrete:plates']);
const UNPAVED = new Set(['gravel', 'compacted', 'fine_gravel', 'dirt', 'ground', 'earth', 'grass', 'unpaved', 'mud', 'sand', 'woodchips', 'pebblestone']);
const ROUGH = new Set(['rock', 'stone', 'scree', 'bare_rock', 'rocky']);

function classify(t) {
  if (!t.highway || t.area === 'yes') return null;
  if (t.foot === 'no' || ((t.access === 'no' || t.access === 'private') && !['yes', 'designated', 'permissive'].includes(t.foot))) {
    if (t.highway !== 'track' && t.highway !== 'path') return null;
  }
  let kind = KIND[t.highway];
  if (kind === undefined) return null;
  if (t.via_ferrata_scale || t.climbing === 'via_ferrata') kind = 4;
  const sac = kind === 4 ? Math.max(SAC[t.sac_scale] || 0, 5) : (SAC[t.sac_scale] || 0);
  let surf = 0;
  if (PAVED.has(t.surface)) surf = 1;
  else if (UNPAVED.has(t.surface)) surf = 2;
  else if (ROUGH.has(t.surface)) surf = 3;
  else if (!t.surface && (kind === 3 || (kind === 2 && t.highway !== 'service'))) surf = 1;
  else if (!t.surface && t.tracktype === 'grade1') surf = 1;
  else if (!t.surface && t.tracktype) surf = 2;
  return { kind, sac, surf, ref: (t.ref || '').slice(0, 20) };
}

// --- Passo 1: le vie da tenere e i nodi che servono ---
console.log('Passo 1: vie…');
let t0 = Date.now();
const ways = []; // { id, refs: number[], attr, refIdx }
const relRef = new Map(); // id via -> numero del sentiero
const refTable = [''];
const refIndex = new Map();
let nodeIds = new Float64Array(1 << 24);
let nodeIdCount = 0;
for await (const item of createOSMStream(PBF, { withInfo: false, withTags: { node: false, way: true, relation: true } })) {
  if (item.type === 'relation') {
    // I numeri dei sentieri (CAI, AVS…) stanno sulle relazioni route=hiking, non sulle vie
    const t = item.tags || {};
    if (t.type === 'route' && (t.route === 'hiking' || t.route === 'foot') && t.ref) {
      for (const m of item.members) if (m.type === 'way' && !relRef.has(m.ref)) relRef.set(m.ref, String(t.ref).slice(0, 20));
    }
    continue;
  }
  if (item.type !== 'way') continue;
  const c = classify(item.tags || {});
  if (!c || item.refs.length < 2) continue;
  ways.push({ id: item.id, ref: c.ref, refs: item.refs, attr: c.kind | (c.sac << 3) | (c.surf << 6), refIdx: 0 });
  for (const r of item.refs) {
    if (nodeIdCount === nodeIds.length) { const n = new Float64Array(nodeIds.length * 2); n.set(nodeIds); nodeIds = n; }
    nodeIds[nodeIdCount++] = r;
  }
}
for (const w of ways) {
  // per i sentieri vale il numero della relazione; per le strade il ref della via (SS, SP…)
  const ref = relRef.get(w.id) || ((w.attr & 7) >= 2 && (w.attr & 7) <= 3 ? w.ref : '') || '';
  if (!ref) continue;
  let idx = refIndex.get(ref);
  if (idx === undefined) { idx = refTable.length; refTable.push(ref); refIndex.set(ref, idx); }
  w.refIdx = idx;
}
console.log(`  ${ways.length} vie, ${relRef.size} vie con numero di sentiero, ${nodeIdCount} riferimenti, ${((Date.now() - t0) / 1000) | 0} s`);

// id unici e ordinati, per la ricerca binaria
let ids = nodeIds.subarray(0, nodeIdCount).sort();
let u = 0;
for (let i = 0; i < ids.length; i++) if (i === 0 || ids[i] !== ids[i - 1]) ids[u++] = ids[i];
ids = ids.slice(0, u);
nodeIds = null;
const find = (id) => {
  let lo = 0, hi = ids.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; const v = ids[m]; if (v === id) return m; if (v < id) lo = m + 1; else hi = m - 1; }
  return -1;
};
console.log(`  ${ids.length} nodi distinti`);

// --- Passo 2: coordinate dei nodi ---
console.log('Passo 2: nodi…');
t0 = Date.now();
const lat = new Float64Array(ids.length).fill(NaN);
const lon = new Float64Array(ids.length);
for await (const item of createOSMStream(PBF, { withInfo: false, withTags: false })) {
  if (item.type !== 'node') { if (item.type === 'way') break; continue; }
  const i = find(item.id);
  if (i >= 0) { lat[i] = item.lat; lon[i] = item.lon; }
}
console.log(`  ${((Date.now() - t0) / 1000) | 0} s`);

// --- Quote dal rilievo (Terrarium z12, bilineare) ---
const demCache = new Map();
function demTile(x, y) {
  const k = x * 10000 + y;
  if (demCache.has(k)) return demCache.get(k);
  const f = path.join(DEM_DIR, String(x), `${y}.png`);
  let px = null;
  if (fs.existsSync(f)) px = PNG.sync.read(fs.readFileSync(f)).data;
  if (demCache.size > 1600) demCache.delete(demCache.keys().next().value);
  demCache.set(k, px);
  return px;
}
function elevation(la, lo) {
  const n = 2 ** 12;
  const fx = ((lo + 180) / 360) * n * 256;
  const r = (la * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * 256;
  const sample = (gx, gy) => {
    const tx = Math.floor(gx / 256), ty = Math.floor(gy / 256);
    const px = demTile(tx, ty);
    if (!px) return 0;
    const o = ((gy - ty * 256) * 256 + (gx - tx * 256)) * 4;
    return px[o] * 256 + px[o + 1] + px[o + 2] / 256 - 32768;
  };
  const x0 = Math.floor(fx - 0.5), y0 = Math.floor(fy - 0.5);
  const dx = fx - 0.5 - x0, dy = fy - 0.5 - y0;
  const a = sample(x0, y0), b = sample(x0 + 1, y0), c = sample(x0, y0 + 1), d = sample(x0 + 1, y0 + 1);
  return (a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy;
}

const inBox = (i) => !Number.isNaN(lat[i]) && lon[i] >= BBOX[0] && lon[i] <= BBOX[2] && lat[i] >= BBOX[1] && lat[i] <= BBOX[3];
const R = 6371008.8;
const dist = (la1, lo1, la2, lo2) => {
  const p = Math.PI / 180;
  const x = (lo2 - lo1) * p * Math.cos(((la1 + la2) / 2) * p);
  const y = (la2 - la1) * p;
  return Math.sqrt(x * x + y * y) * R;
};

// --- Incroci: nodi usati da più vie, o estremi di via ---
console.log('Incroci…');
const use = new Uint8Array(ids.length);
for (const w of ways) {
  for (let k = 0; k < w.refs.length; k++) {
    const i = find(w.refs[k]);
    w.refs[k] = i; // da id OSM a indice
    if (i < 0) continue;
    const end = k === 0 || k === w.refs.length - 1;
    use[i] = Math.min(255, use[i] + (end ? 2 : 1));
  }
}

// --- Tratti tra incroci ---
console.log('Tratti…');
const vertexOf = new Int32Array(ids.length).fill(-1);
const vLat = [], vLon = [];
const vertex = (i) => {
  if (vertexOf[i] < 0) { vertexOf[i] = vLat.length; vLat.push(Math.round(lat[i] * 1e6)); vLon.push(Math.round(lon[i] * 1e6)); }
  return vertexOf[i];
};
const eFrom = [], eTo = [], eLen = [], eUp = [], eDown = [], eAttr = [], eRef = [], ePtStart = [0];
const pts = [];

function simplify(seq) { // Douglas-Peucker in metri, seq = [[lat, lon], ...]
  if (seq.length < 3) return seq;
  const keep = new Uint8Array(seq.length); keep[0] = keep[seq.length - 1] = 1;
  const p = Math.PI / 180, cl = Math.cos(seq[0][0] * p);
  const X = seq.map(s => s[1] * p * cl * R), Y = seq.map(s => s[0] * p * R);
  const stack = [[0, seq.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bd = 0;
    const dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      // anello: gli estremi coincidono, conta la distanza dal punto (difetto 131: gli anelli perdevano la forma)
      const d = L > 0.01 ? Math.abs(dy * (X[i] - X[a]) - dx * (Y[i] - Y[a])) / L : Math.hypot(X[i] - X[a], Y[i] - Y[a]);
      if (d > bd) { bd = d; best = i; }
    }
    if (bd > SIMPLIFY_M) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return seq.filter((_, i) => keep[i]);
}

function emit(seq, attr, refIdx, a, b) {
  // seq: indici nodo dal vertice a al vertice b
  let len = 0, up = 0, down = 0;
  let prevE = elevation(lat[seq[0]], lon[seq[0]]), base = prevE;
  for (let k = 1; k < seq.length; k++) {
    const i0 = seq[k - 1], i1 = seq[k];
    const d = dist(lat[i0], lon[i0], lat[i1], lon[i1]);
    len += d;
    // ogni 25 m un campione di quota; isteresi di 8 m contro il rumore del rilievo (celle di ~25 m)
    const steps = Math.max(1, Math.ceil(d / 25));
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      const e = elevation(lat[i0] + (lat[i1] - lat[i0]) * f, lon[i0] + (lon[i1] - lon[i0]) * f);
      if (e - base > 8) { up += e - base; base = e; } else if (base - e > 8) { down += base - e; base = e; }
      prevE = e;
    }
  }
  // il dislivello rimasto sotto l'isteresi alla fine del tratto
  if (prevE - base > 0) up += prevE - base; else down += base - prevE;
  const mids = simplify(seq.map(i => [lat[i], lon[i]])).slice(1, -1);
  // un tratto più lungo di 65 km non esiste qui; per sicurezza si limita
  eFrom.push(a); eTo.push(b);
  eLen.push(Math.min(65535, Math.round(len)));
  eUp.push(Math.min(65535, Math.round(up))); eDown.push(Math.min(65535, Math.round(down)));
  eAttr.push(attr); eRef.push(refIdx);
  for (const [la, lo] of mids) pts.push(Math.round(la * 1e6), Math.round(lo * 1e6));
  ePtStart.push(pts.length / 2);
}

for (const w of ways) {
  let seq = [];
  for (let k = 0; k < w.refs.length; k++) {
    const i = w.refs[k];
    if (i < 0 || !inBox(i)) { // fuori dal riquadro: si chiude il tratto
      if (seq.length >= 2) emit(seq, w.attr, w.refIdx, vertex(seq[0]), vertex(seq[seq.length - 1]));
      seq = [];
      continue;
    }
    if (seq.length && seq[seq.length - 1] === i) continue;
    seq.push(i);
    const isVertex = use[i] >= 2 && seq.length > 1;
    if (isVertex) {
      emit(seq, w.attr, w.refIdx, vertex(seq[0]), vertex(i));
      seq = [i];
    }
  }
  if (seq.length >= 2) emit(seq, w.attr, w.refIdx, vertex(seq[0]), vertex(seq[seq.length - 1]));
}

const N = vLat.length, E = eFrom.length, P = pts.length / 2;
console.log(`  ${N} incroci, ${E} tratti, ${P} punti intermedi`);

// --- Scrittura ---
const refJson = Buffer.from(JSON.stringify(refTable));
const size = 24 + N * 8 + E * (4 + 4 + 2 + 2 + 2 + 1 + 2) + (E + 1) * 4 + P * 8 + refJson.length;
const buf = Buffer.alloc(size);
let o = 0;
buf.write('PXRN', o); o += 4;
for (const v of [1, N, E, P, refJson.length]) { buf.writeUInt32LE(v, o); o += 4; }
// array allineati: prima tutti quelli da 4 byte, poi 2, poi 1
const w32 = (arr, signed) => { for (const v of arr) { signed ? buf.writeInt32LE(v, o) : buf.writeUInt32LE(v, o); o += 4; } };
const w16 = (arr) => { for (const v of arr) { buf.writeUInt16LE(v, o); o += 2; } };
w32(vLat, true); w32(vLon, true);
w32(eFrom); w32(eTo); w32(ePtStart);
w32(pts, true);
w16(eLen); w16(eUp); w16(eDown); w16(eRef);
for (const v of eAttr) buf[o++] = v;
refJson.copy(buf, o); o += refJson.length;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const gz = zlib.gzipSync(buf.subarray(0, o), { level: 9 });
fs.writeFileSync(OUT, gz);
console.log(`Scritto ${OUT}: ${(o / 1e6).toFixed(1)} MB, compresso ${(gz.length / 1e6).toFixed(1)} MB`);

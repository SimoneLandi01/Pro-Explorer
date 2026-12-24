// Crea public/data/nomi-nordest.json: l'elenco dei nomi (cime, passi, laghi, valli, paesi, torrenti,
// impianti, ferrate...) per la ricerca senza rete. I nomi arrivano dalla mappa Montagna già generata.
//
// Uso: node scripts/build-names.mjs [file.pmtiles]
import { open, stat, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { PMTiles } from 'pmtiles';
import { PNG } from 'pngjs';
import { VectorTile } from '@mapbox/vector-tile';
import * as PbfModule from 'pbf';

const Pbf = PbfModule.default ?? PbfModule.PbfReader ?? PbfModule.Pbf;
const MAP = process.argv[2] || 'maps-build/out/itinerari/montagna-nordest.pmtiles';
const OUT = 'public/data/nomi-nordest.json';
const DEM_DIR = 'maps-build/data/rilievo/12';   // rilievo già scaricato (vedi maps-build/build-terrain.mjs)
const Z = 14;

// Tipi salvati. L'app li traduce in etichette (services/nameIndex.ts): aggiungere solo in fondo.
const KINDS = ['peak', 'saddle', 'city', 'town', 'village', 'hamlet', 'locality', 'isolated_dwelling',
  'lake', 'valley', 'ridge', 'cliff', 'river', 'stream', 'canal', 'station', 'aerialway', 'ferrata', 'path',
  'spring', 'water', 'cave', 'camp', 'viewpoint', 'climbing', 'picnic', 'parking', 'shelter', 'cross',
  'church', 'hotel', 'restaurant', 'cafe', 'bar', 'info', 'takeoff'];
const POI_KIND = { lift: 'station' };
// Nomi usati da tutti ma assenti in OpenStreetMap
const ALIASES = { 'peak|Punta Penia': 'Marmolada - Punta Penia' };

const file = await open(MAP, 'r');
const source = {
  getKey: () => MAP,
  getBytes: async (offset, length) => {
    const buf = Buffer.alloc(length);
    const { bytesRead } = await file.read(buf, 0, length, offset);
    return { data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + bytesRead) };
  },
};
const pm = new PMTiles(source);
const header = await pm.getHeader();

const n = 2 ** Z;
const lngToX = lng => ((lng + 180) / 360) * n;
const latToY = lat => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
const xToLng = x => (x / n) * 360 - 180;
const yToLat = y => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;

const points = [];           // { name, kind, x, y, ele }
const lines = new Map();     // «tipo|nome» -> pezzi di linea { tx, ty, x, y, len }

const cleanName = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const addPoint = (feature, extent, tx, ty, kind) => {
  const rawName = cleanName(feature.properties.name);
  const name = ALIASES[`${kind}|${rawName}`] || rawName;
  if (!name || !KINDS.includes(kind)) return;
  const p = feature.loadGeometry()[0]?.[0];
  // I punti nel bordo di una tessera sono ripetuti in quella vicina
  if (!p || p.x < 0 || p.y < 0 || p.x >= extent || p.y >= extent) return;
  const ele = Number(feature.properties.ele);
  points.push({ name, kind, x: tx + p.x / extent, y: ty + p.y / extent, ele: ele > 0 && ele < 4900 ? Math.round(ele) : 0 });
};
const addLine = (feature, extent, tx, ty, kind) => {
  const name = cleanName(feature.properties.name);
  if (!name || !KINDS.includes(kind)) return;
  const key = `${kind}|${name}`;
  if (!lines.has(key)) lines.set(key, []);
  for (const ring of feature.loadGeometry()) {
    let len = 0;
    for (let i = 1; i < ring.length; i++) len += Math.hypot(ring[i].x - ring[i - 1].x, ring[i].y - ring[i - 1].y);
    const mid = ring[Math.floor(ring.length / 2)];
    lines.get(key).push({ tx, ty, x: tx + mid.x / extent, y: ty + mid.y / extent, len: len / extent });
  }
};

const each = (tile, layerName, fn) => {
  const layer = tile.layers[layerName];
  if (layer) for (let i = 0; i < layer.length; i++) fn(layer.feature(i), layer.extent);
};

const x0 = Math.floor(lngToX(header.minLon)), x1 = Math.floor(lngToX(header.maxLon));
const y0 = Math.floor(latToY(header.maxLat)), y1 = Math.floor(latToY(header.minLat));
let tiles = 0;
for (let tx = x0; tx <= x1; tx++) {
  for (let ty = y0; ty <= y1; ty++) {
    const res = await pm.getZxy(Z, tx, ty);
    if (!res) continue;
    tiles++;
    const tile = new VectorTile(new Pbf(new Uint8Array(res.data)));
    each(tile, 'peaks', (f, e) => addPoint(f, e, tx, ty, f.properties.kind));
    each(tile, 'places', (f, e) => addPoint(f, e, tx, ty, f.properties.kind));
    each(tile, 'pois', (f, e) => addPoint(f, e, tx, ty, POI_KIND[f.properties.kind] || f.properties.kind));
    each(tile, 'waterway', (f, e) => addLine(f, e, tx, ty, f.properties.kind));
    each(tile, 'natural_lines', (f, e) => addLine(f, e, tx, ty, f.properties.kind === 'arete' ? 'ridge' : f.properties.kind));
    each(tile, 'aerialway', (f, e) => addLine(f, e, tx, ty, 'aerialway'));
    each(tile, 'roads', (f, e) => {
      if (f.properties.kind === 'ferrata') addLine(f, e, tx, ty, 'ferrata');
      else if (f.properties.kind === 'path' && !f.properties.detail) addLine(f, e, tx, ty, 'path');
    });
  }
}
await file.close();

// Una linea lunga (torrente, valle, sentiero) è spezzata in molte tessere: i pezzi con lo stesso nome
// in tessere vicine (fino a 2 di distanza, ~3 km) diventano una voce sola, nel pezzo più centrale.
for (const [key, parts] of lines) {
  const sep = key.indexOf('|');
  const kind = key.slice(0, sep), name = key.slice(sep + 1);
  const byTile = new Map();
  parts.forEach(p => {
    const k = `${p.tx},${p.ty}`;
    if (!byTile.has(k)) byTile.set(k, []);
    byTile.get(k).push(p);
  });
  const seen = new Set();
  for (const start of byTile.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const queue = [start], group = [];
    while (queue.length) {
      const k = queue.pop();
      group.push(...byTile.get(k));
      const [tx, ty] = k.split(',').map(Number);
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
        const nk = `${tx + dx},${ty + dy}`;
        if (byTile.has(nk) && !seen.has(nk)) { seen.add(nk); queue.push(nk); }
      }
    }
    const total = group.reduce((s, p) => s + p.len, 0) || 1;
    const cx = group.reduce((s, p) => s + p.x * p.len, 0) / total;
    const cy = group.reduce((s, p) => s + p.y * p.len, 0) / total;
    const best = group.reduce((a, b) => (Math.hypot(a.x - cx, a.y - cy) <= Math.hypot(b.x - cx, b.y - cy) ? a : b));
    points.push({ name, kind, x: best.x, y: best.y, ele: 0 });
  }
}

// Doppioni: stesso nome e stesso tipo entro 1 km. Vince la voce con la quota.
points.sort((a, b) => b.ele - a.ele);
const kept = new Map();
const out = [];
for (const p of points) {
  const lat = yToLat(p.y), lng = xToLng(p.x);
  const key = `${p.kind}|${p.name.toLowerCase()}`;
  const same = kept.get(key) || [];
  const kmLng = 111.32 * Math.cos((lat * Math.PI) / 180);
  if (same.some(q => Math.hypot((q.lat - lat) * 111.32, (q.lng - lng) * kmLng) < 1)) continue;
  same.push({ lat, lng });
  kept.set(key, same);
  const row = [p.name, KINDS.indexOf(p.kind), Math.round(lat * 1e5), Math.round(lng * 1e5)];
  if (p.ele) row.push(p.ele);
  out.push(row);
}

// Quota dal rilievo (Terrarium z12, bilineare) dove OpenStreetMap non la dice.
// Si va tassello per tassello, così ne resta in memoria uno alla volta.
const demPixel = (px, x, y) => {
  const i = (Math.min(255, y) * 256 + Math.min(255, x)) * 4;
  return px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768;
};
const byDemTile = new Map();
for (const row of out) {
  if (row.length > 4 && row[1] === KINDS.indexOf('peak')) continue; // torri e cime possono superare il rilievo
  const x = lngToX(row[3] / 1e5) / 4, y = latToY(row[2] / 1e5) / 4;
  const k = `${Math.floor(x)}/${Math.floor(y)}`;
  if (!byDemTile.has(k)) byDemTile.set(k, []);
  byDemTile.get(k).push({ row, u: (x % 1) * 256, v: (y % 1) * 256 });
}
let withoutEle = 0, wrongEle = 0;
for (const [k, items] of byDemTile) {
  const f = `${DEM_DIR}/${k}.png`;
  if (!existsSync(f)) { withoutEle += items.length; continue; }
  const px = PNG.sync.read(readFileSync(f)).data;
  for (const { row, u, v } of items) {
    // Quota scritta in OSM fuori di oltre 60 m da tutto il terreno entro 100 m: è sbagliata (stessa regola di build-poi-data.mjs)
    if (row.length > 4) {
      const cx = Math.floor(u), cy = Math.floor(v);
      let lo = Infinity, hi = -Infinity;
      for (let b = Math.max(0, cy - 4); b <= Math.min(255, cy + 4); b++) for (let a = Math.max(0, cx - 4); a <= Math.min(255, cx + 4); a++) {
        const q = demPixel(px, a, b);
        lo = Math.min(lo, q); hi = Math.max(hi, q);
      }
      if (row[4] > lo - 60 && row[4] < hi + 60) continue;
      console.log(`quota OSM scartata: ${KINDS[row[1]]} ${row[0]} ${row[4]} (terreno ${Math.round(lo)}-${Math.round(hi)} m)`);
      row.length = 4; wrongEle++;
    }
    const x = Math.max(0, u - 0.5), y = Math.max(0, v - 0.5);
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const ele = Math.round(
      (demPixel(px, x0, y0) * (1 - fx) + demPixel(px, x0 + 1, y0) * fx) * (1 - fy) +
      (demPixel(px, x0, y0 + 1) * (1 - fx) + demPixel(px, x0 + 1, y0 + 1) * fx) * fy
    );
    if (ele > 0 && ele < 4900) row.push(ele, 1); else withoutEle++; // 1 = quota stimata dal rilievo, non scritta in OSM (la salta controlla-rilievo.py)
  }
}
out.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]));

const meta = {
  source: 'OpenStreetMap (mappa Montagna)', license: 'ODbL', builtAt: new Date().toISOString(),
  bbox: { south: header.minLat, west: header.minLon, north: header.maxLat, east: header.maxLon }, count: out.length,
};
await writeFile(OUT, JSON.stringify({ meta, kinds: KINDS, names: out }));
const counts = {};
out.forEach(r => { const k = KINDS[r[1]]; counts[k] = (counts[k] || 0) + 1; });
console.log(`Tessere ${tiles}, nomi ${out.length}, ${((await stat(OUT)).size / 1e6).toFixed(2)} MB`);
console.log(JSON.stringify(counts));
console.log(`Senza quota: ${withoutEle}, quote OSM scartate: ${wrongEle}`);

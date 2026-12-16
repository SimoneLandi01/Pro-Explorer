// Crea l'archivio offline del rilievo (rilievo-nordest.pmtiles) per curve di livello,
// ombreggiatura, pendenze ed esposizione.
// Fonte: AWS Terrain Tiles (formato Terrarium), dati aperti del Registry of Open Data di AWS
// (Mapzen; fonti SRTM, EU-DEM e altre: vedi https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
//
// Uso: node maps-build/build-terrain.mjs [zoomMax]   (default 12)
// Le tessere scaricate restano in maps-build/data/terrarium/ e non vengono riscaricate.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { zxyToTileId } from 'pmtiles';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(HERE, 'data', 'terrarium');
const OUT = path.join(HERE, 'out', 'rilievo-nordest.pmtiles');

// Stesso riquadro della mappa e dei dati POI: ovest, sud, est, nord
const BBOX = [10.25, 44.75, 13.25, 47.25];
const MIN_ZOOM = 8;
const MAX_ZOOM = Number(process.argv[2] || 12);
const WORKERS = 8;
const URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

const tiles = [];
for (let z = MIN_ZOOM; z <= MAX_ZOOM; z++) {
  const x0 = lon2x(BBOX[0], z), x1 = lon2x(BBOX[2], z);
  const y0 = lat2y(BBOX[3], z), y1 = lat2y(BBOX[1], z);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push({ z, x, y });
}
console.log(`Tessere da preparare: ${tiles.length} (zoom ${MIN_ZOOM}-${MAX_ZOOM})`);

const fetchTile = async ({ z, x, y }) => {
  const file = path.join(CACHE_DIR, String(z), String(x), `${y}.png`);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(URL(z, x, y), { headers: { 'User-Agent': 'MountPro-data-build/1.0' } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      return buf;
    } catch (e) {
      if (attempt === 4) throw new Error(`${z}/${x}/${y}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
};

const data = new Map();
let done = 0;
const queue = [...tiles];
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const buf = await fetchTile(t);
      if (buf) data.set(zxyToTileId(t.z, t.x, t.y), buf);
      if (++done % 200 === 0) console.log(`  ${done}/${tiles.length}`);
    }
  }),
);

// --- Scrittura PMTiles v3 (directory radice unica, tessere non compresse: sono già PNG) ---
const writeVarint = (arr, n) => {
  while (n >= 0x80) {
    arr.push((n % 0x80) | 0x80);
    n = Math.floor(n / 0x80);
  }
  arr.push(n);
};

const ids = [...data.keys()].sort((a, b) => a - b);
const entries = [];
let offset = 0;
for (const id of ids) {
  const len = data.get(id).length;
  entries.push({ id, offset, length: len });
  offset += len;
}
const tileDataLength = offset;

const dirBytes = [];
writeVarint(dirBytes, entries.length);
let last = 0;
for (const e of entries) { writeVarint(dirBytes, e.id - last); last = e.id; }
for (const _ of entries) writeVarint(dirBytes, 1); // run length
for (const e of entries) writeVarint(dirBytes, e.length);
entries.forEach((e, i) => {
  const prev = entries[i - 1];
  writeVarint(dirBytes, i > 0 && e.offset === prev.offset + prev.length ? 0 : e.offset + 1);
});
const rootDir = zlib.gzipSync(Buffer.from(dirBytes));

const metadata = zlib.gzipSync(
  Buffer.from(
    JSON.stringify({
      name: 'MountPro rilievo Nord-Est',
      format: 'png',
      encoding: 'terrarium',
      attribution: 'Terrain Tiles: Mapzen / AWS Open Data (SRTM, EU-DEM, altri)',
      builtAt: new Date().toISOString(),
    }),
  ),
);

const HEADER = 127;
if (HEADER + rootDir.length > 16384) throw new Error('Directory troppo grande per la radice unica');
const rootOff = HEADER;
const metaOff = rootOff + rootDir.length;
const dataOff = metaOff + metadata.length;

const h = Buffer.alloc(HEADER);
h.write('PMTiles', 0, 'latin1');
h.writeUInt8(3, 7);
const u64 = (pos, v) => h.writeBigUInt64LE(BigInt(v), pos);
u64(8, rootOff); u64(16, rootDir.length);
u64(24, metaOff); u64(32, metadata.length);
u64(40, 0); u64(48, 0); // nessuna directory foglia
u64(56, dataOff); u64(64, tileDataLength);
u64(72, entries.length); u64(80, entries.length); u64(88, entries.length);
h.writeUInt8(1, 96); // clustered
h.writeUInt8(2, 97); // compressione interna: gzip
h.writeUInt8(1, 98); // compressione tessere: nessuna
h.writeUInt8(2, 99); // tipo: png
h.writeUInt8(MIN_ZOOM, 100);
h.writeUInt8(MAX_ZOOM, 101);
h.writeInt32LE(Math.round(BBOX[0] * 1e7), 102);
h.writeInt32LE(Math.round(BBOX[1] * 1e7), 106);
h.writeInt32LE(Math.round(BBOX[2] * 1e7), 110);
h.writeInt32LE(Math.round(BBOX[3] * 1e7), 114);
h.writeUInt8(10, 118);
h.writeInt32LE(Math.round(((BBOX[0] + BBOX[2]) / 2) * 1e7), 119);
h.writeInt32LE(Math.round(((BBOX[1] + BBOX[3]) / 2) * 1e7), 123);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const fd = fs.openSync(OUT, 'w');
fs.writeSync(fd, h);
fs.writeSync(fd, rootDir);
fs.writeSync(fd, metadata);
for (const id of ids) fs.writeSync(fd, data.get(id));
fs.closeSync(fd);
console.log(`Scritto ${OUT}: ${entries.length} tessere, ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB`);

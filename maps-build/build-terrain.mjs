// Crea l'archivio offline del rilievo (rilievo-nordest.pmtiles) per curve di livello,
// ombreggiatura, pendenze ed esposizione.
// Fonte: Mapterhorn (formato Terrarium, tessere WebP da 512), dal 24/12/2026: prima AWS Terrain Tiles, sbagliato
// di 100-300 m su torri e pareti (vedi docs/rilievo-quote.md). Fonti e licenze: https://mapterhorn.com/attribution
// Ogni tessera da 512 diventa una PNG da 256 dello stesso zoom (il formato che l'app legge), con la media di 4 punti:
// Mapterhorn arrotonda le quote (al metro a zoom 11), la media dal dettaglio doppio le rende di nuovo lisce.
//
// Uso: node maps-build/build-terrain.mjs [zoomMax]   (default 12)
// Le tessere scaricate restano in maps-build/data/mapterhorn/ e non vengono riscaricate.
// Le vecchie di AWS in data/terrarium/ servono solo al confronto (controlla-rilievo.py) e alle prove della neve.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { zxyToTileId } from 'pmtiles';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(HERE, 'data', 'mapterhorn');
const PNG_DIR = path.join(HERE, 'data', 'rilievo');
const OUT = path.join(HERE, 'out', 'rilievo', 'rilievo-nordest.pmtiles');

// Stesso riquadro della mappa e dei dati POI: ovest, sud, est, nord
const BBOX = [10.25, 44.75, 13.25, 47.25];
const MIN_ZOOM = 8;
const MAX_ZOOM = Number(process.argv[2] || 12);
const WORKERS = 8;
const URL = (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;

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

/** Tessera da 512, scaricata una volta sola */
const fetchTile = async ({ z, x, y }) => {
  const file = path.join(CACHE_DIR, String(z), String(x), `${y}.webp`);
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
const missing = [];
// Buchi della fonte trovati da controlla-rilievo.py: pixel dello zoom massimo da sostituire; gli zoom più bassi
// si rifanno dalla media dei 4 pixel sotto
const FIX_FILE = path.join(HERE, 'rilievo-correzioni.json');
const fixes = new Map(); // "z/x/y" -> Map(indice pixel -> quota)
const setFix = (z, X, Y, v) => {
  const k = `${z}/${X >> 8}/${Y >> 8}`;
  if (!fixes.has(k)) fixes.set(k, new Map());
  fixes.get(k).set((Y & 255) * 256 + (X & 255), v);
};
const fixPixels = MAX_ZOOM === 12 && fs.existsSync(FIX_FILE) ? JSON.parse(fs.readFileSync(FIX_FILE, 'utf8')).pixel : [];
for (const [X, Y, v] of fixPixels) setFix(MAX_ZOOM, X, Y, v + 32768);
const kept = new Map(); // quote dei tasselli corretti, per rifare gli zoom sotto
const STEP = 8; // quote a passi di 1/8 di metro: più fini non servono e il file cresce
const run = (queue) => Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const buf = await fetchTile(t);
      if (!buf) { missing.push(`${t.z}/${t.x}/${t.y}`); continue; }
      const { data: px, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      if (info.width !== 512 || info.height !== 512 || info.channels !== 3) throw new Error(`${t.z}/${t.x}/${t.y}: ${info.width}x${info.height}`);
      const ele = new Float64Array(256 * 256);
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
        const i = (y * 512 + x) * 3;
        ele[(y >> 1) * 256 + (x >> 1)] += (px[i] * 256 + px[i + 1] + px[i + 2] / 256) / 4;
      }
      const fix = fixes.get(`${t.z}/${t.x}/${t.y}`);
      if (fix) { for (const [i, v] of fix) ele[i] = v; kept.set(`${t.z}/${t.x}/${t.y}`, ele); }
      const out = Buffer.alloc(256 * 256 * 3);
      for (let i = 0; i < ele.length; i++) {
        const v = Math.round(ele[i] * STEP) / STEP, m = Math.floor(v);
        out[i * 3] = m >> 8; out[i * 3 + 1] = m & 255; out[i * 3 + 2] = (v - m) * 256;
      }
      const png = await sharp(out, { raw: { width: 256, height: 256, channels: 3 } }).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toBuffer();
      data.set(zxyToTileId(t.z, t.x, t.y), png);
      // Copia dello zoom massimo per build-trails, build-names e build-poi-data: stesse quote in tutta l'app
      if (t.z === MAX_ZOOM) {
        fs.mkdirSync(path.join(PNG_DIR, String(t.z), String(t.x)), { recursive: true });
        fs.writeFileSync(path.join(PNG_DIR, String(t.z), String(t.x), `${t.y}.png`), png);
      }
      if (++done % 400 === 0) console.log(`  ${done}/${tiles.length}`);
    }
  }),
);
// Dallo zoom più alto in giù: le correzioni di uno zoom servono a quello sotto
for (let z = MAX_ZOOM; z >= MIN_ZOOM; z--) {
  await run(tiles.filter(t => t.z === z));
  for (const [k, fix] of fixes) {
    const [fz, fx, fy] = k.split('/').map(Number);
    if (fz !== z || z === MIN_ZOOM) continue;
    const ele = kept.get(k);
    for (const i of fix.keys()) {
      const x0 = (i & 255) & ~1, y0 = (i >> 8) & ~1;
      const mean = (ele[y0 * 256 + x0] + ele[y0 * 256 + x0 + 1] + ele[(y0 + 1) * 256 + x0] + ele[(y0 + 1) * 256 + x0 + 1]) / 4;
      setFix(z - 1, (fx * 256 + x0) >> 1, (fy * 256 + y0) >> 1, mean);
    }
  }
}
console.log(`Pixel corretti a zoom ${MAX_ZOOM}: ${fixPixels.length}`);
if (missing.length) throw new Error(`Tessere mancanti alla fonte: ${missing.join(', ')}`);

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
      attribution: 'Mapterhorn: Provincia di Trento (CC BY 2.5), Provincia di Bolzano (CC0), Regione Lombardia, TINITALY/INGV, BEV e Länder austriaci, ARSO (CC BY 4.0), Copernicus GLO-30',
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

// Crea l'archivio offline del rilievo (rilievo-nordest.pmtiles) per curve di livello,
// ombreggiatura, pendenze ed esposizione.
// Fonte: Mapterhorn (formato Terrarium, tessere WebP da 512), dal 24/12/2026: prima AWS Terrain Tiles, sbagliato
// di 100-300 m su torri e pareti (vedi docs/rilievo-quote.md). Fonti e licenze: https://mapterhorn.com/attribution
// Ogni tessera da 512 diventa una PNG da 256 dello stesso zoom (il formato che l'app legge), con la media di 4 punti:
// Mapterhorn arrotonda le quote (al metro a zoom 11), la media dal dettaglio doppio le rende di nuovo lisce.
//
// Zoom 13 (13 m) e 14 (6,6 m): gli stessi dati senza media, dalle tessere da 512 degli zoom 12 e 13 (scarica-fine.mjs 13).
// Zoom 14 (6,6 m) ovunque la fonte ce l'ha, pianura compresa (decisione del 24/12/2026: conta la precisione, non il peso). Dove la
// fonte non arriva l'app ricava la tessera da quella sopra (services/demUpscale.ts). FINE_LIMIT sopra 0 scarta le tessere che
// cambiano meno di quei metri.
// Uso: node maps-build/build-terrain.mjs [zoomMax]   (default 12, più 13 e 14; con --solo-12 il file di prima)
// Le tessere scaricate restano in maps-build/data/mapterhorn/ e non vengono riscaricate.
// Le vecchie di AWS in data/terrarium/ servono solo al confronto (controlla-rilievo.py) e alle prove della neve.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { zxyToTileId } from 'pmtiles';
import sharp from 'sharp';
import { upscaleQuarter } from '../services/demUpscale.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(HERE, 'data', 'mapterhorn');
const PNG_DIR = path.join(HERE, 'data', 'rilievo');
const OUT = path.join(HERE, 'out', 'rilievo', 'rilievo-nordest.pmtiles');

// Stesso riquadro della mappa e dei dati POI: ovest, sud, est, nord
const BBOX = [10.25, 44.75, 13.25, 47.25];
const MIN_ZOOM = 8;
const MAX_ZOOM = Number(process.argv[2]) || 12;
const FINE = MAX_ZOOM === 12 && !process.argv.includes('--solo-12');
const TOP_ZOOM = FINE ? 14 : MAX_ZOOM;
const FINE_LIMIT = 0; // metri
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

// --- Zoom 13 e 14 ---
if (FINE) {
  const S = 512;
  const ele512 = async t => {
    const buf = await fetchTile(t);
    if (!buf) return null;
    const { data: px, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== S || info.height !== S || info.channels !== 3) throw new Error(`${t.z}/${t.x}/${t.y}: ${info.width}x${info.height}`);
    const e = new Float32Array(S * S);
    for (let i = 0; i < e.length; i++) e[i] = px[i * 3] * 256 + px[i * 3 + 1] + px[i * 3 + 2] / 256 - 32768;
    return e;
  };
  /** I buchi della fonte ci sono a ogni zoom: dentro i pixel corretti di zoom 12 si usa la quota corretta, interpolata */
  const good = new Map(fixPixels.map(([X, Y, v]) => [X * 2 ** 21 + Y, v]));
  // Orli dei buchi, visibili solo a 13 e 6,6 m (ripara-fine.py): quota pixel per pixel, tessera per tessera
  const rimFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rilievo-correzioni-fini.json');
  const rims = new Map();
  if (fs.existsSync(rimFile)) {
    const all = JSON.parse(fs.readFileSync(rimFile, 'utf8'));
    for (const z of [13, 14]) for (const [X, Y, v] of all[z]) {
      const key = `${z - 1}/${X >> 9}/${Y >> 9}`; // la tessera da 512 dello zoom sotto copre gli stessi pixel
      if (!rims.has(key)) rims.set(key, []);
      rims.get(key).push([(Y & 511) * S + (X & 511), v]);
    }
  }
  const patch = (e, t) => {
    if (!good.size) return 0;
    const k = 2 ** (t.z - 11); // pixel da 512 per pixel di zoom 12: 2 a zoom 12, 4 a zoom 13
    let n = 0;
    for (const [X, Y] of fixPixels) {
      const x0 = X * k - t.x * S, y0 = Y * k - t.y * S;
      if (x0 < 0 || y0 < 0 || x0 >= S || y0 >= S) continue;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const u = (i + 0.5) / k - 0.5, w = (j + 0.5) / k - 0.5, du = u < 0 ? -1 : 1, dw = w < 0 ? -1 : 1;
        const v00 = good.get(X * 2 ** 21 + Y), v10 = good.get((X + du) * 2 ** 21 + Y) ?? v00, v01 = good.get(X * 2 ** 21 + Y + dw) ?? v00, v11 = good.get((X + du) * 2 ** 21 + Y + dw) ?? v00;
        const a = Math.abs(u), b = Math.abs(w);
        e[(y0 + j) * S + x0 + i] = (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b; n++;
      }
    }
    for (const [i, v] of rims.get(`${t.z}/${t.x}/${t.y}`) ?? []) { e[i] = v; n++; }
    return n;
  };
  const webp = async (e, step) => {
    const out = Buffer.alloc(256 * 256 * 3), q = new Float32Array(256 * 256);
    for (let i = 0; i < q.length; i++) {
      const v = Math.round((e[i] + 32768) * step) / step, m = Math.floor(v);
      out[i * 3] = m >> 8; out[i * 3 + 1] = m & 255; out[i * 3 + 2] = (v - m) * 256; q[i] = v - 32768;
    }
    return { q, buf: await sharp(out, { raw: { width: 256, height: 256, channels: 3 } }).webp({ lossless: true, quality: 80, effort: 5 }).toBuffer() };
  };
  const quarter = (e, qx, qy) => { const o = new Float32Array(256 * 256); for (let y = 0; y < 256; y++) o.set(e.subarray((qy * 256 + y) * S + qx * 256, (qy * 256 + y) * S + qx * 256 + 256), y * 256); return o; };
  const queue = tiles.filter(t => t.z === 12), size = { 13: 0, 14: 0 }, count = { 13: 0, 14: 0 };
  let skipped = 0, fixed = 0, n = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const e12 = await ele512(t);
      if (!e12) throw new Error(`manca 12/${t.x}/${t.y}`);
      fixed += patch(e12, t);
      for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
        const p = { z: 13, x: t.x * 2 + qx, y: t.y * 2 + qy }, a = await webp(quarter(e12, qx, qy), 8);
        data.set(zxyToTileId(p.z, p.x, p.y), a.buf); size[13] += a.buf.length; count[13]++;
        const e13 = await ele512(p);
        if (!e13) continue; // fuori dalla fonte a questo dettaglio: basta lo zoom 13
        fixed += patch(e13, p);
        for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
          const fine = quarter(e13, sx, sy), up = upscaleQuarter(a.q, sx, sy);
          let worst = 0;
          for (let i = 0; i < fine.length; i++) { const d = Math.abs(fine[i] - up[i]); if (d > worst) worst = d; }
          if (worst < FINE_LIMIT) { skipped++; continue; }
          const b = await webp(fine, 4);
          data.set(zxyToTileId(14, p.x * 2 + sx, p.y * 2 + sy), b.buf); size[14] += b.buf.length; count[14]++;
        }
      }
      if (++n % 200 === 0) console.log(`  fine ${n}`);
    }
  }));
  console.log(`Zoom 13: ${count[13]} tessere, ${(size[13] / 1e6).toFixed(0)} MB. Zoom 14: ${count[14]}, ${(size[14] / 1e6).toFixed(0)} MB; ricavate dallo zoom 13: ${skipped}. Pixel corretti: ${fixed}`);
}

// --- Scrittura PMTiles v3 (tessere non compresse: sono già PNG o WebP; directory in foglie, la radice deve stare nei primi 16 KB) ---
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

/** Una directory: voci {id, offset, length, run}; run 0 = rimanda a una foglia */
const directory = list => {
  const b = [];
  let last = 0;
  writeVarint(b, list.length);
  for (const e of list) { writeVarint(b, e.id - last); last = e.id; }
  for (const e of list) writeVarint(b, e.run);
  for (const e of list) writeVarint(b, e.length);
  list.forEach((e, i) => { const p = list[i - 1]; writeVarint(b, i > 0 && e.offset === p.offset + p.length ? 0 : e.offset + 1); });
  return zlib.gzipSync(Buffer.from(b));
};
const LEAF = 2048, leaves = [], rootList = [];
let leafLength = 0;
for (let i = 0; i < entries.length; i += LEAF) {
  const leaf = directory(entries.slice(i, i + LEAF).map(e => ({ ...e, run: 1 })));
  rootList.push({ id: entries[i].id, offset: leafLength, length: leaf.length, run: 0 });
  leaves.push(leaf); leafLength += leaf.length;
}
const rootDir = directory(rootList);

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
const leafOff = metaOff + metadata.length;
const dataOff = leafOff + leafLength;

const h = Buffer.alloc(HEADER);
h.write('PMTiles', 0, 'latin1');
h.writeUInt8(3, 7);
const u64 = (pos, v) => h.writeBigUInt64LE(BigInt(v), pos);
u64(8, rootOff); u64(16, rootDir.length);
u64(24, metaOff); u64(32, metadata.length);
u64(40, leafOff); u64(48, leafLength);
u64(56, dataOff); u64(64, tileDataLength);
u64(72, entries.length); u64(80, entries.length); u64(88, entries.length);
h.writeUInt8(1, 96); // clustered
h.writeUInt8(2, 97); // compressione interna: gzip
h.writeUInt8(1, 98); // compressione tessere: nessuna
h.writeUInt8(2, 99); // tipo: png
h.writeUInt8(MIN_ZOOM, 100);
h.writeUInt8(TOP_ZOOM, 101);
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
for (const l of leaves) fs.writeSync(fd, l);
for (const id of ids) fs.writeSync(fd, data.get(id));
fs.closeSync(fd);
console.log(`Scritto ${OUT}: ${entries.length} tessere, ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB`);

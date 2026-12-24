// Copertura stimata di tutta la zona, per ogni rete: livello «Copertura del telefono» (docs/stima-segnale.md).
//   node scripts/antenne/copertura.mjs <rilievo-nordest.pmtiles> [--prova]
// Stesso calcolo della scheda di un punto (services/signalModel.ts). Uscita public/data/copertura.dat (gzip):
// un byte per cella, 2 bit per rete (0 assente … 3 buono, nell'ordine di NETWORKS), poi un bit per cella: dentro la zona.
// Le celle seguono la proiezione della mappa (zoom 10, circa 106 m), griglia in services/coverageGrid.ts.
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { estimateSignal, woodReader } from '../../services/signalModel.ts';
import { cellCenter, COVERAGE } from '../../services/coverageGrid.ts';
import { loadTerrain, reader } from './rilievo.mjs';

const LEVEL = { assente: 0, scarso: 1, debole: 2, buono: 3 };
const { cols, rows } = COVERAGE;

if (!isMainThread) {
  const { terrain, out, mask, sites, wood } = workerData;
  const elevations = reader(terrain), isWood = woodReader(wood);
  parentPort.on('message', async row => {
    if (row === null) return process.exit(0);
    for (let c = 0; c < cols; c++) {
      const i = row * cols + c;
      if (!mask[i]) continue;
      const r = await estimateSignal(cellCenter(c, row), sites, elevations, isWood);
      if (!Array.isArray(r)) continue;
      out[i] = r.reduce((v, n, k) => v | (LEVEL[n.level] << (2 * k)), 0);
    }
    parentPort.postMessage(row);
  });
} else {
  const test = process.argv.includes('--prova');
  const { sites } = JSON.parse(readFileSync('public/data/antenne.json', 'utf8'));
  const wood = new Uint8Array(new SharedArrayBuffer(3500 * 2910 / 8));
  wood.set(gunzipSync(readFileSync('public/data/bosco.dat')));
  const nw = cellCenter(0, 0), se = cellCenter(cols - 1, rows - 1);
  const terrain = await loadTerrain(process.argv[2], { west: nw.lng - 0.27, north: nw.lat + 0.19, east: se.lng + 0.27, south: se.lat - 0.19 });

  // Dentro Trentino, Alto Adige e Veneto: oltre il confine le antenne non sono note
  const polygons = JSON.parse(readFileSync('scripts/antenne/confini.json', 'utf8'));
  const mask = new Uint8Array(new SharedArrayBuffer(cols * rows));
  for (let r = 0; r < rows; r++) {
    const { lat } = cellCenter(0, r);
    for (const ring of polygons) {
      const cuts = [];
      for (let i = 1; i < ring.length; i++) {
        const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
        if ((y1 > lat) !== (y2 > lat)) cuts.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) for (let c = 0; c < cols; c++) { const { lng } = cellCenter(c, r); if (lng >= cuts[k] && lng < cuts[k + 1]) mask[r * cols + c] = 1; }
    }
  }

  const out = new Uint8Array(new SharedArrayBuffer(cols * rows));
  const todo = Array.from({ length: rows }, (_, r) => r).filter(r => !test || r % 100 === 50);
  const total = todo.length, start = Date.now();
  let done = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(14, availableParallelism() - 4)) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { terrain, out, mask, sites, wood } });
    const next = () => w.postMessage(todo.length ? todo.shift() : null);
    w.on('message', () => { if (++done % 100 === 0) console.log(`${done}/${total} righe, ${Math.round((Date.now() - start) / 1000)} s`); next(); });
    w.on('error', reject); w.on('exit', resolve);
    next();
  })));
  const cells = mask.reduce((a, b) => a + b, 0);
  console.log(`${done} righe in ${((Date.now() - start) / 1000).toFixed(0)} s, celle dentro la zona ${cells}`);
  if (test) {
    // Una riga ogni 100, confrontata con il file in uso: con lo stesso rilievo le differenze devono essere zero
    const now = gunzipSync(readFileSync('public/data/copertura.dat'));
    let n = 0, diff = 0;
    for (let r = 50; r < rows; r += 100) for (let i = r * cols; i < (r + 1) * cols; i++) if (mask[i]) { n++; if (out[i] !== now[i]) diff++; }
    console.log(`celle confrontate ${n}, diverse dal file in uso ${diff}`);
  } else {
    const bits = new Uint8Array(Math.ceil(cols * rows / 8));
    mask.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7); });
    const gz = gzipSync(Buffer.concat([out, bits]), { level: 9 });
    writeFileSync('public/data/copertura.dat', gz);
    // Con quale rilievo è fatta: tests/copertura.test.ts la confronta con quello che scarica l'app (difetto 100)
    writeFileSync('scripts/antenne/copertura-fatta.json', JSON.stringify({ rilievoByte: statSync(process.argv[2]).size, copertura: createHash('sha256').update(gz).digest('hex') }) + '\n');
    ['TIM', 'Vodafone', 'WindTre', 'Iliad'].forEach((n, k) => { const c = [0, 0, 0, 0]; out.forEach((v, i) => mask[i] && c[(v >> (2 * k)) & 3]++); console.log(n, c.map((x, i) => `${['assente', 'scarso', 'debole', 'buono'][i]} ${(100 * x / cells).toFixed(0)}%`).join(' ')); });
    console.log(`${(gz.length / 1024).toFixed(0)} KB`);
  }
}

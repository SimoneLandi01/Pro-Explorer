// Mappa leggera dei boschi (sì/no, celle di circa 60 m) per la stima del segnale. Una volta sola:
//   node scripts/antenne/bosco.mjs <neve-statici-2.npz>
// Fonte: ESA WorldCover (CC BY 4.0), dallo stesso file usato per la neve (scripts/neve/comune.py).
// Uscita public/data/bosco.dat (gzip, ma senza .gz: Android scompatta i .gz e cambia loro nome): un bit per cella, righe da nord a sud, griglia in GRID (uguale in services/signalModel.ts).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, inflateRawSync } from 'node:zlib';

const GRID = { west: 10.3, north: 47.1, dLng: 0.0008, dLat: 0.00055, nx: 3500, ny: 2910 };
const X0 = 600000, Y1 = 5222000, NX = 10480, NY = 9100;

const zip = readFileSync(process.argv[2]);
const at = zip.indexOf('bosco.npy');
const head = at - 30;
const method = zip.readUInt16LE(head + 8);
const start = at + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28);
const npy = method === 8 ? inflateRawSync(zip.subarray(start)) : zip.subarray(start);
const hlen = npy.readUInt16LE(8);
const header = npy.toString('latin1', 10, 10 + hlen);
if (!header.includes(`(${NY}, ${NX})`) || !/u1|i1/.test(header)) throw new Error(`formato inatteso: ${header}`);
const wood = npy.subarray(10 + hlen);

// WGS84 -> UTM 32 (serie di Krüger al terzo ordine: errore sotto il metro)
const utm = (lat, lng) => {
  const f = 1 / 298.257223563, n = f / (2 - f), A = 6378137 / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const p = lat * Math.PI / 180, l = (lng - 9) * Math.PI / 180, e = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.hypot(1, t));
  let x = eta, y = xi;
  al.forEach((a, i) => { const k = 2 * (i + 1); x += a * Math.cos(k * xi) * Math.sinh(k * eta); y += a * Math.sin(k * xi) * Math.cosh(k * eta); });
  return [500000 + 0.9996 * A * x, 0.9996 * A * y];
};

const bits = new Uint8Array(Math.ceil(GRID.nx * GRID.ny / 8));
let n = 0;
for (let r = 0; r < GRID.ny; r++) for (let c = 0; c < GRID.nx; c++) {
  const [x, y] = utm(GRID.north - (r + 0.5) * GRID.dLat, GRID.west + (c + 0.5) * GRID.dLng);
  const i = Math.floor((x - X0) / 20), j = Math.floor((Y1 - y) / 20);
  let sum = 0, k = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const a = i + di, b = j + dj;
    if (a >= 0 && a < NX && b >= 0 && b < NY) { sum += wood[b * NX + a]; k++; }
  }
  if (k && sum / k >= 50) { bits[(r * GRID.nx + c) >> 3] |= 1 << ((r * GRID.nx + c) & 7); n++; }
}
const gz = gzipSync(bits, { level: 9 });
writeFileSync('public/data/bosco.dat', gz);
console.log(`bosco ${(100 * n / GRID.nx / GRID.ny).toFixed(1)}% delle celle, ${(gz.length / 1024).toFixed(0)} KB`);

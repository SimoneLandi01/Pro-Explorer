// Prepara griglia-tedesca.json: per ogni cella del ritaglio dice quale triangolo del modello ICON-D2-RUC la copre.
// Si lancia a mano, solo se il servizio tedesco cambia griglia (prepara.mjs se ne accorge e lo scrive).
// CLAT.grib2 e CLON.grib2: https://opendata.dwd.de/weather/nwp/v1/m/icon-d2-ruc/p/CLAT/ (e CLON/), una corsa qualsiasi, PT000H00M.
//   node griglia-tedesca.mjs CLAT.grib2 CLON.grib2
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { EDGES } from './griglia.mjs';

/** Decompressione CCSDS 121.0-B (AEC), quella usata nei file GRIB2 del servizio tedesco. */
export const unpackAec = (buf, count, bits, block, rsi) => {
  const out = new Float64Array(count), idLen = bits > 16 ? 5 : bits > 8 ? 4 : 3, top = 2 ** bits - 1;
  let pos = 0, n = 0;
  const bit = () => { const b = (buf[pos >> 3] >> (7 - (pos & 7))) & 1; pos++; return b; };
  const take = k => { let v = 0; for (let i = 0; i < k; i++) v = v * 2 + bit(); return v; };
  const zeros = () => { let v = 0; while (!bit()) if (++v > 1e6) throw new Error('AEC: dati rovinati'); return v; };
  while (n < count) {
    const d = new Float64Array(rsi * block); // un gruppo: il primo valore è intero, gli altri sono differenze
    for (let b = 0; b < rsi && n + b * block < count;) {
      const at = b * block, first = b === 0 ? 1 : 0, id = take(idLen);
      if (id === 0) {
        const pairs = bit();
        if (first) d[0] = take(bits);
        if (pairs) {
          for (let i = 0; i < block; i += 2) {
            const m = zeros(); let s = 0; while (((s + 1) * (s + 2)) / 2 <= m) s++;
            const second = m - (s * (s + 1)) / 2;
            if (!(first && i === 0)) d[at + i] = s - second;
            d[at + i + 1] = second;
          }
          b++;
        } else {
          const m = zeros() + 1;
          b += m === 5 ? Math.min(rsi - b, 64 - (b % 64)) : m > 5 ? m - 1 : m;
        }
      } else if (id === 2 ** idLen - 1) { for (let i = 0; i < block; i++) d[at + i] = take(bits); b++; }
      else {
        if (first) d[0] = take(bits);
        for (let i = first; i < block; i++) d[at + i] = zeros() * 2 ** (id - 1);
        for (let i = first; i < block; i++) d[at + i] += take(id - 1);
        b++;
      }
    }
    let x = d[0]; out[n] = x;
    for (let i = 1; i < d.length && n + i < count; i++) {
      const v = d[i], near = Math.min(x, top - x);
      x += v <= 2 * near ? (v % 2 ? -(v + 1) / 2 : v / 2) : near === x ? v - near : near - v;
      out[n + i] = x;
    }
    n += d.length;
  }
  return out;
};

export const readGrib = b => {
  let count = 0, pack = null;
  for (let p = 16; b.toString('latin1', p, p + 4) !== '7777'; p += b.readUInt32BE(p)) {
    const s = b[p + 4], signed = o => { const v = b.readUInt16BE(o); return v & 0x8000 ? -(v & 0x7fff) : v; };
    if (s === 5) {
      if (b.readUInt16BE(p + 9) !== 42) throw new Error('compressione non prevista');
      count = b.readUInt32BE(p + 5);
      pack = { r: b.readFloatBE(p + 11), e: signed(p + 15), d: signed(p + 17), bits: b[p + 19], block: b[p + 22], rsi: b.readUInt16BE(p + 23) };
    }
    if (s === 6 && b[p + 5] !== 255) throw new Error('valori mancanti non previsti');
    if (s === 7) return unpackAec(b.subarray(p + 5, p + b.readUInt32BE(p)), count, pack.bits, pack.block, pack.rsi).map(v => (pack.r + v * 2 ** pack.e) / 10 ** pack.d);
  }
  throw new Error('GRIB senza dati');
};

if (process.argv[2]) {
  const lat = readGrib(fs.readFileSync(process.argv[2])), lon = readGrib(fs.readFileSync(process.argv[3]));
  const w = 200, h = 125, step = (EDGES.east - EDGES.west) / w; // 0,02°: circa la grandezza dei triangoli
  const near = new Map(), key = (y, x) => y * 10000 + x;
  lat.forEach((la, i) => {
    const y = Math.floor((la - EDGES.south) / step), x = Math.floor((lon[i] - EDGES.west) / step);
    if (y < -3 || x < -3 || y > h + 2 || x > w + 2) return;
    const k = key(y, x); near.has(k) ? near.get(k).push(i) : near.set(k, [i]);
  });
  const cells = new Uint32Array(w * h); let worst = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // la prima riga è a nord, come nel file per l'app
    const la = EDGES.north - (y + 0.5) * step, lo = EDGES.west + (x + 0.5) * step, sy = h - 1 - y; let best = Infinity;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) for (const c of near.get(key(sy + j, x + i)) ?? []) {
      const km = Math.hypot(lat[c] - la, (lon[c] - lo) * Math.cos((la * Math.PI) / 180)) * 111.2;
      if (km < best) { best = km; cells[y * w + x] = c; }
    }
    worst = Math.max(worst, best);
  }
  fs.writeFileSync(new URL('griglia-tedesca.json', import.meta.url), JSON.stringify({ points: lat.length, w, h, cells: gzipSync(Buffer.from(cells.buffer), { level: 9 }).toString('base64') }) + '\n');
  const min = a => a.reduce((m, v) => Math.min(m, v)), max = a => a.reduce((m, v) => Math.max(m, v));
  console.log(`${lat.length} triangoli, lat ${min(lat).toFixed(2)}-${max(lat).toFixed(2)}, lon ${min(lon).toFixed(2)}-${max(lon).toFixed(2)}; usati ${new Set(cells).size}, distanza massima ${worst.toFixed(2)} km, indici ${min(cells)}-${max(cells)}, blocchi ${new Set(cells.map(c => c >> 10)).size}`);
}

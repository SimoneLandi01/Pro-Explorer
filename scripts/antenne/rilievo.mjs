// Quote del rilievo di tutta la zona in memoria (zoom 11), lette da rilievo-nordest.pmtiles. Usato da copertura.mjs.
import { closeSync, openSync, readSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { PMTiles } from 'pmtiles';

const Z = 11;

/** PNG a 8 bit RGB o RGBA -> quote Terrarium in metri */
const heights = png => {
  let p = 8, w = 0, h = 0, bpp = 3;
  const parts = [];
  while (p < png.length) {
    const len = png.readUInt32BE(p), type = png.toString('latin1', p + 4, p + 8), d = png.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bpp = d[9] === 6 ? 4 : 3; if (d[8] !== 8) throw new Error('PNG inatteso'); }
    else if (type === 'IDAT') parts.push(d);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts)), s = w * bpp, o = new Uint8Array(s * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (s + 1)];
    for (let x = 0; x < s; x++) {
      const a = x >= bpp ? o[y * s + x - bpp] : 0, u = y ? o[(y - 1) * s + x] : 0, c = y && x >= bpp ? o[(y - 1) * s + x - bpp] : 0;
      let q = 0;
      if (f === 1) q = a; else if (f === 2) q = u; else if (f === 3) q = (a + u) >> 1;
      else if (f === 4) { const e = a + u - c, A = Math.abs(e - a), B = Math.abs(e - u), C = Math.abs(e - c); q = A <= B && A <= C ? a : B <= C ? u : c; }
      o[y * s + x] = raw[y * (s + 1) + 1 + x] + q;
    }
  }
  const e = new Int16Array(w * h);
  for (let i = 0; i < e.length; i++) e[i] = Math.round(o[i * bpp] * 256 + o[i * bpp + 1] + o[i * bpp + 2] / 256 - 32768);
  return { e, w };
};

const fx = lng => ((lng + 180) / 360) * 2 ** Z;
const fy = lat => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** Z; };

export async function loadTerrain(file, { west, south, east, north }) {
  const fd = openSync(file, 'r');
  const pm = new PMTiles({ getKey: () => file, getBytes: async (o, l) => { const b = Buffer.alloc(l); readSync(fd, b, 0, l, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; } });
  const x0 = Math.floor(fx(west)), x1 = Math.floor(fx(east)), y0 = Math.floor(fy(north)), y1 = Math.floor(fy(south));
  let size = 0, data = null;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const t = await pm.getZxy(Z, x, y);
    if (!t) continue;
    const { e, w } = heights(Buffer.from(t.data));
    if (!data) { size = w; data = new Int16Array(new SharedArrayBuffer((x1 - x0 + 1) * (y1 - y0 + 1) * w * w * 2)).fill(-9999); }
    const W = (x1 - x0 + 1) * w;
    for (let r = 0; r < w; r++) data.set(e.subarray(r * w, (r + 1) * w), ((y - y0) * w + r) * W + (x - x0) * w);
  }
  closeSync(fd);
  return { data, x0, y0, size, W: (x1 - x0 + 1) * size, H: (y1 - y0 + 1) * size };
}

/** Lettore di quote per estimateSignal */
export const reader = ({ data, x0, y0, size, W, H }) => async points => points.map(({ lat, lng }) => {
  const px = (fx(lng) - x0) * size - 0.5, py = (fy(lat) - y0) * size - 0.5;
  const c = Math.floor(px), r = Math.floor(py), ax = px - c, ay = py - r;
  if (c < 0 || r < 0 || c + 1 >= W || r + 1 >= H) return null;
  const i = r * W + c, a = data[i], b = data[i + 1], d = data[i + W], e = data[i + W + 1];
  if (a === -9999 || b === -9999 || d === -9999 || e === -9999) return null;
  return a * (1 - ax) * (1 - ay) + b * ax * (1 - ay) + d * (1 - ax) * ay + e * ax * ay;
});

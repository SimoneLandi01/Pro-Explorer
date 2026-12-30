// Quote dal rilievo già scaricato (data/rilievo/12, tessere Terrarium), con interpolazione bilineare.
// In comune tra build-trails.mjs e build-sentieri.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const DEM_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'rilievo', '12');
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
/** Quota in metri; 0 dove il rilievo manca. */
export function elevation(la, lo) {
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

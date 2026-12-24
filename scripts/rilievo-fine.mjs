// Quota di un punto dal rilievo dell'app, al dettaglio delle isolinee: zoom 14, o 13 dove il file si ferma lì.
// Stesso calcolo di services/demSample.ts. Lo usano build-names.mjs e build-poi-data.mjs.
import { open } from 'node:fs/promises';
import { PMTiles } from 'pmtiles';
import sharp from 'sharp';

const FILE = 'maps-build/out/rilievo/rilievo-nordest.pmtiles';
let archive;
const tiles = new Map();
const tile = (z, x, y) => {
  const key = `${z}/${x}/${y}`;
  let t = tiles.get(key);
  if (!t) {
    t = archive.getZxy(z, x, y).then(async r => r ? (await sharp(Buffer.from(r.data)).removeAlpha().raw().toBuffer()) : null);
    if (tiles.size > 400) tiles.delete(tiles.keys().next().value);
    tiles.set(key, t);
  }
  return t;
};

/** Metri, o null fuori dal rilievo */
export async function fineElevation(lat, lon) {
  if (!archive) {
    const f = await open(FILE);
    archive = new PMTiles({
      getKey: () => FILE,
      getBytes: async (o, n) => { const b = Buffer.alloc(n); await f.read(b, 0, n, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + n) }; },
    });
  }
  for (const z of [14, 13]) {
    const n = 2 ** z, X = ((lon + 180) / 360) * n, Y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
    const d = await tile(z, Math.floor(X), Math.floor(Y));
    if (!d) continue;
    const px = Math.min(254.999, Math.max(0, (X % 1) * 256 - 0.5)), py = Math.min(254.999, Math.max(0, (Y % 1) * 256 - 0.5));
    const x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y;
    const at = (a, b) => { const i = (b * 256 + a) * 3; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; };
    return (at(x, y) * (1 - u) + at(x + 1, y) * u) * (1 - v) + (at(x, y + 1) * (1 - u) + at(x + 1, y + 1) * u) * v;
  }
  return null;
}

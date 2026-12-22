// Prepara i tasselli della neve fuori dal thread della mappa: raccoglie foto, neve, bosco e rilievo e chiama snowPaint.ts.
import { MARGIN, SIDE, paintSnow, resample, shade } from './snowPaint.ts';

const PHOTO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const SNOW_MAX = 13, DEM_MAX = 12, TILE = 256;
const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

const answers = new Map<number, { resolve: (b: ArrayBuffer | null) => void; reject: (e: Error) => void }>();
let asks = 0;
const ask = (kind: string, z: number, x: number, y: number) => new Promise<ArrayBuffer | null>((resolve, reject) => {
  const id = ++asks;
  answers.set(id, { resolve, reject });
  post({ ask: id, kind, z, x, y });
});

/** Memoria degli ultimi tasselli letti: quelli vicini servono più volte. */
function remember<T>(max: number, make: (z: number, x: number, y: number) => Promise<T>) {
  const mem = new Map<string, Promise<T>>();
  return (z: number, x: number, y: number) => {
    const n = 2 ** z, key = `${z}/${((x % n) + n) % n}/${y}`;
    let v = mem.get(key);
    if (v) { mem.delete(key); mem.set(key, v); return v; }
    v = make(z, ((x % n) + n) % n, y);
    mem.set(key, v);
    v.catch(() => mem.delete(key));
    if (mem.size > max) mem.delete(mem.keys().next().value!);
    return v;
  };
}

async function pixels(bytes: ArrayBuffer | Blob): Promise<Uint8ClampedArray> {
  const img = await createImageBitmap(bytes instanceof Blob ? bytes : new Blob([bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(TILE, TILE).getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0, TILE, TILE);
  img.close();
  return c.getImageData(0, 0, TILE, TILE).data;
}

const photoTile = remember(48, async (z, x, y) => {
  const r = await fetch(`${PHOTO}/${z}/${y}/${x}`);
  if (!r.ok) throw new Error(`Foto: risposta ${r.status}`);
  return pixels(await r.blob());
});
const snowTile = remember(48, async (z, x, y) => {
  const b = await ask('neve', z, x, y);
  if (!b?.byteLength) return null;
  const p = await pixels(b), snow = new Float32Array(TILE * TILE), forest = new Float32Array(TILE * TILE);
  let any = false;
  for (let i = 0; i < snow.length; i++) { snow[i] = p[i * 4] / 252; forest[i] = p[i * 4 + 1] / 255; if (snow[i] > 0) any = true; }
  return { snow, forest, any };
});
const demTile = remember(32, async (z, x, y) => {
  const b = await ask('quota', z, x, y);
  if (!b?.byteLength) throw new Error('Rilievo non disponibile'); // così non resta in memoria: può essere solo la rete
  const p = await pixels(b), d = new Float32Array(TILE * TILE);
  for (let i = 0; i < d.length; i++) d[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768;
  return d;
});

/** Ritaglio di un campo (neve, bosco o quota) attorno al tassello, unendo i vicini. I vicini mancanti ripetono il bordo. */
async function crop<T>(tile: (z: number, x: number, y: number) => Promise<T | null>, z: number, x: number, y: number, max: number) {
  const dz = Math.max(0, z - max), k = 2 ** dz, cx = Math.floor(x / k), cy = Math.floor(y / k);
  const step = 1 / k, x0 = (x * TILE - MARGIN + 0.5) * step - 0.5, y0 = (y * TILE - MARGIN + 0.5) * step - 0.5; // pixel del campo, da nord-ovest
  const left = Math.floor(x0) - 2, top = Math.floor(y0) - 2, size = Math.ceil(SIDE * step) + 6;
  const near: { dx: number; dy: number; t: T | null }[] = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size - 1) / TILE); ty++)
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size - 1) / TILE); tx++) near.push({ dx: tx, dy: ty, t: null });
  await Promise.all(near.map(async n => { n.t = await tile(z - dz, n.dx, n.dy).catch(e => { if (n.dx === cx && n.dy === cy) throw e; return null; }); }));
  const center = near.find(n => n.dx === cx && n.dy === cy)!.t;
  if (!center) return null;
  const build = (get: (t: T) => Float32Array) => {
    const out = new Float32Array(size * size), c = get(center), clampTo = (v: number, o: number) => Math.min(Math.max(v - o * TILE, 0), TILE - 1);
    const grid = new Map(near.map(n => [`${n.dx}/${n.dy}`, n.t && get(n.t)]));
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const px = left + i, py = top + j, tx = Math.floor(px / TILE), ty = Math.floor(py / TILE), g = grid.get(`${tx}/${ty}`);
      out[j * size + i] = g ? g[(py - ty * TILE) * TILE + px - tx * TILE] : c[clampTo(py, cy) * TILE + clampTo(px, cx)];
    }
    return out;
  };
  return { build, size, at: [x0 - left, y0 - top, step] as [number, number, number] };
}

async function photoCrop(z: number, x: number, y: number) {
  const out = new Uint8ClampedArray(SIDE * SIDE * 4), tiles = new Map<string, Uint8ClampedArray | null>();
  await Promise.all([-1, 0, 1].flatMap(dy => [-1, 0, 1].map(async dx => {
    tiles.set(`${dx}/${dy}`, await photoTile(z, x + dx, y + dy).catch(e => { if (!dx && !dy) throw e; return null; }));
  })));
  const c = tiles.get('0/0')!;
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const px = i - MARGIN, py = j - MARGIN, dx = Math.floor(px / TILE), dy = Math.floor(py / TILE), t = tiles.get(`${dx}/${dy}`);
    const s = t ? ((py - dy * TILE) * TILE + px - dx * TILE) * 4 : (Math.min(Math.max(py, 0), TILE - 1) * TILE + Math.min(Math.max(px, 0), TILE - 1)) * 4;
    const o = (j * SIDE + i) * 4, p = t ?? c;
    out[o] = p[s]; out[o + 1] = p[s + 1]; out[o + 2] = p[s + 2]; out[o + 3] = 255;
  }
  return out;
}

/** Mappa chiara «Neve»: azzurro trasparente, più leggero nel bosco dove la stima è meno sicura. */
function blueTile(t: { snow: Float32Array; forest: Float32Array }) {
  const out = new Uint8ClampedArray(TILE * TILE * 4);
  for (let i = 0; i < t.snow.length; i++) {
    out[i * 4] = 80; out[i * 4 + 1] = 150; out[i * 4 + 2] = 255;
    out[i * 4 + 3] = 255 * t.snow[i] * (1 - 0.55 * Math.min(Math.max((t.forest[i] - 0.3) / 0.4, 0), 1));
  }
  return out;
}

const cancelled = new Set<number>();
async function run(id: number, mode: string, z: number, x: number, y: number): Promise<ImageBitmap | null> {
  const n = 2 ** Math.max(0, z - SNOW_MAX), own = await snowTile(Math.min(z, SNOW_MAX), Math.floor(x / n), Math.floor(y / n));
  if (!own?.any || cancelled.has(id)) return null;
  if (mode === 'mappa') return createImageBitmap(new ImageData(blueTile(own), TILE, TILE));
  const [snow, dem, photo] = await Promise.all([crop(snowTile, z, x, y, SNOW_MAX), crop(demTile, z, x, y, DEM_MAX).catch(() => null), photoCrop(z, x, y)]);
  if (!snow || cancelled.has(id)) return null;
  let sun = new Float32Array(SIDE * SIDE).fill(1), sky = sun, rock = new Float32Array(SIDE * SIDE);
  if (dem) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)));
    const meters = (40075016.7 / 2 ** Math.min(z, DEM_MAX) / TILE) * Math.cos(lat);
    const l = shade(dem.build(t => t), dem.size, dem.size, meters);
    [sun, sky, rock] = [l.sun, l.sky, l.rock].map(f => resample(f, dem.size, dem.size, dem.at[0], dem.at[1], dem.at[2])) as Float32Array<ArrayBuffer>[];
  }
  const field = (get: (t: { snow: Float32Array; forest: Float32Array }) => Float32Array) => resample(snow.build(get), snow.size, snow.size, ...snow.at);
  return createImageBitmap(new ImageData(paintSnow(photo, field(t => t.snow), field(t => t.forest), sun, sky, rock), TILE, TILE));
}

self.onmessage = ({ data: d }: MessageEvent) => {
  if (d.cancel) { cancelled.add(d.cancel); return; }
  if (d.answer) {
    const a = answers.get(d.answer);
    answers.delete(d.answer);
    if (d.error) a?.reject(new Error(d.error)); else a?.resolve(d.bytes);
    return;
  }
  run(d.id, d.mode, d.z, d.x, d.y)
    .then(image => post({ id: d.id, image }, image ? [image] : []), e => post({ id: d.id, error: String(e?.message || e) }))
    .finally(() => cancelled.delete(d.id));
};

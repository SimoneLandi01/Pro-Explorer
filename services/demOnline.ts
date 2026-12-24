// Rilievo dalla rete, quando sul telefono non c'è il file salvato (o si è fuori dalla sua zona).
// Fonte: Mapterhorn, la stessa del file salvato (maps-build/build-terrain.mjs), così le quote coincidono.
// Fino al 24/12/2026 era AWS Terrain Tiles: sbagliava di 100-300 m su torri e pareti (docs/rilievo-quote.md).
export const DEM_HOST = 'tiles.mapterhorn.com';
export const buildDemUrl = (z: number, x: number, y: number) => `https://${DEM_HOST}/${z}/${x}/${y}.webp`;
/** Oltre questo zoom la fonte non copre tutta la zona: si ingrandisce questo */
export const ONLINE_DEM_MAX_ZOOM = 12;

/** Tessera Terrarium RGBA da 512 → 256: media delle quote (non dei colori, che darebbe quote assurde). */
export function halveTerrarium(px: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    let sum = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = ((y * 2 + dy) * 512 + x * 2 + dx) * 4;
      sum += px[i] * 256 + px[i + 1] + px[i + 2] / 256;
    }
    const v = Math.round(sum * 2) / 8, m = Math.floor(v), o = (y * 256 + x) * 4; // passi di 1/8 di metro
    out[o] = m >> 8; out[o + 1] = m & 255; out[o + 2] = (v - m) * 256; out[o + 3] = 255;
  }
  return out;
}

/** Tessera PNG da 256 come quelle del file salvato, o null se non arriva entro 8 secondi.
 *  Si prova anche senza rete: il service worker (public/sw.js) risponde con le tessere già scaricate. */
export async function fetchOnlineDem(z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  if (z > ONLINE_DEM_MAX_ZOOM || signal?.aborted) return null;
  const stop = new AbortController(), abort = () => stop.abort();
  const timer = setTimeout(abort, 8000);
  signal?.addEventListener('abort', abort);
  try {
    const res = await fetch(buildDemUrl(z, x, y), { signal: stop.signal, mode: 'cors' });
    if (!res.ok || !(res.headers.get('content-type') || 'webp').includes('webp')) return null;
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const { width, height } = bmp;
    if (width !== 512 || height !== 512) { bmp.close(); return null; }
    const big = new OffscreenCanvas(512, 512).getContext('2d', { willReadFrequently: true })!;
    big.drawImage(bmp, 0, 0);
    bmp.close();
    const small = new OffscreenCanvas(256, 256);
    small.getContext('2d')!.putImageData(new ImageData(halveTerrarium(big.getImageData(0, 0, 512, 512).data), 256, 256), 0, 0);
    return await (await small.convertToBlob({ type: 'image/png' })).arrayBuffer();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

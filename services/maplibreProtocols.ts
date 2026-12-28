// Protocolli MapLibre per le tessere che non arrivano da un normale indirizzo web:
// - pmtiles-local://outdoor/{z}/{x}/{y}: mappa vettoriale dal file PMTiles salvato nel telefono;
// - pmtiles-local://satellite/{z}/{x}/{y}: foto dal satellite dal file salvato;
// - dem-local://terrain/{z}/{x}/{y}: rilievo Terrarium dal file salvato, con la rete come ripiego;
// - slope://{z}/{x}/{y} e aspect://{z}/{x}/{y}: pendenze ed esposizione disegnate nel telefono.
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 (ESM) vuole l'indirizzo del suo worker: Vite lo impacchetta in un file a parte
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { PMTiles } from 'pmtiles';
import { renderAspectTile, renderSlopeTile } from './contourLayer';
import { fetchOnlineDem, ONLINE_DEM_MAX_ZOOM } from './demOnline';
import { terrariumPixels, upscaleQuarter } from './demUpscale';
import { encodePng } from './png';

maplibregl.setWorkerUrl(workerUrl);

const archives: Record<string, PMTiles | null> = { outdoor: null, terrain: null, satellite: null, detail: null };
let registered = false;
const EMPTY = () => ({ data: new ArrayBuffer(0) });

const parse = (url: string) => {
  const m = /^[a-z-]+:\/\/(?:([a-z]+)\/)?(\d+)\/(\d+)\/(\d+)/.exec(url);
  if (!m) throw new Error(`Indirizzo tessera non valido: ${url}`);
  return { name: m[1] ?? '', z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
};

/** Quote in metri di una tessera Terrarium (PNG o WebP) da 256 */
const decodeDem = async (buf: ArrayBuffer): Promise<Float32Array> => {
  const bmp = await createImageBitmap(new Blob([buf]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const ctx = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const px = ctx.getImageData(0, 0, 256, 256).data, out = new Float32Array(256 * 256);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
  return out;
};

// Tessere fini ricavate da quella sopra (demUpscale.ts): mappa e curve di livello chiedono le stesse
const derived = new Map<string, Promise<ArrayBuffer | null>>();
const deriveDemTile = (z: number, x: number, y: number): Promise<ArrayBuffer | null> => {
  const key = `${z}/${x}/${y}`;
  let p = derived.get(key);
  if (!p) {
    // Senza signal: la stessa tessera può servire anche a chi non ha annullato
    p = getDemTile(z - 1, x >> 1, y >> 1).then(async parent =>
      parent && (await encodePng(terrariumPixels(upscaleQuarter(await decodeDem(parent), x & 1, y & 1)), 256, 256)).arrayBuffer());
    if (derived.size >= 48) derived.delete(derived.keys().next().value as string);
    derived.set(key, p);
    const forget = () => { if (derived.get(key) === p) derived.delete(key); };
    p.then(v => { if (!v) forget(); }, forget);
  }
  return p;
};

/**
 * Tessera del rilievo: dal file salvato se c'è, altrimenti dalla rete (se disponibile).
 * null se non c'è in nessuno dei due.
 */
export async function getDemTile(z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const terrain = archives.terrain;
  if (terrain) {
    const tile = await terrain.getZxy(z, x, y, signal).catch(() => null);
    if (tile?.data && tile.data.byteLength > 0) return tile.data;
  }
  // Oltre lo zoom della rete: pianura (il file si ferma prima) o fuori dal file
  if (z > ONLINE_DEM_MAX_ZOOM) return signal?.aborted ? null : deriveDemTile(z, x, y);
  return fetchOnlineDem(z, x, y, signal);
}

const vectorLoader = async (params: { url: string }, abort: AbortController) => {
  const { name, z, x, y } = parse(params.url);
  const archive = archives[name];
  if (!archive) return EMPTY();
  const tile = await archive.getZxy(z, x, y, abort.signal);
  return { data: tile?.data ?? new ArrayBuffer(0) };
};

const demLoader = async (params: { url: string }, abort: AbortController) => {
  const { z, x, y } = parse(params.url);
  const data = await getDemTile(z, x, y, abort.signal);
  if (!data) throw new Error('Rilievo non disponibile');
  return { data };
};

const canvasToPng = async (canvas: HTMLCanvasElement) =>
  (await encodePng(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)).arrayBuffer();

const terrainLoader = (render: typeof renderSlopeTile) => async (params: { url: string }) => {
  const { z, x, y } = parse(params.url);
  const canvas = await render(z, x, y);
  // Tessera vuota trasparente quando non ci sono dati: MapLibre non la segnala come errore
  if (!canvas) {
    const blank = document.createElement('canvas');
    blank.width = blank.height = 1;
    return { data: await canvasToPng(blank) };
  }
  return { data: await canvasToPng(canvas) };
};

let version = 0;
/** Cambia quando cambia il file del rilievo: chi tiene tessere in memoria deve ripartire */
export const terrainVersion = () => version;

export function registerLocalProtocols(outdoor: PMTiles | null, terrain: PMTiles | null, satellite: PMTiles | null = null, detail: PMTiles | null = null) {
  archives.outdoor = outdoor;
  archives.satellite = satellite;
  archives.detail = detail;
  if (archives.terrain !== terrain) { version++; derived.clear(); }
  archives.terrain = terrain;
  if (registered) return;
  maplibregl.addProtocol('pmtiles-local', vectorLoader);
  maplibregl.addProtocol('dem-local', demLoader);
  maplibregl.addProtocol('slope', terrainLoader(renderSlopeTile));
  maplibregl.addProtocol('aspect', terrainLoader(renderAspectTile));
  registered = true;
}

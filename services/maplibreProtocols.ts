// Protocolli MapLibre per le tessere che non arrivano da un normale indirizzo web:
// - pmtiles-local://outdoor/{z}/{x}/{y}: mappa vettoriale dal file PMTiles salvato nel telefono;
// - dem-local://terrain/{z}/{x}/{y}: rilievo Terrarium dal file salvato, con la rete come ripiego;
// - slope://{z}/{x}/{y} e aspect://{z}/{x}/{y}: pendenze ed esposizione disegnate nel telefono.
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 (ESM) vuole l'indirizzo del suo worker: Vite lo impacchetta in un file a parte
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { PMTiles } from 'pmtiles';
import { buildTerrariumUrl, renderAspectTile, renderSlopeTile } from './contourLayer';

maplibregl.setWorkerUrl(workerUrl);

const archives: Record<string, PMTiles | null> = { outdoor: null, terrain: null };
let registered = false;
const EMPTY = () => ({ data: new ArrayBuffer(0) });

const parse = (url: string) => {
  const m = /^[a-z-]+:\/\/(?:([a-z]+)\/)?(\d+)\/(\d+)\/(\d+)/.exec(url);
  if (!m) throw new Error(`Indirizzo tessera non valido: ${url}`);
  return { name: m[1] ?? '', z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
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
  if (!navigator.onLine) return null;
  try {
    const res = await fetch(buildTerrariumUrl(z, x, y), { signal });
    if (!res.ok || !(res.headers.get('content-type') || 'png').includes('png')) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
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

const canvasToPng = (canvas: HTMLCanvasElement) =>
  new Promise<ArrayBuffer>((resolve, reject) =>
    canvas.toBlob(b => (b ? b.arrayBuffer().then(resolve, reject) : reject(new Error('PNG non creato'))), 'image/png'),
  );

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

export function registerLocalProtocols(outdoor: PMTiles | null, terrain: PMTiles | null) {
  archives.outdoor = outdoor;
  archives.terrain = terrain;
  if (registered) return;
  maplibregl.addProtocol('pmtiles-local', vectorLoader);
  maplibregl.addProtocol('dem-local', demLoader);
  maplibregl.addProtocol('slope', terrainLoader(renderSlopeTile));
  maplibregl.addProtocol('aspect', terrainLoader(renderAspectTile));
  registered = true;
}

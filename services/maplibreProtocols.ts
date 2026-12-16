// Protocolli MapLibre che leggono le tessere dai file PMTiles salvati nel telefono:
// pmtiles-local://outdoor/{z}/{x}/{y} (mappa vettoriale) e dem-local://terrain/{z}/{x}/{y}
// (rilievo Terrarium). Funzionano senza rete.
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 (ESM) vuole l'indirizzo del suo worker: Vite lo impacchetta in un file a parte
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);
import type { PMTiles } from 'pmtiles';

const archives: Record<string, PMTiles | null> = { outdoor: null, terrain: null };
let registered = false;

const parse = (url: string) => {
  const m = /^[a-z-]+:\/\/([a-z]+)\/(\d+)\/(\d+)\/(\d+)/.exec(url);
  if (!m) throw new Error(`Indirizzo tessera non valido: ${url}`);
  return { name: m[1], z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
};

const loader = async (params: { url: string }, abort: AbortController) => {
  const { name, z, x, y } = parse(params.url);
  const archive = archives[name];
  if (!archive) return { data: new ArrayBuffer(0) };
  const tile = await archive.getZxy(z, x, y, abort.signal);
  return { data: tile?.data ?? new ArrayBuffer(0) };
};

export function registerLocalProtocols(outdoor: PMTiles | null, terrain: PMTiles | null) {
  archives.outdoor = outdoor;
  archives.terrain = terrain;
  if (registered) return;
  maplibregl.addProtocol('pmtiles-local', loader);
  maplibregl.addProtocol('dem-local', loader);
  registered = true;
}

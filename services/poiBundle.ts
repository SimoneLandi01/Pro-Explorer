// Archivio dei punti di interesse della zona (Trentino, Alto Adige, Veneto) incluso nell'app.
// Il file public/data/poi-nordest.json è creato da scripts/build-poi-data.mjs a partire da OpenStreetMap:
// così rifugi, bivacchi e acqua sono disponibili subito e senza rete, senza interrogare i server Overpass.

import { POI } from '../types.ts';
import { processOsmElements } from './osmService.ts';

export const POI_BUNDLE_URL = '/data/poi-nordest.json';

export interface PoiBundleMeta {
  source: string;
  license: string;
  osmDate: string | null;   // data dei dati OpenStreetMap (ISO)
  builtAt: string;          // quando è stato creato l'archivio (ISO)
  bbox: { south: number; west: number; north: number; east: number };
  count: number;
}

export interface PoiBundle {
  meta: PoiBundleMeta;
  pois: POI[];
}

let loaded: PoiBundle | null = null;
let loading: Promise<PoiBundle | null> | null = null;

/** Trasforma il contenuto del file nell'elenco di POI dell'app (stessa conversione dei dati Overpass). */
export const parsePoiBundle = (raw: any): PoiBundle | null => {
  if (!raw || !raw.meta || !Array.isArray(raw.elements) || !raw.meta.bbox) return null;
  const meta: PoiBundleMeta = raw.meta;
  const dataDate = meta.osmDate || meta.builtAt;
  const pois = processOsmElements(raw.elements, 'All').map(p => ({ ...p, dataDate }));
  return { meta, pois };
};

/** Carica l'archivio una sola volta; se manca o è illeggibile restituisce null e l'app usa solo Overpass. */
export const loadPoiBundle = (): Promise<PoiBundle | null> => {
  if (loaded) return Promise.resolve(loaded);
  if (!loading) {
    loading = fetch(POI_BUNDLE_URL)
      .then(res => (res.ok ? res.json() : null))
      .then(raw => {
        loaded = parsePoiBundle(raw);
        return loaded;
      })
      .catch(err => {
        console.warn('Archivio POI della zona non disponibile:', err);
        return null;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
};

/** POI dell'archivio già caricato (vuoto se non ancora caricato). */
export const getLoadedBundlePois = (): POI[] => loaded?.pois ?? [];

/**
 * Vero se la cella della griglia (indici come in App.tsx: floor(lat / cellDeg)) è tutta dentro l'archivio:
 * lì i dati ci sono già e non serve chiedere a Overpass.
 */
export const isGridCellInBundle = (meta: PoiBundleMeta | null, latIdx: number, lngIdx: number, cellDeg: number): boolean => {
  if (!meta) return false;
  const eps = 1e-9;
  const south = latIdx * cellDeg;
  const west = lngIdx * cellDeg;
  return (
    south >= meta.bbox.south - eps &&
    south + cellDeg <= meta.bbox.north + eps &&
    west >= meta.bbox.west - eps &&
    west + cellDeg <= meta.bbox.east + eps
  );
};

/** Data leggibile dei dati (es. "16 dic 2026"). */
export const formatDataDate = (iso?: string): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  // Le mappe unite da più estratti OSM hanno come data il 1970: vuol dire «non si sa»
  if (!(d.getFullYear() > 2000)) return null;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Ricerca tra i punti già nell'app (circa 26.000): si ripete a ogni lettera scritta, quindi deve restare
// veloce. Fino alla 1.2.41 il controllo dei doppioni confrontava ogni risultato con tutti i precedenti:
// scrivendo «fo» (migliaia di fontane) la pagina restava ferma per oltre un minuto.
import { POI, POIType } from '../types';
import { resolvePoiLocality } from './osmService';
import { kindRank, RANK_LIMITS, searchKindOf } from './searchKinds';

export type SearchCategory = 'all' | 'bivouac' | 'refuge' | 'water' | 'peaks' | 'nearby';
export type SearchSortMode = 'relevance' | 'distance';

/** Toglie accenti e maiuscole per confrontare i testi. */
export const normalizeSearchText = (str: string): string =>
  (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const matchesSearchCategory = (poi: POI, cat: SearchCategory): boolean => {
  if (cat === 'bivouac') return poi.type === POIType.BIVOUAC;
  if (cat === 'refuge') return poi.type === POIType.REFUGE;
  if (cat === 'water') return poi.type === POIType.FOUNTAIN || poi.hasWater;
  if (cat === 'peaks') return poi.type === POIType.VIEWPOINT || poi.type === POIType.PICNIC;
  return true;
};

// L'etichetta viene dal tipo, che per i punti dell'app è certo. Prima la decideva il nome: ogni panorama era «Picco
// montuoso» e l'area picnic «Val Bertone» una valle (difetto 112)
const OWN_LABEL: Record<POIType, [string, NonNullable<POI['osmSubkind']>]> = {
  [POIType.BIVOUAC]: ['Bivacco', 'bivouac'],
  [POIType.REFUGE]: ['Rifugio', 'refuge'],
  [POIType.FOUNTAIN]: ['Fontana / Sorgente', 'fountain'],
  [POIType.PICNIC]: ['Area picnic', 'place'],
  [POIType.VIEWPOINT]: ['Punto panoramico', 'peak'],
};

const enrich = (poi: POI): POI => {
  if (poi.categoryLabel && poi.osmSubkind && poi.locality) return poi;
  const [categoryLabel, osmSubkind] = OWN_LABEL[poi.type] ?? OWN_LABEL[POIType.VIEWPOINT];
  const resolvedLoc =
    poi.locality ||
    resolvePoiLocality({}, {}, poi.coordinates.lat, poi.coordinates.lng);
  return {
    ...poi,
    categoryLabel: poi.categoryLabel || categoryLabel,
    osmSubkind: poi.osmSubkind || osmSubkind,
    locality: resolvedLoc || undefined,
  };
};

// I punti non si modificano mai sul posto (ogni cambio crea un oggetto nuovo): il risultato vale finché vive l'oggetto
const enrichedCache = new WeakMap<POI, POI>();

/** Aggiunge ai punti dell'app le etichette OsmAnd (es. «Picco montuoso») e il comune. */
export const enrichPoiWithOsmAndMeta = (poi: POI): POI => {
  let enriched = enrichedCache.get(poi);
  if (!enriched) {
    enriched = enrich(poi);
    enrichedCache.set(poi, enriched);
  }
  return enriched;
};

interface SearchEntry { poi: POI; name: string; haystack: string }
const entryCache = new WeakMap<POI, SearchEntry>();

const entryOf = (rawPoi: POI): SearchEntry => {
  let entry = entryCache.get(rawPoi);
  if (!entry) {
    const p = enrichPoiWithOsmAndMeta(rawPoi);
    const name = normalizeSearchText(p.name);
    const rest = normalizeSearchText([
      p.categoryLabel || p.type,
      p.locality || '',
      p.description || '',
      p.operator || '',
      p.userNote || '',
      p.altitude ? `${p.altitude}m ${p.altitude}` : '',
      p.hasWater ? 'acqua fontana sorgente ruscello' : '',
      p.hasFireplace ? 'stufa camino riscaldamento' : '',
      p.hasRoof ? 'tetto coperto ricovero malga' : '',
    ].join(' '));
    entry = { poi: p, name, haystack: `${name} ${rest}` };
    entryCache.set(rawPoi, entry);
  }
  return entry;
};

/** Prepara i testi a piccoli gruppi, senza fermare la tastiera. Restituisce la funzione per interrompere. */
export const warmLocalSearch = (pois: POI[]): (() => void) => {
  let i = 0;
  let timer: ReturnType<typeof setTimeout>;
  const step = () => {
    const end = performance.now() + 6;
    while (i < pois.length && performance.now() < end) entryOf(pois[i++]);
    if (i < pois.length) timer = setTimeout(step, 0);
  };
  timer = setTimeout(step, 0);
  return () => clearTimeout(timer);
};

export interface LocalSearchOptions {
  category: SearchCategory;
  sortMode: SearchSortMode;
  favorites: Set<string>;
  distanceKm: (poi: POI) => number;
  limit?: number;
}

/**
 * Lo stesso punto salvato più volte (scelto da ricerche diverse) compare una volta sola (difetto 55).
 * Si confrontano solo gli omonimi dello stesso tipo, e ci si ferma appena la lista è piena.
 */
const withoutTwins = (found: { poi: POI; name: string }[], limit: number, distanceBetweenKm: (a: POI, b: POI) => number): POI[] => {
  const result: POI[] = [];
  const seen = new Map<string, POI[]>();
  for (const { poi, name } of found) {
    if (result.length >= limit) break;
    const key = `${name}|${poi.osmSubkind || 'place'}`;
    const same = seen.get(key);
    if (!same) seen.set(key, [poi]);
    else {
      // «Fontana Senza Nome» non è un nome: due fontane a 100 metri sono due fontane
      const km = name.endsWith(' senza nome') ? 0.03 : 0.35;
      const duplicate = same.some(prev => distanceBetweenKm(prev, poi) < km);
      same.push(poi);
      if (duplicate) continue;
    }
    result.push(poi);
  }
  return result;
};

/** Punti dell'app con tutte le parole cercate, dal più pertinente (o dal più vicino), senza doppioni. */
export const searchLocalPois = (pois: POI[], query: string, opts: LocalSearchOptions & {
  distanceBetweenKm: (a: POI, b: POI) => number;
}): POI[] => {
  const { category, sortMode, favorites, distanceKm, distanceBetweenKm, limit = 14 } = opts;
  const normQuery = normalizeSearchText(query);
  const tokens = normQuery.split(/\s+/).filter(Boolean);
  const found: { poi: POI; name: string; score: number; distKm: number }[] = [];

  // Parola generica: «bivacchi» vale come il tipo Bivacco, dal più vicino (difetto 182)
  const wantedKind = searchKindOf(query);
  if (wantedKind) {
    const byRank: (typeof found)[] = RANK_LIMITS.map(() => []);
    for (const rawPoi of pois) {
      if (!matchesSearchCategory(rawPoi, category)) continue;
      const { poi, name } = entryOf(rawPoi);
      byRank[kindRank(wantedKind, poi, name)]?.push({ poi, name, score: 0, distKm: distanceKm(poi) });
    }
    return byRank.flatMap((list, rank) => withoutTwins(list.sort((a, b) => a.distKm - b.distKm), RANK_LIMITS[rank], distanceBetweenKm));
  }

  for (const rawPoi of pois) {
    if (!matchesSearchCategory(rawPoi, category)) continue;
    const { poi, name, haystack } = entryOf(rawPoi);
    if (!tokens.every(tk => haystack.includes(tk))) continue;

    let score = 0;
    if (name === normQuery) score += 120;
    else if (name.startsWith(normQuery)) score += 85;
    else if (name.includes(normQuery)) score += 55;
    for (const tk of tokens) if (name.startsWith(tk) || name.includes(` ${tk}`)) score += 25;
    if (favorites.has(poi.id)) score += 20;
    if (poi.userNote) score += 15;
    const distKm = distanceKm(poi);
    score += Math.max(0, 18 - distKm * 0.25);
    found.push({ poi, name, score, distKm });
  }

  const byDistance = sortMode === 'distance' || category === 'nearby';
  found.sort((a, b) => (byDistance ? a.distKm - b.distKm : b.score - a.score));

  return withoutTwins(found, limit, distanceBetweenKm);
};

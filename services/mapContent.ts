// Elenco «Cosa mostrare» (docs/stili-mappe.md): quali elementi della nostra mappa si vedono sopra il
// fondo scelto. Lo usano Satellite e Invernale: ogni mappa ha le sue scelte salvate.

import type { NetworkId } from './signalModel.ts';

export interface MapContent {
  trails: boolean;
  points: boolean;
  roads: boolean;
  names: boolean;
  lifts: boolean;
  contours: boolean;
}
export type MapContentKey = keyof MapContent;

export const MAP_CONTENT_ITEMS: { id: MapContentKey; label: string }[] = [
  { id: 'trails', label: 'Sentieri e ferrate' },
  { id: 'points', label: 'Punti e rifugi' },
  { id: 'roads', label: 'Strade e forestali' },
  { id: 'names', label: 'Cime e paesi' },
  { id: 'lifts', label: 'Impianti e piste' },
  { id: 'contours', label: 'Curve di livello' },
];

/** Scelte della mappa Invernale: piste, scialpinismo e ciaspole hanno voci loro. */
export interface WinterContent extends MapContent {
  pistes: boolean;
  skitour: boolean;
  hike: boolean;
}

export const WINTER_CONTENT_ITEMS: { id: keyof WinterContent; label: string }[] = [
  { id: 'pistes', label: 'Piste da sci e fondo' },
  { id: 'lifts', label: 'Impianti' },
  { id: 'skitour', label: 'Scialpinismo' },
  { id: 'hike', label: 'Ciaspole e passeggiate' },
  { id: 'contours', label: 'Curve di livello' },
  { id: 'trails', label: 'Sentieri estivi e ferrate' },
  { id: 'points', label: 'Punti e rifugi' },
  { id: 'roads', label: 'Strade e forestali' },
  { id: 'names', label: 'Cime e paesi' },
];

/** Livelli dello stile che ogni voce accende o spegne (le curve hanno una regola loro in mainMap.ts). */
export const CONTENT_LAYERS: Record<Exclude<MapContentKey, 'contours'>, string[]> = {
  trails: [
    'sat-path-casing', 'path-town-casing', 'path-town', 'path-town-steps', 'path-unknown', 'path-t1', 'path-t2-3',
    'path-t4', 'ferrata', 'label-path-ref', 'trail-hit', 'label-trail',
  ],
  points: ['poi-detail', 'poi-minor', 'poi-main', 'ov-huts'],
  roads: [
    'sat-track-casing', 'road-casing', 'road', 'track', 'track-grade2', 'track-grade1', 'rail', 'label-road', 'label-road-ref',
  ],
  names: [
    'label-valley-line', 'label-valley-point', 'label-waterway', 'poi-lake', 'peak-dot', 'label-peak',
    'label-hamlet', 'label-village', 'label-town',
  ],
  lifts: ['aerialway', 'aerialway-dash', 'label-aerialway', 'piste'],
};

/** Livelli solo dell'Invernale (disegnati in winterStyle.ts). */
export const WINTER_LAYERS: Record<'pistes' | 'skitour' | 'hike', string[]> = {
  pistes: ['win-nordic-casing', 'win-nordic', 'win-piste-casing', 'win-piste', 'win-piste-label'],
  skitour: ['win-skitour-casing', 'win-skitour', 'win-skitour-label'],
  hike: ['win-hike-casing', 'win-hike', 'win-hike-label'],
};

export const SATELLITE_DEFAULT: MapContent = {
  trails: true, points: true, roads: false, names: true, lifts: false, contours: false,
};
export const WINTER_DEFAULT: WinterContent = {
  pistes: true, lifts: true, skitour: true, hike: true, contours: true, trails: false, points: true, roads: true, names: true,
};
const SATELLITE_KEY = 'mountpro_content_satellite_v1';
const WINTER_KEY = 'mountpro_content_winter_v1';

function load<T extends object>(key: string, defaults: T): T {
  const out = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}') ?? {};
    for (const id of Object.keys(defaults) as (keyof T)[]) if (typeof saved[id] === 'boolean') out[id] = saved[id] as T[keyof T];
  } catch {}
  return out;
}
function save(key: string, content: object) {
  try { localStorage.setItem(key, JSON.stringify(content)); } catch {}
}

export const loadSatelliteContent = () => load(SATELLITE_KEY, SATELLITE_DEFAULT);
export const saveSatelliteContent = (content: MapContent) => save(SATELLITE_KEY, content);
export const loadWinterContent = () => load(WINTER_KEY, WINTER_DEFAULT);
export const saveWinterContent = (content: WinterContent) => save(WINTER_KEY, content);

/** Le quattro mappe del menu Mappe. */
export type MapId = 'montagna' | 'satellite' | 'neve' | 'nevesat';
export const MAP_NAMES: Record<MapId, string> = { montagna: 'Montagna', satellite: 'Satellite', neve: 'Neve', nevesat: 'Neve satellite' };
/** Quale delle quattro mappe è accesa: le due con la foto hanno lo stesso stile, le distingue la neve */
export const mapIdOf = (mapStyle: string, snowSat: boolean): MapId =>
  mapStyle === 'winter' ? 'neve' : mapStyle === 'satellite' || mapStyle === 'hybrid' ? (snowSat ? 'nevesat' : 'satellite') : 'montagna';

/** Scelte del menu Mappe (components/MapsSheet.tsx). La chiave «prova» resta: contiene le scelte salvate. */
export const MAPS_DEFAULT = {
  snowSat: false,
  opacity: 1,
  neveSnow: true,
  satSnow: true,
  satPhoto: false,
  webcams: false,
  coverage: false,
  /** '' = la rete scelta nel profilo */
  coverageNet: '' as NetworkId | '',
  outdoor: { trails: true, points: true, roads: true, names: true, lifts: false, contours: true } as MapContent,
  sat: { pistes: false, lifts: false, skitour: true, hike: false, contours: false, trails: false, points: true, roads: false, names: true } as WinterContent,
};
export type MapsPrefs = typeof MAPS_DEFAULT;
const MAPS_KEY = 'mountpro_prova_mappe_v2';
export function loadMapsPrefs(): MapsPrefs {
  try {
    const s = JSON.parse(localStorage.getItem(MAPS_KEY) || '{}') ?? {};
    return { ...MAPS_DEFAULT, ...s, outdoor: { ...MAPS_DEFAULT.outdoor, ...s.outdoor }, sat: { ...MAPS_DEFAULT.sat, ...s.sat } };
  } catch { return MAPS_DEFAULT; }
}
export const saveMapsPrefs = (prefs: MapsPrefs) => save(MAPS_KEY, prefs);

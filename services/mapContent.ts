// Elenco «Cosa mostrare» (docs/stili-mappe.md): quali elementi della nostra mappa si vedono sopra il
// fondo scelto. Per ora lo usa il Satellite; ogni mappa avrà le sue scelte salvate.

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

/** Livelli dello stile che ogni voce accende o spegne (le curve hanno una regola loro in mainMap.ts). */
export const CONTENT_LAYERS: Record<Exclude<MapContentKey, 'contours'>, string[]> = {
  trails: [
    'sat-path-casing', 'path-town-casing', 'path-town', 'path-town-steps', 'path-unknown', 'path-t1', 'path-t2-3',
    'path-t4', 'ferrata', 'label-path-ref',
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

const SATELLITE_DEFAULT: MapContent = {
  trails: true, points: true, roads: false, names: true, lifts: false, contours: false,
};
const SATELLITE_KEY = 'mountpro_content_satellite_v1';

export function loadSatelliteContent(): MapContent {
  try {
    const saved = JSON.parse(localStorage.getItem(SATELLITE_KEY) || '{}') ?? {};
    const out = { ...SATELLITE_DEFAULT };
    for (const { id } of MAP_CONTENT_ITEMS) if (typeof saved[id] === 'boolean') out[id] = saved[id];
    return out;
  } catch {
    return { ...SATELLITE_DEFAULT };
  }
}

export function saveSatelliteContent(content: MapContent) {
  try { localStorage.setItem(SATELLITE_KEY, JSON.stringify(content)); } catch {}
}

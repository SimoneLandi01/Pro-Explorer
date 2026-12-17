// Mappa "OSM Montagna": tessere vettoriali generate da noi dai dati OpenStreetMap
// (vedi maps-build/montagna.yml) e disegnate nel telefono con protomaps-leaflet.
// Funziona offline: il file PMTiles sta nella memoria dell'app (vedi offlineVectorStore.ts).
// Colori ispirati a OSM Carto / OpenTopoMap; sentieri rossi secondo la difficoltà CAI/SAC.

import L from 'leaflet';
import type { PMTiles } from 'pmtiles';
import {
  leafletLayer,
  PolygonSymbolizer,
  LineSymbolizer,
  CenteredTextSymbolizer,
  OffsetTextSymbolizer,
  LineLabelSymbolizer,
  CircleSymbolizer,
  GroupSymbolizer,
  TextPlacements,
  linear,
  type PaintRule,
  type LabelRule,
  type Feature,
} from 'protomaps-leaflet';

const FONT = '"Noto Sans", "Roboto", "Helvetica Neue", Arial, sans-serif';

const prop = (f: Feature | undefined, key: string): string => {
  const v = f?.props?.[key];
  return v === undefined || v === null ? '' : String(v);
};

const kindIs = (...kinds: string[]) => (_z: number, f: Feature) => kinds.includes(prop(f, 'kind'));

// Difficoltà: T1 = turistico (T), T2-T3 = escursionistico (E/EE), T4+ = alpinistico (EE/EEA)
const sacLevel = (f: Feature): number => {
  const s = prop(f, 'sac');
  return s ? Number(s.slice(1)) || 0 : 0;
};

const isPath = (f: Feature) => prop(f, 'kind') === 'path';

const paintRules: PaintRule[] = [
  // --- Copertura del suolo ---
  { dataLayer: 'landcover', filter: kindIs('farm'), symbolizer: new PolygonSymbolizer({ fill: '#eef0d5' }) },
  { dataLayer: 'landcover', filter: kindIs('urban'), symbolizer: new PolygonSymbolizer({ fill: '#e3e0dc' }) },
  { dataLayer: 'landcover', filter: kindIs('industrial', 'quarry'), symbolizer: new PolygonSymbolizer({ fill: '#e5d9de' }) },
  { dataLayer: 'landcover', filter: kindIs('grass'), symbolizer: new PolygonSymbolizer({ fill: '#e4ecd2' }) },
  { dataLayer: 'landcover', filter: kindIs('scrub'), symbolizer: new PolygonSymbolizer({ fill: '#d7e3c1' }) },
  { dataLayer: 'landcover', filter: kindIs('wetland'), symbolizer: new PolygonSymbolizer({ fill: '#d6ebe6' }) },
  { dataLayer: 'landcover', filter: kindIs('wood'), symbolizer: new PolygonSymbolizer({ fill: '#c3d9ac' }) },
  { dataLayer: 'landcover', filter: kindIs('scree'), symbolizer: new PolygonSymbolizer({ fill: '#ebe6de' }) },
  { dataLayer: 'landcover', filter: kindIs('rock'), symbolizer: new PolygonSymbolizer({ fill: '#e2ddd5' }) },
  {
    dataLayer: 'landcover',
    filter: kindIs('glacier'),
    symbolizer: new PolygonSymbolizer({ fill: '#e4f2f7', stroke: '#8fb8d0', width: 1, opacity: 1 }),
  },

  // --- Acque ---
  { dataLayer: 'water', symbolizer: new PolygonSymbolizer({ fill: '#aad3df' }) },
  {
    dataLayer: 'waterway',
    filter: kindIs('river', 'canal'),
    symbolizer: new LineSymbolizer({ color: '#7fb6d4', width: linear([[9, 0.8], [13, 2], [16, 5]]) }),
  },
  {
    dataLayer: 'waterway',
    filter: kindIs('stream'),
    symbolizer: new LineSymbolizer({ color: '#8cc0dc', width: linear([[12, 0.5], [15, 1.4], [17, 2.4]]) }),
  },
  { dataLayer: 'coastline', symbolizer: new LineSymbolizer({ color: '#7fb6d4', width: 1 }) },

  // --- Rocce, creste ---
  {
    dataLayer: 'natural_lines',
    filter: kindIs('cliff'),
    symbolizer: new LineSymbolizer({ color: '#8f8577', width: linear([[13, 0.8], [16, 1.6]]) }),
  },
  {
    dataLayer: 'natural_lines',
    filter: kindIs('ridge', 'arete'),
    symbolizer: new LineSymbolizer({ color: '#a89c8a', width: 0.8, dash: [4, 3] }),
  },

  // --- Edifici ---
  { dataLayer: 'buildings', symbolizer: new PolygonSymbolizer({ fill: '#d9d0c9', stroke: '#c4b6ab', width: 0.5 }) },

  // --- Piste da sci (sotto le strade) ---
  {
    dataLayer: 'piste',
    filter: (_z, f) => prop(f, 'kind') === 'downhill',
    symbolizer: new LineSymbolizer({
      color: (_z, f) => {
        const d = prop(f, 'difficulty');
        return d === 'novice' || d === 'easy' ? '#4a90d9' : d === 'intermediate' ? '#d0021b' : '#222222';
      },
      width: linear([[12, 1], [16, 3]]),
      opacity: 0.45,
    }),
  },

  // --- Strade: bordo ---
  {
    dataLayer: 'roads',
    filter: kindIs('highway', 'major', 'medium', 'minor'),
    symbolizer: new LineSymbolizer({
      color: '#b5aca2',
      width: (z, f) => {
        const k = prop(f, 'kind');
        const base = k === 'highway' ? 1.6 : k === 'major' ? 1.3 : k === 'medium' ? 1.1 : 0.9;
        return Math.max(1, base * (z - 7) * 0.75) + 1.4;
      },
    }),
  },
  // --- Strade: riempimento ---
  {
    dataLayer: 'roads',
    filter: kindIs('highway', 'major', 'medium', 'minor'),
    symbolizer: new LineSymbolizer({
      color: (_z, f) => {
        const k = prop(f, 'kind');
        return k === 'highway' ? '#e892a2' : k === 'major' ? '#fcd6a4' : k === 'medium' ? '#f7fabf' : '#ffffff';
      },
      width: (z, f) => {
        const k = prop(f, 'kind');
        const base = k === 'highway' ? 1.6 : k === 'major' ? 1.3 : k === 'medium' ? 1.1 : 0.9;
        return Math.max(1, base * (z - 7) * 0.75);
      },
    }),
  },
  // --- Carrarecce / forestali ---
  {
    dataLayer: 'roads',
    filter: kindIs('track'),
    symbolizer: new LineSymbolizer({
      color: '#9b6f3c',
      width: linear([[12, 0.8], [15, 1.6], [17, 2.4]]),
      dash: [5, 2.5],
    }),
  },
  // --- Sentieri senza difficoltà indicata ---
  {
    dataLayer: 'roads',
    filter: (_z, f) => isPath(f) && sacLevel(f) === 0,
    symbolizer: new LineSymbolizer({ color: '#c4473a', width: linear([[12, 0.7], [15, 1.3], [17, 2]]), dash: [3, 2.5] }),
  },
  // T1: tratteggio lungo
  {
    dataLayer: 'roads',
    filter: (_z, f) => isPath(f) && sacLevel(f) === 1,
    symbolizer: new LineSymbolizer({ color: '#d0021b', width: linear([[12, 0.9], [15, 1.6], [17, 2.4]]), dash: [7, 3] }),
  },
  // T2-T3: tratteggio medio
  {
    dataLayer: 'roads',
    filter: (_z, f) => isPath(f) && (sacLevel(f) === 2 || sacLevel(f) === 3),
    symbolizer: new LineSymbolizer({ color: '#d0021b', width: linear([[12, 0.9], [15, 1.6], [17, 2.4]]), dash: [4, 3] }),
  },
  // T4+: puntinato (alpinistico)
  {
    dataLayer: 'roads',
    filter: (_z, f) => isPath(f) && sacLevel(f) >= 4,
    symbolizer: new LineSymbolizer({
      color: '#8b0010',
      width: linear([[12, 1], [15, 1.8], [17, 2.6]]),
      dash: [1.5, 3],
      lineCap: 'round',
    }),
  },
  // Ferrate: nero puntinato
  {
    dataLayer: 'roads',
    filter: kindIs('ferrata'),
    symbolizer: new LineSymbolizer({
      color: '#111111',
      width: linear([[12, 1.2], [15, 2], [17, 2.8]]),
      dash: [1.5, 2.5],
      lineCap: 'round',
    }),
  },

  // --- Ferrovie ---
  { dataLayer: 'rail', symbolizer: new LineSymbolizer({ color: '#707070', width: linear([[8, 0.6], [14, 1.6]]) }) },

  // --- Impianti a fune ---
  {
    dataLayer: 'aerialway',
    symbolizer: new LineSymbolizer({ color: '#444444', width: linear([[11, 0.6], [15, 1.2]]) }),
  },
];

const labelRules: LabelRule[] = [
  {
    dataLayer: 'places',
    filter: kindIs('city', 'town'),
    symbolizer: new CenteredTextSymbolizer({
      labelProps: ['name'],
      fontFamily: FONT,
      fontWeight: 700,
      fontSize: (z) => (z < 10 ? 12 : 15),
      fill: '#2b2b2b',
      stroke: '#ffffff',
      width: 2.5,
    }),
  },
  {
    dataLayer: 'places',
    filter: kindIs('village'),
    symbolizer: new CenteredTextSymbolizer({
      labelProps: ['name'],
      fontFamily: FONT,
      fontWeight: 600,
      fontSize: (z) => (z < 13 ? 11 : 13),
      fill: '#333333',
      stroke: '#ffffff',
      width: 2,
    }),
  },
  {
    dataLayer: 'places',
    filter: kindIs('hamlet', 'locality', 'isolated_dwelling'),
    symbolizer: new CenteredTextSymbolizer({
      labelProps: ['name'],
      fontFamily: FONT,
      fontSize: 11,
      fontStyle: 'italic',
      fill: '#4a4a4a',
      stroke: '#ffffff',
      width: 2,
    }),
  },
  {
    dataLayer: 'peaks',
    symbolizer: new GroupSymbolizer([
      new CircleSymbolizer({ radius: 2.5, fill: '#7a5a3a', stroke: '#ffffff', width: 1 }),
      new OffsetTextSymbolizer({
        labelProps: (_z, f) => {
          const name = prop(f, 'name');
          const ele = prop(f, 'ele');
          return ele ? [`${name} ${ele}`] : ['name'];
        },
        textTransform: undefined,
        fontFamily: FONT,
        fontSize: (z) => (z < 13 ? 10 : 11.5),
        fontWeight: 600,
        fill: '#5b3e22',
        stroke: '#ffffff',
        width: 2,
        offsetY: 4,
        placements: [TextPlacements.N, TextPlacements.S, TextPlacements.E, TextPlacements.W],
      }),
    ]),
  },
  {
    dataLayer: 'roads',
    filter: (_z, f) => isPath(f) || prop(f, 'kind') === 'ferrata',
    minzoom: 14,
    symbolizer: new LineLabelSymbolizer({
      labelProps: (_z, f) => {
        const ref = prop(f, 'ref');
        return ref ? [`${ref}`] : [];
      },
      fontFamily: FONT,
      fontSize: 10,
      fontWeight: 700,
      fill: '#b0001a',
      stroke: '#ffffff',
      width: 2,
      repeatDistance: 220,
    }),
  },
  {
    dataLayer: 'roads',
    filter: kindIs('highway', 'major', 'medium', 'minor'),
    minzoom: 14,
    symbolizer: new LineLabelSymbolizer({
      labelProps: ['name'],
      fontFamily: FONT,
      fontSize: 10.5,
      fill: '#3a3a3a',
      stroke: '#ffffff',
      width: 2,
    }),
  },
  {
    dataLayer: 'waterway',
    minzoom: 13,
    symbolizer: new LineLabelSymbolizer({
      labelProps: ['name'],
      fontFamily: FONT,
      fontSize: 10,
      fontStyle: 'italic',
      fill: '#3f7aa0',
      stroke: '#ffffff',
      width: 2,
    }),
  },
];

export const OUTDOOR_ATTRIBUTION = '© OpenStreetMap contributors (ODbL)';

export const createOutdoorVectorLayer = (archive: PMTiles, opts: { zIndex?: number } = {}): L.GridLayer => {
  const layer = leafletLayer({
    url: archive,
    paintRules,
    labelRules,
    backgroundColor: '#f2efe9',
    attribution: OUTDOOR_ATTRIBUTION,
    maxDataZoom: 14,
    maxZoom: 19,
    zIndex: opts.zIndex ?? 1,
    keepBuffer: 4,
    updateWhenZooming: false,
  } as any);
  return layer as unknown as L.GridLayer;
};

// Varianti di colore dello stile MapLibre "OSM Montagna". Stessi dati e stessi livelli:
// cambiano solo i colori, il rilievo e lo spessore delle linee.
//  - classica: colori tipo OpenStreetMap (quella usata finora)
//  - chiara:   ispirata alle mappe turistiche ceche (Mapy): fondo crema, boschi pieni,
//              rilievo marcato, strade gialle e arancioni, sentieri rossi ben visibili
//  - topo:     ispirata alle carte topografiche svizzere: fondo bianco, rilievo grigio forte,
//              boschi verde pallido, sentieri neri, quasi nessun colore acceso
import type { StyleSpecification, LayerSpecification } from 'maplibre-gl';

export type MapTheme = 'classica' | 'chiara' | 'topo';
export const MAP_THEMES: { id: MapTheme; label: string }[] = [
  { id: 'classica', label: 'Classica' },
  { id: 'chiara', label: 'Chiara' },
  { id: 'topo', label: 'Topo' },
];

interface Palette {
  background: string;
  landcover: Record<string, string>;
  hillshade: { exaggeration: unknown; shadow: string; highlight: string; accent: string };
  contour: string;
  contourLabel: string;
  water: string;
  river: string;
  roadCasing: string;
  road: [highway: string, major: string, medium: string, minor: string];
  track: string;
  path: [unknown: string, t1: string, t23: string, t4: string];
  ferrata: string;
  peakLabel: string;
  placeLabel: string;
}

const lin = (stops: [number, number][]) => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];

const PALETTES: Record<Exclude<MapTheme, 'classica'>, Palette> = {
  chiara: {
    background: '#f6f3ea',
    landcover: {
      farm: '#f1efd9', urban: '#e8e4df', industrial: '#e6dde2', quarry: '#e6dde2',
      grass: '#e6efcf', scrub: '#d5e6b8', wetland: '#d8ece8', wood: '#b4d89a',
      scree: '#ece8e0', rock: '#e2ded6', glacier: '#eaf5fa',
      parking: '#ecebe8', pedestrian: '#f8f6f2', park: '#cfe9b8', camp: '#ddf2c4',
    },
    hillshade: { exaggeration: lin([[7, 0.3], [11, 0.5], [14, 0.45]]), shadow: '#4f5560', highlight: '#ffffff', accent: '#5a5550' },
    contour: '#c39a6b', contourLabel: '#9a7248',
    water: '#9fd0ee', river: '#6fb3de',
    roadCasing: '#a8a097',
    road: ['#f08a5d', '#f6b26b', '#ffe38a', '#ffffff'],
    track: '#8d6b45',
    path: ['#d2453a', '#e0281e', '#e0281e', '#9c0d12'],
    ferrata: '#1c1c1c',
    peakLabel: '#4a3320', placeLabel: '#2f2f2f',
  },
  topo: {
    background: '#ffffff',
    landcover: {
      farm: '#fbfbf6', urban: '#ececec', industrial: '#e6e6e6', quarry: '#e6e6e6',
      grass: '#ffffff', scrub: '#e4eedb', wetland: '#e3f0f4', wood: '#cfe2bd',
      scree: '#f2f2f0', rock: '#e8e8e6', glacier: '#eef7fc',
      parking: '#eeeeee', pedestrian: '#fafafa', park: '#e2efd6', camp: '#e6f2da',
    },
    hillshade: { exaggeration: lin([[7, 0.4], [11, 0.6], [14, 0.55]]), shadow: '#30363d', highlight: '#ffffff', accent: '#3a3a3a' },
    contour: '#b8885a', contourLabel: '#946a40',
    water: '#b9def4', river: '#5aa6d8',
    roadCasing: '#555555',
    road: ['#f3c64d', '#ffffff', '#ffffff', '#ffffff'],
    track: '#3c3c3c',
    path: ['#2b2b2b', '#1a1a1a', '#1a1a1a', '#1a1a1a'],
    ferrata: '#c1121f',
    peakLabel: '#1f1f1f', placeLabel: '#111111',
  },
};

const setPaint = (layers: LayerSpecification[], id: string, key: string, value: unknown) => {
  const l = layers.find(x => x.id === id) as any;
  if (l) l.paint = { ...(l.paint || {}), [key]: value };
};

/** Applica una variante di colori allo stile costruito da buildOutdoorStyle. */
export function applyMapTheme(style: StyleSpecification, theme: MapTheme): StyleSpecification {
  if (theme === 'classica') return style;
  const p = PALETTES[theme];
  const L = style.layers;
  setPaint(L, 'background', 'background-color', p.background);
  setPaint(L, 'landcover', 'fill-color', ['match', ['get', 'kind'], ...Object.entries(p.landcover).flat(), 'rgba(0,0,0,0)']);
  setPaint(L, 'hillshade', 'hillshade-exaggeration', p.hillshade.exaggeration);
  setPaint(L, 'hillshade', 'hillshade-shadow-color', p.hillshade.shadow);
  setPaint(L, 'hillshade', 'hillshade-highlight-color', p.hillshade.highlight);
  setPaint(L, 'hillshade', 'hillshade-accent-color', p.hillshade.accent);
  setPaint(L, 'contour', 'line-color', p.contour);
  setPaint(L, 'contour-label', 'text-color', p.contourLabel);
  setPaint(L, 'water', 'fill-color', p.water);
  setPaint(L, 'river', 'line-color', p.river);
  setPaint(L, 'stream', 'line-color', p.river);
  setPaint(L, 'road-casing', 'line-color', p.roadCasing);
  setPaint(L, 'road', 'line-color', ['match', ['get', 'kind'], 'highway', p.road[0], 'major', p.road[1], 'medium', p.road[2], p.road[3]]);
  setPaint(L, 'track', 'line-color', p.track);
  setPaint(L, 'path-unknown', 'line-color', p.path[0]);
  setPaint(L, 'path-t1', 'line-color', p.path[1]);
  setPaint(L, 'path-t2-3', 'line-color', p.path[2]);
  setPaint(L, 'path-t4', 'line-color', p.path[3]);
  setPaint(L, 'ferrata', 'line-color', p.ferrata);
  setPaint(L, 'label-peak', 'text-color', p.peakLabel);
  for (const id of ['label-hamlet', 'label-village', 'label-town']) setPaint(L, id, 'text-color', p.placeLabel);
  if (theme === 'chiara') {
    // Sentieri un po' più spessi, come nelle mappe turistiche
    for (const id of ['path-t1', 'path-t2-3']) setPaint(L, id, 'line-width', lin([[12, 1.1], [15, 2], [17, 3]]));
  }
  return style;
}

// Mappa Invernale (docs/stili-mappe.md, passo 2): stessi dati vettoriali della Montagna, con colori da neve
// e piste, fondo e scialpinismo in primo piano. I colori si cambiano al volo in mainMap.ts.
import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from 'maplibre-gl';

const lin = (...stops: [number, number][]) =>
  ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as unknown as ExpressionSpecification;

/** Colori delle piste come sui cartelli italiani: blu facile, rossa media, nera difficile; gialla fuoripista (come Mapy). */
export const PISTE_COLOR = [
  'match', ['get', 'difficulty'],
  ['novice', 'easy'], '#1668d6', 'intermediate', '#d8132a', ['advanced', 'expert', 'extreme'], '#111111', 'freeride', '#d99000', '#5b6b86',
] as unknown as ExpressionSpecification;
export const NORDIC_COLOR = '#0b8f5a';
export const SKITOUR_COLOR = '#8a1fb8';
export const HIKE_COLOR = '#b3560a';

const isKind = (k: string) => ['==', ['get', 'kind'], k] as unknown as FilterSpecification;

const line = (id: string, kind: string, paint: object, cap: 'round' | 'butt' = 'round') => ({
  id, type: 'line', source: 'outdoor', 'source-layer': 'piste', filter: isKind(kind),
  layout: { visibility: 'none', 'line-join': 'round', 'line-cap': cap }, paint,
}) as LayerSpecification;

/** Linee: ciaspole, fondo, piste e scialpinismo, con bordo bianco per staccarle da strade e boschi. */
export const WINTER_LINES: LayerSpecification[] = [
  line('win-hike-casing', 'hike', { 'line-color': '#ffffff', 'line-opacity': 0.9, 'line-width': lin([10, 1.6], [12, 2.6], [14, 4], [17, 7]) }),
  line('win-hike', 'hike', { 'line-color': HIKE_COLOR, 'line-width': lin([10, 0.8], [12, 1.3], [14, 2.1], [17, 3.6]), 'line-dasharray': [1.2, 1.2] }, 'butt'),
  line('win-nordic-casing', 'nordic', { 'line-color': '#ffffff', 'line-opacity': 0.9, 'line-width': lin([10, 1.8], [12, 3], [14, 4.6], [17, 8]) }),
  line('win-nordic', 'nordic', { 'line-color': NORDIC_COLOR, 'line-width': lin([10, 0.9], [12, 1.4], [14, 2.4], [17, 4]), 'line-dasharray': [4, 1.2] }, 'butt'),
  line('win-piste-casing', 'downhill', { 'line-color': '#ffffff', 'line-opacity': 0.9, 'line-width': lin([10, 1.8], [12, 3.4], [14, 5.6], [17, 10]) }),
  line('win-piste', 'downhill', { 'line-color': PISTE_COLOR, 'line-width': lin([10, 1], [12, 1.8], [14, 3.4], [17, 6.4]) }),
  line('win-skitour-casing', 'skitour', { 'line-color': '#ffffff', 'line-opacity': 0.9, 'line-width': lin([10, 1.8], [12, 3], [14, 4.4], [17, 7]) }),
  line('win-skitour', 'skitour', { 'line-color': SKITOUR_COLOR, 'line-width': lin([10, 1], [12, 1.5], [14, 2.4], [17, 3.8]), 'line-dasharray': [2.2, 1.4] }, 'butt'),
];

const label = (id: string, filter: unknown, color: unknown) => ({
  id, type: 'symbol', source: 'outdoor', 'source-layer': 'piste', minzoom: 13.5, filter,
  layout: {
    visibility: 'none', 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['coalesce', ['get', 'name'], ''],
    'text-font': ['Noto Sans Medium'], 'text-size': 11, 'text-offset': [0, -0.9], 'text-padding': 6,
  },
  paint: { 'text-color': color, 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 },
}) as unknown as LayerSpecification;

export const WINTER_LABELS: LayerSpecification[] = [
  label('win-piste-label', ['in', ['get', 'kind'], ['literal', ['downhill', 'nordic']]],
    ['case', ['==', ['get', 'kind'], 'nordic'], NORDIC_COLOR, PISTE_COLOR]),
  label('win-skitour-label', isKind('skitour'), SKITOUR_COLOR),
  label('win-hike-label', isKind('hike'), HIKE_COLOR),
];

/** Colori da neve per i livelli della Montagna: [livello, proprietà, valore]. */
export const WINTER_PAINT: [layer: string, prop: string, value: unknown][] = [
  ['background', 'background-color', '#f4f7fb'],
  ['landcover', 'fill-color', [
    'match', ['get', 'kind'],
    'farm', '#f8fafc', 'urban', '#e2e4ea', 'industrial', '#dee1e8', 'quarry', '#dee1e8',
    'grass', '#fafcfe', 'scrub', '#e8f0ee', 'wetland', '#e6eff5', 'wood', '#cddfd5',
    'scree', '#eef1f5', 'rock', '#dfe4eb', 'glacier', '#d8eefa',
    'parking', '#e3e5ea', 'pedestrian', '#f2f3f6', 'park', '#e0ebe4', 'camp', '#e6efe8', 'rgba(0,0,0,0)',
  ]],
  ['landcover-rock-tex', 'fill-opacity', 0.45],
  ['landcover-scree-tex', 'fill-opacity', 0.45],
  ['hillshade', 'hillshade-exaggeration', lin([7, 0.25], [11, 0.4], [14, 0.34])],
  ['hillshade', 'hillshade-highlight-color', '#ffffff'],
  ['hillshade', 'hillshade-accent-color', '#6d7f9c'],
  ['water', 'fill-color', '#a9cbe6'],
  ['river', 'line-color', '#86b4da'],
  ['stream', 'line-color', '#9cc3e2'],
  ['buildings', 'fill-color', '#cdd1d9'],
  ['buildings', 'fill-outline-color', '#b4bac6'],
  ['cliff', 'line-color', '#8b94a3'],
  ['ridge', 'line-color', '#9aa5b8'],
  ['road-casing', 'line-color', '#aab0bc'],
  ['road', 'line-color', ['match', ['get', 'kind'], 'highway', '#e3b3bd', 'major', '#f3ddb8', 'medium', '#f8f3d6', '#ffffff']],
  ['track', 'line-color', '#a99a89'],
  ['track-grade2', 'line-color', '#a99a89'],
  ['track-grade1', 'line-color', '#a99a89'],
];

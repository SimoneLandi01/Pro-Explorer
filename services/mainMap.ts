// Mappa principale con MapLibre GL: stile di base, livelli sovrapposti, icone HTML e conversione dello zoom.
// Sostituisce Leaflet. Le tessere vettoriali, il rilievo e le curve di livello vengono dai file salvati nel
// telefono quando ci sono (services/maplibreProtocols.ts); le mappe raster online restano come alternative.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { ExpressionSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import mlcontour from 'maplibre-contour';
import { buildOutdoorStyle } from './maplibreStyle';
import { applyMapTheme, MapTheme } from './mapThemes';
import { getDemTile, terrainVersion } from './maplibreProtocols';
import { CONTENT_LAYERS, MapContent, WINTER_LAYERS, WinterContent } from './mapContent';
import { WINTER_LABELS, WINTER_LINES, WINTER_PAINT } from './winterStyle';

export type BaseMapStyle = 'standard' | 'outdoor' | 'winter' | 'topo' | 'satellite' | 'hybrid';
export type LatLngTuple = [number, number];

// --- Zoom ---
// L'app ragiona in "zoom Leaflet" (tessere da 256 px: impostazioni salvate, soglie, livelli dei punti).
// MapLibre usa tessere da 512 px: lo stesso dettaglio si vede a uno zoom in meno.
export const toAppZoom = (mapZoom: number) => mapZoom + 1;
export const toMapZoom = (appZoom: number) => appZoom - 1;
export const getAppZoom = (map: maplibregl.Map) => toAppZoom(map.getZoom());
export const lngLat = ([lat, lng]: LatLngTuple): [number, number] => [lng, lat];

// --- Icone HTML (stesso formato di L.divIcon) ---
export interface DivIcon {
  html: string;
  className?: string;
  /** Larghezza e altezza in pixel. */
  iconSize?: [number, number];
  /** Punto dell'icona che sta sulle coordinate; di norma il centro. */
  iconAnchor?: [number, number];
}
export const divIcon = (icon: DivIcon): DivIcon => icon;

// Un tocco su un'icona non deve contare anche come tocco sulla mappa (che chiude i pannelli)
let lastMarkerTap = 0;
export const markerTappedRecently = () => Date.now() - lastMarkerTap < 450;

export interface ProMarkerOptions {
  zIndex?: number;
  onClick?: () => void;
  /** 'map': l'icona gira con la mappa (frecce di direzione). Di norma resta dritta. */
  rotationAlignment?: 'map' | 'viewport';
  interactive?: boolean;
  /** Se c'è, l'icona si trascina col dito; riceve la posizione dove viene lasciata */
  onDragEnd?: (lat: number, lng: number) => void;
  /** Mentre si trascina: molte volte al secondo */
  onDrag?: (lat: number, lng: number) => void;
}

/** Icona HTML sulla mappa, con i metodi che servivano dei marker Leaflet. */
export class ProMarker {
  readonly marker: maplibregl.Marker;
  private readonly el: HTMLDivElement;
  private readonly inner: HTMLDivElement;

  constructor(map: maplibregl.Map, latlng: LatLngTuple, icon: DivIcon, opts: ProMarkerOptions = {}) {
    this.el = document.createElement('div');
    this.inner = document.createElement('div');
    this.inner.style.position = 'relative';
    this.el.appendChild(this.inner);
    if (opts.interactive === false || !opts.onClick) this.el.style.pointerEvents = 'none';
    if (opts.onClick) {
      const onClick = opts.onClick;
      this.el.addEventListener('click', ev => {
        ev.stopPropagation();
        lastMarkerTap = Date.now();
        onClick();
      });
    }
    this.marker = new maplibregl.Marker({
      element: this.el,
      anchor: 'top-left',
      rotationAlignment: opts.rotationAlignment ?? 'viewport',
      pitchAlignment: 'viewport',
    });
    this.setIcon(icon);
    this.setZIndex(opts.zIndex ?? 0);
    if (opts.onDragEnd) {
      const onDragEnd = opts.onDragEnd;
      this.el.style.pointerEvents = 'auto';
      this.marker.setDraggable(true);
      if (opts.onDrag) this.marker.on('drag', () => { const ll = this.marker.getLngLat(); opts.onDrag!(ll.lat, ll.lng); });
      this.marker.on('dragend', () => {
        lastMarkerTap = Date.now(); // il dito che si alza non è un tocco sulla mappa
        const ll = this.marker.getLngLat();
        onDragEnd(ll.lat, ll.lng);
      });
    }
    this.marker.setLngLat(lngLat(latlng)).addTo(map);
  }

  setIcon(icon: DivIcon) {
    const [w, h] = icon.iconSize ?? [0, 0];
    const [ax, ay] = icon.iconAnchor ?? [w / 2, h / 2];
    this.inner.className = icon.className ?? '';
    this.inner.style.width = `${w}px`;
    this.inner.style.height = `${h}px`;
    this.inner.innerHTML = icon.html;
    this.marker.setOffset([-ax, -ay]);
    return this;
  }

  setLatLng(latlng: LatLngTuple) {
    this.marker.setLngLat(lngLat(latlng));
    return this;
  }

  setZIndex(z: number) {
    this.el.style.zIndex = String(z);
    return this;
  }

  setRotation(deg: number) {
    this.marker.setRotation(deg);
    return this;
  }

  getElement() {
    return this.el;
  }

  remove() {
    this.marker.remove();
  }
}

/** Gruppo di icone che si svuota tutto insieme (come L.layerGroup). */
export class MarkerGroup {
  private items: ProMarker[] = [];
  add(m: ProMarker) {
    this.items.push(m);
    return m;
  }
  clear() {
    for (const m of this.items) m.remove();
    this.items = [];
  }
}

// --- Livelli sovrapposti (GeoJSON) ---
type Feature = GeoJSON.Feature<GeoJSON.Geometry, Record<string, unknown>>;
export const featureCollection = (features: Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
export const lineFeature = (latlngs: LatLngTuple[], properties: Record<string, unknown> = {}): Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'LineString', coordinates: latlngs.map(lngLat) },
});
export const boxFeature = (b: { south: number; west: number; north: number; east: number }, properties: Record<string, unknown> = {}): Feature => ({
  type: 'Feature',
  properties,
  geometry: {
    type: 'Polygon',
    coordinates: [[[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]],
  },
});

/** Sorgenti e livelli dell'app (tracce, percorsi, radar...): restano quando cambia lo stile di base. */
const isAppLayer = (id: string) => id.startsWith('ov-') || id.startsWith('radar-');

export const OVERLAY = {
  avalanche: 'ov-avalanche',
  offline: 'ov-offline',
  gpx: 'ov-gpx',
  record: 'ov-record',
  tour: 'ov-tour',
  target: 'ov-target',
  repair: 'ov-repair',
  huts: 'ov-huts',
  found: 'ov-found',
  highlight: 'ov-highlight',
} as const;

export function setOverlayData(map: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection) {
  const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
  if (src) src.setData(data);
  else map.addSource(id, { type: 'geojson', data });
}

/** Fascia turchese larga, sotto la linea: tratteggio e difficoltà restano leggibili (rosso su rosso si confondevano). Colore nostro,
 *  non quello di un'altra app (proprietario, 30/12/2026); l'arancione si perdeva su strade e sentieri rossi */
const HIGHLIGHT_LINE = { 'line-color': '#00b4d8', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 10, 17, 14] as ExpressionSpecification, 'line-opacity': 0.6 };
/** Tratti di un sentiero: `ids` è «,123,456,». Senza numero, nessuno */
export const trailFilter = (id = ''): ExpressionSpecification => (id ? ['in', `,${id},`, ['get', 'ids']] : ['==', ['get', 'ids'], '']);
/** Evidenzia un elemento toccato: punti o linee disegnati qui, oppure un sentiero intero della mappa. Toglie quello di prima. */
export function setHighlight(map: maplibregl.Map, features: Feature[] = [], trailId = '') {
  if (!map.getSource(OVERLAY.highlight)) return;
  setOverlayData(map, OVERLAY.highlight, featureCollection(features));
  if (map.getLayer('ov-highlight-trail')) map.setFilter('ov-highlight-trail', trailFilter(trailId));
}

/** Livelli e sorgenti dello stile; vuoti durante un cambio di stile (getStyle() non c'è ancora). */
const styleLayers = (map: maplibregl.Map) => map.getStyle()?.layers ?? [];
const styleSources = (map: maplibregl.Map) => map.getStyle()?.sources ?? {};

const firstLabelLayer = (map: maplibregl.Map) => styleLayers(map).find(l => l.type === 'symbol' && !isAppLayer(l.id))?.id;

/** Crea (una volta) le sorgenti vuote e i livelli dell'app, sopra la mappa di base. */
export function ensureOverlayLayers(map: maplibregl.Map) {
  const empty = featureCollection([]);
  for (const id of Object.values(OVERLAY)) if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty });
  const labels = firstLabelLayer(map);
  const add = (layer: LayerSpecification, below?: string) => {
    if (!map.getLayer(layer.id)) map.addLayer(layer, below);
  };
  const round = { 'line-join': 'round', 'line-cap': 'round' } as const;
  // Sotto le scritte: zone valanghe e aree scaricate
  add({
    id: 'ov-avalanche-fill', type: 'fill', source: OVERLAY.avalanche,
    paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['get', 'fillOpacity'] },
  }, labels);
  add({
    id: 'ov-avalanche-line', type: 'line', source: OVERLAY.avalanche,
    paint: { 'line-color': ['get', 'stroke'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'strokeOpacity'] },
  }, labels);
  add({ id: 'ov-offline-fill', type: 'fill', source: OVERLAY.offline, paint: { 'fill-color': '#10b981', 'fill-opacity': 0.04 } }, labels);
  add({
    id: 'ov-offline-line', type: 'line', source: OVERLAY.offline,
    paint: { 'line-color': '#10b981', 'line-width': 1.75, 'line-opacity': 0.75, 'line-dasharray': [3.4, 3.4] },
  }, labels);
  // Tratto toccato (sentiero, ferrata, impianto...): sopra le strade, che altrimenti lo coprono, e sotto sentieri e scritte
  const paths = map.getLayer('path-town-casing') ? 'path-town-casing' : labels;
  add({
    id: 'ov-highlight-line', type: 'line', source: OVERLAY.highlight, layout: round,
    filter: ['==', ['geometry-type'], 'LineString'],
    paint: HIGHLIGHT_LINE,
  }, paths);
  // Sentiero scelto, tutto intero: il filtro lo mette setHighlight. I dati sono nella mappa, quindi continua spostandola
  if (map.getSource('outdoor')) add({
    id: 'ov-highlight-trail', type: 'line', source: 'outdoor', 'source-layer': 'trails', layout: round, filter: trailFilter(),
    paint: HIGHLIGHT_LINE,
  }, paths);
  // Icona scelta: alone rosso sotto l'icona; punto vuoto della mappa: piccolo cerchio pieno
  add({
    id: 'ov-highlight-point', type: 'circle', source: OVERLAY.highlight,
    filter: ['==', ['geometry-type'], 'Point'],
    paint: {
      'circle-radius': ['case', ['boolean', ['get', 'spot'], false], 6, 15],
      'circle-color': ['coalesce', ['get', 'fill'], '#e11d48'],
      'circle-opacity': ['case', ['boolean', ['get', 'spot'], false], 0.95, 0.2],
      'circle-stroke-color': ['case', ['boolean', ['get', 'spot'], false], ['coalesce', ['get', 'ring'], '#ffffff'], '#e11d48'],
      'circle-stroke-width': ['case', ['boolean', ['get', 'spot'], false], 2.5, 2],
    },
  }, labels);
  // Sopra tutto: tracce, percorso del planner, linea verso la destinazione
  add({
    id: 'ov-gpx-line', type: 'line', source: OVERLAY.gpx, layout: round,
    paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.9 },
  });
  // Uscita in registrazione: bianca con bordo scuro, diversa dai colori delle tracce e dei sentieri
  add({ id: 'ov-record-casing', type: 'line', source: OVERLAY.record, layout: round, paint: { 'line-color': '#09090b', 'line-width': 7, 'line-opacity': 0.85 } });
  add({ id: 'ov-record-line', type: 'line', source: OVERLAY.record, layout: round, paint: { 'line-color': '#ffffff', 'line-width': 3.5 } });
  // Com'era prima, mentre si trascina una tappa
  add({
    id: 'ov-tour-old', type: 'line', source: OVERLAY.tour, layout: round, filter: ['==', ['get', 'kind'], 'old'],
    paint: { 'line-color': '#52525b', 'line-width': 5, 'line-opacity': 0.75 },
  });
  add({
    id: 'ov-tour-casing', type: 'line', source: OVERLAY.tour, layout: round, filter: ['==', ['get', 'kind'], 'route'],
    paint: { 'line-color': '#052e16', 'line-width': 7.5, 'line-opacity': 0.85 },
  });
  add({
    id: 'ov-tour-line', type: 'line', source: OVERLAY.tour, layout: round,
    filter: ['all', ['==', ['get', 'kind'], 'route'], ['!', ['get', 'dashed']]],
    paint: { 'line-color': '#10b981', 'line-width': 4.5, 'line-opacity': 0.98 },
  });
  add({
    id: 'ov-tour-line-dash', type: 'line', source: OVERLAY.tour, layout: { 'line-join': 'round' },
    filter: ['all', ['==', ['get', 'kind'], 'route'], ['get', 'dashed']],
    paint: { 'line-color': '#10b981', 'line-width': 4.5, 'line-opacity': 0.98, 'line-dasharray': [1.8, 1.3] },
  });
  add({
    id: 'ov-tour-draft', type: 'line', source: OVERLAY.tour, filter: ['==', ['get', 'kind'], 'draft'],
    paint: { 'line-color': '#10b981', 'line-width': 2.5, 'line-opacity': 0.45, 'line-dasharray': [1.6, 3.2] },
  });
  // Verso e chilometri: piccoli, dentro e sopra la linea
  add({
    id: 'ov-tour-arrow', type: 'symbol', source: OVERLAY.tour, minzoom: 11, filter: ['==', ['get', 'kind'], 'route'],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'poi-tour-arrow', 'icon-size': 0.8, 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  });
  add({
    id: 'ov-tour-km', type: 'symbol', source: OVERLAY.tour, minzoom: 10.5, filter: ['==', ['get', 'kind'], 'km'],
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'bottom', 'text-offset': [0, -0.45], 'text-padding': 4 },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#052e16', 'text-halo-width': 1.6 },
  });
  // Anteprima di «Ripara»: stessi colori del percorso del pianificatore (intera sui sentieri, tratteggiata fuori)
  add({ id: 'ov-repair-casing', type: 'line', source: OVERLAY.repair, layout: round, paint: { 'line-color': '#052e16', 'line-width': 7.5, 'line-opacity': 0.85 } });
  add({
    id: 'ov-repair-line', type: 'line', source: OVERLAY.repair, layout: round, filter: ['get', 'onTrail'],
    paint: { 'line-color': '#10b981', 'line-width': 4.5, 'line-opacity': 0.98 },
  });
  add({
    id: 'ov-repair-dash', type: 'line', source: OVERLAY.repair, layout: { 'line-join': 'round' }, filter: ['!', ['get', 'onTrail']],
    paint: { 'line-color': '#10b981', 'line-width': 4.5, 'line-opacity': 0.98, 'line-dasharray': [1.8, 1.3] },
  });
  add({
    id: 'ov-target-line', type: 'line', source: OVERLAY.target, layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#06b6d4', 'line-width': 2.5, 'line-opacity': 0.9, 'line-dasharray': [3.2, 3.2] },
  });
  addHutLayers(add, hutsBelow(map));
  // Dopo un cambio di stile i livelli dell'app finiscono in cima: i rifugi tornano sotto i nomi
  const below = hutsBelow(map);
  if (below && map.getLayer('ov-huts')) map.moveLayer('ov-huts', below);
  // L'alone dell'icona scelta va subito sotto le icone dei punti, sopra strade e sentieri
  const firstPoi = ['poi-detail', 'poi-minor'].find(id => map.getLayer(id));
  if (map.getLayer('ov-highlight-point') && firstPoi) map.moveLayer('ov-highlight-point', firstPoi);
}

// --- Rifugi e bivacchi sempre sulla mappa (dai dati dei punti dell'app, anche offline) ---
// Discreti come in Mapy: solo il simbolo, piccolo, senza nome finché non si è vicini. Diventano
// segnaposto grandi solo se il loro tipo è scelto nei filtri (marker HTML in App.tsx).
// Zoom MapLibre = zoom app - 1: icona da app 13, nome e quota da app 15.
// Stanno sotto i nomi di cime, paesi e valli: se si sovrappongono, vincono i nomi.
const hutLabel: ExpressionSpecification = ['case', ['>', ['get', 'ele'], 0],
  ['concat', ['coalesce', ['get', 'name'], ''], ' ', ['to-string', ['get', 'ele']]],
  ['coalesce', ['get', 'name'], '']] as unknown as ExpressionSpecification;

export const HUT_LAYERS = ['ov-huts'];

function addHutLayers(add: (layer: LayerSpecification, below?: string) => void, below?: string) {
  add({
    id: 'ov-huts', type: 'symbol', source: OVERLAY.huts, minzoom: 12,
    layout: {
      'icon-image': ['match', ['get', 'kind'], 'rifugio', 'poi-hut-rifugio', 'poi-hut-bivacco'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.7, 14, 0.8, 16, 0.95],
      'icon-padding': 0,
      'symbol-sort-key': ['match', ['get', 'kind'], 'rifugio', 1, 2],
      'text-field': ['step', ['zoom'], '', 14, hutLabel] as ExpressionSpecification,
      'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-anchor': 'top', 'text-offset': [0, 0.8],
      'text-optional': true, 'text-max-width': 8,
    },
    paint: { 'text-color': '#5a4632', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 },
  }, below);
  // Categoria cercata («bagni») mostrata tutta sulla mappa: sopra gli altri simboli, ogni posto col suo
  add({
    id: 'ov-found', type: 'symbol', source: OVERLAY.found,
    layout: {
      'icon-image': ['get', 'image'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 0.85, 16, 1], 'icon-padding': 0, 'symbol-sort-key': ['get', 'order'],
      'text-field': ['step', ['zoom'], '', 14.5, ['get', 'name']] as ExpressionSpecification, 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-anchor': 'top', 'text-offset': [0, 1], 'text-optional': true, 'text-max-width': 8,
    },
    paint: { 'text-color': '#37474f', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 },
  });
}

/** I rifugi stanno sopra le icone dei punti e i nomi di strade, sotto cime e paesi. */
const hutsBelow = (map: maplibregl.Map) => (map.getLayer('peak-dot') ? 'peak-dot' : map.getLayer('label-valley-line') ? 'label-valley-line' : undefined);

/** Livelli che rispondono al tocco: si controllano prima del tocco generico sulla mappa. */
export const TAPPABLE_LAYERS = { gpx: 'ov-gpx-line', tour: ['ov-tour-line', 'ov-tour-line-dash'] } as const;

/** Elemento toccato tra i livelli indicati, con un margine per le dita. */
export function featureAt(map: maplibregl.Map, point: maplibregl.Point, layers: string[], tolerance = 12) {
  const present = layers.filter(id => map.getLayer(id));
  if (!present.length) return null;
  const box: [maplibregl.PointLike, maplibregl.PointLike] = [
    [point.x - tolerance, point.y - tolerance],
    [point.x + tolerance, point.y + tolerance],
  ];
  return map.queryRenderedFeatures(box, { layers: present })[0] ?? null;
}

/** Punti della mappa Montagna che si possono toccare (acqua, sorgenti, campeggi, panorami, impianti...). */
export const BASE_POI_LAYERS = ['poi-main', 'poi-minor', 'poi-detail', 'poi-lake'];

/** Nasconde le icone piccole dei punti scelti (sopra c'è la goccia grande). Ritorna la funzione che le rimette.
 *  Con 'hut' nasconde quelle dei ricoveri che l'app disegna già come rifugio o bivacco: erano solo coperte, e chiudendo
 *  la scheda l'ombrello si vedeva per un attimo (difetto 113). */
export function hidePickedIcons(map: maplibregl.Map, ids: number[], why: 'picked' | 'hut' = 'picked'): () => void {
  const each = (run: (target: maplibregl.FeatureIdentifier) => void) => {
    if (!map.getSource('outdoor')) return; // mappa Montagna non scaricata
    for (const id of ids) for (const sourceLayer of ['pois', 'peaks']) run({ source: 'outdoor', sourceLayer, id });
  };
  each(t => map.setFeatureState(t, { [why]: true }));
  return () => { if (map.style) each(t => map.removeFeatureState(t, why)); };
}

/** Tutti gli elementi sotto il dito tra i livelli indicati, dal più vicino al punto toccato. */
export function featuresAt(map: maplibregl.Map, point: maplibregl.Point, layers: string[], tolerance = 16) {
  const present = layers.filter(id => map.getLayer(id));
  if (!present.length) return [];
  const box: [maplibregl.PointLike, maplibregl.PointLike] = [
    [point.x - tolerance, point.y - tolerance],
    [point.x + tolerance, point.y + tolerance],
  ];
  const dist = (f: maplibregl.MapGeoJSONFeature) => {
    if (f.geometry.type !== 'Point') return Infinity;
    const p = map.project(f.geometry.coordinates as [number, number]);
    return Math.hypot(p.x - point.x, p.y - point.y);
  };
  return map.queryRenderedFeatures(box, { layers: present })
    .map(f => ({ f, d: dist(f) }))
    .sort((a, b) => a.d - b.d)
    .map(x => x.f);
}

// --- Radar pioggia: un livello per fotogramma, si mostra solo quello corrente ---
export function setRadarFrames(map: maplibregl.Map, urls: string[]) {
  clearRadar(map);
  const before = map.getLayer('ov-gpx-line') ? 'ov-gpx-line' : undefined;
  urls.forEach((url, i) => {
    map.addSource(`radar-${i}`, { type: 'raster', tiles: [url], tileSize: 256, maxzoom: 7, attribution: '© RainViewer' });
    map.addLayer({
      id: `radar-${i}`, type: 'raster', source: `radar-${i}`,
      paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-opacity-transition': { duration: 0, delay: 0 } } as any,
    }, before);
  });
}
/** Ore previste: immagini del Nord-Est dopo le `start` misurate; fuori zona la mappa si scurisce, perché vuoto non sembri «asciutto». */
export function addForecastFrames(map: maplibregl.Map, start: number, images: string[], a: { north: number; south: number; west: number; east: number }) {
  const before = map.getLayer('ov-gpx-line') ? 'ov-gpx-line' : undefined;
  const corners: [[number, number], [number, number], [number, number], [number, number]] = [[a.west, a.north], [a.east, a.north], [a.east, a.south], [a.west, a.south]];
  if (!map.getSource('radar-fuori')) map.addSource('radar-fuori', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], [...corners, corners[0]]] } } });
  if (!map.getLayer('radar-fuori')) map.addLayer({ id: 'radar-fuori', type: 'fill', source: 'radar-fuori', paint: { 'fill-color': '#18181b', 'fill-opacity': 0, 'fill-opacity-transition': { duration: 0, delay: 0 } } as any }, before);
  images.forEach((url, i) => {
    const id = `radar-${start + i}`;
    map.addSource(id, { type: 'image', url, coordinates: corners });
    map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-opacity-transition': { duration: 0, delay: 0 } } as any }, before);
  });
}
export function showRadarFrame(map: maplibregl.Map, index: number, forecast = false) {
  if (map.getLayer('radar-fuori')) map.setPaintProperty('radar-fuori', 'fill-opacity', forecast ? 0.4 : 0);
  for (const l of styleLayers(map)) {
    if (!l.id.startsWith('radar-') || l.type !== 'raster') continue;
    map.setPaintProperty(l.id, 'raster-opacity', l.id === `radar-${index}` ? 0.85 : 0);
  }
}
export function clearRadar(map: maplibregl.Map) {
  for (const l of [...styleLayers(map)]) if (l.id.startsWith('radar-')) map.removeLayer(l.id);
  for (const id of Object.keys(styleSources(map))) if (id.startsWith('radar-')) map.removeSource(id);
}

// --- Curve di livello calcolate dal rilievo (file salvato o rete) ---
// Un indirizzo per file del rilievo: appena ne arriva uno nuovo le linee cambiano senza riavviare (difetto 102)
const contourUrls = new Map<string, string>();
export function setupContours(demMaxZoom: number): string {
  const key = `dem${demMaxZoom}v${terrainVersion()}`, known = contourUrls.get(key);
  if (known) return known;
  const dem = new mlcontour.DemSource({ id: key, url: 'dem-local://terrain/{z}/{x}/{y}', encoding: 'terrarium', maxzoom: demMaxZoom, worker: false });
  (dem as any).manager.getTile = async (url: string, ac: AbortController) => {
    const m = url.match(/(\d+)\/(\d+)\/(\d+)$/)!;
    const data = await getDemTile(+m[1], +m[2], +m[3], ac.signal);
    if (!data) throw Object.assign(new Error('nessuna tessera'), { status: 404 });
    return { data: new Blob([data], { type: 'image/png' }) };
  };
  dem.setupMaplibre(maplibregl as any);
  const url = dem.contourProtocolUrl({
    multiplier: 1,
    thresholds: { 11: [100, 500], 12: [50, 250], 13: [20, 100], 14: [10, 50], 15: [10, 50] },
    elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours',
  });
  contourUrls.set(key, url);
  return url;
}

// --- Stile di base ---
const raster = (tiles: string[], maxzoom: number, attribution: string): SourceSpecification => ({
  type: 'raster', tiles, tileSize: 256, maxzoom, attribution,
});
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const hidden = { visibility: 'none' as const };
/** Zona delle mappe da scaricare: ovest, sud, est, nord */
const ZONE: [number, number, number, number] = [10.25, 44.75, 13.25, 47.25];
export const SAVED_PHOTO = 'satellite-salvato';
/** Foto a 1,6 m, da vicino, sopra quella da 10 m: fuori da Trentino e Alto Adige è trasparente */
export const SAVED_DETAIL = 'satellite-salvato-dettaglio';
const DETAIL_ZONE: [number, number, number, number] = [10.38, 45.67, 12.48, 47.1];
/** La versione cambia quando si scarica o si elimina il file: la mappa ricarica i tasselli */
export const savedPhotoTiles = (version: string, file: 'satellite' | 'detail' = 'satellite') => `pmtiles-local://${file}/{z}/{x}/{y}?v=${version}`;

/** Bordo chiaro sotto sentieri e strade forestali, per leggerli sulla foto. Lo usa anche la Legenda */
export const SAT_CASING = {
  track: { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.8, 15, 3.6, 17, 5] as ExpressionSpecification },
  path: { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 15, 3.8, 17, 5.4] as ExpressionSpecification },
};
/** Colore delle curve di livello dove quello della Montagna non si legge */
export const CONTOUR_ON = { photo: '#d6d3d1', snowPhoto: '#24406e', winter: '#4a6592' };
/** Con la neve le curve sono più marcate: [ogni tanto, le altre]. Il bordo chiaro è solo sulla foto */
export const CONTOUR_SNOWY = { opacity: [0.85, 0.5], width: [1.3, 0.7], casing: { opacity: [0.5, 0.25], width: [3, 1.8] } };
export const byContourLevel = ([main, thin]: number[]) => ['match', ['get', 'level'], 1, main, thin] as unknown as ExpressionSpecification;

export interface MainStyleOptions {
  demMaxZoom: number;
  theme: MapTheme;
}

/**
 * Stile completo: mappa vettoriale "OSM Montagna" (dal file salvato) più le mappe raster online
 * e i livelli invernali, tutti presenti ma nascosti: applyBaseVisibility sceglie cosa mostrare.
 */
export function buildMainStyle(opts: MainStyleOptions): StyleSpecification {
  const style = applyMapTheme(
    buildOutdoorStyle({ origin: location.origin, demMaxZoom: opts.demMaxZoom, hillshade: true, contourUrl: setupContours(opts.demMaxZoom) }),
    opts.theme,
  );
  Object.assign(style.sources, {
    osm: raster(['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'], 19, '© OpenStreetMap'),
    opentopo: raster(['a', 'b', 'c'].map(s => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`), 17, '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap'),
    waymarked: raster(['https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png'], 17, '© Waymarked Trails'),
    'esri-places': raster([`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], 19, 'Esri'),
    'esri-roads': raster([`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], 19, 'Esri'),
    // Foto salvata sul telefono: sta sotto quella della rete, quindi si vede quando la rete manca o è debole
    [SAVED_PHOTO]: { type: 'raster', tiles: [savedPhotoTiles('')], tileSize: 256, minzoom: 7, maxzoom: 14, bounds: ZONE, attribution: 'Contiene dati Copernicus Sentinel modificati' },
    [SAVED_DETAIL]: { type: 'raster', tiles: [savedPhotoTiles('', 'detail')], tileSize: 256, minzoom: 13, maxzoom: 16, bounds: DETAIL_ZONE, attribution: 'Ortofoto: Provincia di Bolzano 2023, Provincia di Trento 2015 (CC BY)' },
    slope: { type: 'raster', tiles: ['slope://{z}/{x}/{y}'], tileSize: 256, minzoom: 10, maxzoom: 15 },
    aspect: { type: 'raster', tiles: ['aspect://{z}/{x}/{y}'], tileSize: 256, minzoom: 10, maxzoom: 15 },
  });
  const layers = style.layers;
  const at = (id: string) => layers.findIndex(l => l.id === id);
  // Basi raster subito sopra lo sfondo
  layers.splice(at('satellite') + 1, 0,
    { id: 'base-osm', type: 'raster', source: 'osm', layout: hidden, paint: { 'raster-fade-duration': 0 } },
    { id: 'base-topo', type: 'raster', source: 'opentopo', layout: hidden, paint: { 'raster-fade-duration': 0 } },
  );
  // La foto satellitare sta sopra colori del suolo e rilievo: dove manca (senza rete) si vede la mappa Montagna
  const [photo] = layers.splice(at('satellite'), 1);
  layers.splice(at('hillshade') + 1, 0, ...[SAVED_PHOTO, SAVED_DETAIL].map(id => ({ id, type: 'raster' as const, source: id, layout: hidden, paint: { 'raster-fade-duration': 0 } })), photo);
  const casing = (id: string, over: string[], paint: (typeof SAT_CASING)['path']): LayerSpecification => ({
    id, type: 'line', source: 'outdoor', 'source-layer': 'roads', layout: { ...hidden, 'line-join': 'round', 'line-cap': 'round' },
    filter: ['any', ...over.map(l => (layers.find(x => x.id === l) as any).filter)] as any,
    paint: { ...paint },
  });
  layers.splice(at('road-casing'), 0,
    casing('sat-track-casing', ['track', 'track-grade2', 'track-grade1'], SAT_CASING.track),
    casing('sat-path-casing', ['path-unknown', 'path-t1', 'path-t2-3', 'path-t4', 'ferrata'], SAT_CASING.path),
  );
  // Piste, fondo e scialpinismo dell'Invernale: sopra strade e sentieri, sotto gli impianti; nomi sotto quelli degli impianti
  layers.splice(at('aerialway'), 0, ...structuredClone(WINTER_LINES));
  layers.splice(at('label-aerialway'), 0, ...structuredClone(WINTER_LABELS));
  // Sentieri, strade, piste e pendenze sotto le scritte
  const firstLabel = layers.findIndex(l => l.type === 'symbol');
  layers.splice(firstLabel, 0,
    { id: 'ovl-esri-roads', type: 'raster', source: 'esri-roads', layout: hidden },
    { id: 'ovl-waymarked', type: 'raster', source: 'waymarked', layout: hidden, paint: { 'raster-opacity': 0.85 } },
    { id: 'ovl-slope', type: 'raster', source: 'slope', layout: hidden, paint: { 'raster-fade-duration': 0 } },
    { id: 'ovl-aspect', type: 'raster', source: 'aspect', layout: hidden, paint: { 'raster-fade-duration': 0 } },
  );
  layers.push({ id: 'ovl-esri-places', type: 'raster', source: 'esri-places', layout: hidden });
  return style;
}

export interface BaseVisibility {
  style: BaseMapStyle;
  /** C'è il file "OSM Montagna": senza, la mappa Montagna ripiega su OSM online. */
  hasOutdoor: boolean;
  /** Foto dal satellite salvata sul telefono */
  hasSavedPhoto?: boolean;
  /** ...e anche quella a 1,6 m */
  hasSavedDetail?: boolean;
  /** Senza rete, o rete spenta dalle impostazioni */
  offline?: boolean;
  contours: boolean;
  slope: boolean;
  aspect: boolean;
  /** «Cosa mostrare» sopra la foto satellitare. */
  satellite: MapContent;
  /** «Cosa mostrare» sulla mappa Invernale. */
  winter: WinterContent;
  /** Solo in prova (MapsSheet): scelte della Montagna; senza, si vede tutto. */
  outdoor?: MapContent;
  /** Solo in prova (MapsSheet): scelte di «Neve satellite», al posto di `satellite`. */
  snowSat?: WinterContent;
  /** Solo in prova: neve (stimata o vera) sopra la foto, quindi fondo quasi bianco */
  snowOnPhoto?: boolean;
}

// Disegni del terreno che sulla foto coprirebbero la realtà: con il Satellite passano sotto la foto,
// così ricompaiono da soli dove la foto manca.
const UNDER_PHOTO = ['water', 'river', 'stream', 'coastline', 'cliff', 'ridge', 'buildings'];

// Colori originali dei livelli che le basi diverse ricolorano (curve di livello, rilievo)
const savedPaint = new WeakMap<maplibregl.Map, Record<string, unknown>>();
const paintOf = (map: maplibregl.Map, layer: string, prop: string) => {
  let saved = savedPaint.get(map);
  if (!saved) savedPaint.set(map, (saved = {}));
  const key = `${layer}|${prop}`;
  if (!(key in saved)) saved[key] = map.getPaintProperty(layer, prop as any);
  return saved[key];
};
/** Da chiamare dopo ogni cambio di stile: i colori salvati non valgono più. */
export const resetSavedPaint = (map: maplibregl.Map) => savedPaint.delete(map);

export function applyBaseVisibility(map: maplibregl.Map, view: BaseVisibility) {
  const v = view.snowSat ? { ...view, satellite: view.snowSat as MapContent } : view;
  const vector = v.style === 'outdoor' && v.hasOutdoor;
  const winter = v.style === 'winter';
  const winterVector = winter && v.hasOutdoor;
  const osm = v.style === 'standard' || ((winter || v.style === 'outdoor') && !v.hasOutdoor);
  const sat = v.style === 'satellite' || v.style === 'hybrid';
  const satVector = sat && v.hasOutdoor;
  const show = (id: string, on: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  };
  for (const l of styleLayers(map)) {
    // Lo sfondo chiaro anche sotto OpenStreetMap: se no, finché carica, si vede il nero della pagina
    if ((l as { source?: string }).source === 'outdoor' || l.id === 'background') show(l.id, vector || satVector || winterVector || (osm && l.id === 'background'));
  }
  const order = map.getLayersOrder();
  const terrainIsUnder = order.indexOf('water') < order.indexOf(SAVED_PHOTO);
  if (terrainIsUnder !== sat && map.getLayer(SAVED_PHOTO) && map.getLayer('piste')) {
    for (const id of UNDER_PHOTO) if (map.getLayer(id)) map.moveLayer(id, sat ? SAVED_PHOTO : 'piste');
  }
  for (const [key, ids] of Object.entries(CONTENT_LAYERS)) {
    for (const id of ids) {
      if (satVector) show(id, v.satellite[key as keyof typeof CONTENT_LAYERS]);
      else if (winterVector && !id.startsWith('sat-')) show(id, id !== 'piste' && v.winter[key as keyof typeof CONTENT_LAYERS]);
      else if (id.startsWith('sat-')) show(id, false);
      else if (vector && v.outdoor) show(id, v.outdoor[key as keyof typeof CONTENT_LAYERS]);
      else if (id === 'ov-huts') show(id, !sat || v.satellite.points);
    }
  }
  for (const key of ['pistes', 'skitour', 'hike'] as const) for (const id of WINTER_LAYERS[key]) show(id, (winterVector && v.winter[key]) || (satVector && !!v.snowSat?.[key]));
  show(SAVED_PHOTO, sat && !!v.hasSavedPhoto);
  show(SAVED_DETAIL, sat && !!v.hasSavedDetail);
  // Senza rete resterebbero pezzi sparsi della foto online, visti in passato, sopra quella salvata
  show('satellite', sat && !(v.offline && (v.hasSavedPhoto || v.hasSavedDetail)));
  show('base-osm', osm);
  show('base-topo', v.style === 'topo');
  show('ovl-waymarked', v.style === 'topo' || (sat && !v.hasOutdoor && v.satellite.trails));
  show('ovl-esri-roads', sat && !v.hasOutdoor && v.satellite.roads);
  show('ovl-esri-places', sat && !v.hasOutdoor && v.satellite.names);
  show('ovl-slope', v.slope);
  show('ovl-aspect', v.aspect);
  show('hillshade', vector || satVector || winter || osm);
  const contours = sat ? v.satellite.contours : winter ? v.winter.contours : v.contours && (vector || osm);
  show('contour', contours);
  show('contour-label', contours);

  // OpenStreetMap sostituisce Montagna e Neve dove mancano: chiara e poco satura, per somigliare (difetto 201)
  if (map.getLayer('base-osm')) {
    map.setPaintProperty('base-osm', 'raster-brightness-min', 0.04);
    map.setPaintProperty('base-osm', 'raster-brightness-max', 1);
    map.setPaintProperty('base-osm', 'raster-hue-rotate', winter ? -6 : 0);
    map.setPaintProperty('base-osm', 'raster-saturation', winter ? -0.35 : -0.15);
    map.setPaintProperty('base-osm', 'raster-contrast', winter ? 0.03 : 0);
  }
  // Tre varianti: chiara sulla foto, neve, colori originali dello stile
  const recolor = (layer: string, prop: string, photoValue: string, winterValue: string) => {
    if (!map.getLayer(layer)) return;
    const original = paintOf(map, layer, prop); // letto prima di cambiarlo, una volta sola
    const value = sat && layer !== 'hillshade' ? photoValue : winter ? winterValue : original;
    map.setPaintProperty(layer, prop as any, value);
  };
  // Sulla neve le curve chiare sparivano: blu scuro e più marcate
  const snowy = winter || !!v.snowOnPhoto;
  recolor('contour', 'line-color', v.snowOnPhoto ? CONTOUR_ON.snowPhoto : CONTOUR_ON.photo, CONTOUR_ON.winter);
  recolor('contour-label', 'text-color', v.snowOnPhoto ? '#1d3560' : '#e7e5e4', '#3d5480');
  recolor('contour-label', 'text-halo-color', v.snowOnPhoto ? '#f5f8fc' : 'rgba(9,9,11,0.85)', '#f5f8fc');
  if (map.getLayer('contour')) {
    const opacity = paintOf(map, 'contour', 'line-opacity'), width = paintOf(map, 'contour', 'line-width');
    map.setPaintProperty('contour', 'line-opacity', snowy ? byContourLevel(CONTOUR_SNOWY.opacity) : opacity as any);
    map.setPaintProperty('contour', 'line-width', snowy ? byContourLevel(CONTOUR_SNOWY.width) : width as any);
  }
  recolor('hillshade', 'hillshade-shadow-color', '#6b5d50', '#5b6f8f');
  // Colori da neve sui dati della Montagna; sulle altre mappe tornano quelli originali
  for (const [layer, prop, value] of WINTER_PAINT) {
    if (!map.getLayer(layer)) continue;
    const original = paintOf(map, layer, prop);
    map.setPaintProperty(layer, prop as any, winterVector ? value : original);
  }
}

/** Cambia lo stile di base tenendo tracce, percorsi e radar dell'app. */
export function replaceBaseStyle(map: maplibregl.Map, style: StyleSpecification, onReady: () => void) {
  resetSavedPaint(map);
  map.once('style.load', onReady);
  map.setStyle(style, {
    diff: false,
    transformStyle: (prev, next) => {
      if (!prev) return next;
      const sources = { ...next.sources };
      for (const [id, src] of Object.entries(prev.sources)) if (isAppLayer(id)) sources[id] = src;
      return { ...next, sources, layers: [...next.layers, ...prev.layers.filter(l => isAppLayer(l.id))] };
    },
  });
}

/** Tornata la rete: MapLibre non richiede da solo i riquadri mancati, e resterebbero vuoti finché non si sposta la mappa */
export function reloadOnlineTiles(map: maplibregl.Map) {
  // Indirizzi web, mappa, rilievo, curve di livello («…-contour://»), pendenze ed esposizione
  const online = /^(https?|pmtiles-local|dem-local|[\w-]+-contour|slope|aspect):/;
  for (const [id, s] of Object.entries(map.getStyle()?.sources ?? {})) if ('tiles' in s && online.test(s.tiles?.[0] ?? '')) map.refreshTiles(id);
}

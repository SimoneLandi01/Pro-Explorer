// Stile MapLibre della mappa "OSM Montagna" (dati: maps-build/montagna.yml), disegnato dalla scheda grafica.
// Sorgenti: "outdoor" (vettoriale, protocollo pmtiles-local://) e "dem" (rilievo Terrarium,
// protocollo dem-local://), entrambe lette dai file salvati nel telefono: vedi maplibreProtocols.ts.
import type { StyleSpecification, ExpressionSpecification } from 'maplibre-gl';
import { signImage } from './trailSign.ts';

/** Tipo di un punto per l'icona: le malghe segnate «caffè» o «bar» sono un ristoro. Stessa regola di foodKind (utils/placeKind.ts). */
const POI_NAME = ['coalesce', ['get', 'name'], ''];
export const poiKind = ['case',
  ['all', ['in', ['get', 'kind'], ['literal', ['cafe', 'bar']]],
    ['any', ['==', ['slice', POI_NAME, 0, 6], 'Malga '], ['==', ['slice', POI_NAME, 0, 7], 'Casera '], ['==', ['slice', POI_NAME, -3], 'Alm'], ['in', 'eralm', POI_NAME]]],
  'food', ['get', 'kind']] as unknown as ExpressionSpecification;

const REG = ['Noto Sans Regular'];
const MED = ['Noto Sans Medium'];
const ITA = ['Noto Sans Italic'];
const SMALL_LIFTS = ['drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet'];

/** Il punto scelto diventa una goccia: la sua icona piccola sparisce (stato messo da hidePickedIcons in mainMap.ts); il nome resta. */
const UNLESS_PICKED: ExpressionSpecification = ['case', ['any', ['boolean', ['feature-state', 'picked'], false], ['boolean', ['feature-state', 'hut'], false]], 0, 1];

const kind = (...kinds: string[]): ExpressionSpecification => ['in', ['get', 'kind'], ['literal', kinds]];
// "T1".."T6" -> 1..6, assente -> 0
const sac: ExpressionSpecification = ['to-number', ['slice', ['coalesce', ['get', 'sac'], 'T0'], 1], 0];
const isPath: ExpressionSpecification = ['==', ['get', 'kind'], 'path'];
const lin = (stops: [number, number][]): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as ExpressionSpecification;

const roadBase: ExpressionSpecification = [
  'match', ['get', 'kind'], 'highway', 1.6, 'major', 1.3, 'medium', 1.1,
  // Corsie dei parcheggi e accessi alle case più sottili delle vie
  ['match', ['coalesce', ['get', 'detail'], ''], ['parking_aisle', 'driveway'], 0.4, 'service', 0.6, 0.9],
];
// Marciapiedi, scale e zone pedonali senza grado SAC: stradine di paese, non sentieri
const TOWN_PATHS = ['footway', 'steps', 'pedestrian', 'cycleway'];
const isTownPath: ExpressionSpecification = ['all', isPath, ['==', sac, 0], ['in', ['coalesce', ['get', 'detail'], ''], ['literal', TOWN_PATHS]]];
// Larghezza strade: max(1, base * (z - 7) * 0.75)
const roadWidth = (extra: number): ExpressionSpecification => [
  'interpolate', ['linear'], ['zoom'],
  8, ['+', ['max', 1, ['*', roadBase, 0.75]], extra],
  18, ['+', ['max', 1, ['*', roadBase, 8.25]], extra],
];

const halo = { 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 };

export interface OutdoorStyleOptions {
  /** Origine dei caratteri, ad esempio location.origin */
  origin: string;
  demMaxZoom: number;
  hillshade?: boolean;
  /** URL delle tessere delle curve di livello (DemSource.contourProtocolUrl di maplibre-contour) */
  contourUrl?: string;
}

/** Livelli che il satellite sostituisce: si nascondono quando è acceso. */
export const VECTOR_FILL_LAYERS = ['background', 'landcover', 'glacier-outline', 'water', 'buildings', 'hillshade', 'contour', 'contour-label'];
export const SATELLITE_LAYER = 'satellite';

export function buildOutdoorStyle(opts: OutdoorStyleOptions): StyleSpecification {
  const src = 'outdoor';
  return {
    version: 8,
    glyphs: `${opts.origin}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      outdoor: {
        type: 'vector',
        tiles: ['pmtiles-local://outdoor/{z}/{x}/{y}'],
        minzoom: 0,
        maxzoom: 14,
        attribution: '© OpenStreetMap contributors (ODbL)',
      },
      dem: {
        type: 'raster-dem',
        tiles: ['dem-local://terrain/{z}/{x}/{y}'],
        encoding: 'terrarium',
        attribution: 'Rilievo: <a href="https://mapterhorn.com/attribution" target="_blank">Mapterhorn</a> (Provincia di Trento, Provincia di Bolzano, TINITALY/INGV, Copernicus e altri)',
        tileSize: 256,
        maxzoom: opts.demMaxZoom,
      },
      // Foto aeree Esri (solo con rete), come il satellite della mappa attuale
      satellite: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Foto aeree © Esri, Maxar, Earthstar Geographics',
      },
      ...(opts.contourUrl ? {
        contours: { type: 'vector' as const, tiles: [opts.contourUrl], maxzoom: 15 },
      } : {}),
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#f2efe9' } },
      {
        id: SATELLITE_LAYER, type: 'raster', source: 'satellite', layout: { visibility: 'none' },
        paint: { 'raster-saturation': -0.1, 'raster-contrast': 0.05 },
      },

      // --- Copertura del suolo ---
      {
        id: 'landcover', type: 'fill', source: src, 'source-layer': 'landcover',
        paint: {
          'fill-color': [
            'match', ['get', 'kind'],
            'farm', '#eef0d5', 'urban', '#e3e0dc', 'industrial', '#e5d9de', 'quarry', '#e5d9de',
            'grass', '#dcefc4', 'scrub', '#cde3b2', 'wetland', '#d6ebe6', 'wood', '#b9d8a0',
            'scree', '#ebe6de', 'rock', '#e2ddd5', 'glacier', '#e4f2f7',
            'parking', '#eceae6', 'pedestrian', '#f6f4f1', 'park', '#cfeac0', 'camp', '#def5c6', 'rgba(0,0,0,0)',
          ],
        },
      },
      // Trama sopra il colore di rocce e ghiaioni (immagini da services/mapImages.ts)
      {
        id: 'landcover-rock-tex', type: 'fill', source: src, 'source-layer': 'landcover', minzoom: 12,
        filter: kind('rock'), paint: { 'fill-pattern': 'tex-rock' },
      },
      {
        id: 'landcover-scree-tex', type: 'fill', source: src, 'source-layer': 'landcover', minzoom: 12,
        filter: kind('scree'), paint: { 'fill-pattern': 'tex-scree' },
      },
      {
        id: 'glacier-outline', type: 'line', source: src, 'source-layer': 'landcover', filter: kind('glacier'),
        paint: { 'line-color': '#8fb8d0', 'line-width': 1 },
      },

      // --- Rilievo ombreggiato ---
      ...(opts.hillshade === false ? [] : [{
        id: 'hillshade', type: 'hillshade' as const, source: 'dem',
        paint: {
          // Più leggero visto da lontano, dove le ombre coprivano tutto
          'hillshade-exaggeration': lin([[7, 0.2], [11, 0.35], [14, 0.3]]),
          'hillshade-shadow-color': '#6b5d50',
          'hillshade-highlight-color': '#fffaf0',
          'hillshade-accent-color': '#6b5a48',
        },
      }]),

      // --- Curve di livello (calcolate dal rilievo nel telefono) ---
      ...(opts.contourUrl ? [
        {
          id: 'contour', type: 'line' as const, source: 'contours', 'source-layer': 'contours', minzoom: 11,
          paint: {
            'line-color': '#a0784f',
            'line-opacity': ['match', ['get', 'level'], 1, 0.55, 0.3] as ExpressionSpecification,
            'line-width': ['match', ['get', 'level'], 1, 1, 0.5] as ExpressionSpecification,
          },
        },
        {
          id: 'contour-label', type: 'symbol' as const, source: 'contours', 'source-layer': 'contours', minzoom: 13,
          filter: ['==', ['get', 'level'], 1] as ExpressionSpecification,
          layout: {
            'symbol-placement': 'line' as const, 'text-field': ['concat', ['to-string', ['get', 'ele']], ''] as ExpressionSpecification,
            'text-font': REG, 'text-size': 9.5,
            // Spazio attorno alle quote: vicino ai paesi si accavallavano ai nomi (difetto 4)
            'text-padding': 12, 'symbol-spacing': 350,
          },
          paint: { 'text-color': '#8a6640', 'text-halo-color': '#f5f1ea', 'text-halo-width': 1.2 },
        },
      ] : []),

      // --- Acque ---
      { id: 'water', type: 'fill', source: src, 'source-layer': 'water', paint: { 'fill-color': '#aad3df' } },
      {
        id: 'river', type: 'line', source: src, 'source-layer': 'waterway', filter: kind('river', 'canal'),
        paint: { 'line-color': '#7fb6d4', 'line-width': lin([[9, 0.8], [13, 2], [16, 5]]) },
      },
      {
        id: 'stream', type: 'line', source: src, 'source-layer': 'waterway', filter: kind('stream'),
        paint: { 'line-color': '#8cc0dc', 'line-width': lin([[12, 0.5], [15, 1.4], [17, 2.4]]) },
      },
      { id: 'coastline', type: 'line', source: src, 'source-layer': 'coastline', paint: { 'line-color': '#7fb6d4', 'line-width': 1 } },

      // --- Rocce, creste ---
      {
        id: 'cliff', type: 'line', source: src, 'source-layer': 'natural_lines', filter: kind('cliff'),
        paint: { 'line-color': '#8f8577', 'line-width': lin([[13, 0.8], [16, 1.6]]) },
      },
      {
        id: 'ridge', type: 'line', source: src, 'source-layer': 'natural_lines', filter: kind('ridge', 'arete'),
        paint: { 'line-color': '#a89c8a', 'line-width': 0.8, 'line-dasharray': [4, 3] },
      },

      // --- Edifici ---
      {
        id: 'buildings', type: 'fill', source: src, 'source-layer': 'buildings',
        paint: { 'fill-color': '#d9d0c9', 'fill-outline-color': '#c4b6ab' },
      },

      // --- Piste da sci ---
      {
        id: 'piste', type: 'line', source: src, 'source-layer': 'piste', minzoom: 12, filter: kind('downhill'),
        paint: {
          'line-color': ['match', ['get', 'difficulty'], ['novice', 'easy'], '#4a90d9', 'intermediate', '#d0021b', '#222222'],
          'line-width': lin([[12, 1], [16, 3]]),
          'line-opacity': 0.45,
        },
      },

      // --- Strade ---
      {
        id: 'road-casing', type: 'line', source: src, 'source-layer': 'roads', filter: kind('highway', 'major', 'medium', 'minor'),
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#b5aca2', 'line-width': roadWidth(1.4) },
      },
      {
        id: 'road', type: 'line', source: src, 'source-layer': 'roads', filter: kind('highway', 'major', 'medium', 'minor'),
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['match', ['get', 'kind'], 'highway', '#e892a2', 'major', '#fcd6a4', 'medium', '#f7fabf', '#ffffff'],
          'line-width': roadWidth(0),
        },
      },
      {
        // Strade forestali per fondo (tracktype, come OsmAnd): grade1 asfaltata o compatta = linea
        // continua più spessa, grade2 tratteggio lungo, dal grade3 (sterrato, erba) tratteggio corto
        id: 'track', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', kind('track'), ['!', ['in', ['get', 'tracktype'], ['literal', ['grade1', 'grade2']]]]],
        paint: { 'line-color': '#9b6f3c', 'line-width': lin([[12, 0.8], [15, 1.6], [17, 2.4]]), 'line-dasharray': [3, 2.5] },
      },
      {
        id: 'track-grade2', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', kind('track'), ['==', ['get', 'tracktype'], 'grade2']],
        paint: { 'line-color': '#9b6f3c', 'line-width': lin([[12, 0.9], [15, 1.8], [17, 2.6]]), 'line-dasharray': [7, 2] },
      },
      {
        id: 'track-grade1', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', kind('track'), ['==', ['get', 'tracktype'], 'grade1']],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#9b6f3c', 'line-width': lin([[12, 1], [15, 2], [17, 3]]) },
      },

      // --- Sentieri per difficoltà ---
      {
        id: 'path-town-casing', type: 'line', source: src, 'source-layer': 'roads', filter: isTownPath, minzoom: 14,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#c2b9ae', 'line-width': lin([[14, 1.8], [16, 3.2], [18, 6]]) },
      },
      {
        id: 'path-town', type: 'line', source: src, 'source-layer': 'roads', filter: isTownPath, minzoom: 14,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#fbfaf8',
          'line-width': lin([[14, 0.8], [16, 1.8], [18, 4]]),
        },
      },
      {
        id: 'path-town-steps', type: 'line', source: src, 'source-layer': 'roads', minzoom: 15,
        filter: ['all', isTownPath, ['==', ['get', 'detail'], 'steps']],
        paint: { 'line-color': '#a39686', 'line-width': lin([[15, 1.4], [18, 4]]), 'line-dasharray': [0.4, 0.4] },
      },
      {
        id: 'path-unknown', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', isPath, ['==', sac, 0], ['!', isTownPath]],
        paint: { 'line-color': '#c4473a', 'line-width': lin([[12, 0.7], [15, 1.3], [17, 2]]), 'line-dasharray': [3, 2.5] },
      },
      {
        id: 'path-t1', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', isPath, ['==', sac, 1]],
        paint: { 'line-color': '#d0021b', 'line-width': lin([[12, 0.9], [15, 1.6], [17, 2.4]]), 'line-dasharray': [7, 3] },
      },
      {
        id: 'path-t2-3', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', isPath, ['in', sac, ['literal', [2, 3]]]],
        paint: { 'line-color': '#d0021b', 'line-width': lin([[12, 0.9], [15, 1.6], [17, 2.4]]), 'line-dasharray': [4, 3] },
      },
      {
        id: 'path-t4', type: 'line', source: src, 'source-layer': 'roads', filter: ['all', isPath, ['>=', sac, 4]],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#8b0010', 'line-width': lin([[12, 1], [15, 1.8], [17, 2.6]]), 'line-dasharray': [0.6, 1.8] },
      },
      {
        id: 'ferrata', type: 'line', source: src, 'source-layer': 'roads', filter: kind('ferrata'),
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#111111', 'line-width': lin([[12, 1.2], [15, 2], [17, 2.8]]), 'line-dasharray': [0.6, 1.4] },
      },

      // --- Ferrovie, impianti ---
      { id: 'rail', type: 'line', source: src, 'source-layer': 'rail', paint: { 'line-color': '#707070', 'line-width': lin([[8, 0.6], [14, 1.6]]) } },
      // Impianti: linea scura con trattini bianchi (come Mapy), più sottile per skilift e tapis roulant
      {
        id: 'aerialway', type: 'line', source: src, 'source-layer': 'aerialway',
        paint: {
          'line-color': '#333333',
          'line-width': ['interpolate', ['linear'], ['zoom'],
            ...[[11, 1], [14, 2.2], [16, 3.2]].flatMap(([z, w]) => [z, ['match', ['get', 'kind'], SMALL_LIFTS, w * 0.6, w]])] as ExpressionSpecification,
        },
      },
      {
        id: 'aerialway-dash', type: 'line', source: src, 'source-layer': 'aerialway', minzoom: 13,
        filter: ['!', ['in', ['get', 'kind'], ['literal', SMALL_LIFTS]]],
        paint: { 'line-color': '#ffffff', 'line-width': lin([[13, 0.8], [16, 1.6]]), 'line-dasharray': [3, 3] },
      },

      // --- Punti utili: acqua, sorgenti, campeggi, panorami, stazioni degli impianti, bus, picnic ---
      // --- Etichette ---
      {
        // Nomi delle valli lungo la valle, spaziati (come Mapy); i punti "valle" senza linea a parte
        id: 'label-valley-line', type: 'symbol', source: src, 'source-layer': 'natural_lines', minzoom: 11,
        filter: kind('valley'),
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': 400, 'text-field': ['get', 'name'], 'text-font': ITA,
          'text-size': lin([[11, 11], [14, 14]]), 'text-letter-spacing': 0.25, 'text-max-angle': 30,
        },
        paint: { 'text-color': '#6b5a47', ...halo },
      },
      {
        id: 'label-valley-point', type: 'symbol', source: src, 'source-layer': 'pois', minzoom: 12,
        filter: kind('valley'),
        layout: { 'text-field': ['get', 'name'], 'text-font': ITA, 'text-size': 12, 'text-letter-spacing': 0.2, 'text-max-width': 8 },
        paint: { 'text-color': '#6b5a47', ...halo },
      },
      {
        id: 'label-waterway', type: 'symbol', source: src, 'source-layer': 'waterway', minzoom: 13,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ITA, 'text-size': 10 },
        paint: { 'text-color': '#3f7aa0', ...halo },
      },
      {
        id: 'label-road', type: 'symbol', source: src, 'source-layer': 'roads', minzoom: 14,
        filter: kind('highway', 'major', 'medium', 'minor'),
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': REG, 'text-size': 10.5 },
        paint: { 'text-color': '#3a3a3a', ...halo },
      },
      {
        // Numero della strada su targhetta blu (SS48, SP...), come nelle mappe stradali
        id: 'label-road-ref', type: 'symbol', source: src, 'source-layer': 'roads', minzoom: 13,
        filter: ['all', kind('highway', 'major', 'medium'), ['has', 'ref']],
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': 320, 'text-rotation-alignment': 'viewport',
          'text-field': ['get', 'ref'], 'text-font': MED, 'text-size': 10, 'text-padding': 4,
        },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#2f5fb3', 'text-halo-width': 3 },
      },
      {
        id: 'label-aerialway', type: 'symbol', source: src, 'source-layer': 'aerialway', minzoom: 14,
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 300, 'text-field': ['coalesce', ['get', 'name'], ''], 'text-font': ITA, 'text-size': 10, 'text-offset': [0, -0.8] },
        paint: { 'text-color': '#333333', ...halo },
      },
      {
        // Mappe fino al 24/12/2026: solo il numero scritto sul singolo tratto. Quelle nuove non ce l'hanno: c'è label-trail
        id: 'label-path-ref', type: 'symbol', source: src, 'source-layer': 'roads', minzoom: 14,
        filter: ['any', isPath, ['==', ['get', 'kind'], 'ferrata']],
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': 220,
          'text-field': ['coalesce', ['get', 'ref'], ''], 'text-font': MED, 'text-size': 10,
        },
        paint: { 'text-color': '#b0001a', ...halo },
      },
      // Sentieri con numero o nome (maps-build/sentieri.mjs). trail-hit non si vede: dice quali sentieri passano sotto il dito
      {
        id: 'trail-hit', type: 'line', source: src, 'source-layer': 'trails', minzoom: 12,
        paint: { 'line-opacity': 0, 'line-width': 2 },
      },
      {
        // Segnavia dipinto sul posto, piccolo e ripetuto lungo il sentiero, da vicino con il numero o la sigla dentro
        // (proprietario, 30/12/2026). Nome e difficoltà si leggono nella scheda. Le immagini le disegna mapImages.ts quando servono
        id: 'label-trail', type: 'symbol', source: src, 'source-layer': 'trails', minzoom: 12, filter: ['has', 'sign'],
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': ['step', ['zoom'], 130, 13, 180], 'icon-image': ['step', ['zoom'], signImage(false), 13, signImage(true)],
          'icon-rotation-alignment': 'viewport', 'icon-padding': 10,
        },
      },
      // --- Punti utili: sopra i nomi di strade, sentieri e impianti, sotto cime e paesi ---
      // I punti minori stanno sotto i principali: nella gara per lo spazio vince il livello più in alto,
      // così acqua, sorgenti e cartelli non spariscono dietro un parcheggio o una fermata del bus.
      // Dettagli da vicino, come Mapy (21/12/2026): panchine, bagni, bacheche. Livello più basso: cedono
      // lo spazio a tutti gli altri punti. Attenzione: le tessere oltre lo zoom 15 sono quelle del 15, e un
      // livello con minzoom 16 viene scartato. Quindi minzoom 15 e icona di grandezza 0 (niente ingombro) fino al 16.
      {
        id: 'poi-detail', type: 'symbol', source: src, 'source-layer': 'pois', minzoom: 15,
        filter: kind('bench', 'toilets', 'board'),
        layout: { 'icon-image': ['concat', 'poi-', ['get', 'kind']], 'icon-size': lin([[15.9, 0], [16, 0.75], [18, 0.95]]), 'icon-padding': 1 },
        paint: { 'icon-opacity': UNLESS_PICKED },
      },
      {
        id: 'poi-minor', type: 'symbol', source: src, 'source-layer': 'pois', minzoom: 15,
        // Alberghi: niente doppioni dei rifugi (alcuni rifugi in OSM sono segnati come albergo)
        filter: ['all',
          kind('bus', 'picnic', 'parking', 'food', 'info', 'restaurant', 'cafe', 'bar', 'hotel', 'church', 'cross', 'tower'),
          ['any', ['!=', ['get', 'kind'], 'hotel'], ['!', ['in', 'rifug', ['downcase', ['coalesce', ['get', 'name'], '']]]]],
        ],
        layout: { 'icon-image': ['concat', 'poi-', poiKind], 'icon-size': lin([[15, 0.65], [17, 0.9]]), 'icon-padding': 1 },
        paint: { 'icon-opacity': UNLESS_PICKED },
      },

      {
        // Laghi e laghetti con nome, come Mapy (21/12/2026): icona a onde e nome in corsivo blu
        id: 'poi-lake', type: 'symbol', source: src, 'source-layer': 'pois', minzoom: 13,
        filter: kind('lake'),
        layout: {
          'icon-image': 'poi-lake', 'icon-size': lin([[13, 0.7], [16, 0.95]]), 'icon-padding': 1,
          'text-field': ['coalesce', ['get', 'name'], ''], 'text-font': ITA, 'text-size': 10,
          'text-anchor': 'top', 'text-offset': [0, 1], 'text-optional': true, 'text-max-width': 8,
        },
        paint: { 'text-color': '#2a6f9e', ...halo, 'icon-opacity': UNLESS_PICKED },
      },
      {
        id: 'poi-main', type: 'symbol', source: src, 'source-layer': 'pois', minzoom: 14,
        filter: kind('drinking', 'fountain', 'water', 'spring', 'camp', 'viewpoint', 'lift', 'cave', 'guidepost', 'climbing', 'takeoff', 'shelter', 'sos'),
        layout: {
          'icon-image': ['concat', 'poi-', ['get', 'kind']],
          'icon-size': lin([[14, 0.75], [17, 1]]),
          'icon-padding': 1,
          // A parità di spazio: prima acqua e sorgenti, poi gli altri
          'symbol-sort-key': ['match', ['get', 'kind'], ['drinking', 'water', 'spring', 'sos'], 0, ['fountain', 'guidepost', 'shelter'], 1, 2],
          // Nomi delle stazioni degli impianti già da zoom 14 (app 15), come Mapy; gli altri nomi da 16
          'text-field': ['step', ['zoom'], '',
            14, ['case', ['==', ['get', 'kind'], 'lift'], ['coalesce', ['get', 'name'], ''], ''],
            16, ['coalesce', ['get', 'name'], '']],
          'text-font': ['case', ['==', ['get', 'kind'], 'lift'], ['literal', MED], ['literal', REG]] as ExpressionSpecification,
          'text-size': 10, 'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true,
          'text-max-width': 8,
        },
        paint: { 'text-color': '#4a4a4a', ...halo, 'icon-opacity': UNLESS_PICKED },
      },

      {
        id: 'peak-dot', type: 'circle', source: src, 'source-layer': 'peaks', minzoom: 12,
        paint: { 'circle-radius': 2.5, 'circle-color': '#7a5a3a', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1, 'circle-opacity': UNLESS_PICKED, 'circle-stroke-opacity': UNLESS_PICKED },
      },
      {
        id: 'label-peak', type: 'symbol', source: src, 'source-layer': 'peaks',
        layout: {
          'text-field': ['case', ['has', 'ele'], ['concat', ['get', 'name'], ' ', ['to-string', ['get', 'ele']]], ['get', 'name']],
          // Passi e forcelle in corsivo, cime in grassetto
          'text-font': ['match', ['get', 'kind'], 'saddle', ['literal', ITA], ['literal', MED]] as ExpressionSpecification,
          'text-size': lin([[12, 10], [13, 11.5]]),
          'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
          'text-radial-offset': 0.6,
          'text-padding': 6,
          // A parità di spazio vince la cima più alta
          'symbol-sort-key': ['-', 0, ['to-number', ['coalesce', ['get', 'ele'], 0], 0]],
          'text-max-width': 9,
        },
        paint: { 'text-color': '#5b3e22', ...halo },
      },
      {
        id: 'label-hamlet', type: 'symbol', source: src, 'source-layer': 'places', filter: kind('hamlet', 'locality', 'isolated_dwelling'),
        layout: { 'text-field': ['get', 'name'], 'text-font': ITA, 'text-size': 11, 'text-padding': 5 },
        paint: { 'text-color': '#4a4a4a', ...halo },
      },
      {
        id: 'label-village', type: 'symbol', source: src, 'source-layer': 'places', filter: kind('village'),
        layout: { 'text-field': ['get', 'name'], 'text-font': MED, 'text-size': lin([[12, 11], [13, 13]]), 'text-padding': 5 },
        paint: { 'text-color': '#333333', ...halo },
      },
      {
        id: 'label-town', type: 'symbol', source: src, 'source-layer': 'places', filter: kind('city', 'town'),
        layout: { 'text-field': ['get', 'name'], 'text-font': MED, 'text-size': lin([[9, 12], [10, 15]]) },
        paint: { 'text-color': '#2b2b2b', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
      },
    ],
  } as StyleSpecification;
}

// Immagini usate dallo stile MapLibre: icone dei punti utili (acqua, picnic, campeggi...) e trame
// di rocce e ghiaioni. Non servono file esterni: le icone vengono da lucide-react, le trame si
// disegnano su un canvas. Tutto pronto prima di creare la mappa, poi aggiunto a ogni stile.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Backpack, Banknote, Fuel, HeartPulse, Hospital, Pill, PlugZap, ShoppingCart, Droplet, Droplets, Caravan, Binoculars, Bus, CableCar, Mountain, Signpost, Pickaxe, Wind, CircleParking, UtensilsCrossed, Umbrella, Info, Coffee, Wine, Bed, Toilet, Church, RadioTower, Phone, Waves, MapPin, Building2, Landmark, LayoutGrid, Crosshair, Footprints, Route, Snowflake, Soup, TrainFront, TreePine } from 'lucide-react';
import type { Map as MlMap } from 'maplibre-gl';
import { COMMON_SIGN, SIGN_PREFIX, trailSignSvg } from './trailSign.ts';

type ImageSource = HTMLImageElement | ImageData;

const POI_ICONS: Record<string, { icon: typeof Droplet; color: string }> = {
  'poi-spring': { icon: Droplets, color: '#0b7fa8' },
  'poi-camp': { icon: Caravan, color: '#2e7d32' }, // la tenda è del bivacco
  'poi-viewpoint': { icon: Binoculars, color: '#8e5b2b' },
  'poi-bus': { icon: Bus, color: '#2f5fb3' },
  'poi-lift': { icon: CableCar, color: '#333333' },
  // Come Mapy: cartelli, falesie, decolli parapendio, parcheggi, ristori, ripari, uffici turistici
  'poi-guidepost': { icon: Signpost, color: '#b45309' },
  'poi-climbing': { icon: Pickaxe, color: '#6d4c41' },
  'poi-takeoff': { icon: Wind, color: '#00897b' },
  'poi-parking': { icon: CircleParking, color: '#2f5fb3' },
  'poi-food': { icon: Soup, color: '#c0392b' },
  'poi-shelter': { icon: Umbrella, color: '#795548' },
  'poi-info': { icon: Info, color: '#2f5fb3' },
  // Come Mapy (21/12/2026): ristorante, caffè e bar distinti ('food', il ristoro, è per le malghe: foodKind in utils/placeKind.ts)
  'poi-restaurant': { icon: UtensilsCrossed, color: '#c0392b' },
  'poi-cafe': { icon: Coffee, color: '#c0392b' },
  'poi-bar': { icon: Wine, color: '#c0392b' },
  'poi-hotel': { icon: Bed, color: '#3949ab' },
  'poi-toilets': { icon: Toilet, color: '#546e7a' },
  'poi-church': { icon: Church, color: '#5d4037' },
  'poi-tower': { icon: RadioTower, color: '#616161' },
  'poi-sos': { icon: Phone, color: '#d32f2f' },
};

// Simboli disegnati a mano (lucide non li ha): stile come Mapy
// Acqua potabile: rubinetto (la goccia si confondeva con le gocce della sorgente)
const TAP = { color: '#1e88e5', paths: '<path d="M2 8h11a5 5 0 0 1 5 5v2h-5v-1.5a.5.5 0 0 0-.5-.5H2Z"/><path d="M8 8V4"/><path d="M4.5 4h7"/><path d="M15.5 18.5V21"/>' };
const POI_GLYPHS: Record<string, { color: string; paths: string }> = {
  'poi-drinking': TAP, 'poi-water': TAP, // water: le mappe vecchie non distinguono (mapPoiLabels.ts)
  // Fontana: vasca con lo zampillo
  'poi-fountain': { color: '#1e88e5', paths: '<path d="M12 5v9"/><path d="M12 7c-1.2-3-5-3-5.5.5"/><path d="M12 7c1.2-3 5-3 5.5.5"/><path d="M3 14h18"/><path d="M5 14c0 4 2.5 6 7 6s7-2 7-6"/>' },
  // Tavolo da picnic: piano, gambe a A, panca
  'poi-picnic': { color: '#6d8b2f', paths: '<path d="M6 5h12"/><path d="M9.5 5 6 20"/><path d="m14.5 5 3.5 15"/><path d="M2 12.5h20"/>' },
  // Panchina: schienale, seduta, gambe
  'poi-bench': { color: '#6d8b2f', paths: '<path d="M5 6h14"/><path d="M5 6v6"/><path d="M19 6v6"/><path d="M3 12h18"/><path d="M6 12v7"/><path d="M18 12v7"/>' },
  // Grotta o pozzo: roccia con l'ingresso buio (con la montagna sembrava una cima)
  'poi-cave': { color: '#5d4037', paths: '<path d="M2 20.5 4 12l3-5 4-3 5 1 4 5 2 10.5Z"/><path d="M8.5 20.5V16a3.5 3.5 0 0 1 7 0v4.5Z"/><path d="M12 14v6"/><path d="M10.3 15v5.5"/><path d="M13.7 15v5.5"/>' },
  // Croce o capitello
  'poi-cross': { color: '#5d4037', paths: '<path d="M12 3v18"/><path d="M7 8h10"/>' },
  // Bacheca o cartina dei sentieri
  'poi-board': { color: '#8d6e63', paths: '<rect x="4" y="4" width="16" height="10" rx="1"/><path d="M8 14v6"/><path d="M16 14v6"/>' },
};

// Rifugi e bivacchi: stesso simbolo dei filtri
const HUT_GLYPHS: Record<string, { color: string; paths: string }> = {
  'poi-hut-rifugio': {
    color: '#c62828',
    paths: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  },
  'poi-hut-bivacco': {
    color: '#d35400',
    paths: '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>',
  },
};

const cache = new Map<string, ImageSource>();
let ready: Promise<void> | null = null;

// Icone discrete, come Mapy: solo il simbolo colorato con un bordo bianco, senza tondo pieno.
// 40x40 con pixelRatio 2 = 20 px sulla mappa a icon-size 1.
const glyphIcon = (inner: string, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">`
  + `<g transform="translate(5.6 5.6) scale(1.2)" fill="none" stroke-linecap="round" stroke-linejoin="round">`
  + `<g stroke="#ffffff" stroke-width="5" stroke-opacity="0.95">${inner}</g>`
  + `<g stroke="${color}" stroke-width="2.5">${inner}</g></g></svg>`;

const lucideInner = (icon: typeof Droplet) =>
  renderToStaticMarkup(createElement(icon, { size: 24 })).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

/** Tipi che la mappa scrive solo come nome o disegna come linea: il loro simbolo serve alla goccia e alle liste */
const PLACE_ICONS: Record<string, { icon: typeof Droplet; color: string }> = {
  peak: { icon: Mountain, color: '#8a4b1f' },
  lake: { icon: Waves, color: '#1e88e5' },
  city: { icon: Building2, color: '#455a64' },
  municipality: { icon: Landmark, color: '#455a64' },
  district: { icon: LayoutGrid, color: '#455a64' },
  place: { icon: MapPin, color: '#b45309' },
  coords: { icon: Crosshair, color: '#b45309' },
  path: { icon: Footprints, color: '#546e7a' },
  track: { icon: Route, color: '#546e7a' },
  piste: { icon: Snowflake, color: '#1565c0' },
  train: { icon: TrainFront, color: '#2f5fb3' },
  // Servizi della ricerca (services/publicServices.ts)
  pharmacy: { icon: Pill, color: '#2e7d32' },
  bank: { icon: Banknote, color: '#00695c' },
  groceries: { icon: ShoppingCart, color: '#ad1457' },
  defibrillator: { icon: HeartPulse, color: '#c62828' },
  fuel: { icon: Fuel, color: '#4e342e' },
  charging: { icon: PlugZap, color: '#00838f' },
  hospital: { icon: Hospital, color: '#c62828' },
  sports: { icon: Backpack, color: '#6a1b9a' },
  reserve: { icon: TreePine, color: '#2e7d32' },
};
/** Punti dell'app e dei Filtri: lo stesso disegno della mappa, col colore del loro filtro (proprietario, 27/12/2026: tavolo e binocolo ovunque) */
const APP_KINDS: Record<string, { like: string; color: string }> = {
  'app-fountain': { like: 'spring', color: '#0284c7' },
  'app-picnic': { like: 'picnic', color: '#16a34a' },
  'app-viewpoint': { like: 'viewpoint', color: '#9333ea' },
};
/** Disegnati a mano nello stile delle altre: solo linee (scelte dal proprietario il 25/12/2026). Spunti da Temaki e Maki. */
const PLACE_GLYPHS: Record<string, { color: string; paths: string }> = {
  // La sella: due spalle e l'avvallamento in mezzo
  saddle: { color: '#8a4b1f', paths: '<path d="M1.5 20 5 5c1.5 6 4 8.5 7 8.5S17.5 11 19 5l3.5 15Z"/>' },
  // Due versanti e il fiume che scende
  valley: { color: '#4e7d3a', paths: '<path d="M1.5 20 6.5 6l4 8"/><path d="M22.5 20 17.5 6l-4 8"/><path d="M12 14.5c-2 1.5 2 2.5 0 4-1 .8-1 1.7-1 2.5"/>' },
  // Profilo seghettato sopra la base
  ridge: { color: '#6b5b4b', paths: '<path d="m1.5 17 4-7 3 4 4.5-10 4 8 2-3 3.5 8"/><path d="M5 21h14"/>' },
  // Altopiano, salto verticale, base
  cliff: { color: '#6b5b4b', paths: '<path d="M2 4h10l-1.5 5 2 4-1.5 7h11"/><path d="M2 9h4"/><path d="M2 14.5h5"/>' },
  // Due pareti strette con l'acqua sul fondo
  gorge: { color: '#6b5b4b', paths: '<path d="M2 3h5.5L6 9l2.5 5L7 21H2"/><path d="M22 3h-5.5L18 9l-2.5 5 1.5 7h5"/><path d="M12 5v3"/><path d="M12 12v3"/><path d="M12 19v2"/>' },
  stream: { color: '#0b7fa8', paths: '<path d="M8 2c-6 6 5 8 0 13-2 2-2.5 4-2 7"/><path d="M16 2c-6 6 5 8 0 13-2 2-2.5 4-2 7"/>' },
  waterfall: { color: '#0b7fa8', paths: '<path d="M2 4h9a4 4 0 0 1 4 4v7"/><path d="M2 8.5h6a2.5 2.5 0 0 1 2.5 2.5v4"/><path d="M19.5 9v6"/><path d="M2 20c1.7-1.7 3.3-1.7 5 0s3.3 1.7 5 0 3.3-1.7 5 0 3.3 1.7 5 0"/>' },
  // Paese: due case; frazione: una casa e un albero
  town: { color: '#455a64', paths: '<path d="M2 21V10l5-5 5 5v11"/><path d="M12 14l4.5-4 5 4.5V21"/><path d="M1.5 21h21"/><path d="M7 21v-5"/>' },
  hamlet: { color: '#455a64', paths: '<path d="M2 21v-8l5-5 5 5v8Z"/><circle cx="18" cy="10" r="4"/><path d="M18 14v7"/>' },
  // Via ferrata: scala
  ferrata: { color: '#b71c1c', paths: '<path d="M7 2v20"/><path d="M17 2v20"/><path d="M7 6h10"/><path d="M7 12h10"/><path d="M7 18h10"/>' },
  road: { color: '#546e7a', paths: '<path d="M8 3 3 21"/><path d="m16 3 5 18"/><path d="M12 4v2.5"/><path d="M12 10.5v3"/><path d="M12 17.5v3"/>' },
  // Impianto (la linea): seggiola appesa alla fune; la stazione ha la cabina
  aerialway: { color: '#333333', paths: '<path d="M2 5 22 2"/><path d="M12 3.5V9"/><path d="M7 9h5"/><path d="M7 9v7h8"/><path d="M15 16v5"/>' },
};
const HUT_KINDS: Record<string, string> = { rifugio: 'poi-hut-rifugio', bivacco: 'poi-hut-bivacco' };

/** Simbolo e colore di ogni tipo di punto: goccia del punto scelto, lista «Quale vuoi aprire?», risultati della ricerca.
 *  Un tipo, un simbolo: tests/icone.test.ts controlla che non ce ne siano due uguali. */
export const poiGlyph = (kind: string): { color: string; paths: string } => {
  const app = APP_KINDS[kind];
  if (app) return { color: app.color, paths: poiGlyph(app.like).paths };
  const id = HUT_KINDS[kind] ?? `poi-${kind}`;
  const drawn = HUT_GLYPHS[id] ?? POI_GLYPHS[id] ?? PLACE_GLYPHS[kind];
  if (drawn) return drawn;
  const lucide = POI_ICONS[id] ?? PLACE_ICONS[kind] ?? PLACE_ICONS.place;
  return { color: lucide.color, paths: lucideInner(lucide.icon) };
};
/** Tutti i tipi che hanno un simbolo proprio */
export const GLYPH_KINDS = [...new Set([...Object.keys(HUT_KINDS), ...[...Object.keys(POI_ICONS), ...Object.keys(POI_GLYPHS)].map(k => k.slice(4)), ...Object.keys(PLACE_ICONS), ...Object.keys(PLACE_GLYPHS), ...Object.keys(APP_KINDS)])];

/** L'icona come sta sulla mappa, col bordo bianco: per la Legenda */
export const mapIconSvg = (kind: string) => { if (kind === 'lake') return LAKE_ICON; if (kind === 'trail-sign') return trailSignSvg(COMMON_SIGN); const { color, paths } = poiGlyph(kind); return glyphIcon(paths, color); };
const svgIcon = (icon: typeof Droplet, color: string) => glyphIcon(lucideInner(icon), color);

// Lago o laghetto, come Mapy: tondo blu con onde bianche, si vede anche sopra l acqua
const LAKE_ICON =
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">`
  + `<circle cx="20" cy="20" r="15" fill="#1e88e5" stroke="#ffffff" stroke-width="2.5"/>`
  + `<g fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round">`
  + `<path d="M11 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M11 23c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></g></svg>`;

const loadSvg = (svg: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });

/** Verso del percorso del pianificatore, lungo la linea verde */
const TOUR_ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><path d="M7 4l6 6-6 6" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Trama ripetibile 32x32 disegnata con una funzione sul canvas. */
const texture = (draw: (ctx: CanvasRenderingContext2D) => void): ImageData => {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  return ctx.getImageData(0, 0, 32, 32);
};

const makeTextures = () => {
  // Roccia: piccoli segni a "v" sparsi, come le carte topografiche
  cache.set('tex-rock', texture(ctx => {
    ctx.strokeStyle = 'rgba(110,100,90,0.32)';
    ctx.lineWidth = 1;
    for (const [x, y] of [[5, 6], [21, 3], [13, 17], [28, 20], [4, 26], [19, 28]]) {
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 1.5);
      ctx.lineTo(x, y + 1.5);
      ctx.lineTo(x + 2, y - 1.5);
      ctx.stroke();
    }
  }));
  // Ghiaione: puntini irregolari
  cache.set('tex-scree', texture(ctx => {
    ctx.fillStyle = 'rgba(120,110,100,0.45)';
    for (const [x, y, r] of [[3, 4, 1.1], [12, 9, 0.9], [24, 5, 1.2], [8, 20, 1], [18, 17, 1.3], [28, 14, 0.9], [15, 28, 1.1], [27, 27, 1], [3, 13, 0.8]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }));
};

/** Prepara tutte le immagini (una volta sola). Va atteso prima di creare la mappa. */
export const prepareMapImages = (): Promise<void> => {
  if (!ready) {
    ready = (async () => {
      makeTextures();
      cache.set('poi-lake', await loadSvg(LAKE_ICON));
      cache.set('poi-tour-arrow', await loadSvg(TOUR_ARROW));
      await Promise.all(Object.entries(POI_ICONS).map(async ([id, { icon, color }]) => {
        cache.set(id, await loadSvg(svgIcon(icon, color)));
      }));
      await Promise.all(Object.entries({ ...HUT_GLYPHS, ...POI_GLYPHS }).map(async ([id, { color, paths }]) => {
        cache.set(id, await loadSvg(glyphIcon(paths, color)));
      }));
    })();
  }
  return ready;
};

/** Risultati di una ricerca sulla mappa: il simbolo di sempre in un tondo cerchiato d'arancione, per distinguerli da quelli già disegnati */
export const kindImage = (kind: string) => `found-${kind}`;
const foundSvg = (kind: string) => {
  const { color, paths } = poiGlyph(kind);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fff" stroke="#ea580c" stroke-width="2.5"/><g transform="translate(8.4 8.4) scale(.8)" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
};
export const loadKindImages = async (map: MlMap, kinds: string[]): Promise<void> => {
  await Promise.all(kinds.map(async kind => {
    const id = kindImage(kind);
    if (!cache.has(id)) cache.set(id, await loadSvg(foundSvg(kind)));
    if (!map.hasImage(id)) map.addImage(id, cache.get(id) as any, { pixelRatio: 2 });
  }));
};

/** Trama della mappa come immagine per una pagina; vuota se la mappa non è ancora stata preparata */
export const textureUrl = (id: string): string => {
  const t = cache.get(id);
  if (!t || !('data' in t)) return '';
  const c = document.createElement('canvas');
  c.width = t.width; c.height = t.height;
  c.getContext('2d')!.putImageData(t, 0, 0);
  return c.toDataURL();
};

/** Nitido su schermi 3x. Il solo disegno è alto 10,5 px, con il numero 13: più piccolo non si leggerebbe */
const SIGN_SCALE = 3, SIGN_SIZE = 0.75, SIGN_SIZE_REF = 0.93;

/** Aggiunge le immagini alla mappa e le rimette se uno stile nuovo le chiede. */
export const attachMapImages = (map: MlMap) => {
  const add = (id: string) => {
    const img = cache.get(id);
    if (!img || map.hasImage(id)) return;
    map.addImage(id, img as any, { pixelRatio: id.startsWith('poi-') ? 2 : 1 });
  };
  // Segnavia: sono centinaia, si disegnano solo quelli che la mappa incontra
  const addSign = async (id: string) => {
    const svg = trailSignSvg(id.slice(SIGN_PREFIX.length), SIGN_SCALE);
    const img = svg && await loadSvg(svg).catch(() => null);
    if (img && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: SIGN_SCALE / (id.endsWith('|') ? SIGN_SIZE : SIGN_SIZE_REF) });
  };
  map.on('styleimagemissing', e => (e.id.startsWith(SIGN_PREFIX) ? void addSign(e.id) : add(e.id)));
  const addAll = () => cache.forEach((_, id) => add(id));
  map.on('style.load', addAll);
  if (map.isStyleLoaded()) addAll();
};

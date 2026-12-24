// Immagini usate dallo stile MapLibre: icone dei punti utili (acqua, picnic, campeggi...) e trame
// di rocce e ghiaioni. Non servono file esterni: le icone vengono da lucide-react, le trame si
// disegnano su un canvas. Tutto pronto prima di creare la mappa, poi aggiunto a ogni stile.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Droplet, Droplets, Tent, Binoculars, Bus, CableCar, Mountain, Signpost, Pickaxe, Wind, CircleParking, UtensilsCrossed, Umbrella, Info, Coffee, Wine, Bed, Toilet, Church, RadioTower, Phone, Waves, MapPin, Building, Route, TrainFront, Leaf } from 'lucide-react';
import type { Map as MlMap } from 'maplibre-gl';

type ImageSource = HTMLImageElement | ImageData;

const POI_ICONS: Record<string, { icon: typeof Droplet; color: string }> = {
  'poi-water': { icon: Droplet, color: '#1e88e5' },
  'poi-spring': { icon: Droplets, color: '#0b7fa8' },
  'poi-camp': { icon: Tent, color: '#2e7d32' },
  'poi-viewpoint': { icon: Binoculars, color: '#8e5b2b' },
  'poi-bus': { icon: Bus, color: '#2f5fb3' },
  'poi-lift': { icon: CableCar, color: '#333333' },
  // Come Mapy: cartelli, falesie, decolli parapendio, parcheggi, ristori, ripari, uffici turistici
  'poi-guidepost': { icon: Signpost, color: '#b45309' },
  'poi-climbing': { icon: Pickaxe, color: '#6d4c41' },
  'poi-takeoff': { icon: Wind, color: '#00897b' },
  'poi-parking': { icon: CircleParking, color: '#2f5fb3' },
  'poi-food': { icon: UtensilsCrossed, color: '#c0392b' },
  'poi-shelter': { icon: Umbrella, color: '#795548' },
  'poi-info': { icon: Info, color: '#2f5fb3' },
  // Come Mapy (21/12/2026): ristorante, caffè e bar distinti ('food' resta per le mappe vecchie)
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
const POI_GLYPHS: Record<string, { color: string; paths: string }> = {
  // Tavolo da picnic: piano, gambe a A, panca
  'poi-picnic': { color: '#6d8b2f', paths: '<path d="M3 7h18"/><path d="M8 7 5 20"/><path d="M16 7l3 13"/><path d="M4 14h16"/>' },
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

/** Luoghi della ricerca che la mappa scrive solo come nome, senza icona */
const PLACE_GLYPHS: Record<string, { icon: typeof Droplet; color: string }> = {
  town: { icon: Building, color: '#455a64' },
  place: { icon: MapPin, color: '#b45309' },
  stream: { icon: Waves, color: '#0b7fa8' },
  valley: { icon: Mountain, color: '#4e7d3a' },
  path: { icon: Route, color: '#546e7a' },
  train: { icon: TrainFront, color: '#2f5fb3' },
  reserve: { icon: Leaf, color: '#2e7d32' },
};

/** Simbolo e colore di un punto della mappa (campo kind), per la goccia del punto scelto. */
export const poiGlyph = (kind: string): { color: string; paths: string } => {
  if (kind === 'lake') return { color: '#1e88e5', paths: lucideInner(Waves) };
  if (kind === 'peak' || kind === 'saddle') return { color: '#8a4b1f', paths: lucideInner(Mountain) };
  const id = `poi-${kind}`;
  if (POI_GLYPHS[id]) return POI_GLYPHS[id];
  const lucide = POI_ICONS[id] ?? PLACE_GLYPHS[kind];
  return lucide ? { color: lucide.color, paths: lucideInner(lucide.icon) } : { color: '#b45309', paths: lucideInner(MapPin) };
};

const svgIcon = (icon: typeof Droplet, color: string) => glyphIcon(lucideInner(icon), color);

// Lago o laghetto, come Mapy: tondo blu con onde bianche, si vede anche sopra l acqua
const LAKE_ICON =
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">`
  + `<circle cx="20" cy="20" r="15" fill="#1e88e5" stroke="#ffffff" stroke-width="2.5"/>`
  + `<g fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round">`
  + `<path d="M11 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M11 23c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></g></svg>`;

const loadSvg = (svg: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image(40, 40);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });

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

/** Aggiunge le immagini alla mappa e le rimette se uno stile nuovo le chiede. */
export const attachMapImages = (map: MlMap) => {
  const add = (id: string) => {
    const img = cache.get(id);
    if (!img || map.hasImage(id)) return;
    map.addImage(id, img as any, { pixelRatio: id.startsWith('poi-') ? 2 : 1 });
  };
  map.on('styleimagemissing', e => add(e.id));
  const addAll = () => cache.forEach((_, id) => add(id));
  map.on('style.load', addAll);
  if (map.isStyleLoaded()) addAll();
};

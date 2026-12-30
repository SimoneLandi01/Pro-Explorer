// Punti principali da mostrare sul profilo di una traccia e lungo la traccia sulla mappa: cime, passi, rifugi, bivacchi e acqua.
// Solo dati già nell'app (elenco dei nomi e punti d'interesse), così funziona anche senza rete.
import { POIType, type POI } from '../types.ts';
import { getDistance } from '../utils/geo.ts';
import { listKind } from '../utils/placeKind.ts';
import { nameText } from '../utils/water.ts';
import { namesInBox } from './nameIndex.ts';
import { nameHitToPoi } from './osmService.ts';

/** poi: lo stesso punto che aprono la ricerca e il filtro, con la sua icona e la sua scheda. own: è dentro il GPX. */
export interface PlaceCandidate { id: string; kind: string; name: string; lat: number; lng: number; ele: number; poi: POI; own?: boolean }
/** lat, lng: dove sta il luogo. dist: km dalla partenza del punto della traccia più vicino. */
export interface ProfilePlace { id: string; kind: string; name: string; lat: number; lng: number; dist: number; poi: POI; own?: boolean }

/** Oltre 100 m di distanza il percorso non passa da lì. */
const MAX_KM = 0.1;
/** Una cima 100 m più in là ma molto più in alto è sopra il sentiero, non sul percorso. */
const MAX_SUMMIT_DIFF_M = 60;
/** Allontanarsi per meno di 300 m di cammino (un tornante) non è un secondo passaggio. */
const SAME_PASS_KM = 0.3;
const LINE_STEP_KM = 0.01;
/** Tratti di 64 punti: quelli lontani dal luogo si saltano interi, così anche una traccia di centinaia di km è veloce. */
const CHUNK = 64;

/** Dal più importante: se due simboli si sovrappongono resta il primo. Prima di tutti, i punti dentro il GPX. */
const RANK = ['peak', 'saddle', 'rifugio', 'bivacco', 'drinking', 'spring', 'fountain', 'app-fountain'];
const rank = ({ kind, own }: ProfilePlace) => { const i = own ? -1 : RANK.indexOf(kind); return i < 0 && !own ? RANK.length : i; };

/** Dove il percorso passa da ogni punto. All'andata e ritorno lo stesso rifugio compare due volte.
 *  line: posizione, quota (NaN se non si sa) e km dalla partenza di ogni punto della traccia. */
export function placesAlong(line: { lat: number; lng: number; ele: number; dist: number }[], candidates: PlaceCandidate[]): ProfilePlace[] {
  if (line.length < 2) return [];
  // Un punto ogni 10 m basta: con 150.000 punti il confronto fermerebbe la pagina
  const pts = line.filter((() => { let last = -Infinity; return (p, i) => {
    if (i < line.length - 1 && p.dist - last < LINE_STEP_KM) return false;
    last = p.dist; return true;
  }; })());
  const pad = MAX_KM / 111, chunks: { from: number; to: number; s: number; n: number; w: number; e: number }[] = [];
  for (let from = 1; from < pts.length; from += CHUNK) {
    const k = { from, to: Math.min(pts.length, from + CHUNK), s: Infinity, n: -Infinity, w: Infinity, e: -Infinity };
    for (let i = from - 1; i < k.to; i++) { const p = pts[i]; k.s = Math.min(k.s, p.lat); k.n = Math.max(k.n, p.lat); k.w = Math.min(k.w, p.lng); k.e = Math.max(k.e, p.lng); }
    chunks.push(k);
  }
  const out: ProfilePlace[] = [];
  for (const c of candidates) {
    const ky = 111.195, kx = ky * Math.cos((c.lat * Math.PI) / 180);
    let best: { off: number; dist: number; ele: number } | null = null, lastNear = -Infinity;
    const close = () => {
      if (!best) return;
      const summit = c.kind === 'peak' || c.kind === 'saddle';
      if (!(summit && c.ele > 0 && Math.abs(c.ele - best.ele) > MAX_SUMMIT_DIFF_M)) out.push({ id: `${c.id}@${best.dist.toFixed(2)}`, kind: c.kind, name: c.name, lat: c.lat, lng: c.lng, dist: best.dist, poi: c.poi, own: c.own });
      best = null;
    };
    const padLng = pad / Math.cos((c.lat * Math.PI) / 180);
    for (const k of chunks) {
      if (c.lat < k.s - pad || c.lat > k.n + pad || c.lng < k.w - padLng || c.lng > k.e + padLng) continue;
      for (let i = k.from; i < k.to; i++) {
        const a = pts[i - 1], b = pts[i];
        const ax = (a.lng - c.lng) * kx, ay = (a.lat - c.lat) * ky, dx = (b.lng - a.lng) * kx, dy = (b.lat - a.lat) * ky;
        const len = dx * dx + dy * dy;
        const t = len > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len)) : 0;
        const off = Math.hypot(ax + t * dx, ay + t * dy);
        if (off > MAX_KM) continue;
        const dist = a.dist + t * (b.dist - a.dist);
        if (dist - lastNear > SAME_PASS_KM) close();
        lastNear = b.dist;
        if (!best || off < best.off) best = { off, dist, ele: a.ele + t * (b.ele - a.ele) };
      }
    }
    close();
  }
  return out.sort((a, b) => a.dist - b.dist);
}

const keepApart = (places: ProfilePlace[], apart: (a: ProfilePlace, b: ProfilePlace) => boolean): ProfilePlace[] => {
  const kept: ProfilePlace[] = [];
  for (const p of [...places].sort((a, b) => rank(a) - rank(b) || a.dist - b.dist)) {
    if (kept.every(k => apart(k, p))) kept.push(p);
  }
  return kept.sort((a, b) => a.dist - b.dist);
};

/** Simboli che stanno sul profilo senza coprirsi. gapKm: larghezza di un simbolo, in km di percorso. */
export const thinPlaces = (places: ProfilePlace[], gapKm: number) => keepApart(places, (a, b) => Math.abs(a.dist - b.dist) >= gapKm);

/** Simboli che stanno sulla mappa senza coprirsi, a questo ingrandimento. Un luogo raggiunto due volte ne ha uno solo. */
export const thinOnMap = (places: ProfilePlace[], project: (p: ProfilePlace) => { x: number; y: number }, gapPx: number) => {
  const at = new Map(places.map(p => [p, project(p)]));
  return keepApart(places, (a, b) => Math.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y) >= gapPx);
};

/** Punto dentro il GPX, da segnare sul profilo e sulla mappa. */
export const ownCandidate = (poi: POI): PlaceCandidate => ({ id: `gpx-${poi.id}`, kind: listKind(poi), name: poi.name, lat: poi.coordinates.lat, lng: poi.coordinates.lng, ele: poi.altitude || 0, poi, own: true });

const POI_TYPES = [POIType.REFUGE, POIType.BIVOUAC, POIType.FOUNTAIN];

/** Punti principali attorno a una traccia, presi dai dati dell'app. */
export async function candidatesNear(line: { lat: number; lng: number }[], pois: POI[]): Promise<PlaceCandidate[]> {
  let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
  for (const p of line) { south = Math.min(south, p.lat); north = Math.max(north, p.lat); west = Math.min(west, p.lng); east = Math.max(east, p.lng); }
  const pad = 0.002; // circa 150-220 m
  const box = { south: south - pad, north: north + pad, west: west - pad, east: east + pad };
  const inside = (lat: number, lng: number) => lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east;
  const summits = await namesInBox(['peak', 'saddle'], box);
  // Una cima già tra i punti (cercata prima, preferita, con una nota) si apre con i suoi dati, non da capo
  const known = new Map(pois.map(p => [p.id, p]));
  const out: PlaceCandidate[] = summits.map(({ name, kind, lat, lng, ele, locality }) => {
    const poi = nameHitToPoi({ name, kind, lat, lng, ele, locality });
    return { id: `${kind}-${lat},${lng}`, kind, name, lat, lng, ele, poi: known.get(poi.id) ?? poi };
  });
  for (const p of pois) {
    const { lat, lng } = p.coordinates;
    if (!POI_TYPES.includes(p.type) || !inside(lat, lng)) continue;
    // Lo stesso rifugio può arrivare da due fonti
    if (out.some(o => o.kind === listKind(p) && getDistance(o.lat, o.lng, lat, lng) < 0.03)) continue;
    out.push({ id: p.id, kind: listKind(p), name: nameText(p), lat, lng, ele: p.altitude || 0, poi: p });
  }
  return out;
}

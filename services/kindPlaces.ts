// Ricerche generiche («parcheggi», «rifugi», «bagni»): valgono i posti nella mappa visibile, che cambiano spostandola (proprietario, 31/12/2026).
// Prima c'erano solo i 30 più vicini alla propria posizione, e guardando un'altra zona non si vedeva niente (difetto 235).
import type { POI } from '../types.ts';
import { getDistance } from '../utils/geo.ts';
import { enrichPoiWithOsmAndMeta } from './localSearch.ts';
import { namesWhere, normalizeName } from './nameIndex.ts';
import { NAME_KIND_INFO, nameHitToPoi } from './osmService.ts';
import { serviceOf, servicesInBox } from './publicServices.ts';
import { kindRank, rankOf, searchKindOf } from './searchKinds.ts';

export interface Box {
  south: number; west: number; north: number; east: number;
  /** Dove cade un posto sullo schermo, da 0 a 1 in largo e in alto; null = fuori. Serve con la mappa girata o inclinata: lì il riquadro è molto più grande di quello che si vede */
  at?: (p: { lat: number; lng: number }) => [number, number] | null;
}
const WORLD_PX = 512, mercY = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
/** Lo schermo di MapLibre senza il rilievo: gradi, pixel e angoli della camera */
export function screenAt(c: { lat: number; lng: number; zoom: number; bearing: number; pitch: number; fov: number; width: number; height: number }): NonNullable<Box['at']> {
  const rad = Math.PI / 180, px = WORLD_PX * 2 ** c.zoom, far = (0.5 * c.height) / Math.tan((c.fov * rad) / 2);
  const cosB = Math.cos(c.bearing * rad), sinB = Math.sin(c.bearing * rad), cosP = Math.cos(c.pitch * rad), sinP = Math.sin(c.pitch * rad);
  return p => {
    const e = ((p.lng - c.lng) / 360) * px, n = (mercY(c.lat) - mercY(p.lat)) * px, right = e * cosB - n * sinB, ahead = e * sinB + n * cosB, depth = far + ahead * sinP;
    if (depth <= 0) return null;
    const x = 0.5 + (right * far) / depth / c.width, y = 0.5 - (ahead * cosP * far) / depth / c.height;
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x, y] : null;
  };
}
export const inBox = (b: Box, p: { lat: number; lng: number }): boolean => p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east && (!b.at || !!b.at(p));

/** Da dove si misurano le distanze: dalla propria posizione se è nella mappa visibile, altrimenti dal suo centro */
export const searchOrigin = (user: { lat: number; lng: number } | null | undefined, center: { lat: number; lng: number }, box: Box | null): { lat: number; lng: number; mine: boolean } =>
  user && (!box || inBox(box, user)) ? { lat: user.lat, lng: user.lng, mine: true } : { lat: center.lat, lng: center.lng, mine: false };

const COLS = 14, ROWS = 24;
/** Un posto ancora da preparare: comune e scheda costano, e con la mappa larga ce ne sono migliaia */
export interface Spot { lat: number; lng: number; poi: () => POI }
/** Se sono troppi per lo schermo ne lascia uno per casella: avvicinando la mappa compaiono gli altri */
export function spread<T extends { lat: number; lng: number }>(list: T[], box: Box): T[] {
  if (list.length <= COLS * ROWS) return list;
  const cells = new Map<number, T>();
  const flat = (p: T): [number, number] => [(p.lng - box.west) / (box.east - box.west || 1), (p.lat - box.south) / (box.north - box.south || 1)];
  for (const p of list) {
    const [x, y] = box.at?.(p) ?? flat(p), k = Math.min(ROWS - 1, Math.floor(y * ROWS)) * 1000 + Math.min(COLS - 1, Math.floor(x * COLS));
    if (!cells.has(k)) cells.set(k, p);
  }
  return [...cells.values()];
}

const CELL = 0.002, SAME_NAME_KM = 0.15, SAME_SPOT_KM = 0.03;
/** Le fonti si sovrappongono: di uno stesso posto resta quello della prima. Dentro una fonte non si toglie niente */
function merge(sources: (Spot & { name: string })[][]): Spot[] {
  const cells = new Map<string, (Spot & { name: string })[]>(), out: Spot[] = [], key = (y: number, x: number) => `${y},${x}`;
  for (const list of sources) {
    const fresh = list.filter(p => {
      const y = Math.floor(p.lat / CELL), x = Math.floor(p.lng / CELL);
      for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) for (const o of cells.get(key(y + r, x + q)) ?? [])
        if (getDistance(o.lat, o.lng, p.lat, p.lng) < (o.name === p.name ? SAME_NAME_KM : SAME_SPOT_KM)) return false;
      return true;
    });
    for (const p of fresh) { const k = key(Math.floor(p.lat / CELL), Math.floor(p.lng / CELL)), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); out.push(p); }
  }
  return out;
}

export interface KindView { /** quanti sono in tutto nel riquadro */ total: number; /** quelli da mostrare */ pois: POI[] }
/** I posti di una parola generica dentro un riquadro; null se la parola non è generica. own: i punti dell'app e dell'utente */
export async function kindInBox(query: string, box: Box, own: POI[]): Promise<KindView | null> {
  const service = serviceOf(query), kind = service ? null : searchKindOf(query);
  let spots: Spot[];
  if (service) spots = await servicesInBox(service, box);
  else if (kind) {
    // I posti senza nome già aperti sono anche nel loro elenco: contarli da qui toglierebbe i vicini
    const mine = own.filter(p => !p.id.startsWith('srv-') && inBox(box, p.coordinates)).map(p => enrichPoiWithOsmAndMeta(p)).filter(p => kindRank(kind, p) === 0)
      .map(p => ({ ...p.coordinates, name: normalizeName(p.name), poi: () => p }));
    const named = (await namesWhere((k, norm) => rankOf(kind, NAME_KIND_INFO[k]?.[1] || '', norm) === 0, box)).map(n => ({ lat: n.lat, lng: n.lng, name: n.norm, poi: () => nameHitToPoi(n.hit()) }));
    const more = (await Promise.all((kind.more ?? []).map(k => servicesInBox(k, box)))).flat().map(s => ({ ...s, name: '' }));
    spots = merge([mine, named, more]);
  } else return null;
  if (box.at) spots = spots.filter(s => inBox(box, s));
  return { total: spots.length, pois: spread(spots, box).map(s => s.poi()) };
}

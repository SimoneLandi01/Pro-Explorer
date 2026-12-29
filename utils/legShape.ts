// Forma dei tratti in linea retta tra due tappe (percorsi nati da una traccia GPX).
import { getDistance } from './geo.ts';

interface Leg { lat: number; lng: number; via?: [number, number][] }

/** Punti intermedi del tratto da `a` a `b`, solo se partono e arrivano ancora vicino alle due tappe: se una è stata spostata
 *  o tolta il tratto è una linea retta, e la mappa deve disegnarlo tratteggiato. */
export const legVia = (a: Leg, b: Leg): [number, number][] =>
  b.via?.length &&
  getDistance(a.lat, a.lng, b.via[0][0], b.via[0][1]) < 0.1 &&
  getDistance(b.lat, b.lng, b.via[b.via.length - 1][0], b.via[b.via.length - 1][1]) < 0.1 ? b.via : [];

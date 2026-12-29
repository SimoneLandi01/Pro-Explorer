// Punti dentro il GPX di una traccia: aggiungere, togliere, riconoscere. La linea non cambia mai (richiesta 34).
import type { POI } from '../types.ts';
import { getDistance } from '../utils/geo.ts';
import { fixFoodLabel } from '../utils/placeKind.ts';
import type { CardPoint } from '../utils/mapPoint.ts';
import { makeWaypoint, MAX_WAYPOINTS, typeOfKind, webPage } from './gpxFile.ts';
import type { LoadedTrack } from './trackTypes.ts';

const SAME_KM = 0.03, SAME_GENERIC_KM = 0.005;
/** Gradi di latitudine: un po' più di SAME_KM */
const ROW = 0.0005;
const NO_NAME = 'Punto sulla mappa';
/** Più lontano di così un punto non riguarda la traccia: è anche il massimo di «Filtra vicino al percorso» */
const NEAR_KM = 10;
const norm = (s: string) => s.trim().toLowerCase();

/** Nomi che non distinguono un posto: due panchine senza nome vicine sono due panchine. */
const isGeneric = (p: POI) => /^punto( panoramico| sulla mappa| del gpx| \d+ m)?$/.test(norm(p.name)) || norm(p.name) === norm(p.categoryLabel || p.type);

/** Lo stesso posto può arrivare da fonti diverse (elenco dell'app, mappa, file riletto) con un id diverso. */
export const samePlace = (a: POI, b: POI): boolean =>
  a.id === b.id || (Math.abs(a.coordinates.lat - b.coordinates.lat) < ROW // prima il controllo veloce: i punti dell'app sono decine di migliaia
    && norm(a.name) === norm(b.name)
    && getDistance(a.coordinates.lat, a.coordinates.lng, b.coordinates.lat, b.coordinates.lng) < (isGeneric(a) || isGeneric(b) ? SAME_GENERIC_KM : SAME_KM));

export const findWaypoint = (t: LoadedTrack, poi: POI): POI | undefined => t.waypoints?.find(w => samePlace(w, poi));

/** Punti di più tracce insieme, senza doppioni. Dentro la stessa traccia restano tutti. */
export const mergeWaypoints = (...lists: (POI[] | undefined)[]): POI[] =>
  lists.reduce<POI[]>((out, l) => (l?.length ? [...out, ...(out.length ? l.filter(w => !out.some(o => samePlace(o, w))) : l)] : out), []);

/** Dove l'app conosce già il punto si usa il suo: scheda completa, note e preferiti di oggi, niente seconda goccia col filtro. */
export function withKnownPois(waypoints: POI[], pois: POI[]): POI[] {
  if (!waypoints.length) return waypoints;
  // Fasce di latitudine: ogni punto dell'app si confronta solo con i pochi alla sua altezza
  const row = (p: POI) => Math.floor(p.coordinates.lat / ROW), rows = new Map<number, POI[]>(), found = new Map<POI, POI>();
  for (const w of waypoints) for (const r of [-1, 0, 1]) { const k = row(w) + r, list = rows.get(k); if (list) list.push(w); else rows.set(k, [w]); }
  for (const p of pois) for (const w of rows.get(row(p)) ?? []) if (samePlace(w, p) && found.get(w)?.id !== w.id) found.set(w, p);
  return waypoints.map(w => found.get(w) ?? w);
}

/** Punti e dati letti da una copia personale: quello che è rovinato si toglie, la traccia resta. */
export function cleanGpxExtras(t: LoadedTrack): LoadedTrack {
  if (!t.waypoints && !t.info) return t;
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const good = Array.isArray(t.waypoints) ? t.waypoints.filter(w => w && text(w.id) && typeof w.name === 'string'
    && Number.isFinite(w.coordinates?.lat) && Number.isFinite(w.coordinates?.lng)).slice(0, MAX_WAYPOINTS).map(fixFoodLabel) : [];
  const info = { desc: text(t.info?.desc), type: text(t.info?.type), link: webPage(text(t.info?.link)) };
  return { ...t, waypoints: good.length ? good : undefined, info: info.desc || info.type || info.link ? info : undefined };
}

/** Quota arrivata dopo che il punto era già nel GPX: si completa, col nome se era quello provvisorio. */
export const withAltitude = (t: LoadedTrack, poi: POI): LoadedTrack =>
  poi.altitude && t.waypoints?.some(w => w.id === poi.id && !w.altitude)
    ? { ...t, waypoints: t.waypoints.map(w => (w.id === poi.id && !w.altitude ? { ...w, altitude: poi.altitude, name: w.name === NO_NAME ? poi.name : w.name } : w)) }
    : t;

export const isNearTrack = (t: LoadedTrack, lat: number, lng: number): boolean =>
  t.points.some(p => Math.abs(p.lat - lat) < NEAR_KM / 111 && getDistance(p.lat, p.lng, lat, lng) <= NEAR_KM);

/** Punto toccato sulla mappa (cima, sorgente, posto vuoto...) come punto da mettere nel GPX. */
export const cardPointToPoi = (p: CardPoint): POI => makeWaypoint({
  lat: p.lat, lng: p.lng, altitude: p.altitude, mapKind: p.pinKind ?? 'place',
  name: p.title || (p.altitude ? `Punto ${p.altitude} m` : NO_NAME),
  label: p.kindLabel ?? (p.pinKind ? p.title : NO_NAME),
  type: typeOfKind(p.pinKind),
});

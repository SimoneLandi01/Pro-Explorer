// Giornate sul percorso: a che ora si passa da ogni punto, le notti in mezzo, fondo e rifornimenti (richiesta 32, passo 3).
// Un calcolo solo per il pianificatore e per i percorsi salvati, così le ore non cambiano dopo «Salva».
import { TERRAINS, terrainOf } from '../services/elevationProfile.ts';
import { longestGap, type Stretch } from '../services/trackFacts.ts';
import { smoothAlong } from './climb.ts';
import { getDistance } from './geo.ts';
import { lineKey } from './routeMarks.ts';
import type { LoadedTrack } from '../services/trackTypes.ts';

/** Ora di ripartenza dopo la notte, finché non la si cambia */
export const MORNING = '08:00';
/** Una tappa entro 60 m dal rifugio è il rifugio: il sentiero può passargli accanto */
const AT_HUT_KM = 0.06;

/** night: si dorme a questa tappa; il valore è l'ora di ripartenza del giorno dopo */
export interface NightStop { lat: number; lng: number; night?: string }

/** Al massimo cinque giorni (richiesta 32, misura «Tutto») */
export const MAX_NIGHTS = 4;
/** Tappe dove si dorme, in ordine. Partenza e arrivo non contano: dopo l'arrivo non c'è un altro giorno */
export const nightsAt = (stops: NightStop[], loop: boolean): number[] =>
  stops.flatMap((s, i) => (s.night && canSleepAt(stops.length, loop, i) ? [i] : [])).slice(0, MAX_NIGHTS);
export const canSleepAt = (count: number, loop: boolean, i: number): boolean => i > 0 && (i < count - 1 || (loop && i < count));

/** Si dorme a questa tappa, ripartendo a quell'ora; null: non più. Oltre le notti possibili le tappe restano com'erano. Una
 *  notte rimasta alla partenza o all'arrivo (tappe riordinate) non vale: si toglie, se no tornerebbe da sola più avanti */
export function setNight<T extends NightStop>(stops: T[], loop: boolean, index: number, morning: string | null): T[] {
  if (morning && !stops[index]?.night && nightsAt(stops, loop).length >= MAX_NIGHTS) return stops;
  return stops.map((s, i) => (i === index ? { ...s, night: morning ?? undefined } : s.night && !canSleepAt(stops.length, loop, i) ? { ...s, night: undefined } : s));
}

/** Stesse tappe e stessa linea: cambia solo la notte, quindi il percorso non va ricalcolato */
export function sameLine<T extends NightStop & { id: string; name: string; straight?: boolean; via?: unknown }>(a: T[], b: T[]): boolean {
  return a === b || (a.length === b.length && a.every((s, i) => {
    const o = b[i];
    return s === o || (s.id === o.id && s.name === o.name && s.lat === o.lat && s.lng === o.lng && !!s.straight === !!o.straight && s.via === o.via);
  }));
}

export const hutAt = <T extends { coordinates: { lat: number; lng: number } }>(at: { lat: number; lng: number }, huts: T[]): T | undefined =>
  huts.find(h => Math.abs(h.coordinates.lat - at.lat) < 0.001 && getDistance(h.coordinates.lat, h.coordinates.lng, at.lat, at.lng) <= AT_HUT_KM);

type Line = { ele: number; dist: number }[];
/** Km dalla partenza e secondi di cammino a ogni tappa, partenza compresa */
export type Marks = [km: number, sec: number][];

export function legMarks(points: { dist: number }[], breaks: number[] | undefined, legs: { durationMinutes: number }[]): Marks | null {
  if (!breaks || !legs.length || breaks.length !== legs.length + 1 || breaks.some(b => !points[b])) return null;
  let sec = 0;
  return [[points[breaks[0]].dist, 0], ...legs.map((l, i) => [points[breaks[i + 1]].dist, (sec += l.durationMinutes * 60)] as [number, number])];
}

/** Secondi di cammino fino a ogni punto. Tra due tappe il tempo si divide con la formula del pianificatore (4 km/h, 350 m/h in
 *  salita, 550 in discesa); alle tappe è esattamente quello mostrato nell'elenco. Senza quote conta solo la distanza. */
export function walkClock(points: Line, marks: Marks): number[] {
  const known = points.every(p => Number.isFinite(p.ele)), dists = points.map(p => p.dist);
  const e = known ? smoothAlong(points.map(p => p.ele), dists) : null, cost = [0];
  for (let i = 1; i < points.length; i++) {
    const h = Math.max(0, dists[i] - dists[i - 1]) / 4, up = e ? e[i] - e[i - 1] : 0, v = up > 0 ? up / 350 : -up / 550;
    cost.push(cost[i - 1] + Math.max(h, v) + Math.min(h, v) / 2);
  }
  const costAt = (km: number) => valueAt(dists, cost, km);
  return points.map(p => {
    let k = 1;
    while (k < marks.length - 1 && p.dist > marks[k][0]) k++;
    const [fromKm, fromSec] = marks[k - 1], [toKm, toSec] = marks[k], a = costAt(fromKm), b = costAt(toKm);
    return fromSec + (toSec - fromSec) * (b > a ? Math.min(1, Math.max(0, (costAt(p.dist) - a) / (b - a))) : 0);
  });
}

/** Valore a quel chilometro, letto sulla linea */
export function valueAt(dists: number[], values: number[], km: number): number {
  let lo = 0, hi = dists.length - 1;
  if (hi < 1 || km <= dists[0]) return values[0] ?? 0;
  if (km >= dists[hi]) return values[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (dists[m] <= km) lo = m; else hi = m; }
  const span = dists[hi] - dists[lo];
  return values[lo] + (values[hi] - values[lo]) * (span > 0 ? (km - dists[lo]) / span : 0);
}

export interface Night { km: number; sec: number; morning: string }
/** Notti di un percorso: km e secondi delle tappe dove si dorme */
export const nightsOf = (stops: NightStop[], loop: boolean, marks: Marks | null | undefined): Night[] =>
  nightsAt(stops, loop).flatMap(i => { const m = marks?.[i]; return m ? [{ km: m[0], sec: m[1], morning: stops[i].night! }] : []; });

/** Piano con cui è nato un percorso salvato, se la linea è ancora quella: km e secondi delle tappe, scalati sul tempo di adesso */
export function trackMarks(t: Pick<LoadedTrack, 'plan' | 'latlngs' | 'points'>, totalSec: number): Marks {
  const m = t.plan?.key === lineKey(t.latlngs) ? t.plan.marks : undefined, last = m?.[m.length - 1];
  return m && last && last[1] > 0 ? m.map(([km, sec]) => [km, (sec / last[1]) * totalSec]) : [[0, 0], [t.points[t.points.length - 1]?.dist ?? 0, totalSec]];
}
export const trackNights = (t: Pick<LoadedTrack, 'plan' | 'latlngs' | 'points'>, totalSec: number): Night[] =>
  t.plan?.marks && t.plan.key === lineKey(t.latlngs) ? nightsOf(t.plan.stops, t.plan.loop, trackMarks(t, totalSec)) : [];

const two = (n: number) => String(n).padStart(2, '0');
const nextDay = (date: string) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/** Un giorno di cammino: da dove a dove, quanto dura e quando si parte */
export interface TripDay { fromKm: number; toKm: number; sec: number; date: string; time: string }
/** Il giorno dopo ogni notte è quello dopo l'arrivo: chi arriva oltre mezzanotte riparte quel mattino stesso, se non è già passato */
export function tripDays(totalKm: number, totalSec: number, nights: Night[], date: string, time: string): TripDay[] {
  const days: TripDay[] = [];
  let km = 0, sec = 0;
  for (const n of nights) {
    days.push({ fromKm: km, toKm: n.km, sec: n.sec - sec, date, time });
    const arrival = new Date(`${date}T${time}:00`).getTime() + (n.sec - sec) * 1000;
    let morning = nextDay(date);
    while (Number.isFinite(arrival) && new Date(`${morning}T${n.morning}:00`).getTime() < arrival) morning = nextDay(morning);
    km = n.km; sec = n.sec; date = morning; time = n.morning;
  }
  return [...days, { fromKm: km, toKm: totalKm, sec: totalSec - sec, date, time }];
}

/** Quando si passa a quel chilometro, dati i secondi di cammino fin lì. Al chilometro di una notte: quando si arriva */
export function passageAt(days: TripDay[], km: number, sec: number): { day: number; when: Date } {
  let day = 0;
  while (day < days.length - 1 && km > days[day].toKm + 1e-6) sec -= days[day++].sec;
  return { day, when: new Date(new Date(`${days[day].date}T${days[day].time}:00`).getTime() + sec * 1000) };
}

export type CheckLabel = 'Partenza' | 'Quota Max' | 'Arrivo';
export interface TripCheck { label: CheckLabel; day: number; idx: number; when: Date }
/** Punti dove guardare il meteo: partenza, quota massima e arrivo di ogni giorno. Senza quote la massima non si sa */
export function tripChecks(points: Line, clock: number[], days: TripDay[]): TripCheck[] {
  const known = points.every(p => Number.isFinite(p.ele));
  return days.flatMap((d, day) => {
    let a = points.findIndex(p => p.dist >= d.fromKm - 1e-6), z = a, top = a;
    if (a < 0) a = z = top = points.length - 1;
    for (let i = a; i < points.length && points[i].dist <= d.toKm + 1e-6; i++) { z = i; if (points[i].ele > points[top].ele) top = i; }
    const start = new Date(`${d.date}T${d.time}:00`).getTime(), at = (idx: number) => new Date(start + Math.max(0, clock[idx] - clock[a]) * 1000);
    const out: TripCheck[] = [{ label: 'Partenza', day, idx: a, when: at(a) }];
    if (known) out.push({ label: 'Quota Max', day, idx: top, when: at(top) });
    return [...out, { label: 'Arrivo' as const, day, idx: z, when: at(z) }];
  });
}

/** Km per tipo di terreno, nell'ordine di TERRAINS. Quello che non sta su un sentiero della mappa è «fuori sentiero» */
export function terrainKm(segments: { fromKm: number; toKm: number; attr: number }[] | undefined, totalKm: number): number[] | null {
  if (!segments?.length || !(totalKm > 0)) return null;
  const km = TERRAINS.map(() => 0);
  for (const s of segments) km[terrainOf(s.attr)] += Math.max(0, s.toKm - s.fromKm);
  const known = km.reduce((a, b) => a + b, 0), k = known > totalKm ? totalKm / known : 1;
  return km.map((v, i) => (i ? v * k : Math.max(0, totalKm - known * k)));
}

/** Percentuali intere che sommano a 100: arrotondate una per una farebbero 99 o 101 */
export function percents(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const exact = values.map(v => (v / total) * 100), out = exact.map(Math.floor);
  const order = exact.map((v, i) => i).sort((a, b) => (exact[b] - out[b]) - (exact[a] - out[a]));
  for (let left = 100 - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[order[i]]++;
  return out;
}

/** Tratto più lungo senza acqua. Una fonte segnata «non potabile» non conta: non ci si riempie la borraccia */
export const waterGap = (places: { dist: number; poi: { drinkable?: boolean } }[], totalKm: number): Stretch | null =>
  longestGap(places.filter(p => p.poi.drinkable !== false).map(p => p.dist), totalKm);

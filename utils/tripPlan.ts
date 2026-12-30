// Giornata sul percorso: a che ora si passa da ogni punto, una notte in mezzo, fondo e rifornimenti (richiesta 32, passo 3).
// Un calcolo solo per il pianificatore e per i percorsi salvati, così le ore non cambiano dopo «Salva».
import { attrSurface } from '../services/trailGraph.ts';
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

/** Tappa dove si dorme, -1 se nessuna. Partenza e arrivo non contano: dopo l'arrivo non c'è un altro giorno */
export const nightAt = (stops: NightStop[], loop: boolean): number =>
  stops.findIndex((s, i) => !!s.night && canSleepAt(stops.length, loop, i));
export const canSleepAt = (count: number, loop: boolean, i: number): boolean => i > 0 && (i < count - 1 || (loop && i < count));

/** Una notte sola: sceglierne un'altra toglie la prima. index null: nessuna notte */
export function setNight<T extends NightStop>(stops: T[], index: number | null, morning = MORNING): T[] {
  return stops.map((s, i) => (i === index ? { ...s, night: morning } : s.night ? { ...s, night: undefined } : s));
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
/** Notte di un percorso: km e secondi della tappa dove si dorme */
export function nightOf(stops: NightStop[], loop: boolean, marks: Marks | null | undefined): Night | null {
  const i = nightAt(stops, loop), m = i > 0 ? marks?.[i] : undefined;
  return m ? { km: m[0], sec: m[1], morning: stops[i].night! } : null;
}

/** Piano con cui è nato un percorso salvato, se la linea è ancora quella: km e secondi delle tappe, scalati sul tempo di adesso */
export function trackMarks(t: Pick<LoadedTrack, 'plan' | 'latlngs' | 'points'>, totalSec: number): Marks {
  const m = t.plan?.key === lineKey(t.latlngs) ? t.plan.marks : undefined, last = m?.[m.length - 1];
  return m && last && last[1] > 0 ? m.map(([km, sec]) => [km, (sec / last[1]) * totalSec]) : [[0, 0], [t.points[t.points.length - 1]?.dist ?? 0, totalSec]];
}
export const trackNight = (t: Pick<LoadedTrack, 'plan' | 'latlngs' | 'points'>, totalSec: number): Night | null =>
  t.plan?.marks && t.plan.key === lineKey(t.latlngs) ? nightOf(t.plan.stops, t.plan.loop, trackMarks(t, totalSec)) : null;

const two = (n: number) => String(n).padStart(2, '0');
const nextDay = (date: string) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/** Un giorno di cammino: da dove a dove, quanto dura e quando si parte */
export interface TripDay { fromKm: number; toKm: number; sec: number; date: string; time: string }
/** Il giorno dopo la notte è quello dopo l'arrivo: chi arriva oltre mezzanotte riparte quel mattino stesso, se non è già passato */
export function tripDays(totalKm: number, totalSec: number, night: Night | null, date: string, time: string): TripDay[] {
  if (!night) return [{ fromKm: 0, toKm: totalKm, sec: totalSec, date, time }];
  const start = new Date(`${date}T${time}:00`).getTime();
  let morning = nextDay(date);
  while (Number.isFinite(start) && new Date(`${morning}T${night.morning}:00`).getTime() < start + night.sec * 1000) morning = nextDay(morning);
  return [{ fromKm: 0, toKm: night.km, sec: night.sec, date, time }, { fromKm: night.km, toKm: totalKm, sec: totalSec - night.sec, date: morning, time: night.morning }];
}

/** Quando si passa a quel chilometro, dati i secondi di cammino fin lì. Al chilometro della notte: quando si arriva */
export function passageAt(days: TripDay[], km: number, sec: number): { day: number; when: Date } {
  const day = days.length > 1 && km > days[0].toKm + 1e-6 ? 1 : 0, walked = day ? sec - days[0].sec : sec;
  return { day, when: new Date(new Date(`${days[day].date}T${days[day].time}:00`).getTime() + walked * 1000) };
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

/** Km per tipo di fondo. Quello che la mappa non dice, pezzi fuori sentiero compresi, sta in `unknown` */
export function surfaceKm(segments: { fromKm: number; toKm: number; attr: number }[] | undefined, totalKm: number): { paved: number; dirt: number; rock: number; unknown: number } | null {
  if (!segments?.length || !(totalKm > 0)) return null;
  const km = [0, 0, 0, 0];
  for (const s of segments) km[attrSurface(s.attr)] += Math.max(0, s.toKm - s.fromKm);
  const known = km[1] + km[2] + km[3], k = known > totalKm ? totalKm / known : 1;
  return { paved: km[1] * k, dirt: km[2] * k, rock: km[3] * k, unknown: Math.max(0, totalKm - known * k) };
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

// Cosa dice una traccia oltre a km e salita: forma, tratto più ripido, salita più lunga, fasce di quota, tratti senza acqua
// o appoggio, arrivo e tramonto (richiesta 35). Solo calcoli da posizione e quote: vale anche senza rete.
import { getDistance, computeSolarTimes } from '../utils/geo.ts';
import { smoothAlong } from '../utils/climb.ts';
import { fmtDuration } from '../utils/poiText.ts';
import type { SignalLevel } from './signalModel.ts';

/** Punto della traccia intera; ele è NaN se la quota non si sa. */
export interface LinePoint { lat: number; lng: number; ele: number; dist: number }
export interface Stretch { fromKm: number; km: number }

const RESAMPLE_KM = 0.02;
/** La pendenza si misura su 200 m: tra due punti vicini conta solo l'errore delle quote. */
const STEEP_WINDOW = 10;
export const BAND_M = 500;

/** Valori ogni `step` km, letti sulla linea. */
const resample = (dists: number[], values: number[], step: number, n: number) => {
  const out: number[] = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const d = dists[0] + i * step;
    while (j < dists.length - 2 && dists[j + 1] < d) j++;
    const span = dists[j + 1] - dists[j], f = span > 0 ? Math.min(1, Math.max(0, (d - dists[j]) / span)) : 0;
    out.push(values[j] + (values[j + 1] - values[j]) * f);
  }
  return out;
};

export type RouteShape = 'Anello' | 'Andata e ritorno' | 'Da un punto a un altro';

/** Andata e ritorno: la seconda metà ripassa quasi tutta dove è passata la prima. */
export function routeShape(line: LinePoint[]): RouteShape | null {
  const total = line.length > 1 ? line[line.length - 1].dist : 0;
  if (total < 0.3) return null;
  const a = line[0], z = line[line.length - 1];
  if (getDistance(a.lat, a.lng, z.lat, z.lng) > Math.min(0.3, total / 4)) return 'Da un punto a un altro';
  const n = Math.min(1000, Math.ceil(total / 0.05)), step = total / n, dists = line.map(p => p.dist);
  const lats = resample(dists, line.map(p => p.lat), step, n), lngs = resample(dists, line.map(p => p.lng), step, n);
  const near = Math.max(0.05, step), half = Math.floor(n / 2);
  let back = 0, seen = 0;
  for (let i = half + 1; i <= n; i++) {
    seen++;
    for (let j = 0; j <= half; j++) if (Math.abs(lats[i] - lats[j]) < near / 100 && getDistance(lats[i], lngs[i], lats[j], lngs[j]) <= near) { back++; break; }
  }
  return back / seen >= 0.7 ? 'Andata e ritorno' : 'Anello';
}

/** Tratto più ripido, in salita o in discesa: 200 m, allungati finché la pendenza resta quasi quella.
 *  max: i 200 m più ripidi; grade: media di tutto il tratto. In %, col segno. */
export function steepestStretch(line: LinePoint[]): (Stretch & { grade: number; max: number }) | null {
  const total = line.length > 1 ? line[line.length - 1].dist : 0, n = Math.floor(total / RESAMPLE_KM);
  if (n < STEEP_WINDOW || line.some(p => !Number.isFinite(p.ele))) return null;
  const dists = line.map(p => p.dist), e = resample(dists, smoothAlong(line.map(p => p.ele), dists), RESAMPLE_KM, n);
  const slope = (i: number, j: number) => (e[j] - e[i]) / ((j - i) * RESAMPLE_KM * 10);
  let at = 0;
  for (let i = 1; i + STEEP_WINDOW <= n; i++) if (Math.abs(slope(i, i + STEEP_WINDOW)) > Math.abs(slope(at, at + STEEP_WINDOW))) at = i;
  let from = at, to = at + STEEP_WINDOW;
  const peak = slope(from, to), ok = (i: number, j: number) => i >= 0 && j <= n && slope(i, j) / peak >= 0.85;
  if (Math.abs(peak) < 1) return null;
  for (let grown = true; grown;) {
    grown = false;
    if (ok(from, to + 1)) { to++; grown = true; }
    if (ok(from - 1, to)) { from--; grown = true; }
  }
  return { max: peak, grade: slope(from, to), fromKm: from * RESAMPLE_KM, km: (to - from) * RESAMPLE_KM };
}

/** Salita più lunga senza scendere davvero in mezzo (oltre 30 m, o un decimo di quanto si è saliti). */
export function longestClimb(line: LinePoint[]): (Stretch & { gain: number }) | null {
  if (line.length < 2 || line.some(p => !Number.isFinite(p.ele))) return null;
  const dists = line.map(p => p.dist), e = smoothAlong(line.map(p => p.ele), dists);
  let low = 0, top = 0, best: { low: number; top: number } | null = null;
  const keep = () => { if (e[top] - e[low] > (best ? e[best.top] - e[best.low] : 0)) best = { low, top }; };
  for (let i = 1; i < e.length; i++) {
    if (e[i] > e[top]) top = i;
    else if (e[i] < e[low] || e[top] - e[i] > Math.max(30, (e[top] - e[low]) / 10)) { keep(); low = top = i; }
  }
  keep();
  const b = best as { low: number; top: number } | null;
  const gain = b ? e[b.top] - e[b.low] : 0;
  if (b) { // il piano prima e dopo non è salita: 5 m è il rumore che non conta neanche nel dislivello
    const lo = e[b.low] + 5, hi = e[b.top] - 5;
    for (let i = b.top; i > b.low; i--) if (e[i] <= lo) { b.low = i; break; }
    for (let i = b.low; i < b.top; i++) if (e[i] >= hi) { b.top = i; break; }
  }
  return b && gain >= 50 ? { gain, fromKm: dists[b.low], km: dists[b.top] - dists[b.low] } : null;
}

/** Km per fascia di 500 m di quota, dalla più bassa. */
export function altitudeBands(line: LinePoint[]): { from: number; km: number }[] {
  const km = new Map<number, number>();
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], len = b.dist - a.dist;
    if (!Number.isFinite(a.ele) || !Number.isFinite(b.ele)) return [];
    // Un tratto lungo tra due punti radi può attraversare più fasce
    const parts = Math.max(1, Math.ceil(Math.abs(b.ele - a.ele) / 50));
    for (let k = 0; k < parts; k++) {
      const band = Math.floor((a.ele + ((b.ele - a.ele) * (k + 0.5)) / parts) / BAND_M) * BAND_M;
      km.set(band, (km.get(band) ?? 0) + len / parts);
    }
  }
  return [...km].map(([from, k]) => ({ from, km: k })).sort((a, b) => a.from - b.from);
}

/** Tratto più lungo tra un punto e il successivo, partenza e arrivo compresi. null: nessun punto lungo il percorso. */
export function longestGap(atKm: number[], totalKm: number): Stretch | null {
  if (!atKm.length) return null;
  const stops = [0, ...[...atKm].sort((a, b) => a - b), totalKm];
  return stops.slice(1).map((d, i) => ({ fromKm: stops[i], km: d - stops[i] })).reduce((b, s) => (s.km > b.km ? s : b));
}

/** Arrivo rispetto alla luce. days: 0 lo stesso giorno, 1 il giorno dopo... marginMin: minuti che mancano al tramonto
 *  (negativi: è già passato). beforeSunrise: si arriva quando è ancora notte. */
export function arrivalAndSunset(end: { lat: number; lng: number }, date: string, time: string, seconds: number) {
  const start = new Date(`${date}T${time}:00`);
  if (!Number.isFinite(start.getTime()) || !(seconds > 0)) return null;
  const arrival = new Date(start.getTime() + seconds * 1000), noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
  const { sunrise, sunset } = computeSolarTimes(end.lat, end.lng, arrival);
  const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, at = arrival.getHours() * 60 + arrival.getMinutes();
  return {
    arrival: `${String(arrival.getHours()).padStart(2, '0')}:${String(arrival.getMinutes()).padStart(2, '0')}`, sunrise, sunset,
    days: Math.round((noon(arrival) - noon(start)) / 86400000), beforeSunrise: at < min(sunrise), marginMin: min(sunset) - at,
  };
}

/** Arrivo in parole, con il tono: col buio, meno di un'ora di luce, tutto bene */
export function arrivalText(sun: NonNullable<ReturnType<typeof arrivalAndSunset>>): { when: string; light: string; tone: 'dark' | 'late' | 'ok' } {
  return {
    when: `circa alle ${sun.arrival}${sun.days ? (sun.days === 1 ? ' del giorno dopo' : `, ${sun.days} giorni dopo`) : ''}`,
    light: sun.beforeSunrise ? `col buio, prima dell'alba (${sun.sunrise})` : `${fmtDuration(Math.abs(sun.marginMin))} ${sun.marginMin < 0 ? 'dopo il' : 'prima del'} tramonto (${sun.sunset})`,
    tone: sun.beforeSunrise || sun.marginMin < 0 ? 'dark' : sun.marginMin < 60 ? 'late' : 'ok',
  };
}

/** Punti dove stimare il segnale: uno per km circa, al massimo 20, mai meno di 3. */
export function signalStops(line: LinePoint[]): LinePoint[] {
  const total = line.length > 1 ? line[line.length - 1].dist : 0;
  if (!total) return [];
  const n = Math.min(19, Math.max(2, Math.round(total))), out: LinePoint[] = [];
  // Punto esatto a quella distanza: con pochi punti lontani si misurerebbe sempre lo stesso posto
  for (let i = 0, j = 1; i <= n; i++) {
    const dist = (total * i) / n;
    while (j < line.length - 1 && line[j].dist < dist) j++;
    const a = line[j - 1], b = line[j], f = b.dist > a.dist ? Math.min(1, Math.max(0, (dist - a.dist) / (b.dist - a.dist))) : 0;
    out.push({ lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, ele: a.ele + (b.ele - a.ele) * f, dist });
  }
  return out;
}

/** Quanta parte del percorso ha campo e il tratto più lungo senza. levels: uno per ogni punto di signalStops. */
export function signalAlong(stops: LinePoint[], levels: SignalLevel[]): { pct: number; none: Stretch | null } {
  const step = stops[stops.length - 1].dist / (stops.length - 1), total = stops[stops.length - 1].dist;
  const covered = levels.filter(l => l !== 'assente').length;
  let none: Stretch | null = null;
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] !== 'assente') continue;
    let j = i;
    while (levels[j + 1] === 'assente') j++;
    const fromKm = Math.max(0, stops[i].dist - step / 2), km = Math.min(total, stops[j].dist + step / 2) - fromKm;
    if (!none || km > none.km) none = { fromKm, km };
    i = j;
  }
  return { pct: Math.round((covered / levels.length) * 100), none };
}

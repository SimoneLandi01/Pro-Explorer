// Richiesta di «Proponi un giro»: valori, limiti e memoria sul telefono.
import type { LoopProposal, LoopRequest } from '../services/loopGenerator.ts';
import { getDistance } from './geo.ts';
import type { Stop } from './tourStops.ts';

export type LoopGoal = 'km' | 'up' | 'hours';
export interface LoopForm {
  /** Una o due misure, nell'ordine in cui sono state scelte */
  goals: LoopGoal[];
  km: number; up: number; hours: number;
  maxSac: number;
  ferrata: boolean;
  roads: LoopRequest['roads'];
  /** Gradi, 0 = nord; null = tutte */
  direction: number | null;
  peaks: boolean;
  huts: boolean;
}

export const LOOP_GOALS = [
  { id: 'km', label: 'Distanza', unit: 'km', min: 2, max: 40, step: 1 },
  { id: 'up', label: 'Salita', unit: 'm', min: 100, max: 2500, step: 100 },
  { id: 'hours', label: 'Tempo', unit: 'h', min: 1, max: 12, step: 0.5 },
] as const;

export const LOOP_DEFAULT: LoopForm = { goals: ['km'], km: 10, up: 600, hours: 4, maxSac: 2, ferrata: false, roads: 'few', direction: null, peaks: false, huts: false };

/** Sempre una misura accesa, mai più di due: la terza prende il posto della più vecchia */
export const toggleGoal = (goals: LoopGoal[], g: LoopGoal): LoopGoal[] =>
  goals.includes(g) ? (goals.length > 1 ? goals.filter(x => x !== g) : goals) : [...goals, g].slice(-2);

const KEY = 'proexplorer_loop_form_v1';

/** L'ultima richiesta; un valore rovinato o fuori scala torna quello di partenza */
export function loadLoopForm(): LoopForm {
  let saved: Partial<LoopForm> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* memoria rovinata: valori di partenza */ }
  const f = { ...LOOP_DEFAULT };
  for (const { id, min, max } of LOOP_GOALS) { const v = saved[id]; if (typeof v === 'number' && v >= min && v <= max) f[id] = v; }
  const goals = Array.isArray(saved.goals) ? [...new Set(saved.goals)].filter(g => LOOP_GOALS.some(x => x.id === g)).slice(0, 2) : [];
  if (goals.length) f.goals = goals;
  if ([1, 2, 3, 4, 6].includes(saved.maxSac as number)) f.maxSac = saved.maxSac!;
  if (['few', 'some', 'any'].includes(saved.roads as string)) f.roads = saved.roads!;
  if ([0, 90, 180, 270].includes(saved.direction as number)) f.direction = saved.direction!;
  for (const k of ['ferrata', 'peaks', 'huts'] as const) f[k] = saved[k] === true;
  return f;
}
export const saveLoopForm = (f: LoopForm) => { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* memoria piena: vale solo adesso */ } };

/** Dalla schermata alla richiesta per il generatore */
export function loopRequest(f: LoopForm, start: [number, number], via: [number, number][], pace: number, prefer: LoopRequest['prefer'], skip: string[]): LoopRequest {
  const goals = Object.fromEntries(f.goals.map(g => [g, f[g]]));
  return { start, via, ...goals, maxSac: f.maxSac, ferrata: f.ferrata, roads: f.roads, ...(f.direction === null ? {} : { direction: f.direction }), prefer, pace, skip };
}

export const MAX_VIA = 5;
/** Tappe messe da un giro proposto: servono solo a rifare la linea, non sono posti scelti dall'utente */
const MADE = 'giro-';
const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }, m: number) => getDistance(a.lat, a.lng, b.lat, b.lng) * 1000 < m;

/** Posti per cui il giro deve passare: le tappe dopo la partenza, senza doppioni né tappe di un giro precedente */
export function loopVia<T extends Stop>(stops: T[]): { via: T[]; dropped: number } {
  const own: T[] = [];
  for (const s of stops.slice(1)) if (!s.id.startsWith(MADE) && !near(s, stops[0], 40) && !own.some(o => near(o, s, 40))) own.push(s);
  return { via: own.slice(0, MAX_VIA), dropped: Math.max(0, own.length - MAX_VIA) };
}

/** Il giro con i numeri che darà il pianificatore: la salita vera viene dal rilievo, la rete dei sentieri sbaglia in media del 12% */
export function asPlanned(l: LoopProposal, f: LoopForm, s: { totalDistance: number; elevationGain: number; elevationLoss: number; totalTimeSeconds: number }): LoopProposal {
  const got = { km: s.totalDistance, up: s.elevationGain, hours: s.totalTimeSeconds / 3600 };
  return { ...l, lengthM: s.totalDistance * 1000, upM: s.elevationGain, downM: s.elevationLoss, seconds: s.totalTimeSeconds, off: Object.fromEntries(f.goals.map(g => [g, got[g] / f[g] - 1])) };
}

/** Le tappe del giro scelto: quelle dell'utente restano le sue, con nome e quota; le altre prendono il nome dalla posizione */
export function loopStops<T extends Stop>(loop: Pick<LoopProposal, 'stops'>, mine: T[], make: (s: Stop) => T, stamp: string): T[] {
  const own = new Map<number, T>();
  if (mine.length && near(mine[0], loop.stops[0], 60)) own.set(0, mine[0]);
  // Il generatore mette una tappa sul sentiero più vicino a ogni posto obbligato, anche a qualche centinaio di metri
  for (const m of loopVia(mine).via) {
    const far = (s: { lat: number; lng: number }) => getDistance(m.lat, m.lng, s.lat, s.lng) * 1000;
    const at = loop.stops.map((s, i) => ({ i, d: far(s) })).filter(x => x.i && !own.has(x.i) && x.d < 450).sort((x, y) => x.d - y.d)[0];
    if (at) own.set(at.i, m);
  }
  return loop.stops.map((s, i) => {
    const m = own.get(i);
    if (m) return { ...m, lat: s.lat, lng: s.lng, straight: undefined, via: undefined };
    return make({ id: `${MADE}${stamp}-${i}`, name: s.name || `Punto ${i + 1}`, lat: s.lat, lng: s.lng });
  });
}

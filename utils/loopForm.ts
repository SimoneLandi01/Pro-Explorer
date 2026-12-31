// Richiesta di «Proponi un giro»: valori, limiti e memoria sul telefono.
import type { Bed, LoopAnswer, LoopDay, LoopProposal, LoopRequest } from '../services/loopGenerator.ts';
import { POIType, type POI } from '../types.ts';
import { getDistance } from './geo.ts';
import type { Stop } from './tourStops.ts';
import { MORNING } from './tripPlan.ts';

export type LoopGoal = 'km' | 'up' | 'hours';
/** Dove si dorme nei giri di più giorni */
export type Sleep = 'huts' | 'bivouacs' | 'both';
export const SLEEPS = [{ id: 'huts', label: 'Rifugi' }, { id: 'bivouacs', label: 'Bivacchi' }] as const;
export const sleepsIn = (sleep: Sleep, k: 'huts' | 'bivouacs') => sleep === k || sleep === 'both';
/** Si accendono anche insieme; uno resta sempre acceso */
export const toggleSleep = (sleep: Sleep, k: 'huts' | 'bivouacs'): Sleep => (sleep === k ? k : sleep === 'both' ? (k === 'huts' ? 'bivouacs' : 'huts') : 'both');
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
  /** Con più di un giorno le misure sono al giorno */
  days: number;
  sleep: Sleep;
  /** Il giro non sale sopra `maxEle` */
  limitEle: boolean;
  maxEle: number;
}
export const MAX_ELE = { min: 800, max: 3800, step: 100 } as const;

export const LOOP_GOALS = [
  { id: 'km', label: 'Distanza', unit: 'km', min: 2, max: 40, step: 1 },
  { id: 'up', label: 'Salita', unit: 'm', min: 100, max: 2500, step: 100 },
  { id: 'hours', label: 'Tempo', unit: 'h', min: 1, max: 12, step: 0.5 },
] as const;

export const LOOP_DEFAULT: LoopForm = { goals: ['km'], km: 10, up: 600, hours: 4, maxSac: 2, ferrata: false, roads: 'few', direction: null, peaks: false, huts: false, days: 1, sleep: 'huts', limitEle: false, maxEle: 2500 };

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
  if ([2, 3, 4, 5].includes(saved.days as number)) f.days = saved.days!;
  if (['huts', 'bivouacs', 'both'].includes(saved.sleep as string)) f.sleep = saved.sleep!;
  if (typeof saved.maxEle === 'number' && saved.maxEle >= MAX_ELE.min && saved.maxEle <= MAX_ELE.max) f.maxEle = saved.maxEle;
  for (const k of ['ferrata', 'peaks', 'huts', 'limitEle'] as const) f[k] = saved[k] === true;
  return f;
}
export const saveLoopForm = (f: LoopForm) => { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* memoria piena: vale solo adesso */ } };

/** Rifugi, bivacchi o tutti e due: i posti in cui il giro può fermarsi per la notte. Fuori quelli privati, senza nome e i semplici ricoveri */
export const bedsFrom = (pois: POI[], sleep: Sleep): Bed[] => pois
  .filter(p => ((p.type === POIType.REFUGE && sleep !== 'bivouacs') || (p.type === POIType.BIVOUAC && sleep !== 'huts')) && !p.categoryLabel && !/^(private|no)$/.test(p.access ?? '') && !!p.name && !/Senza Nome$/.test(p.name))
  .map(p => ({ lat: p.coordinates.lat, lon: p.coordinates.lng, name: p.name, kind: p.type === POIType.REFUGE ? 'hut' : 'bivouac' }));

/** Dalla schermata alla richiesta per il generatore. nights: per ogni posto obbligato, se l'utente vuole dormirci */
export function loopRequest(f: LoopForm, start: [number, number], via: [number, number][], pace: number, prefer: LoopRequest['prefer'], skip: string[], beds: Bed[] = [], nights: boolean[] = []): LoopRequest {
  const goals = Object.fromEntries(f.goals.map(g => [g, f[g]]));
  return { start, via, ...goals, maxSac: f.maxSac, ferrata: f.ferrata, roads: f.roads, ...(f.direction === null ? {} : { direction: f.direction }), prefer, pace, skip,
    ...(f.limitEle ? { maxEle: f.maxEle } : {}),
    ...(f.days > 1 ? { days: f.days, beds, sleepVia: nights.flatMap((n, i) => (n ? [i] : [])).slice(0, f.days - 1) } : {}) };
}

/** Cerca finché ci sono tre giri che vanno bene anche con la quota vera del percorso, per tre volte al massimo.
 *  Chi supera il limite si scarta e non si richiede: il generatore passa ai successivi */
export async function searchLoops<T extends LoopProposal>(ask: (skip: string[]) => Promise<(Omit<LoopAnswer, 'loops'> & { loops: T[] }) | null>, fits: (l: T) => boolean, skip: string[]): Promise<LoopAnswer | null> {
  const loops: T[] = [], dropped: string[] = [];
  let first: Omit<LoopAnswer, 'loops'> | null = null;
  for (let turn = 0; turn < 3 && loops.length < 3; turn++) {
    const a = await ask([...skip, ...dropped, ...loops.map(l => l.key)]);
    if (!a) break;
    first ??= a;
    const good = a.loops.filter(fits);
    dropped.push(...a.loops.filter(l => !good.includes(l)).map(l => l.key));
    loops.push(...good.slice(0, 3 - loops.length));
    if (good.length === a.loops.length) break;
  }
  if (!first) return null;
  return { ...first, loops, dropped, ...(!loops.length && dropped.length ? { why: 'nothing' as const, minimum: undefined } : {}) };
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

type Leg = { distanceKm: number; elevationGain: number; elevationLoss: number; durationMinutes: number };
/** Il giro con i numeri che darà il pianificatore: la salita vera viene dal rilievo, la rete dei sentieri sbaglia in media del 12%.
 *  Di più giorni lo scarto è quello della giornata media, perché le misure sono al giorno */
export function asPlanned(l: LoopProposal, f: LoopForm, s: { totalDistance: number; elevationGain: number; elevationLoss: number; totalTimeSeconds: number }, legs?: Leg[]): LoopProposal {
  const got = { km: s.totalDistance, up: s.elevationGain, hours: s.totalTimeSeconds / 3600 }, n = l.days?.length ?? 1;
  const nights = l.stops?.flatMap((x, i) => (x.night ? [i] : [])) ?? [], sum = (x: Leg[], k: keyof Leg) => x.reduce((t, y) => t + y[k], 0);
  const days = !l.days || legs?.length !== l.stops.length ? l.days : [0, ...nights].map((from, d): LoopDay => {
    const x = legs.slice(from, nights[d]);
    return { lengthM: sum(x, 'distanceKm') * 1000, upM: sum(x, 'elevationGain'), downM: sum(x, 'elevationLoss'), seconds: sum(x, 'durationMinutes') * 60 };
  });
  return { ...l, ...(days ? { days } : {}), lengthM: s.totalDistance * 1000, upM: s.elevationGain, downM: s.elevationLoss, seconds: s.totalTimeSeconds, off: Object.fromEntries(f.goals.map(g => [g, got[g] / n / f[g] - 1])) };
}

/** Le tappe del giro scelto: quelle dell'utente restano le sue, con nome e quota; le altre prendono il nome dalla posizione.
 *  Di più giorni le notti sono quelle del giro; in un giorno solo restano quelle messe dall'utente */
export function loopStops<T extends Stop>(loop: Pick<LoopProposal, 'stops'>, mine: T[], make: (s: Stop) => T, stamp: string): T[] {
  const own = new Map<number, T>(), many = loop.stops.some(s => s.night);
  if (mine.length && near(mine[0], loop.stops[0], 60)) own.set(0, mine[0]);
  // Il generatore mette una tappa sul sentiero più vicino a ogni posto obbligato, anche a qualche centinaio di metri
  for (const m of loopVia(mine).via) {
    const far = (s: { lat: number; lng: number }) => getDistance(m.lat, m.lng, s.lat, s.lng) * 1000;
    const at = loop.stops.map((s, i) => ({ i, d: far(s) })).filter(x => x.i && !own.has(x.i) && x.d < 450).sort((x, y) => x.d - y.d)[0];
    if (at) own.set(at.i, m);
  }
  return loop.stops.map((s, i) => {
    const m = own.get(i), night = s.night ? m?.night ?? MORNING : undefined;
    if (m) return { ...m, lat: s.lat, lng: s.lng, straight: undefined, via: undefined, ...(many ? { night } : {}) };
    return make({ id: `${MADE}${stamp}-${i}`, name: s.name || `Punto ${i + 1}`, lat: s.lat, lng: s.lng, ...(night ? { night } : {}) });
  });
}

// Richiesta di «Proponi un giro»: valori, limiti e memoria sul telefono.
import type { LoopRequest } from '../services/loopGenerator.ts';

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

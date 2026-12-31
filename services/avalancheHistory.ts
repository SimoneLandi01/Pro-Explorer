// Andamento dei gradi negli ultimi sette giorni (richiesta 63): i bollettini dei giorni passati restano in rete, uno per
// regione e per giorno. Un giorno passato non cambia più: si scarica una volta e resta sul telefono.
import { AVALANCHE_REGIONS, type DangerLevel, type DangerRating, dayString, fetchRegionDay } from './avalancheService.ts';

const KEY = 'mountpro_avalanche_history_v1';
export const HISTORY_DAYS = 7;
const DAY = 86_400_000;

/** Grado in alto e in basso; uguali se il bollettino non divide per quota */
export interface DayDanger { day: string; high: DangerLevel; low: DangerLevel }
/** regione → giorno → microzona → [in alto, in basso] */
type Store = Record<string, Record<string, Record<string, [DangerLevel, DangerLevel]>>>;

export const regionOf = (zoneId: string): string | null => AVALANCHE_REGIONS.find(r => zoneId.startsWith(r)) ?? null;

/** Il più alto tra mattino e pomeriggio, per la fascia alta e per quella bassa */
export function highLow(ratings: DangerRating[]): [DangerLevel, DangerLevel] {
  const top = (list: DangerRating[]) => list.reduce((m, r) => (r.level > m ? r.level : m), 0 as DangerLevel);
  const isLow = (r: DangerRating) => r.upper != null || !!r.upperTreeline, isHigh = (r: DangerRating) => r.lower != null || !!r.lowerTreeline;
  return [top(ratings.filter(r => isHigh(r) || !isLow(r))), top(ratings.filter(r => isLow(r) || !isHigh(r)))];
}

const read = (): Store => {
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; } catch { return {}; }
};

/** Gli ultimi sette giorni e oggi: dopo le 17 vale già il bollettino di domani, e oggi è un giorno passato anche lui */
export const pastDays = (now = Date.now()): string[] => Array.from({ length: HISTORY_DAYS + 1 }, (_, i) => dayString(new Date(now - (HISTORY_DAYS - i) * DAY)));

/** Il giorno di cui parla un bollettino: quello in cui finisce (alcuni finiscono a mezzanotte in punto) */
export const dayOf = (b: { validTo: string }): string => dayString(new Date(Date.parse(b.validTo) - 3_600_000));

/** I giorni salvati per la zona, dal più vecchio; quelli senza bollettino mancano */
export function savedHistory(zoneId: string, now = Date.now()): DayDanger[] {
  const days = read()[regionOf(zoneId) ?? ''] ?? {};
  return pastDays(now).flatMap(day => { const v = days[day]?.[zoneId]; return v ? [{ day, high: v[0], low: v[1] }] : []; });
}

/** Scarica i giorni che mancano. Lancia un errore solo se non ne arriva nessuno di quelli chiesti. */
export async function loadHistory(zoneId: string, signal?: AbortSignal): Promise<DayDanger[]> {
  const region = regionOf(zoneId), now = Date.now(), days = pastDays(now);
  if (!region) return [];
  const missing = days.filter((d, i) => i === days.length - 1 || !read()[region]?.[d]); // quello di oggi può ancora cambiare
  const got = await Promise.all(missing.map(day => fetchRegionDay(region, day, signal).then(list => ({ day, list }), () => null)));
  if (missing.length && got.every(g => !g)) throw new Error('andamento non scaricato');
  const store = read();
  const kept = Object.fromEntries(Object.entries(store[region] ?? {}).filter(([d]) => days.includes(d)));
  for (const g of got) {
    if (!g) continue;
    const zones: Record<string, DangerRating[]> = {};
    for (const b of g.list) (zones[b.regionId] ||= []).push(...b.ratings);
    kept[g.day] = Object.fromEntries(Object.entries(zones).map(([id, r]) => [id, highLow(r)]));
  }
  store[region] = kept;
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* memoria piena: si riscarica la prossima volta */ }
  return days.flatMap(day => { const v = kept[day]?.[zoneId]; return v ? [{ day, high: v[0], low: v[1] }] : []; });
}

// Meteo all'ora di passaggio: un punto del percorso, un'ora, una previsione. Usato dai percorsi salvati e dal pianificatore.
import { isNightAt } from '../utils/geo.ts';
import { hourSky } from '../utils/weatherText.ts';
import type { TripCheck } from '../utils/tripPlan.ts';
import { FORECAST_DAYS, forecastHour, forecastHourEnd, forecastIsOld, hourMin } from './departure.ts';
import type { GpxWeatherCheckpoint, GpxWeatherWatchData } from './trackTypes.ts';

type Forecast = { elevation?: number; hourly?: Record<string, unknown[]> };
/** Già scaricate in questa apertura dell'app: cambiando ora di partenza o tappe non si riscarica lo stesso posto */
const known = new Map<string, { at: number; data: Forecast }>();

async function forecastFor(lat: number, lng: number): Promise<{ at: number; data: Forecast }> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`, saved = known.get(key);
  if (saved && !forecastIsOld(saved.at, Date.now())) return saved;
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&hourly=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation_probability,freezing_level_height&forecast_days=${FORECAST_DAYS}&timezone=auto`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const got = { at: Date.now(), data: (await res.json()) as Forecast };
  if (known.size > 60) known.clear();
  known.set(key, got);
  return got;
}

/** Solo dati veri di quell'ora: senza, errore. ele null: quota non nota, temperatura lasciata com'è nel modello */
export function readForecast(data: Forecast, lat: number, lng: number, ele: number | null, when: Date) {
  const times = Array.isArray(data?.hourly?.time) ? (data.hourly.time as string[]) : [];
  const hour = forecastHour(times, when), end = forecastHourEnd(times, when);
  const at = (key: string, idx = hour): number => {
    const v = data?.hourly?.[key]?.[idx];
    if (typeof v !== 'number') throw new Error(`meteo senza ${key}`);
    return v;
  };
  const rain = data?.hourly?.precipitation_probability?.[end], raw = at('temperature_2m');
  // Correzione termica standard (-0,65 °C ogni 100 m) rispetto alla quota del modello
  const model = typeof data?.elevation === 'number' ? data.elevation : ele;
  return {
    temp: Math.round(ele === null || model === null ? raw : raw - (ele - model) * 0.0065),
    windSpeed: Math.round(at('wind_speed_10m')),
    windGusts: Math.round(at('wind_gusts_10m', end)),
    weatherCode: hourSky(at('weather_code'), data.hourly!.weather_code[end] as number | null)!,
    night: isNightAt(lat, lng, when),
    precipProb: Math.round(typeof rain === 'number' ? rain : 0),
    freezing: Math.round(at('freezing_level_height')),
  };
}

/** Oltre la fine della previsione; gli ultimi giorni ci sono ma con dei vuoti, e valgono come mancanti */
const beyond = (data: Forecast, when: Date): boolean => {
  const times = Array.isArray(data?.hourly?.time) ? (data.hourly.time as string[]) : [], end = forecastHourEnd(times, when);
  if (!times.length) return false; // risposta rovinata: è un errore, non un giorno lontano
  return end < 0 || ['temperature_2m', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m', 'freezing_level_height'].some(k => [forecastHour(times, when), end].some(i => typeof data.hourly![k]?.[i] !== 'number'));
};

export type Check = GpxWeatherCheckpoint & { freezing: number };
type Alerts = GpxWeatherWatchData['alerts'];

/** points: con quota NaN se non si sa. Con più giorni ogni punto porta il suo (da 1). savedAt: la previsione più vecchia usata.
 *  missing: giorni a cui la previsione non arriva ancora; il primo deve esserci, altrimenti è un errore */
export const weatherAlong = async (points: { lat: number; lng: number; ele: number }[], checks: TripCheck[]): Promise<{ checks: Check[]; savedAt: number; missing: number[] }> => {
  const manyDays = checks.some(c => c.day > 0), ages: number[] = [], missing = new Set<number>();
  const list = await Promise.all(checks.map(async c => {
    const p = points[c.idx], ele = Number.isFinite(p.ele) ? p.ele : null, { at, data } = await forecastFor(p.lat, p.lng);
    ages.push(at);
    if (c.day > 0 && beyond(data, c.when)) { missing.add(c.day + 1); return []; }
    return [{
      label: c.label, ...(manyDays ? { day: c.day + 1 } : {}), pointIndex: c.idx, lat: p.lat, lng: p.lng, ele: ele === null ? 0 : Math.round(ele), passageTime: hourMin(c.when),
      ...readForecast(data, p.lat, p.lng, ele, c.when),
    }];
  }));
  return { checks: list.flat().filter(c => !missing.has(c.day ?? 1)), savedAt: Math.min(...ages), missing: [...missing].sort() };
};

/** Una cima ha la quota ufficiale: vale solo per il punto più alto di tutto il percorso, non per la quota massima degli altri giorni */
export function raiseTop<T extends { label: string; pointIndex: number; ele: number }>(checks: T[], points: { ele: number }[], ele: number): T[] {
  const top = points.reduce((m, p) => (p.ele > m ? p.ele : m), -Infinity);
  return checks.map(c => (c.label === 'Quota Max' && points[c.pointIndex]?.ele === top ? { ...c, ele } : c));
}

/** Zero termico: quello del punto più alto che si tocca */
const highest = (checks: Check[]) => checks.reduce((b, c) => (c.ele > b.ele ? c : b), checks.find(c => c.label === 'Quota Max') ?? checks[0]);
export const freezingLevel = (checks: Check[]): number => highest(checks).freezing;

export function weatherAlerts(checks: Check[], missing: number[] = []): Alerts {
  const alerts: Alerts = [], gusts = Math.max(...checks.map(c => c.windGusts)), rain = Math.max(...checks.map(c => c.precipProb));
  if (checks.some(c => c.weatherCode >= 95)) alerts.push({ level: 'danger', message: 'Allerta Temporali prevista nella fascia oraria di passaggio' });
  if (gusts >= 45) alerts.push({ level: gusts >= 65 ? 'danger' : 'warn', message: `Vento forte in quota: raffiche fino a ${gusts} km/h` });
  // Con più giorni conta ogni cima con il suo zero termico, non solo la più alta
  const cold = checks.filter(c => c.label === 'Quota Max' && c.ele > c.freezing).sort((a, b) => (b.ele - b.freezing) - (a.ele - a.freezing))[0];
  if (cold) alerts.push({ level: 'warn', message: `Zero termico (${cold.freezing} m) sotto la Quota Max (${cold.ele} m) — possibile ghiaccio` });
  if (rain >= 50 || checks.some(c => c.weatherCode >= 51)) alerts.push({ level: 'warn', message: `Rischio precipitazioni negli orari di passaggio (prob. max ${rain}%)` });
  if (!alerts.length) alerts.push({ level: 'ok', message: 'Condizioni meteo favorevoli negli orari stimati di passaggio' });
  if (missing.length) alerts.push({ level: 'warn', message: `${missing.length > 1 ? 'Giorni' : 'Giorno'} ${missing.join(' e ').replace(/ e (?=.* e )/g, ', ')}: la previsione non ci arriva ancora` });
  return alerts;
}

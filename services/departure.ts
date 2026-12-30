// Partenza scelta per il meteo sul percorso: giorni ammessi, ora giusta della previsione, tempo di cammino.
import type { TrackStats } from './trackTypes.ts';
import { walkSeconds } from './trackEdit.ts';

/** Giorni tra cui scegliere, oggi compreso. Open-Meteo ne dà 16, ma gli ultimi due sono incompleti: servono solo per chi
 *  parte l'ultimo giorno e arriva dopo mezzanotte. */
export const DEPARTURE_DAYS = 14;
export const FORECAST_DAYS = 16;
/** Una previsione già scaricata si rifà dopo due ore, quando si riapre la traccia con la rete. */
const FORECAST_MAX_AGE_MS = 2 * 60 * 60 * 1000;
/** Oltre, la previsione è solo indicativa e l'app lo dice. */
const RELIABLE_DAYS = 7;

const two = (n: number) => String(n).padStart(2, '0');
/** Giorno e ora come li vogliono i campi data e ora: AAAA-MM-GG e OO:MM, ora del telefono. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const hourMin = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const plusDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

export const departureRange = (now: Date) => ({ min: isoDay(now), max: isoDay(plusDays(now, DEPARTURE_DAYS - 1)) });
/** Partenza proposta per un percorso che si sta disegnando: le 8 di oggi se devono ancora venire, se no di domani */
export const plannedDeparture = (now: Date) => ({ date: isoDay(now.getHours() < 8 ? now : plusDays(now, 1)), time: '08:00' });
/** Data scelta, tenuta tra oggi e l'ultimo giorno. null: campo svuotato («Cancella» nel calendario), resta quella di prima. */
export const pickedDay = (value: string, now: Date): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const { min, max } = departureRange(now);
  return value < min ? min : value > max ? max : value;
};
export const isFarDay = (day: string, now: Date) => day >= isoDay(plusDays(now, RELIABLE_DAYS));

/** Senza ora di scarico (salvata fino alla 1.9.21) non si sa quanto è vecchia: si rifà. */
export const forecastIsOld = (savedAt: number | undefined, now: number) => !savedAt || now - savedAt > FORECAST_MAX_AGE_MS || savedAt > now;

/** «sab 2 gen» */
export const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

/** Posto dell'ora più vicina nella serie oraria. -1 se la previsione non ci arriva: mai il meteo di un altro giorno. */
export const forecastHour = (times: string[], when: Date): number => {
  const d = new Date(when.getTime() + 30 * 60 * 1000);
  return times.indexOf(`${isoDay(d)}T${two(d.getHours())}:00`);
};

/** Posto dell'ora in corso al passaggio, per raffiche e pioggia: Open-Meteo le scrive alla fine dell'ora (difetto 176). */
export const forecastHourEnd = (times: string[], when: Date): number => forecastHour(times, new Date(when.getTime() + 30 * 60 * 1000));

/** Secondi di cammino di chi rifà il percorso: gli orari del file sono di chi l'ha registrato. */
export const tripSeconds = (s: TrackStats, speeds: { horizKmh: number; ascentMh: number }): number =>
  s.isEstimatedTime && s.totalTimeSeconds ? s.totalTimeSeconds : walkSeconds(s, speeds);

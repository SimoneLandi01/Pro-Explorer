// Arrivo rispetto al tramonto, un giorno alla volta: stesse parole e stessi colori nella scheda della traccia e nel pianificatore.
import { arrivalAndSunset, arrivalText } from '../services/trackFacts.ts';
import type { Key } from 'react';
import type { TripDay } from '../utils/tripPlan.ts';

const TONE = { dark: 'text-red-300', late: 'text-amber-300', ok: '' };

/** end: dove finisce quel giorno. null se le ore non si possono dire */
export function DayArrival({ end, day, pace = '' }: { end: { lat: number; lng: number }; day: TripDay; pace?: string; key?: Key }) {
  const sun = arrivalAndSunset(end, day.date, day.time, day.sec);
  if (!sun) return null;
  const { when, light, tone } = arrivalText(sun);
  return <span data-arrival={tone} className={TONE[tone]}>{when}{pace}, partendo alle {day.time}: {light}</span>;
}

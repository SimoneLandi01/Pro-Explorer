// Previsione a 7 giorni, uguale nel Meteo e nella scheda completa del punto: una riga al giorno, un tocco la apre ora per ora
// (richiesta 51, 31/12/2026).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DayForecast, HourlyForecast } from '../types.ts';
import { fmtNum } from '../utils/poiText.ts';
import { weatherDescription } from '../utils/weatherText.ts';
import { getWeatherIcon } from './weatherIcons.tsx';

/** Dal quinto giorno da quando è stata scaricata, la previsione sbaglia spesso */
const LESS_SURE_AFTER = 4;
const DAY_MS = 86400000;
const noon = (date: string) => new Date(`${date}T12:00:00`);
const midday = (t: number) => { const d = new Date(t); d.setHours(12, 0, 0, 0); return d.getTime(); };

export const lessSure = (date: string, savedAt: number) => Math.round((noon(date).getTime() - midday(savedAt)) / DAY_MS) >= LESS_SURE_AFTER;

export function dayName(date: string, now = Date.now()): string {
  const away = Math.round((noon(date).getTime() - midday(now)) / DAY_MS);
  if (away === 0) return 'Oggi';
  if (away === 1) return 'Domani';
  const name = noon(date).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
  return name[0].toUpperCase() + name.slice(1);
}

const whole = (v: number | null | undefined) => (v == null ? '–' : fmtNum(v, 0));
const ROWS: { label: string; cell: (h: HourlyForecast) => ReactNode; when?: (hours: HourlyForecast[]) => boolean }[] = [
  { label: '', cell: h => <span className="flex justify-center">{getWeatherIcon(h.conditionCode, h.night)}</span> },
  { label: 'Gradi', cell: h => <b className="text-sm text-white">{whole(h.temp)}°</b> },
  { label: 'Pioggia %', cell: h => <span className={h.precipProb ? 'font-bold text-blue-400' : ''}>{whole(h.precipProb)}</span> },
  { label: 'Neve cm', cell: h => (h.snowfall ? fmtNum(h.snowfall) : '–'), when: hours => hours.some(h => h.snowfall) },
  { label: 'Vento km/h', cell: h => whole(h.windSpeed) },
  { label: 'Raffiche', cell: h => whole(h.windGusts) },
  { label: 'Zero term. m', cell: h => (h.freezingLevel == null ? '–' : fmtNum(Math.round(h.freezingLevel / 50) * 50, 0)) },
];

function DayHours({ hours }: { hours: HourlyForecast[] }) {
  const box = useRef<HTMLDivElement>(null);
  // La giornata comincia dalle 6: la notte prima resta a sinistra
  useEffect(() => {
    const six = box.current?.querySelector<HTMLElement>('[data-hour="06:00"]'), label = box.current?.querySelector<HTMLElement>('th');
    if (six && label) box.current!.scrollLeft = six.offsetLeft - label.offsetWidth;
  }, []);
  return (
    <div data-hourly data-day-hours ref={box} className="relative overflow-x-auto pb-2 hide-scrollbar">
      <table className="border-collapse text-xs text-zinc-300">
        <thead><tr>
          <th className="sticky left-0 z-[1] bg-zinc-900 pr-3" />
          {hours.map(h => <th key={h.time} data-hour={h.time} scope="col" className="min-w-[44px] px-1 py-1 font-normal text-zinc-400">{h.time}</th>)}
        </tr></thead>
        <tbody>{ROWS.filter(r => !r.when || r.when(hours)).map(r => (
          <tr key={r.label}>
            <th scope="row" className="sticky left-0 z-[1] whitespace-nowrap bg-zinc-900 pr-3 text-left font-normal text-zinc-400">{r.label}</th>
            {hours.map(h => <td key={h.time} className="whitespace-nowrap px-1 py-1 text-center">{r.cell(h)}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function WeatherDays({ days, savedAt = Date.now() }: { days: DayForecast[]; savedAt?: number }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div data-weather-days className="divide-y divide-zinc-800">
      {days.map(d => (
        <div key={d.date} data-day={d.date}>
          <button type="button" aria-expanded={open === d.date} onClick={() => setOpen(open === d.date ? null : d.date)} className="flex min-h-11 w-full items-center gap-2 text-left text-sm text-zinc-200">
            <span className="w-[4.5rem] shrink-0 leading-tight">{dayName(d.date)}{lessSure(d.date, savedAt) && <span className="block text-xs text-zinc-400">meno sicuro</span>}</span>
            <span role="img" aria-label={weatherDescription(d.conditionCode)} className="shrink-0">{getWeatherIcon(d.conditionCode)}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-blue-400">{d.precipProb ? `${d.precipProb}%` : ''}{d.snowfall != null && d.snowfall >= 0.5 && <span className="text-sky-200"> · neve {fmtNum(d.snowfall, 0)} cm</span>}</span>
            <span className="shrink-0 whitespace-nowrap"><span className="text-zinc-400">{whole(d.min)}°</span> <b className="text-white">{whole(d.max)}°</b></span>
            <ChevronDown size={16} className={`shrink-0 text-zinc-500 transition-transform ${open === d.date ? 'rotate-180' : ''}`} />
          </button>
          {open === d.date && <DayHours hours={d.hours} />}
        </div>
      ))}
    </div>
  );
}

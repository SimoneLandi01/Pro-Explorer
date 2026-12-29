// Previsione ora per ora, uguale nel Meteo e nella scheda completa del punto: scorre di lato.
import type { HourlyForecast } from '../types.ts';
import { getWeatherIcon } from './weatherIcons.tsx';

export default function HourlyStrip({ hours }: { hours: HourlyForecast[] }) {
  return (
    <div data-hourly className="flex snap-x gap-3 overflow-x-auto pb-1 hide-scrollbar">
      {hours.map((h, i) => (
        <div key={i} className="flex min-w-[46px] snap-start flex-col items-center gap-1.5">
          <span className="text-xs text-zinc-400">{h.time}</span>
          {getWeatherIcon(h.conditionCode, h.night)}
          <span className="text-sm font-bold text-white">{Math.round(h.temp)}°</span>
          {h.precipProb > 0 && <span className="text-xs font-bold text-blue-400">{h.precipProb}%</span>}
        </div>
      ))}
    </div>
  );
}

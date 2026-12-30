// Meteo all'ora di passaggio: avvisi e un riquadro per partenza, quota massima e arrivo. Lo stesso nella scheda della
// traccia e nel pianificatore; con una notte in mezzo, un gruppo per giorno.
import { AlertCircle, Clock } from 'lucide-react';
import type { GpxWeatherCheckpoint, GpxWeatherWatchData } from '../services/trackTypes.ts';
import { getWeatherIcon } from './weatherIcons.tsx';

interface Props { checkpoints: GpxWeatherCheckpoint[]; alerts: GpxWeatherWatchData['alerts']; onPick: (c: GpxWeatherCheckpoint) => void }

const LOOK = { danger: 'bg-red-950/50 border-red-500/50 text-red-300', warn: 'bg-amber-950/40 border-amber-500/40 text-amber-300', ok: 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' };

export default function WeatherPassages({ checkpoints, alerts, onPick }: Props) {
  const days = [...new Set(checkpoints.map(c => c.day))];
  return (
    <>
      <div className="space-y-1">
        {alerts.map((al, i) => (
          <div key={i} className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${LOOK[al.level]}`}>
            <AlertCircle size={13} className="shrink-0" />
            <span>{al.message}</span>
          </div>
        ))}
      </div>
      {days.map(day => (
        <div key={day ?? 0} data-weather-day={day} className="space-y-1">
          {day && <p className="text-xs font-bold text-zinc-400">Giorno {day}</p>}
          <div className="grid grid-cols-3 gap-2">
            {checkpoints.filter(c => c.day === day).map(cp => (
              <button key={cp.label} type="button" onClick={() => onPick(cp)} title="Tocca per evidenziare questo punto sulla mappa e sul grafico"
                className="bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 rounded-xl p-2 text-left transition-colors cursor-pointer">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <span className="text-xs font-bold text-zinc-400 truncate">{cp.label}</span>
                  {cp.ele > 0 && <span className="text-[9px] font-mono text-orange-400">{cp.ele} m</span>}
                </div>
                {cp.passageTime && (
                  <div className="text-[9px] font-mono text-emerald-400/90 mb-1 flex items-center gap-1">
                    <Clock size={9} className="shrink-0" />
                    <span>ore {cp.passageTime}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  {getWeatherIcon(cp.weatherCode, cp.night)}
                  <span className="text-xs font-bold text-white">{cp.temp}°C</span>
                </div>
                <div className="text-[9px] font-mono text-zinc-400 mt-1 flex items-center justify-between">
                  <span>Vento {cp.windGusts} km/h</span>
                  {cp.precipProb > 0 && <span className="text-blue-400">{cp.precipProb}%</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

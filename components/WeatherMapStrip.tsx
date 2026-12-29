// Barra del radar: misurato a sinistra, previsto a destra, «Adesso» in mezzo (docs/radar-previsione.md).
import { Loader2, Pause, Play } from 'lucide-react';
import { CloseButton } from './PanelUi.tsx';
import type { RadarFrame } from '../services/trackTypes.ts';
import { fmtDuration } from '../utils/poiText.ts';

export interface WeatherMapStripProps {
  visible: boolean;
  frames: RadarFrame[];
  index: number;
  nowIndex: number;
  setIndex: (i: number) => void;
  playing: boolean;
  setPlaying: (on: boolean) => void;
  loading: boolean;
  forecastRun: number | null | undefined;
  onClose: () => void;
}

const hhmm = (t: number) => new Date(t * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
/** Giorno di un istante, vuoto se è oggi: le ore previste arrivano a domani. */
export const dayName = (t: number, now = Date.now() / 1000): string => {
  const day = (s: number) => { const d = new Date(s * 1000); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400_000); };
  const gap = day(t) - day(now);
  return gap === 0 ? '' : gap === 1 ? 'domani' : gap === -1 ? 'ieri' : new Date(t * 1000).toLocaleDateString('it-IT', { weekday: 'long' });
};
const dayTime = (t: number) => `${dayName(t)} ${hhmm(t)}`.trim();
const LEGEND = [['Debole', '#36bae5'], ['Moderata', '#0070a3'], ['Forte', '#ffaa00'], ['Molto forte', '#ff4400'], ['Neve', 'linear-gradient(90deg,#bfffff,#3f7fff)']];

/** Testo di un istante: misurato o previsto, e quanto dista dall'ora vera. */
export const frameLabel = (f: RadarFrame, isNow: boolean, now = Date.now() / 1000) => {
  const min = Math.round((f.time - now) / 60);
  return f.isForecast
    ? { title: 'Previsto', note: min > 0 ? `${dayName(f.time, now) && `${dayName(f.time, now)}, `}tra ${fmtDuration(min)}` : min >= -5 ? 'adesso' : `${fmtDuration(-min)} fa`, late: min < -5 }
    : { title: isNow ? 'Adesso' : 'Misurato', note: `${isNow ? 'misurato ' : ''}${fmtDuration(Math.max(0, -min))} fa`, late: isNow && -min > 25 };
};

export default function WeatherMapStrip({ visible, frames, index, nowIndex, setIndex, playing, setPlaying, loading, forecastRun, onClose }: WeatherMapStripProps) {
  if (!visible) return null;
  const frame = frames[index];
  const label = frame && frameLabel(frame, index === nowIndex);
  const hasForecast = nowIndex < frames.length - 1;
  const at = `calc(12px + (100% - 24px) * ${frames.length > 1 ? nowIndex / (frames.length - 1) : 1})`; // centro del cursore su «Adesso»
  const go = (i: number) => { setPlaying(false); setIndex(i); };
  return (
    <div data-radar-strip className="absolute bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 z-[3400] pointer-events-auto flex flex-col bg-zinc-900/95 backdrop-blur-md border border-zinc-700/80 rounded-2xl px-3 py-2 shadow-2xl w-auto sm:min-w-[400px] max-w-lg">
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-2 text-xs font-semibold text-zinc-300">
          <Loader2 size={16} className="animate-spin text-blue-400" /> Carico il radar…
        </div>
      ) : !frame || !label ? (
        <div className="flex items-center justify-between gap-3 text-xs text-zinc-400">
          <span>Radar temporaneamente non disponibile</span>
          <CloseButton label="Chiudi radar" onClick={onClose} className="-mr-2" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pausa animazione' : 'Avvia animazione'} className="flex touch-all h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-blue-600 text-white active:bg-blue-700">
              {playing ? <Pause size={18} className="fill-white" /> : <Play size={18} className="ml-0.5 fill-white" />}
            </button>
            <div className="min-w-0 flex-1" data-radar-label={label.title}>
              <p className={`text-sm font-bold leading-tight ${frame.isForecast ? 'text-amber-400' : 'text-white'}`}>{label.title} <span className="whitespace-nowrap tabular-nums">{hhmm(frame.time)}</span></p>
              <p className={`text-xs ${label.late ? 'font-bold text-amber-400' : 'text-zinc-400'}`}>{label.note}</p>
            </div>
            <button type="button" onClick={() => go(nowIndex)} className="touch min-h-9 shrink-0 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-bold text-zinc-100 active:bg-zinc-700">Adesso</button>
            <CloseButton label="Chiudi radar" onClick={onClose} className="-ml-1.5 -mr-2" />
          </div>
          <div className="relative">
            <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-zinc-500">
              <div className="absolute inset-y-0 right-0" style={{ left: at, background: 'repeating-linear-gradient(135deg,#f59e0b 0 5px,#78350f 5px 9px)' }} />
            </div>
            <div aria-hidden="true" className="absolute top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-white" style={{ left: at }} />
            <input type="range" min={0} max={frames.length - 1} step={1} value={index} onChange={e => go(Number(e.target.value))} aria-label="Ora del radar" aria-valuetext={`${label.title} ${dayTime(frame.time)}`} className="radar-slider relative block h-11 w-full" />
          </div>
          <div className="flex items-center justify-between text-[11px] tabular-nums text-zinc-400">
            <span>{hhmm(frames[0].time)} misurato</span>
            <span className={hasForecast ? 'text-amber-400' : ''}>{hasForecast ? `previsto ${dayTime(frames[frames.length - 1].time)}` : forecastRun === undefined ? 'Carico la previsione…' : 'Previsione non disponibile'}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-1 overflow-hidden whitespace-nowrap text-[11px] text-zinc-300">
            {LEGEND.map(([name, color]) => (
              <span key={name} className="flex items-center gap-1"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{name}</span>
            ))}
          </div>
          {/* Sempre una riga: la barra non cambia altezza e i pulsanti della mappa, spostati sopra (App.tsx), restano liberi */}
          <p className="mt-1 truncate text-[11px] leading-snug text-zinc-400">{frame.isForecast && frame.model ? `Stima ${dayName(frame.model.run) ? `di ${dayTime(frame.model.run)}` : `delle ${hhmm(frame.model.run)}`}, ${frame.model.hourly ? 'media dell’ora' : 'solo Nord-Est'} · ${frame.model.source}, Open-Meteo` : 'Pioggia misurata dai radar · RainViewer'}</p>
        </>
      )}
    </div>
  );
}

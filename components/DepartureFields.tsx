// Data e ora di partenza: si toccano e si apre il calendario o l'orologio di Android, niente da scrivere.
import React from 'react';
import { Calendar, Clock } from 'lucide-react';
import { departureRange, hourMin, isFarDay, isoDay, pickedDay } from '../services/departure.ts';

interface Props { date: string; time: string; onDate: (v: string) => void; onTime: (v: string) => void }

const FIELD = 'flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-2 focus-within:border-orange-500';
const INPUT = 'min-h-11 w-full min-w-0 cursor-pointer bg-transparent text-xs font-bold text-zinc-100 outline-none [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:hidden';

export default function DepartureFields({ date, time, onDate, onTime }: Props) {
  const now = new Date(), { min, max } = departureRange(now);
  // Nel browser del computer il calendario si apre solo dalla sua icona, che qui è nascosta
  const open = (e: React.MouseEvent<HTMLInputElement>) => { try { e.currentTarget.showPicker?.(); } catch { /* già aperto */ } };
  return (
    <div data-tour="track-departure" className="space-y-1.5">
      <div className="text-xs font-bold text-zinc-400">Partenza</div>
      <div className="grid grid-cols-[1.3fr_1fr_auto] gap-1.5">
        <label className={FIELD}>
          <Calendar size={14} className="shrink-0 text-orange-400" />
          <input type="date" aria-label="Data di partenza" value={date} min={min} max={max} onClick={open} className={INPUT}
            onChange={e => { const day = pickedDay(e.target.value, new Date()); if (day) onDate(day); }} />
        </label>
        <label className={FIELD}>
          <Clock size={14} className="shrink-0 text-orange-400" />
          <input type="time" aria-label="Ora di partenza" value={time} onClick={open} className={INPUT}
            onChange={e => { if (/^\d{2}:\d{2}/.test(e.target.value)) onTime(e.target.value.slice(0, 5)); }} />
        </label>
        <button type="button" onClick={() => { const n = new Date(); onDate(isoDay(n)); onTime(hourMin(n)); }}
          className="min-h-11 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 text-xs font-bold text-orange-400 active:bg-zinc-700">Adesso</button>
      </div>
      {isFarDay(date, now) && <p className="text-[11px] leading-snug text-amber-300">Oltre 7 giorni la previsione è solo indicativa: ricontrollala prima di partire.</p>}
    </div>
  );
}

// Elenco delle tappe del pianificatore: si riordinano trascinando la maniglia (prima c'erano due freccine da 20 punti).
import { useEffect, useRef, useState, type PointerEvent as Press } from 'react';
import { GripVertical, Moon, Search } from 'lucide-react';
import type { ComputedTourRoute, TourWaypoint } from '../services/osmService.ts';
import { dropIndex } from '../utils/tourStops.ts';
import { canSleepAt, nightsAt } from '../utils/tripPlan.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { CloseButton, ICON_BUTTON } from './PanelUi.tsx';

interface Props {
  stops: TourWaypoint[];
  loop: boolean;
  /** null mentre si calcola: i numeri di prima non valgono per le tappe nuove */
  route: ComputedTourRoute | null;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  /** Il tratto che arriva alla tappa passa da sentiero a linea retta e viceversa */
  onToggleStraight: (index: number) => void;
  onShow: (stop: TourWaypoint) => void;
  onSearch: () => void;
  /** Tappe che sono un rifugio o un bivacco: lì si può dormire */
  huts: boolean[];
  /** Si dorme a questa tappa, o non più */
  onNight: (index: number, on: boolean) => void;
}

interface Drag { from: number; to: number; dy: number; height: number }

export default function StopList({ stops, loop, route, onMove, onRemove, onToggleStraight, onShow, onSearch, huts, onNight }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<{ from: number; to: number; centers: number[]; height: number; y0: number; y: number; scroll0: number; frame: number } | null>(null);
  const scroller = () => list.current?.closest<HTMLElement>('[data-planner-scroll]') ?? null;

  const follow = () => {
    const d = live.current, box = scroller();
    if (!d || !box) return;
    // Dito vicino al bordo: l'elenco scorre da solo
    const r = box.getBoundingClientRect(), edge = 44;
    if (d.y < r.top + edge) box.scrollTop -= 8;
    else if (d.y > r.bottom - edge) box.scrollTop += 8;
    const dy = d.y - d.y0 + box.scrollTop - d.scroll0;
    d.to = dropIndex(d.centers, d.from, d.centers[d.from] + dy);
    setDrag({ from: d.from, to: d.to, dy, height: d.height });
    d.frame = requestAnimationFrame(follow);
  };
  const stop = (save: boolean) => {
    const d = live.current;
    if (!d) return;
    cancelAnimationFrame(d.frame);
    live.current = null;
    setDrag(null);
    if (save && d.to !== d.from) onMove(d.from, d.to);
  };
  useEffect(() => () => { if (live.current) cancelAnimationFrame(live.current.frame); }, []);
  // Le tappe sono cambiate sotto il dito (es. «Annulla»): il trascinamento non vale più
  useEffect(() => stop(false), [stops.length]);

  const grab = (e: Press<HTMLButtonElement>, from: number) => {
    if (live.current || !e.isPrimary || !list.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rows = [...list.current.children] as HTMLElement[];
    live.current = {
      from, to: from, y0: e.clientY, y: e.clientY, frame: 0,
      scroll0: scroller()?.scrollTop ?? 0,
      centers: rows.map(r => r.offsetTop + r.offsetHeight / 2),
      height: rows[from].offsetHeight,
    };
    follow();
  };

  /** Dove si vede la riga i mentre se ne trascina un'altra */
  const place = (i: number) => {
    if (!drag || i === drag.from) return drag ? drag.to : i;
    if (i > drag.from && i <= drag.to) return i - 1;
    if (i < drag.from && i >= drag.to) return i + 1;
    return i;
  };

  const n = stops.length, nights = nightsAt(stops, loop), noEle = !!route?.stats.elevationUnknown;
  return (
    <>
      <ol ref={list} data-stop-list className="relative">
        {stops.map((s, i) => {
          const at = place(i), held = drag?.from === i, leg = drag ? null : route?.legs[i], next = (i + 1) % n, sleeps = nights.includes(i);
          return (
            <li key={`${s.id}-${i}`} data-stop={s.name} className={`relative ${held ? 'z-10' : drag ? 'transition-transform duration-150' : ''}`}
              style={drag ? { transform: `translateY(${held ? drag.dy : (at - i) * drag.height}px)` } : undefined}>
              <div className={`flex items-center rounded-xl border bg-zinc-800 ${held ? 'border-emerald-500 shadow-2xl' : 'border-zinc-700'}`}>
                <button type="button" data-stop-grip aria-label={`Sposta ${s.name}`} title="Trascina per cambiare l'ordine" className={`${ICON_BUTTON} touch-none cursor-grab`}
                  onPointerDown={e => grab(e, i)} onPointerMove={e => { if (live.current) live.current.y = e.clientY; }}
                  onPointerUp={() => stop(true)} onPointerCancel={() => stop(false)}
                  onKeyDown={e => { const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1; if (to >= 0 && to < n) { e.preventDefault(); onMove(i, to); } }}>
                  <GripVertical size={18} />
                </button>
                <button type="button" onClick={() => onShow(s)} title="Mostra sulla mappa" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black text-white ${at === 0 ? 'bg-emerald-600' : at === n - 1 && !loop ? 'bg-orange-600' : 'border border-emerald-500 bg-zinc-900 text-emerald-400'}`}>{at + 1}</span>
                  <span className="truncate text-sm font-semibold text-zinc-100">{s.name}</span>
                </button>
                {(sleeps || (huts[i] && canSleepAt(n, loop, i))) && (
                  <button type="button" data-stop-night aria-label={`Dormi a ${s.name}`} title="Dormi qui" aria-pressed={sleeps} onClick={() => onNight(i, !sleeps)}
                    className={`${ICON_BUTTON} ${sleeps ? '!text-orange-400' : ''}`}><Moon size={18} fill={sleeps ? 'currentColor' : 'none'} /></button>
                )}
                <CloseButton label={`Togli ${s.name}`} onClick={() => onRemove(i)} />
              </div>
              {/* Sempre alta uguale: durante il calcolo l'elenco non deve saltare sotto il dito */}
              <div className="flex h-9 items-center gap-1 pl-3 text-xs text-zinc-400">
                {leg && <span className="min-w-0 truncate">{nights.length > 0 && (i === 0 || sleeps) && <b data-day-start className="text-zinc-200">Giorno {nights.indexOf(i) + 2} · </b>}{fmtNum(leg.distanceKm, 1)} km · {fmtDuration(leg.durationMinutes)} · <span className="text-orange-400">↑ {noEle ? '–' : leg.elevationGain}</span> <span className="text-sky-400">↓ {noEle ? '–' : leg.elevationLoss}</span> m</span>}
                {!drag && (i + 1 < n || loop) && n > 1 && (
                  <button type="button" onClick={() => onToggleStraight(next)} title="Tratto sui sentieri o in linea retta"
                    className={`touch ml-auto min-h-9 shrink-0 px-2 text-xs font-semibold ${stops[next].via?.length ? 'text-zinc-300' : stops[next].straight ? 'text-amber-300' : 'text-zinc-300'}`}>
                    {stops[next].straight ? (stops[next].via?.length ? 'Traccia' : 'Linea retta') : 'Sentiero'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={onSearch} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-zinc-600 px-3 text-left text-sm text-zinc-300">
        <Search size={16} className="shrink-0 text-zinc-400" /> Cerca una tappa da aggiungere
      </button>
    </>
  );
}

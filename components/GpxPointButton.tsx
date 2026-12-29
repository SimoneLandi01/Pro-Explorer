// Mette o toglie il punto della scheda dal GPX della traccia scelta (richiesta 34). Lo stesso pulsante nella scheda in basso
// e in quella completa: c'è solo con una traccia visibile nei dintorni.
import React from 'react';
import { Footprints } from 'lucide-react';

export interface GpxPoint { trackName: string; on: boolean; toggle: () => void }

export default function GpxPointButton({ gpxPoint, className = '' }: { gpxPoint: GpxPoint | null; className?: string }) {
  if (!gpxPoint) return null;
  const { trackName, on, toggle } = gpxPoint;
  return (
    <button type="button" data-gpx-point data-tour="card-gpx" aria-pressed={on} onClick={toggle} title={on ? 'Togli dal GPX' : 'Aggiungi al GPX'}
      className={`flex touch min-h-9 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800 text-zinc-200 active:bg-zinc-700'} ${className}`}>
      <Footprints size={17} className="shrink-0" />
      <span className="shrink-0">{on ? 'Togli dal GPX' : 'Aggiungi al GPX'}</span>
      <span className="truncate font-normal text-zinc-400">{trackName}</span>
    </button>
  );
}

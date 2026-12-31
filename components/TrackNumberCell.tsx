// Un numero della traccia: nella sua scheda (TrackPanel) e mentre lo si sistema (ArrangeScreens).
import React from 'react';
import { TRACK_LABELS, type TrackNumber } from '../services/layoutChoices.ts';

const COLOR: Partial<Record<TrackNumber, string>> = { up: 'text-orange-400', slope: 'text-orange-400', down: 'text-sky-400' };

/** size: nella scheda ridotta; tra i primi, più grandi, di quella aperta; tra gli altri */
export default function TrackNumberCell({ id, value, unit, size, extra, below }: { key?: React.Key; id: TrackNumber; value: string; unit?: string; size: 'small' | 'big' | 'plain'; extra?: React.ReactNode; below?: React.ReactNode }) {
  const small = size === 'small';
  return (
    <div data-number={id} className={`flex min-w-0 flex-col items-center justify-center transition-all ${small ? 'p-0.5 border-r border-zinc-800/50 last:border-0' : `px-1 py-1.5 rounded-xl border ${size === 'big' ? 'bg-zinc-800/50 border-zinc-700/50' : 'bg-zinc-800/30 border-zinc-700/30'}`}`}>
      <span className={`flex items-center gap-1 whitespace-nowrap font-bold text-zinc-500 ${small ? 'text-2xs' : 'text-xs'}`}><span>{TRACK_LABELS[id]}</span>{extra}</span>
      <span className={`whitespace-nowrap font-bold ${COLOR[id] ?? 'text-white'} ${small ? 'text-xs' : size === 'big' ? 'text-base leading-tight' : 'text-sm'}`}>
        {value}{unit && value !== '–' && <span className="text-2xs font-normal text-zinc-500 ml-0.5">{unit}</span>}
      </span>
      {below}
    </div>
  );
}

// Scelta dello sport: la stessa nel menu dell'omino e in Impostazioni › Preset sport.
import { Mountain, MountainSnow } from 'lucide-react';
import { SPORTS, type SportId } from '../services/sportPresets.ts';

const ICONS: Record<SportId, typeof Mountain> = { explorer: Mountain, skitour: MountainSnow };

export default function SportChoice({ current, onPick }: { current: SportId; onPick: (id: SportId) => void }) {
  return (
    <div role="radiogroup" aria-label="Sport" className="space-y-2">
      {SPORTS.map(({ id, name, note }) => {
        const on = id === current, Icon = ICONS[id];
        return (
          <button key={id} type="button" role="radio" aria-checked={on} data-sport={id} onClick={() => onPick(id)} className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800/60 text-zinc-300'}`}>
            <Icon size={20} className={`shrink-0 ${on ? 'text-orange-400' : 'text-zinc-400'}`} />
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">{name}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{note}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

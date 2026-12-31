// Scelta dello sport: la stessa nel menu Sport sulla mappa e in Impostazioni › Preset sport.
import { Backpack, CableCar, Mountain, Star } from 'lucide-react';
import { visibleSports, type SportId, type SportStore } from '../services/sportPresets.ts';
import { SkiTourer, Snowshoes, TrailRunner } from './sportIcons.tsx';

export const SPORT_ICONS: Record<SportId, typeof Mountain> = {
  explorer: Mountain, trekking: Backpack, trail: TrailRunner, skitour: SkiTourer, snowshoe: Snowshoes, ski: CableCar, custom: Star,
};

/** addSports apre il profilo: si vede finché non c'è nessuno sport praticato. */
export default function SportChoice({ sport, onPick, addSports }: { sport: SportStore; onPick: (id: SportId) => void; addSports: () => void }) {
  return (
    <>
      <div role="radiogroup" aria-label="Sport" className="space-y-2">
        {visibleSports(sport).map(({ id, name, note }) => {
          const on = id === sport.current, Icon = SPORT_ICONS[id];
          return (
            <button key={id} type="button" role="radio" aria-checked={on} data-sport={id} onClick={() => onPick(id)} className={`flex touch min-h-9 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800/60 text-zinc-300'}`}>
              <Icon size={20} className={`shrink-0 ${on ? 'text-orange-400' : 'text-zinc-400'}`} />
              <span className="min-w-0">
                <span className="block break-words text-sm font-bold leading-tight">{name}</span>
                <span className="mt-0.5 block text-2xs leading-snug text-zinc-400">{note}</span>
              </span>
            </button>
          );
        })}
      </div>
      {!sport.practiced.length && <button type="button" onClick={addSports} className="mt-2 touch min-h-9 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer">Scegli gli sport che pratichi</button>}
    </>
  );
}

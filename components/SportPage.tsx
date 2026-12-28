// Impostazioni › Preset sport: quale sport è acceso e cosa cambia con Scialpinismo.
import { MountainSnow, RotateCcw } from 'lucide-react';
import { MAP_NAMES, type MapId } from '../services/mapContent.ts';
import { mapOf, withMap, type SportId, type SportState } from '../services/sportPresets.ts';
import { POIType } from '../types.ts';
import PaceSliders from './PaceSliders.tsx';
import { Choice, GRID, SECTION_TITLE, Tile } from './PanelUi.tsx';
import SportChoice from './SportChoice.tsx';

const CARD = 'bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 shadow-xl';
const TYPES: [POIType, string][] = [
  [POIType.REFUGE, 'Rifugi'], [POIType.BIVOUAC, 'Bivacchi'], [POIType.FOUNTAIN, 'Fontane'], [POIType.PICNIC, 'Aree picnic'], [POIType.VIEWPOINT, 'Punti panoramici'],
];

export default function SportPage({ current, choose, state: s, edit, reset }: { current: SportId; choose: (id: SportId) => void; state: SportState; edit: (change: (s: SportState) => SportState) => void; reset: () => void }) {
  const map = mapOf(s);
  const toggleType = (t: POIType) => edit(x => {
    const on = x.filters.selectedTypes.includes(t);
    return { ...x, filters: { ...x.filters, selectedTypes: on ? x.filters.selectedTypes.filter(y => y !== t) : [...x.filters.selectedTypes, t] } };
  });
  return (
    <>
      <section className={CARD}>
        <h3 className="text-sm font-bold text-white">Sport acceso</h3>
        <SportChoice current={current} onPick={choose} />
        <p className="text-xs leading-snug text-zinc-400">Ogni sport ricorda le sue scelte: quello che cambi su mappa, livelli, filtri e passo resta allo sport acceso in quel momento. Si cambia sport anche dall'omino sulla mappa.</p>
      </section>

      <section className={CARD}>
        <h3 className="flex items-center gap-2 text-sm font-bold text-white"><MountainSnow size={16} className="text-orange-400" /> Cosa cambia con Scialpinismo</h3>
        <h4 className={SECTION_TITLE}>Mappa</h4>
        <div role="radiogroup" aria-label="Mappa di Scialpinismo" className="grid grid-cols-2 gap-2">
          {(Object.keys(MAP_NAMES) as MapId[]).map(id => <Choice key={id} label={MAP_NAMES[id]} on={id === map} onPick={() => edit(x => withMap(x, id))} />)}
        </div>
        <h4 className={`${SECTION_TITLE} pt-1`}>Sopra la mappa</h4>
        <div className={GRID}>
          {/* Pendenze ed esposizione si coprono: una sola, come nel menu Mappe */}
          <Tile label="Pendenze oltre 30°" on={s.slopes} onToggle={() => edit(x => ({ ...x, slopes: !x.slopes, aspect: false }))} />
          <Tile label="Esposizione dei versanti" on={s.aspect} onToggle={() => edit(x => ({ ...x, aspect: !x.aspect, slopes: false }))} />
          <Tile wide label="Pericolo valanghe (bollettino)" on={s.avalanche} onToggle={() => edit(x => ({ ...x, avalanche: !x.avalanche }))} />
        </div>
        <h4 className={`${SECTION_TITLE} pt-1`}>Punti in evidenza</h4>
        <div className={GRID}>
          {TYPES.map(([t, label]) => <Tile key={t} label={label} on={s.filters.selectedTypes.includes(t)} onToggle={() => toggleType(t)} />)}
        </div>
        <h4 className={`${SECTION_TITLE} pt-1`}>Passo, per i tempi stimati</h4>
        <PaceSliders pace={s.pace} onChange={v => edit(x => ({ ...x, pace: { ...x.pace, ...v, pacePreset: 'custom' } }))} />
        <button type="button" onClick={reset} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-bold text-zinc-200 active:bg-zinc-700 cursor-pointer">
          <RotateCcw size={14} /> Rimetti i valori di partenza
        </button>
      </section>
    </>
  );
}

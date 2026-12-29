// Impostazioni › Preset sport: quale sport è acceso e cosa cambia con lui. Si configura quello acceso.
import type { ReactNode } from 'react';
import { ChevronRight, RotateCcw } from 'lucide-react';
import { MAP_CONTENT_ITEMS, MAP_NAMES, WINTER_CONTENT_ITEMS, type MapId, type MapsPrefs } from '../services/mapContent.ts';
import type { HomePlace } from '../services/homePlace.ts';
import type { SavedStartupFiltersState } from '../services/settingsService.ts';
import { CUSTOM_NAME, CUSTOM_NAME_MAX, mapOf, sportName, withMap, type SportId, type SportState, type SportStore } from '../services/sportPresets.ts';
import { FilterGroups, PlaceTypes } from './FilterGroups.tsx';
import MenuGroup from './MenuGroup.tsx';
import PaceSliders from './PaceSliders.tsx';
import { Choice, GRID, InfoButton, SECTION_TITLE, Tile } from './PanelUi.tsx';
import SportChoice, { SPORT_ICONS } from './SportChoice.tsx';

const CARD = 'bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 shadow-xl';

export interface SportPageProps {
  sport: SportStore;
  choose: (id: SportId) => void;
  /** Le scelte dello sport acceso */
  state: SportState;
  edit: (change: (s: SportState) => SportState) => void;
  reset: () => void;
  rename: (name: string) => void;
  openProfile: () => void;
  home: HomePlace | null;
}

export default function SportPage({ sport, choose, state: s, edit, reset, rename, openProfile, home }: SportPageProps) {
  const id = sport.current, name = sportName(sport, id), map = mapOf(s), Icon = SPORT_ICONS[id];
  const setMaps = (v: Partial<MapsPrefs>) => edit(x => ({ ...x, maps: { ...x.maps, ...v } }));
  const setFilters = (v: Partial<SavedStartupFiltersState>) => edit(x => ({ ...x, filters: { ...x.filters, ...v } }));
  /** Le stesse voci del menu Mappe, per la mappa scelta */
  const content: Record<MapId, () => ReactNode> = {
    montagna: () => MAP_CONTENT_ITEMS.map(({ id: k, label }) => (k === 'contours'
      ? <Tile key={k} label={label} on={s.contours} onToggle={() => edit(x => ({ ...x, contours: !x.contours }))} />
      : <Tile key={k} label={label} on={s.maps.outdoor[k]} onToggle={() => setMaps({ outdoor: { ...s.maps.outdoor, [k]: !s.maps.outdoor[k] } })} />)),
    satellite: () => MAP_CONTENT_ITEMS.map(({ id: k, label }) => <Tile key={k} label={label} on={s.satellite[k]} onToggle={() => edit(x => ({ ...x, satellite: { ...x.satellite, [k]: !x.satellite[k] } }))} />),
    neve: () => <>
      <Tile wide label="Neve stimata" on={s.maps.neveSnow} onToggle={() => setMaps({ neveSnow: !s.maps.neveSnow })} />
      {WINTER_CONTENT_ITEMS.map(({ id: k, label }) => <Tile key={k} label={label} on={s.winter[k]} onToggle={() => edit(x => ({ ...x, winter: { ...x.winter, [k]: !x.winter[k] } }))} />)}
    </>,
    nevesat: () => <>
      {/* Neve stimata e foto vera si coprono: una sola, come nel menu Mappe */}
      <Tile label="Neve stimata" on={s.maps.satSnow} onToggle={() => setMaps({ satSnow: !s.maps.satSnow, satPhoto: s.maps.satSnow ? s.maps.satPhoto : false })} />
      <Tile label="Foto vera dal satellite" on={s.maps.satPhoto} onToggle={() => setMaps({ satPhoto: !s.maps.satPhoto, satSnow: s.maps.satPhoto })} />
      {WINTER_CONTENT_ITEMS.map(({ id: k, label }) => <Tile key={k} label={label} on={s.maps.sat[k]} onToggle={() => setMaps({ sat: { ...s.maps.sat, [k]: !s.maps.sat[k] } })} />)}
    </>,
  };
  return (
    <>
      <section className={CARD}>
        <h3 className="text-sm font-bold text-white">Sport acceso</h3>
        <SportChoice sport={sport} onPick={choose} addSports={openProfile} />
        <p className="text-xs leading-snug text-zinc-400">Ogni sport ricorda le sue scelte: quello che cambi su mappa, livelli, filtri e passo resta allo sport acceso in quel momento. Si cambia sport anche dall'omino sulla mappa.</p>
        {sport.practiced.length > 0 && (
          <button type="button" onClick={openProfile} className="flex min-h-11 w-full items-center justify-between border-t border-zinc-800 pt-3 text-left text-sm font-bold text-zinc-200 cursor-pointer">
            Sport che pratichi <ChevronRight size={18} className="shrink-0 text-zinc-500" />
          </button>
        )}
      </section>

      {id === 'explorer' ? (
        <p className="px-1 text-xs leading-snug text-zinc-400">Con Explorer valgono le scelte che fai sulla mappa, nei filtri e nel profilo. Accendi un altro sport per configurarlo qui.</p>
      ) : (
        <section data-sport-config={id} className={CARD}>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Icon size={16} className="shrink-0 text-orange-400" /> <span className="min-w-0 break-words">Cosa cambia con {name}</span></h3>
          {id === 'custom' && (
            <label className="block">
              <span className={`${SECTION_TITLE} mb-1 block`}>Nome del preset</span>
              <input type="text" value={sport.customName} maxLength={CUSTOM_NAME_MAX} placeholder={CUSTOM_NAME} onChange={e => rename(e.target.value)} className="h-11 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none" />
            </label>
          )}
          <h4 className={SECTION_TITLE}>Mappa</h4>
          <div role="radiogroup" aria-label={`Mappa di ${name}`} className="grid grid-cols-2 gap-2">
            {(Object.keys(MAP_NAMES) as MapId[]).map(m => <Choice key={m} label={MAP_NAMES[m]} on={m === map} onPick={() => edit(x => withMap(x, m))} />)}
          </div>
          <MenuGroup id="sport.content" title={`Cosa mostrare su ${MAP_NAMES[map]}`}>
            <div className={GRID}>{content[map]()}</div>
          </MenuGroup>
          <h4 className={`${SECTION_TITLE} pt-1`}>Per tutte le mappe</h4>
          <div className={GRID}>
            {/* Pendenze ed esposizione si coprono: una sola, come nel menu Mappe */}
            <Tile label="Pendenze oltre 30°" on={s.slopes} onToggle={() => edit(x => ({ ...x, slopes: !x.slopes, aspect: false }))} />
            <Tile label="Esposizione dei versanti" on={s.aspect} onToggle={() => edit(x => ({ ...x, aspect: !x.aspect, slopes: false }))} />
            <Tile label="Webcam" on={s.maps.webcams} onToggle={() => setMaps({ webcams: !s.maps.webcams })} />
            <Tile label="Copertura del telefono" on={s.maps.coverage} onToggle={() => setMaps({ coverage: !s.maps.coverage })} />
            <Tile wide label="Pericolo valanghe (bollettino)" on={s.avalanche} onToggle={() => edit(x => ({ ...x, avalanche: !x.avalanche }))} />
          </div>
          <h4 className={`${SECTION_TITLE} pt-1`}>Punti in evidenza</h4>
          <PlaceTypes f={s.filters} set={setFilters} />
          <MenuGroup id="sport.filters" title="Altri filtri">
            <FilterGroups id="sport.filters" f={s.filters} set={setFilters} home={home} openProfile={openProfile} />
          </MenuGroup>
          <h4 className={`${SECTION_TITLE} flex items-center pt-1`}>Passo, per i tempi stimati<InfoButton id="pace" className="-my-3" /></h4>
          <PaceSliders pace={s.pace} onChange={v => edit(x => ({ ...x, pace: { ...x.pace, ...v, pacePreset: 'custom' } }))} />
          <button type="button" onClick={reset} className="flex touch min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-bold text-zinc-200 active:bg-zinc-700 cursor-pointer">
            <RotateCcw size={14} /> {id === 'custom' ? 'Riparti dalle scelte di Explorer' : 'Rimetti i valori di partenza'}
          </button>
        </section>
      )}
    </>
  );
}

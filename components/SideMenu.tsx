// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Download } from 'lucide-react';
import { CloseButton, GRID, PANEL_TITLE, SECTION_TITLE, Tile } from './PanelUi.tsx';
import { FilterGroups, PlaceTypes } from './FilterGroups.tsx';
import { POI, POIType } from '../types.ts';
import type { HomePlace } from '../services/homePlace.ts';
import type { SavedStartupFiltersState } from '../services/settingsService.ts';
import { NO_FILTERS } from '../services/sportPresets.ts';
import { otherFilterCount } from '../utils/poiFilter.ts';

const TEXT_BUTTON = 'min-h-11 cursor-pointer rounded-xl px-2.5 text-xs font-bold text-zinc-300 active:bg-zinc-800';

export interface SideMenuProps {
  exportPoisToGpx: (mode: "saved" | "filtered" | "single", singlePoi?: POI) => void;
  /** Punti che si vedranno chiudendo, gli stessi dell'esportazione: nella Lista senza tipi scelti ci sono tutti */
  count: number;
  inList: boolean;
  /** «Filtra vicino al percorso» acceso: entro quanti km; null = spento */
  nearTrackKm: number | null;
  clearNearTrack: () => void;
  filterFee: any;
  filterFireplace: any;
  filterOpen: any;
  filterRoof: any;
  filterWater: any;
  filterDrinkable: any;
  isSidebarOpen: any;
  maxAltitude: any;
  minAltitude: any;
  minCapacity: any;
  selectedExposures: any;
  selectedTypes: any;
  setFilterFee: any;
  setFilterFireplace: any;
  setFilterOpen: any;
  setFilterRoof: any;
  setFilterWater: any;
  setFilterDrinkable: any;
  setIsSidebarOpen: any;
  setMaxAltitude: any;
  setMinAltitude: any;
  setMinCapacity: any;
  setSelectedExposures: any;
  setSelectedTypes: any;
  setShowFavoritesOnly: any;
  showFavoritesOnly: any;
  home: HomePlace | null;
  homeMaxKm: number;
  setHomeMaxKm: (km: number) => void;
  openProfile: () => void;
  showToast: (msg: string) => void;
  sidebarContentRef: any;
}

export default function SideMenu(props: SideMenuProps) {
  const { exportPoisToGpx, count, inList, nearTrackKm, filterFee, filterFireplace, filterOpen, filterRoof, filterWater, filterDrinkable, isSidebarOpen, maxAltitude, minAltitude, minCapacity, selectedExposures, selectedTypes, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setFilterDrinkable, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef } = props;
  const f: SavedStartupFiltersState = { selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterDrinkable, filterRoof, minCapacity, filterFireplace, filterFee, filterOpen, showFavoritesOnly, homeMaxKm: props.homeMaxKm };
  const setters: { [K in keyof SavedStartupFiltersState]-?: (v: any) => void } = {
    selectedTypes: setSelectedTypes, minAltitude: setMinAltitude, maxAltitude: setMaxAltitude, selectedExposures: setSelectedExposures, filterWater: setFilterWater, filterDrinkable: setFilterDrinkable, filterRoof: setFilterRoof,
    minCapacity: setMinCapacity, filterFireplace: setFilterFireplace, filterFee: setFilterFee, filterOpen: setFilterOpen, showFavoritesOnly: setShowFavoritesOnly, homeMaxKm: props.setHomeMaxKm,
  };
  const setFilters = (v: Partial<SavedStartupFiltersState>) => { for (const k of Object.keys(v) as (keyof SavedStartupFiltersState)[]) setters[k](v[k]); };
  const others = otherFilterCount(f, !!props.home, nearTrackKm !== null);
  const points = count === 1 ? '1 punto' : `${count.toLocaleString('it-IT')} punti`;
  const close = () => setIsSidebarOpen(false);
  const reset = () => { setFilters(NO_FILTERS); props.clearNearTrack(); showToast('Filtri azzerati'); };
  return (
    <>
      <aside className={`fixed inset-0 z-[6000] transition-all duration-300 ${isSidebarOpen ? 'pointer-events-auto bg-black/60 backdrop-blur-[2px]' : 'pointer-events-none bg-transparent'}`}>
        <div ref={sidebarContentRef} className={`h-full w-full max-w-sm mr-auto bg-zinc-900 border-r border-zinc-800 pointer-events-auto flex flex-col shadow-2xl transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="p-4 border-b border-zinc-800 flex items-center bg-zinc-900/50 backdrop-blur shrink-0">
            <h2 className={`${PANEL_TITLE} flex-1`}>Filtri</h2>
            {selectedTypes.length + others > 0 && <button type="button" onClick={reset} aria-label="Azzera tutti i filtri" className={`${TEXT_BUTTON} -my-2`}>Azzera</button>}
            <CloseButton label="Chiudi filtri" onClick={close} className="-my-2 -mr-2" />
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="-mt-1.5 mb-1 flex items-center">
              <h3 className={`${SECTION_TITLE} flex-1`}>Tipi di punto</h3>
              <button type="button" onClick={() => setSelectedTypes(Object.values(POIType))} className={TEXT_BUTTON}>Tutti</button>
              <button type="button" onClick={() => setSelectedTypes([])} className={`${TEXT_BUTTON} -mr-2.5`}>Nessuno</button>
            </div>
            <PlaceTypes f={f} set={setFilters} />
            {selectedTypes.length === 0 && !(inList && count === 0) && (
              <p data-filter-note className="mt-2 text-xs text-zinc-400">
                {inList ? 'Nessun tipo scelto: la Lista li mostra tutti.'
                  : f.showFavoritesOnly ? 'Nessun tipo scelto: sulla mappa ci sono tutti i tuoi preferiti.'
                  : others > 0 ? 'Scegli almeno un tipo: gli altri filtri valgono solo per i tipi scelti.'
                  : 'Nessun tipo scelto: sulla mappa restano solo i simboli piccoli.'}
              </p>
            )}
            <div className="mt-2">
              <FilterGroups id="filters" f={f} set={setFilters} home={props.home} openProfile={props.openProfile} />
              {/* Si accende da Percorsi: qui solo per vederla e spegnerla, perché toglie punti anche lei */}
              {nearTrackKm !== null && (
                <div className={`${GRID} mt-2`}><Tile wide label="Filtra vicino al percorso" note={`Entro ${String(nearTrackKm).replace('.', ',')} km`} on onToggle={props.clearNearTrack} /></div>
              )}
            </div>
          </div>

          <div className="p-3 border-t border-zinc-800 bg-zinc-900/95 backdrop-blur shrink-0">
            {count === 0 && (inList || selectedTypes.length > 0) && <p data-filter-note className="mb-2 text-center text-xs text-zinc-300">Nessun punto passa questi filtri.</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => exportPoisToGpx('filtered')} disabled={count === 0} aria-label={`Scarica GPX, ${points}`} className={`touch flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 px-3 text-xs font-bold text-zinc-300 active:bg-zinc-800 disabled:cursor-default disabled:opacity-40`}><Download size={15} />Scarica GPX</button>
              <button type="button" data-show-points={count} onClick={close} className={`touch min-h-9 flex-1 cursor-pointer rounded-xl border border-orange-500 bg-orange-600 px-3 text-xs font-bold text-white active:bg-orange-700`}>
                {count > 0 ? `Mostra ${points}` : inList ? 'Torna alla Lista' : 'Torna alla mappa'}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

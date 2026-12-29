// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { RefreshCw, MapPin } from 'lucide-react';
import { CloseButton, PANEL_TITLE, SECTION_TITLE } from './PanelUi.tsx';
import { FilterGroups, PlaceTypes } from './FilterGroups.tsx';
import { POI, POIType } from '../types.ts';
import type { HomePlace } from '../services/homePlace.ts';
import type { SavedStartupFiltersState } from '../services/settingsService.ts';

export interface SideMenuProps {
  exportPoisToGpx: (mode: "saved" | "filtered" | "single", singlePoi?: POI) => void;
  filteredPois: any;
  /** Punti che si vedranno chiudendo: nella Lista senza tipi scelti ci sono tutti */
  shownCount: number;
  filterFee: any;
  filterFireplace: any;
  filterOpen: any;
  filterRoof: any;
  filterWater: any;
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
  const { exportPoisToGpx, filteredPois, shownCount, filterFee, filterFireplace, filterOpen, filterRoof, filterWater, isSidebarOpen, maxAltitude, minAltitude, minCapacity, selectedExposures, selectedTypes, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef } = props;
  const f: SavedStartupFiltersState = { selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterRoof, minCapacity, filterFireplace, filterFee, filterOpen, showFavoritesOnly, homeMaxKm: props.homeMaxKm };
  const setters: { [K in keyof SavedStartupFiltersState]-?: (v: any) => void } = {
    selectedTypes: setSelectedTypes, minAltitude: setMinAltitude, maxAltitude: setMaxAltitude, selectedExposures: setSelectedExposures, filterWater: setFilterWater, filterRoof: setFilterRoof,
    minCapacity: setMinCapacity, filterFireplace: setFilterFireplace, filterFee: setFilterFee, filterOpen: setFilterOpen, showFavoritesOnly: setShowFavoritesOnly, homeMaxKm: props.setHomeMaxKm,
  };
  const setFilters = (v: Partial<SavedStartupFiltersState>) => { for (const k of Object.keys(v) as (keyof SavedStartupFiltersState)[]) setters[k](v[k]); };
  return (
    <>
      <aside className={`fixed inset-0 z-[6000] transition-all duration-300 ${isSidebarOpen ? 'pointer-events-auto bg-black/60 backdrop-blur-[2px]' : 'pointer-events-none bg-transparent'}`}>
        <div ref={sidebarContentRef} className={`h-full w-full max-w-sm mr-auto bg-zinc-900 border-r border-zinc-800 pointer-events-auto flex flex-col shadow-2xl transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/50 backdrop-blur shrink-0">
            <h2 className={PANEL_TITLE}>Filtri</h2>
            <CloseButton label="Chiudi filtri" onClick={() => setIsSidebarOpen(false)} className="-my-2 -mr-2" />
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Rimossa sezione 'Installa MountPro' da Filtri come richiesto dall'utente */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className={SECTION_TITLE}>Tipologia</h3>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setSelectedTypes([POIType.BIVOUAC, POIType.REFUGE, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT])}
                    className="px-2 py-2 -my-2 text-[11px] text-orange-400 hover:text-orange-300 transition-colors font-medium cursor-pointer"
                  >
                    Tutti
                  </button>
                  <span className="text-zinc-600 text-[10px]">/</span>
                  <button 
                    onClick={() => setSelectedTypes([])}
                    className="px-2 py-2 -my-2 text-[11px] text-zinc-400 hover:text-zinc-300 transition-colors font-medium cursor-pointer"
                  >
                    Nessuno
                  </button>
                </div>
              </div>
              <PlaceTypes f={f} set={setFilters} />
              {selectedTypes.length === 0 && (
                <p className="text-[11px] text-zinc-500 mt-2 italic text-center">Seleziona una o più categorie per visualizzarle sulla mappa.</p>
              )}
            </section>

            <FilterGroups id="filters" f={f} set={setFilters} home={props.home} openProfile={props.openProfile} />

            {/* Esportazione GPX dei Waypoint & Note */}
            <section className="pt-2 border-t border-zinc-800 space-y-2">
              <h3 className={SECTION_TITLE}>Esportazione GPX (Garmin, Suunto)</h3>
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => exportPoisToGpx('filtered')}
                  disabled={filteredPois.length === 0}
                  className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <MapPin size={13} className="text-orange-400" /> Esporta i punti filtrati ({filteredPois.length})
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">.GPX</span>
                </button>
              </div>
            </section>

            <section className="pt-2 border-t border-zinc-800 space-y-2">
              <button
                onClick={() => {
                  setSelectedTypes([]);
                  setMinAltitude(0);
                  setMaxAltitude(4810);
                  setSelectedExposures([]);
                  setFilterWater(false);
                  setFilterRoof(false);
                  setMinCapacity(0);
                  setFilterFireplace(false);
                  setFilterFee(false);
                  setFilterOpen(false);
                  setShowFavoritesOnly(false);
                  props.setHomeMaxKm(0);
                  showToast("Filtri reimpostati");
                }}
                className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors border border-zinc-700 cursor-pointer"
              >
                <RefreshCw size={14}/> Azzera tutti i filtri
              </button>

            </section>
          </div>

          {/* Sticky Sidebar Footer CTA */}
          <div className="p-4 border-t border-zinc-800 bg-zinc-900/95 backdrop-blur shrink-0">
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <span>Applica e mostra ({shownCount} punti)</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

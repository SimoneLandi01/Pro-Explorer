// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Droplets, Home, Compass, Flame, RefreshCw, Tent, Heart, Unlock, Coins, MapPin, Leaf } from 'lucide-react';
import { Choice, CloseButton, GRID, PANEL_TITLE, SECTION_TITLE, Tile } from './PanelUi.tsx';
import { POI_COLORS_ON_DARK } from '../services/mapIcons.ts';
import { POI, POIType, Exposure } from '../types.ts';
import MenuGroup from './MenuGroup.tsx';
import { HOME_DISTANCES, type HomePlace } from '../services/homePlace.ts';
import SafeRange from './SafeRange.tsx';

export interface SideMenuProps {
  exportPoisToGpx: (mode: "saved" | "filtered" | "single", singlePoi?: POI) => void;
  filteredPois: any;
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
  toggleExposure: (exp: Exposure) => void;
  toggleType: (t: POIType) => void;
}

export default function SideMenu(props: SideMenuProps) {
  const { exportPoisToGpx, filteredPois, filterFee, filterFireplace, filterOpen, filterRoof, filterWater, isSidebarOpen, maxAltitude, minAltitude, minCapacity, selectedExposures, selectedTypes, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef, toggleExposure, toggleType } = props;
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
              <div className={GRID}>
                {[
                  { type: POIType.BIVOUAC, icon: Tent },
                  { type: POIType.REFUGE, icon: Home },
                  { type: POIType.FOUNTAIN, icon: Droplets },
                  { type: POIType.PICNIC, icon: Leaf },
                  { type: POIType.VIEWPOINT, icon: Compass }
                ].map(({ type: t, icon: IconComponent }) => {
                  return <Tile key={t} label={t} icon={<IconComponent size={16} className="shrink-0" color={POI_COLORS_ON_DARK[t]} />} on={selectedTypes.includes(t)} onToggle={() => toggleType(t)} />;
                })}
              </div>
              {selectedTypes.length === 0 && (
                <p className="text-[11px] text-zinc-500 mt-2 italic text-center">Seleziona una o più categorie per visualizzarle sulla mappa.</p>
              )}
            </section>

            <div className={GRID}>
              <Tile wide label="Solo i miei preferiti" icon={<Heart size={16} className="shrink-0" />} on={showFavoritesOnly} onToggle={() => setShowFavoritesOnly(!showFavoritesOnly)} />
            </div>

            {/* Gruppi che si aprono con un tocco (A4.3, approvato il 21/12/2026) */}
            <MenuGroup id="filters.home" title="Distanza da casa" badge={props.home && props.homeMaxKm > 0 && <span className="text-[10px] font-mono font-bold text-orange-500">{props.homeMaxKm} km</span>}>
              {props.home ? (
                <>
                  <div role="radiogroup" aria-label="Distanza da casa" className="grid grid-cols-5 gap-1.5">
                    {[0, ...HOME_DISTANCES].map(km => (
                      <Choice key={km} label={km ? `${km} km` : 'Tutti'} on={props.homeMaxKm === km} onPick={() => props.setHomeMaxKm(km)} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">In linea d'aria da casa ({props.home.name})</p>
                </>
              ) : (
                <button type="button" onClick={props.openProfile} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Scegli prima dove abiti</button>
              )}
            </MenuGroup>
            <MenuGroup id="filters.alt" title="Quota" badge={(minAltitude > 0 || maxAltitude < 4810) && <span className="text-[10px] font-mono font-bold text-orange-500">{minAltitude}–{maxAltitude} m</span>}>
              <div className="text-right text-xs font-mono font-bold text-orange-500">{minAltitude} m - {maxAltitude} m</div>
              <div className="relative h-8 px-1">
                <div className="absolute top-1/2 left-0 w-full h-1 bg-zinc-800 rounded-full -translate-y-1/2"></div>
                <div className="absolute top-1/2 h-1 bg-orange-600 rounded-full -translate-y-1/2 z-10 pointer-events-none" style={{ left: `${(minAltitude / 4810) * 100}%`, right: `${100 - (maxAltitude / 4810) * 100}%` }}></div>
                <SafeRange min="0" max="4810" value={minAltitude} onValueChange={(v) => setMinAltitude(Math.min(v, maxAltitude - 100))} className="range-input" />
                <SafeRange min="0" max="4810" value={maxAltitude} onValueChange={(v) => setMaxAltitude(Math.max(v, minAltitude + 100))} className="range-input" />
              </div>
            </MenuGroup>

            <MenuGroup id="filters.equip" title="Dotazioni e posti letto" badge={[filterWater, filterRoof, filterFireplace, filterOpen, filterFee, minCapacity > 0].some(Boolean) && <span className="text-[10px] font-mono font-bold text-orange-500">attivi</span>}>
              <div className={GRID}>
                <Tile wide label="Acqua potabile nelle vicinanze" icon={<Droplets size={16} className="shrink-0" />} on={filterWater} onToggle={() => setFilterWater(!filterWater)} />
                <Tile label="Con tetto, chiusa" icon={<Home size={16} className="shrink-0" />} on={filterRoof} onToggle={() => setFilterRoof(!filterRoof)} />
                <Tile label="Stufa o camino" icon={<Flame size={16} className="shrink-0" />} on={filterFireplace} onToggle={() => setFilterFireplace(!filterFireplace)} />
                <Tile label="Accesso senza chiavi" icon={<Unlock size={16} className="shrink-0" />} on={filterOpen} onToggle={() => setFilterOpen(!filterOpen)} />
                <Tile label="Gratuito" icon={<Coins size={16} className="shrink-0" />} on={filterFee} onToggle={() => setFilterFee(!filterFee)} />
              </div>
              <div className={`${SECTION_TITLE} pt-1`}>Posti letto minimi</div>
              <div role="radiogroup" aria-label="Posti letto minimi" className="grid grid-cols-5 gap-1.5">
                {[0, 2, 4, 6, 10].map((cap) => (
                  <Choice key={cap} label={cap === 0 ? 'Tutti' : `${cap}+`} on={minCapacity === cap} onPick={() => setMinCapacity(cap)} />
                ))}
              </div>
            </MenuGroup>

            <MenuGroup id="filters.expo" title="Esposizione del versante" badge={selectedExposures.length > 0 && <span className="text-[10px] font-mono font-bold text-orange-500">{selectedExposures.join(' ')}</span>}>
              <div className="grid grid-cols-4 gap-1.5">
                {[Exposure.NORTH, Exposure.SOUTH, Exposure.EAST, Exposure.WEST].map((exp) => (
                  <Choice key={exp} role="switch" label={exp} on={selectedExposures.includes(exp)} onPick={() => toggleExposure(exp)} />
                ))}
              </div>
            </MenuGroup>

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
              <span>Applica e mostra ({filteredPois.length} punti)</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

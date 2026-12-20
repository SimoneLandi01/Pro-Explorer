// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { getLoadedBundlePois } from '../services/poiBundle.ts';
import { dbService } from '../services/dbService.ts';
import { Droplets, Home, Filter, Compass, Flame, Download, CheckCircle2, RefreshCw, X, Tent, Database, Heart, Unlock, Coins, ChevronRight, MapPin, Leaf, Settings } from 'lucide-react';
import { POI, POIType, Exposure } from '../types.ts';
import { persistOverpassCellCache } from '../services/overpassCellCache.ts';

export interface SideMenuProps {
  confirmClearDb: any;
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
  overpassCellCacheRef: any;
  selectedExposures: any;
  selectedTypes: any;
  setAllPois: any;
  setConfirmClearDb: any;
  setFilterFee: any;
  setFilterFireplace: any;
  setFilterOpen: any;
  setFilterRoof: any;
  setFilterWater: any;
  setIsSettingsOpen: any;
  setIsSidebarOpen: any;
  setMaxAltitude: any;
  setMinAltitude: any;
  setMinCapacity: any;
  setSelectedExposures: any;
  setSelectedTypes: any;
  setShowFavoritesOnly: any;
  showFavoritesOnly: any;
  showToast: (msg: string) => void;
  sidebarContentRef: any;
  toggleExposure: (exp: Exposure) => void;
  toggleType: (t: POIType) => void;
}

export default function SideMenu(props: SideMenuProps) {
  const { confirmClearDb, exportPoisToGpx, filteredPois, filterFee, filterFireplace, filterOpen, filterRoof, filterWater, isSidebarOpen, maxAltitude, minAltitude, minCapacity, overpassCellCacheRef, selectedExposures, selectedTypes, setAllPois, setConfirmClearDb, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setIsSettingsOpen, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef, toggleExposure, toggleType } = props;
  return (
    <>
      <aside className={`fixed inset-0 z-[6000] transition-all duration-300 ${isSidebarOpen ? 'pointer-events-auto bg-black/60 backdrop-blur-[2px]' : 'pointer-events-none bg-transparent'}`}>
        <div ref={sidebarContentRef} className={`h-full w-full max-w-sm mr-auto bg-zinc-900 border-r border-zinc-800 pointer-events-auto flex flex-col shadow-2xl transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/50 backdrop-blur shrink-0">
            <h2 className="font-bold text-lg flex items-center gap-2"><Filter size={18} className="text-orange-500"/> Filtri & Ricerca</h2>
            <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"><X size={20}/></button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Rimossa sezione 'Installa MountPro' da Filtri come richiesto dall'utente */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Tipologia</h3>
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
              <div className="grid grid-cols-2 gap-2">
                {[
                  { type: POIType.BIVOUAC, icon: Tent },
                  { type: POIType.REFUGE, icon: Home },
                  { type: POIType.FOUNTAIN, icon: Droplets },
                  { type: POIType.PICNIC, icon: Leaf },
                  { type: POIType.VIEWPOINT, icon: Compass }
                ].map(({ type: t, icon: IconComponent }) => {
                  const isSelected = selectedTypes.includes(t);
                  return (
                    <button 
                      key={t} 
                      onClick={() => toggleType(t)} 
                      className={`py-2 px-2.5 text-xs font-semibold rounded-xl border transition-all flex items-center justify-between cursor-pointer ${isSelected ? 'bg-orange-600 border-orange-500 text-white shadow-sm' : 'bg-zinc-800/80 border-zinc-700/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'}`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <IconComponent size={13} className={isSelected ? 'text-white shrink-0' : 'text-zinc-500 shrink-0'}/>
                        <span className="truncate">{t}</span>
                      </div>
                      {isSelected && <CheckCircle2 size={13} className="shrink-0 text-white ml-1" />}
                    </button>
                  );
                })}
              </div>
              {selectedTypes.length === 0 && (
                <p className="text-[11px] text-zinc-500 mt-2 italic text-center">Seleziona una o più categorie per visualizzarle sulla mappa.</p>
              )}
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Altitudine</h3>
                <span className="text-xs font-mono font-bold text-orange-500">{minAltitude}m - {maxAltitude}m</span>
              </div>
              <div className="relative h-8 px-1">
                <div className="absolute top-1/2 left-0 w-full h-1 bg-zinc-800 rounded-full -translate-y-1/2"></div>
                <div className="absolute top-1/2 h-1 bg-orange-600 rounded-full -translate-y-1/2 z-10 pointer-events-none" style={{ left: `${(minAltitude / 4810) * 100}%`, right: `${100 - (maxAltitude / 4810) * 100}%` }}></div>
                <input type="range" min="0" max="4810" value={minAltitude} onChange={(e) => { const val = Math.min(Number(e.target.value), maxAltitude - 100); setMinAltitude(val); }} className="range-input" />
                <input type="range" min="0" max="4810" value={maxAltitude} onChange={(e) => { const val = Math.max(Number(e.target.value), minAltitude + 100); setMaxAltitude(val); }} className="range-input" />
              </div>
            </section>

            <section>
              <h3 className="text-xs font-bold text-zinc-500 uppercase mb-3 tracking-wider">Dotazioni & Caratteristiche</h3>
              <div className="space-y-2">
                <button 
                  onClick={() => setFilterWater(!filterWater)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterWater ? 'bg-blue-900/30 border-blue-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Droplets size={14} className={filterWater ? "text-blue-400" : "text-zinc-500"}/> Acqua potabile nelle vicinanze</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterWater ? 'bg-blue-500 border-blue-400' : 'border-zinc-600'}`}>{filterWater && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterRoof(!filterRoof)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterRoof ? 'bg-orange-900/30 border-orange-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Home size={14} className={filterRoof ? "text-orange-400" : "text-zinc-500"}/> Struttura con tetto / Chiusa</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterRoof ? 'bg-orange-500 border-orange-400' : 'border-zinc-600'}`}>{filterRoof && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterFireplace(!filterFireplace)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterFireplace ? 'bg-yellow-900/30 border-yellow-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Flame size={14} className={filterFireplace ? "text-yellow-400" : "text-zinc-500"}/> Stufa / Camino presente</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterFireplace ? 'bg-yellow-500 border-yellow-400' : 'border-zinc-600'}`}>{filterFireplace && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterOpen(!filterOpen)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterOpen ? 'bg-emerald-900/30 border-emerald-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Unlock size={14} className={filterOpen ? "text-emerald-400" : "text-zinc-500"}/> Accesso libero / Senza chiavi</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterOpen ? 'bg-emerald-500 border-emerald-400' : 'border-zinc-600'}`}>{filterOpen && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterFee(!filterFee)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterFee ? 'bg-emerald-900/30 border-emerald-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Coins size={14} className={filterFee ? "text-emerald-400" : "text-zinc-500"}/> Gratuito (senza tariffa)</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterFee ? 'bg-emerald-500 border-emerald-400' : 'border-zinc-600'}`}>{filterFee && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setShowFavoritesOnly(!showFavoritesOnly)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${showFavoritesOnly ? 'bg-red-900/30 border-red-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Heart size={14} className={showFavoritesOnly ? "text-red-400 fill-red-400" : "text-zinc-500"}/> Solo i miei preferiti</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${showFavoritesOnly ? 'bg-red-500 border-red-400' : 'border-zinc-600'}`}>{showFavoritesOnly && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Posti Letto Minimi</h3>
                <span className="text-xs font-mono font-bold text-orange-500">{minCapacity === 0 ? 'Qualsiasi' : `${minCapacity}+`}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[0, 2, 4, 6, 10].map((cap) => (
                  <button
                    key={cap}
                    onClick={() => setMinCapacity(cap)}
                    className={`py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${minCapacity === cap ? 'bg-orange-600 border-orange-500 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600'}`}
                  >
                    {cap === 0 ? 'Tutti' : `${cap}+`}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-xs font-bold text-zinc-500 uppercase mb-3 tracking-wider">Esposizione Versante</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {[Exposure.NORTH, Exposure.SOUTH, Exposure.EAST, Exposure.WEST].map((exp) => (
                  <button
                    key={exp}
                    onClick={() => toggleExposure(exp)}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer ${selectedExposures.includes(exp) ? 'bg-orange-600 border-orange-500 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600'}`}
                  >
                    {exp}
                  </button>
                ))}
              </div>
            </section>

            {/* Esportazione GPX dei Waypoint & Note */}
            <section className="pt-2 border-t border-zinc-800 space-y-2">
              <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                <Download size={13} className="text-orange-500" /> Esportazione GPX (Garmin / Suunto)
              </h3>
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => exportPoisToGpx('saved')}
                  className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Heart size={13} className="text-red-400" /> Esporta Preferiti, Waypoint & Note
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">.GPX</span>
                </button>
                <button
                  onClick={() => exportPoisToGpx('filtered')}
                  disabled={filteredPois.length === 0}
                  className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <MapPin size={13} className="text-orange-400" /> Esporta Punti Filtrati ({filteredPois.length})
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
                  showToast("Filtri reimpostati");
                }}
                className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors border border-zinc-700 cursor-pointer"
              >
                <RefreshCw size={14}/> Reimposta Tutti i Filtri
              </button>
              
              <button 
                onClick={async () => { 
                  if (!confirmClearDb) {
                    setConfirmClearDb(true);
                    setTimeout(() => setConfirmClearDb(false), 4000);
                    return;
                  }
                  setConfirmClearDb(false);
                  await dbService.clearAll(); 
                  overpassCellCacheRef.current = {};
                  persistOverpassCellCache({});
                  setAllPois([...getLoadedBundlePois()]); 
                  showToast("Database locale svuotato e ripristinato"); 
                }} 
                className={`w-full py-2 border rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  confirmClearDb 
                    ? 'bg-red-600 text-white border-red-500 animate-pulse' 
                    : 'bg-red-900/20 hover:bg-red-900/40 border-red-800/60 text-red-400'
                }`}
              >
                {confirmClearDb ? 'Tocca di nuovo per confermare svuotamento' : 'Svuota Database Locale'}
              </button>

              {/* Accesso rapido alla pagina intera Impostazioni Utente & Configurazione App anche dalla barra Filtri */}
              <button
                type="button"
                onClick={() => {
                  setIsSidebarOpen(false);
                  setIsSettingsOpen(true);
                }}
                className="w-full py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer mt-2"
              >
                <span className="flex items-center gap-2">
                  <Settings size={14} className="text-orange-400" />
                  Impostazioni Utente, SOS 112 & Backup
                </span>
                <ChevronRight size={14} className="text-zinc-400" />
              </button>
              <p className="pt-2 text-center text-[10px] text-zinc-500">Pro Explorer {__WEB_VERSION__}</p>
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

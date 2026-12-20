// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Mountain, Layers, CloudRain, Loader2, Compass, Download, CheckCircle2, X, Route, Activity, Snowflake, MapPin, AlertTriangle } from 'lucide-react';
import { DANGER_COLORS, DANGER_LABELS, DangerLevel } from '../services/avalancheService.ts';

export interface LayersMenuProps {
  layersMenuMaxH: any;
  activeDownloadProgress: any;
  avalancheError: any;
  avalancheLoading: any;
  avalancheSet: any;
  downloadMapArea: () => Promise<void>;
  handleSelectMapPoint: any;
  isDownloading: any;
  isLayersMenuOpen: any;
  isOffline: any;
  mapRef: any;
  mapStyle: any;
  outdoorArchive: any;
  refreshAvalanche: any;
  savedOfflinePackages: any;
  setCustomAreaSelecting: any;
  setIsInspectedExpanded: any;
  setIsLayersMenuOpen: any;
  setIsOfflineManagerOpen: any;
  setMapStyle: any;
  setOfflineManagerTab: any;
  setShowAspect: any;
  setShowAvalancheLayer: any;
  setShowContours: any;
  setShowSkiPistes: any;
  setShowSlopeAngles: any;
  setWeatherOverlayActive: any;
  showAspect: any;
  showAvalancheLayer: any;
  showContours: any;
  showSkiPistes: any;
  showSlopeAngles: any;
  showToast: (msg: string) => void;
  weatherOverlayActive: any;
}

export default function LayersMenu(props: LayersMenuProps) {
  const { layersMenuMaxH, activeDownloadProgress, avalancheError, avalancheLoading, avalancheSet, downloadMapArea, handleSelectMapPoint, isDownloading, isLayersMenuOpen, isOffline, mapRef, mapStyle, outdoorArchive, refreshAvalanche, savedOfflinePackages, setCustomAreaSelecting, setIsInspectedExpanded, setIsLayersMenuOpen, setIsOfflineManagerOpen, setMapStyle, setOfflineManagerTab, setShowAspect, setShowAvalancheLayer, setShowContours, setShowSkiPistes, setShowSlopeAngles, setWeatherOverlayActive, showAspect, showAvalancheLayer, showContours, showSkiPistes, showSlopeAngles, showToast, weatherOverlayActive } = props;
  return (
    <>
      {isLayersMenuOpen && (
                <div style={{ maxHeight: layersMenuMaxH }} className="absolute right-14 -bottom-36 w-[min(268px,calc(100vw-80px))] max-h-[calc(100dvh-115px)] bg-zinc-900/95 backdrop-blur-md border border-zinc-800 rounded-2xl p-2.5 shadow-2xl overflow-y-auto z-[4000] animate-in fade-in slide-in-from-right-3">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800/80">
                    <span className="text-[11px] font-bold uppercase text-zinc-400 tracking-wider flex items-center gap-1.5">
                      <Layers size={13} className="text-orange-500" />
                      Mappa e Livelli
                    </span>
                    <button 
                      onClick={() => setIsLayersMenuOpen(false)} 
                      className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Chiudi"
                    >
                      <X size={13}/>
                    </button>
                  </div>

                  <div className="space-y-1 mb-2.5">
                    <button
                      onClick={() => {
                        setMapStyle('outdoor');
                        if (!outdoorArchive) {
                          showToast('Mappa OSM Montagna non ancora sul telefono: scaricala o importala');
                          setOfflineManagerTab('downloaded');
                          setIsOfflineManagerOpen(true);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'outdoor'
                          ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                      title="Mappa escursionistica dai dati OpenStreetMap, salvata sul telefono: funziona senza rete"
                    >
                      <span className="flex items-center gap-1.5">
                        <Mountain size={12} className="text-emerald-400" />
                        OSM Montagna
                        <span className={`text-[9px] font-bold uppercase px-1 rounded ${outdoorArchive ? 'bg-emerald-900/60 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                          {outdoorArchive ? 'offline' : 'da scaricare'}
                        </span>
                      </span>
                      {mapStyle === 'outdoor' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                    </button>
                    {mapStyle === 'outdoor' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-amber-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('standard')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'standard'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>OSM Standard</span>
                      {mapStyle === 'standard' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                    {mapStyle === 'standard' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello (isoipse) sulla mappa OSM Standard"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-amber-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('winter')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'winter'
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Snowflake size={12} className="text-cyan-400" />
                        Invernale / Neve (3D)
                      </span>
                      {mapStyle === 'winter' && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                    </button>
                    {mapStyle === 'winter' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello sulla mappa Invernale"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-cyan-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-cyan-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('satellite')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'satellite'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>Satellite Puro</span>
                      {mapStyle === 'satellite' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                    <button
                      onClick={() => setMapStyle('hybrid')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'hybrid'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>Ibrida (Satellite + Sentieri)</span>
                      {mapStyle === 'hybrid' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                  </div>

                  {/* --- [MODULAR FEATURE 8] SEZIONE INVERNO & SCIALPINISMO --- */}
                  <div className="pt-2 border-t border-zinc-800/80 mb-2.5 space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                        <Snowflake size={11} /> Inverno & Scialpinismo
                      </span>
                    </div>

                    {/* Preset Rapido 1-Tap Modalità Scialpinismo */}
                    {(() => {
                      const isSkimoActive =
                        mapStyle === 'winter' && showContours && showSlopeAngles && showSkiPistes;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSkimoActive) {
                              setMapStyle('standard');
                              setShowSlopeAngles(false);
                              setShowSkiPistes(false);
                              showToast('Modalità Scialpinismo disattivata');
                            } else {
                              setMapStyle('winter');
                              setShowContours(true);
                              setShowSlopeAngles(true);
                              setShowSkiPistes(true);
                              setShowAspect(false);
                              showToast('Modalità Scialpinismo attiva: Neve 3D + Pendenze >30° + OpenSnowMap');
                            }
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold border flex items-center justify-between transition-all cursor-pointer ${
                            isSkimoActive
                              ? 'bg-cyan-600/25 border-cyan-400 text-cyan-200 shadow'
                              : 'bg-cyan-950/40 hover:bg-cyan-900/40 border-cyan-500/35 text-cyan-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Snowflake size={12} />
                            Modalità Scialpinismo
                          </span>
                          <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-mono ${isSkimoActive ? 'bg-cyan-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'}`}>
                            {isSkimoActive ? 'ON' : '1-Tap'}
                          </span>
                        </button>
                      );
                    })()}

                    {/* Overlay Pendenze Valanghive >30° (mutuamente esclusivo con Esposizione Versanti) */}
                    <button
                      type="button"
                      onClick={() =>
                        setShowSlopeAngles(prev => {
                          const next = !prev;
                          if (next) setShowAspect(false);
                          return next;
                        })
                      }
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showSlopeAngles
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Activity size={13} className={showSlopeAngles ? 'text-amber-400' : 'text-zinc-500'} />
                        Pendenze &gt;30°
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showSlopeAngles ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showSlopeAngles ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showSlopeAngles && (
                      <div className="grid grid-cols-4 gap-1 px-1.5 pb-1 text-[9px] font-mono text-zinc-300">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-400" />30°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-orange-500" />35°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-500" />40°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-purple-500" />45°+</span>
                      </div>
                    )}

                    {/* Overlay Esposizione Versanti (Aspect Map - mutuamente esclusivo con Pendenze >30°) */}
                    <button
                      type="button"
                      onClick={() =>
                        setShowAspect(prev => {
                          const next = !prev;
                          if (next) setShowSlopeAngles(false);
                          return next;
                        })
                      }
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showAspect
                          ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Compass size={13} className={showAspect ? 'text-indigo-400' : 'text-zinc-500'} />
                        Esposizione Versanti
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showAspect ? 'bg-indigo-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showAspect ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showAspect && (
                      <div className="grid grid-cols-4 gap-1 px-1.5 pb-1 text-[9px] font-mono text-zinc-300">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-600" />N</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-teal-500" />E</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-400" />S</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-violet-500" />O</span>
                      </div>
                    )}

                    {/* Overlay Piste, Skitour & Ciaspole (OpenSnowMap) */}
                    <button
                      type="button"
                      onClick={() => setShowSkiPistes(prev => !prev)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showSkiPistes
                          ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Route size={13} className={showSkiPistes ? 'text-sky-400' : 'text-zinc-500'} />
                        Skitour, Ciaspole & Piste
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showSkiPistes ? 'bg-sky-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showSkiPistes ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>

                    {/* Pericolo valanghe dal bollettino ufficiale (EAWS) */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAvalancheLayer(prev => !prev);
                        if (!avalancheSet && !avalancheLoading) refreshAvalanche();
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showAvalancheLayer
                          ? 'bg-orange-500/15 text-orange-200 border border-orange-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle size={13} className={showAvalancheLayer ? 'text-orange-400' : 'text-zinc-500'} />
                        Pericolo valanghe (bollettino)
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showAvalancheLayer ? 'bg-orange-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showAvalancheLayer ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showAvalancheLayer && (
                      <div className="px-1 space-y-1">
                        <div className="flex gap-0.5">
                          {([1, 2, 3, 4, 5] as DangerLevel[]).map(l => (
                            <span key={l} title={DANGER_LABELS[l]} className={`flex-1 h-3.5 rounded-sm text-[9px] font-black flex items-center justify-center ${l === 5 ? 'text-white' : 'text-black'}`} style={{ background: DANGER_COLORS[l] }}>
                              {l}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-snug">
                          {avalancheLoading
                            ? 'Scarico il bollettino...'
                            : avalancheError && !avalancheSet
                            ? `Bollettino non disponibile: ${avalancheError}`
                            : 'Tieni premuto su un punto per bollettino e controllo del pendio.'}
                        </p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const c = mapRef.current?.getCenter();
                        if (!c) return;
                        handleSelectMapPoint(c.lat, c.lng);
                        setIsInspectedExpanded(true);
                      }}
                      className="w-full py-1.5 px-2 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 border border-zinc-700/70 text-[11px] font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Snowflake size={12} className="text-sky-400 shrink-0" />
                      Bollettino e pendio al centro mappa
                    </button>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 mb-2.5 space-y-2">
                    <button 
                      onClick={() => {
                        const next = !weatherOverlayActive;
                        setWeatherOverlayActive(next);
                        if (next) {
                          setIsLayersMenuOpen(false);
                        }
                      }} 
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        weatherOverlayActive 
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30' 
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <CloudRain size={13} className={weatherOverlayActive ? 'text-blue-400' : 'text-zinc-500'} />
                        Radar precipitazioni
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${weatherOverlayActive ? 'bg-blue-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${weatherOverlayActive ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>

                    {/* Rimosso controllo Orientamento Mappa da Mappa e Livelli come richiesto dall'utente */}
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                    <div className="flex items-center justify-between px-1 text-[10px] text-zinc-400">
                      <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 size={11} className="text-emerald-400" />
                        Mappe Offline ({savedOfflinePackages.length} salvate)
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        setIsLayersMenuOpen(false);
                        setCustomAreaSelecting(false);
                        setIsOfflineManagerOpen(true);
                      }}
                      className="w-full py-2 px-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-md cursor-pointer"
                    >
                      <Download size={13} /> Gestisci & Scarica Mappe Offline
                    </button>

                    <button 
                      disabled={isOffline || isDownloading} 
                      onClick={downloadMapArea} 
                      className="w-full py-1.5 px-2.5 bg-zinc-800/80 hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 text-zinc-300 transition-colors border border-zinc-700/60 cursor-pointer"
                    >
                      {isDownloading ? (
                        activeDownloadProgress ? (
                          <><Loader2 size={12} className="animate-spin text-orange-500"/> {activeDownloadProgress.percent}% ({activeDownloadProgress.completedTiles}/{activeDownloadProgress.totalTiles})</>
                        ) : (
                          <><Loader2 size={12} className="animate-spin text-orange-500"/> Scarico...</>
                        )
                      ) : (
                        <><MapPin size={12} className="text-emerald-400"/> Scarica rapido vista attuale</>
                      )}
                    </button>
                  </div>
                </div>
               )}
    </>
  );
}

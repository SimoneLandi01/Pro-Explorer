// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Mountain, Layers, CloudRain, Loader2, Compass, Download, CheckCircle2, X, Route, Activity, Snowflake, MapPin, AlertTriangle } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import MenuGroup from './MenuGroup.tsx';
import { MAP_CONTENT_ITEMS, WINTER_CONTENT_ITEMS, type MapContent, type WinterContent } from '../services/mapContent.ts';
import { allBulletinsExpired, DANGER_COLORS, DANGER_LABELS, DangerLevel } from '../services/avalancheService.ts';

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
  is3dTerrain: boolean;
  setIs3dTerrain: (v: boolean) => void;
  hasTerrainFile: boolean;
  satelliteContent: MapContent;
  setSatelliteContent: Dispatch<SetStateAction<MapContent>>;
  winterContent: WinterContent;
  setWinterContent: Dispatch<SetStateAction<WinterContent>>;
}

/** Interruttori di «Cosa mostrare», uguali per Satellite e Invernale. */
function ContentSwitches<K extends string>({ items, content, onToggle, color }: {
  items: { id: K; label: string }[];
  content: Record<K, boolean>;
  onToggle: (id: K) => void;
  color: string;
}) {
  return (
    <div className="pl-3">
      <div className="px-2 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Cosa mostrare</div>
      {items.map(({ id, label }) => {
        const on = content[id];
        return (
          <button
            key={id}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => onToggle(id)}
            className="w-full flex items-center justify-between px-2 py-2 rounded-lg text-xs text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
          >
            {label}
            <span className={`w-7 h-3.5 rounded-full relative transition-colors ${on ? color : 'bg-zinc-700'}`}>
              <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${on ? 'left-4' : 'left-0.5'}`} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default function LayersMenu(props: LayersMenuProps) {
  const { layersMenuMaxH, activeDownloadProgress, avalancheError, avalancheLoading, avalancheSet, downloadMapArea, handleSelectMapPoint, isDownloading, isLayersMenuOpen, isOffline, mapRef, mapStyle, outdoorArchive, refreshAvalanche, savedOfflinePackages, setCustomAreaSelecting, setIsInspectedExpanded, setIsLayersMenuOpen, setIsOfflineManagerOpen, setMapStyle, setOfflineManagerTab, setShowAspect, setShowAvalancheLayer, setShowContours, setShowSkiPistes, setShowSlopeAngles, setWeatherOverlayActive, showAspect, showAvalancheLayer, showContours, showSkiPistes, showSlopeAngles, showToast, weatherOverlayActive, is3dTerrain, setIs3dTerrain, hasTerrainFile, satelliteContent, setSatelliteContent, winterContent, setWinterContent } = props;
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
                        Invernale / Neve
                      </span>
                      {mapStyle === 'winter' && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                    </button>
                    {mapStyle === 'winter' && (
                      <ContentSwitches
                        items={outdoorArchive ? WINTER_CONTENT_ITEMS : WINTER_CONTENT_ITEMS.filter(i => i.id === 'contours')}
                        content={winterContent}
                        onToggle={id => setWinterContent(prev => ({ ...prev, [id]: !prev[id] }))}
                        color="bg-cyan-500"
                      />
                    )}
                    {mapStyle === 'winter' && !outdoorArchive && (
                      <p className="pl-5 pr-2 pb-1 text-[10px] leading-snug text-zinc-500">Con la mappa Montagna scaricata si vedono anche piste, fondo e scialpinismo, pure senza rete.</p>
                    )}
                    <button
                      onClick={() => setMapStyle('satellite')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'satellite'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>Satellite</span>
                      {mapStyle === 'satellite' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                    {mapStyle === 'satellite' && (
                      <ContentSwitches
                        items={MAP_CONTENT_ITEMS}
                        content={satelliteContent}
                        onToggle={id => setSatelliteContent(prev => ({ ...prev, [id]: !prev[id] }))}
                        color="bg-orange-500"
                      />
                    )}
                  </div>

                  {/* Rilievo 3D per tutte le mappe (decisione del proprietario, 21/12/2026) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasTerrainFile) {
                        showToast('Per il 3D serve il rilievo della mappa OSM Montagna: scaricalo nel Centro Mappe');
                        return;
                      }
                      setIs3dTerrain(!is3dTerrain);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 mb-2.5 rounded-lg text-xs text-zinc-300 hover:bg-zinc-800/60 border border-zinc-800 transition-colors cursor-pointer"
                    title="Terreno in rilievo e vista inclinata; con il 3D acceso due dita inclinano la mappa"
                  >
                    <span className="flex items-center gap-1.5">
                      <Mountain size={12} className={is3dTerrain ? 'text-orange-400' : 'text-zinc-500'} />
                      Rilievo 3D
                    </span>
                    <span className={`w-7 h-3.5 rounded-full relative transition-colors ${is3dTerrain ? 'bg-orange-500' : 'bg-zinc-700'}`}>
                      <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${is3dTerrain ? 'left-4' : 'left-0.5'}`} />
                    </span>
                  </button>

                  {/* Gruppi che si aprono con un tocco (A4.3, approvato il 21/12/2026) */}
                  <MenuGroup id="layers.overlays" title="Strati sulla mappa" icon={<Layers size={12} className="text-amber-400" />} badge={[showSlopeAngles, showAspect, weatherOverlayActive].filter(Boolean).length > 0 && <span className="text-[9px] font-bold px-1.5 rounded bg-orange-500/20 text-orange-300">{[showSlopeAngles, showAspect, weatherOverlayActive].filter(Boolean).length} attivi</span>}>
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

                  </MenuGroup>

                  <MenuGroup id="layers.winter" title="Inverno e scialpinismo" icon={<Snowflake size={12} className="text-cyan-400" />} badge={[showSkiPistes, showAvalancheLayer].filter(Boolean).length > 0 && <span className="text-[9px] font-bold px-1.5 rounded bg-orange-500/20 text-orange-300">{[showSkiPistes, showAvalancheLayer].filter(Boolean).length} attivi</span>}>
                    {/* Preset Rapido 1-Tap Modalità Scialpinismo */}
                    {(() => {
                      const isSkimoActive =
                        mapStyle === 'winter' && winterContent.contours && winterContent.skitour && showSlopeAngles && showSkiPistes;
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
                              setWinterContent(prev => ({ ...prev, contours: true, skitour: true }));
                              setShowSlopeAngles(true);
                              setShowSkiPistes(true);
                              setShowAspect(false);
                              showToast('Modalità Scialpinismo attiva: Invernale / Neve + Pendenze >30° + OpenSnowMap');
                            }
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold border flex items-center justify-between transition-all cursor-pointer ${
                            isSkimoActive
                              ? 'bg-cyan-600/25 border-cyan-400 text-cyan-200 shadow'
                              : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Snowflake size={12} />
                            Modalità Scialpinismo
                          </span>
                          <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-mono ${isSkimoActive ? 'bg-cyan-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'}`}>
                            {isSkimoActive ? 'Attiva' : 'Spenta'}
                          </span>
                        </button>
                      );
                    })()}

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
                            : allBulletinsExpired(avalancheSet)
                            ? 'Bollettini scaduti: zone in grigio. Servono rete e un nuovo scaricamento.'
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
                  </MenuGroup>
                  {/* Crediti dei dati: spostati qui dal mezzo della mappa (richiesta del proprietario, 21/12/2026) */}
                  <p className="px-1 pt-1 text-[10px] leading-snug text-zinc-500">
                    Dati mappa © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a> (ODbL)
                  </p>
                </div>
               )}
    </>
  );
}

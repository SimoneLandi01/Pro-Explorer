// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import React from 'react';
import { formatDataDate } from '../services/poiBundle.ts';
import { Map as MapIcon, List, Mountain, Droplets, Home, Signal, Navigation, ChevronLeft, Info, Loader2, Compass, Flame, Download, AlertCircle, Globe, Sunrise, Heart, BedDouble, Building, Footprints, Route, ChevronRight, Snowflake, Clock, BookOpen } from 'lucide-react';
import { POI, POIType, SignalStrength, Exposure } from '../types.ts';
import { cleanDescription, fmtNum, itCardinal } from '../utils/poiText.ts';
import { computeBearing, computeSolarTimes } from '../utils/geo.ts';
import SavedWeatherNote, { savedAtLabel } from './SavedWeatherNote.tsx';
import { getWeatherIcon } from './weatherIcons.tsx';

export interface PoiDetailPanelProps {
  detailPanelRef: any;
  detailScrollRef: any;
  exportPoisToGpx: (mode: "saved" | "filtered" | "single", singlePoi?: POI) => void;
  favorites: any;
  geoAnalysis: any;
  handleShowInList: () => void;
  handleShowOnMap: () => void;
  isDetailPanelOpen: any;
  isLoadingAnalysis: any;
  nearestWaterSources: any;
  openGoogleMapsReview: () => void;
  poiDetailHistory: any;
  saveUserNote: () => Promise<void>;
  selectedPoi: any;
  setIsDetailPanelOpen: any;
  setPoiDetailHistory: any;
  setSelectedPoi: any;
  setTargetLock: any;
  setUserNoteDraft: any;
  setViewMode: any;
  showToast: (msg: string) => void;
  targetLock: any;
  toggleFavorite: (e: React.MouseEvent, poi: POI) => Promise<void>;
  toggleWaypointInTour: any;
  tourWaypoints: any;
  userNoteDraft: any;
}

export default function PoiDetailPanel(props: PoiDetailPanelProps) {
  const { detailPanelRef, detailScrollRef, exportPoisToGpx, favorites, geoAnalysis, handleShowInList, handleShowOnMap, isDetailPanelOpen, isLoadingAnalysis, nearestWaterSources, openGoogleMapsReview, poiDetailHistory, saveUserNote, selectedPoi, setIsDetailPanelOpen, setPoiDetailHistory, setSelectedPoi, setTargetLock, setUserNoteDraft, setViewMode, showToast, targetLock, toggleFavorite, toggleWaypointInTour, tourWaypoints, userNoteDraft } = props;
  return (
    <>
      <div ref={detailPanelRef} className={`fixed inset-0 z-[6000] bg-zinc-950 transition-transform duration-300 ease-in-out flex flex-col ${isDetailPanelOpen && selectedPoi ? 'translate-x-0' : 'translate-x-full'}`}>
        
        {/* Full Page Sticky Header */}
        <div className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur border-b border-zinc-800 p-4 flex items-center justify-between gap-2">
            <button
                onClick={() => {
                    if (poiDetailHistory.length > 0) {
                        const prevPoi = poiDetailHistory[poiDetailHistory.length - 1];
                        setPoiDetailHistory(prev => prev.slice(0, -1));
                        setSelectedPoi(prevPoi);
                        if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
                    } else {
                        setIsDetailPanelOpen(false);
                    }
                }}
                className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-full text-white transition-colors border border-zinc-700 flex items-center gap-1.5 cursor-pointer max-w-[60%]"
                title={poiDetailHistory.length > 0 ? `Torna a ${poiDetailHistory[poiDetailHistory.length - 1].name}` : 'Chiudi dettagli'}
            >
                <ChevronLeft size={24} className="shrink-0"/>
                {poiDetailHistory.length > 0 && (
                    <span className="text-xs font-semibold pr-2 truncate text-zinc-200">
                        {poiDetailHistory[poiDetailHistory.length - 1].name}
                    </span>
                )}
            </button>
            <div className="flex gap-2">
                <button onClick={handleShowOnMap} className="p-2 bg-zinc-800 rounded-xl text-zinc-400 hover:text-white border border-zinc-700" title="Vedi su Mappa"><MapIcon size={20}/></button>
                <button onClick={handleShowInList} className="p-2 bg-zinc-800 rounded-xl text-zinc-400 hover:text-white border border-zinc-700" title="Vedi in Lista"><List size={20}/></button>
                <button onClick={(e) => selectedPoi && toggleFavorite(e, selectedPoi)} className={`p-2 bg-zinc-800 rounded-xl border border-zinc-700 ${selectedPoi && favorites.has(selectedPoi.id) ? 'text-red-500' : 'text-zinc-400 hover:text-white'}`}><Heart size={20} className={selectedPoi && favorites.has(selectedPoi.id) ? "fill-red-500" : ""}/></button>
            </div>
        </div>

        {/* Content */}
        <div ref={detailScrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 pb-20">
            {selectedPoi && (
                <>
                    {/* Header Info - Reorganized without Image */}
                    <div>
                        <h2 className="text-3xl font-bold text-white mb-3 leading-tight pt-2">{selectedPoi.name}</h2>
                        {selectedPoi.id.startsWith('reg-') && (
                            <div className="flex items-start gap-2 mb-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs leading-snug">
                                <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                                <span>Dato dal catalogo regionale dell'app, non verificato: posizione, quota, acqua e posti letto potrebbero essere errati. Controlla su fonti ufficiali (CAI, gestore) prima di partire.</span>
                            </div>
                        )}
                        {selectedPoi.source === 'OpenStreetMap' && (
                            <div className="text-[11px] text-zinc-500 mb-3">
                                Fonte: © OpenStreetMap{formatDataDate(selectedPoi.dataDate) ? ` · dati del ${formatDataDate(selectedPoi.dataDate)}` : ''}
                            </div>
                        )}
                        <div className="flex items-center flex-wrap gap-3 text-sm text-zinc-400 mb-6">
                            <span className={`font-bold uppercase tracking-wider px-2 py-1 rounded border ${selectedPoi.type === POIType.REFUGE ? 'text-rose-400 bg-rose-500/10 border-rose-500/30' : selectedPoi.type === POIType.FOUNTAIN ? 'text-sky-400 bg-sky-500/10 border-sky-500/30' : selectedPoi.type === POIType.PICNIC ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' : selectedPoi.type === POIType.VIEWPOINT ? 'text-purple-400 bg-purple-500/10 border-purple-500/30' : 'text-orange-500 bg-orange-500/10 border-orange-500/20'}`}>{selectedPoi.categoryLabel || selectedPoi.type}</span>
                            <span className="font-mono bg-zinc-900 border border-zinc-800 px-2 py-1 rounded text-zinc-300">{selectedPoi.altitude > 0 ? `${selectedPoi.altitude} m s.l.m.` : 'Rilevamento altitudine...'}</span>
                            {selectedPoi.exposure && selectedPoi.exposure !== Exposure.VARIOUS && <span>Esposizione {selectedPoi.exposure}</span>}
                            {/* HEADER SNOW/ICE BADGE */}
                            {geoAnalysis?.weather && (geoAnalysis.weather.snowDepth > 0 || (selectedPoi.altitude > geoAnalysis.weather.freezingLevel && geoAnalysis.weather.temp < 2)) && (
                                <span className={`flex items-center gap-1 font-bold tracking-wide px-2 py-1 rounded border animate-pulse ${geoAnalysis.weather.snowDepth > 0 ? 'bg-blue-500/20 text-blue-200 border-blue-500/30' : 'bg-cyan-500/20 text-cyan-200 border-cyan-500/30'}`}>
                                    <Snowflake size={12}/> {geoAnalysis.weather.snowDepth > 0 ? `Neve: ${fmtNum(geoAnalysis.weather.snowDepth, 2)} m` : 'Rischio Ghiaccio'}
                                </span>
                            )}
                        </div>
                        {cleanDescription(selectedPoi.description) && <p className="text-zinc-300 leading-relaxed text-lg">{cleanDescription(selectedPoi.description)}</p>}

                        {/* Extended Technical Attributes Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
                            {selectedPoi.capacity ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <BedDouble size={18} className="text-orange-500 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Posti Letto</div>
                                        <div className="text-xs font-bold text-zinc-200">{selectedPoi.capacity} posti</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.operator ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Building size={18} className="text-blue-400 shrink-0"/>
                                    <div className="min-w-0">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Gestione</div>
                                        <div className="text-xs font-bold text-zinc-200 truncate">{selectedPoi.operator}</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.hikingDifficulty ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Footprints size={18} className="text-amber-500 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Difficoltà</div>
                                        <div className="text-xs font-bold text-zinc-200">{selectedPoi.hikingDifficulty.toUpperCase()}</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.material ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Home size={18} className="text-zinc-400 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Materiale</div>
                                        <div className="text-xs font-bold text-zinc-200 capitalize">{selectedPoi.material}</div>
                                    </div>
                                </div>
                            ) : null}
                            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                <Droplets size={18} className={selectedPoi.hasWater ? "text-blue-400 shrink-0" : "text-zinc-600 shrink-0"}/>
                                <div>
                                    <div className="text-[10px] text-zinc-500 uppercase font-bold">Acqua</div>
                                    <div className="text-xs font-bold text-zinc-200">{selectedPoi.hasWater ? 'Presente' : 'Assente'}</div>
                                </div>
                            </div>
                            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                <Flame size={18} className={selectedPoi.hasFireplace ? "text-yellow-500 shrink-0" : "text-zinc-600 shrink-0"}/>
                                <div>
                                    <div className="text-[10px] text-zinc-500 uppercase font-bold">Stufa/Riscaldamento</div>
                                    <div className="text-xs font-bold text-zinc-200">{selectedPoi.hasFireplace ? 'Disponibile' : 'Assente'}</div>
                                </div>
                            </div>
                        </div>

                        {/* Link Esterni, Pianificatore Tour, Navigazione Bussola & Export GPX */}
                        <div className="flex flex-wrap gap-2 pt-3">
                            <button
                                onClick={() => {
                                    toggleWaypointInTour({
                                        id: selectedPoi.id,
                                        name: selectedPoi.name,
                                        lat: selectedPoi.coordinates.lat,
                                        lng: selectedPoi.coordinates.lng,
                                        altitude: selectedPoi.altitude || null,
                                        category: selectedPoi.type,
                                    });
                                    setIsDetailPanelOpen(false);
                                    setViewMode('map');
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                    tourWaypoints.some(w => w.id === selectedPoi.id)
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-zinc-900 hover:bg-zinc-800 border-emerald-500/40 text-emerald-400 hover:text-emerald-300'
                                }`}
                            >
                                <Route size={14}/>
                                {tourWaypoints.some(w => w.id === selectedPoi.id)
                                    ? `Nel percorso (tappa ${tourWaypoints.findIndex(w => w.id === selectedPoi.id) + 1} · Rimuovi)`
                                    : '+ Aggiungi al percorso'}
                            </button>
                            <button onClick={openGoogleMapsReview} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer">
                                <Navigation size={14} className="text-orange-500"/> Apri in Google Maps
                            </button>
                            <button
                                onClick={() => {
                                    setTargetLock(prev => {
                                        if (prev?.id === selectedPoi.id) {
                                            showToast("Bussola: punto tolto");
                                            return null;
                                        }
                                        showToast(`Bussola puntata su: ${selectedPoi.name}`);
                                        return {
                                            id: selectedPoi.id,
                                            name: selectedPoi.name,
                                            lat: selectedPoi.coordinates.lat,
                                            lng: selectedPoi.coordinates.lng,
                                            altitude: selectedPoi.altitude || null,
                                        };
                                    });
                                    setIsDetailPanelOpen(false);
                                    setViewMode('map');
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                    targetLock?.id === selectedPoi.id
                                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-cyan-400 hover:text-cyan-300'
                                }`}
                            >
                                <Compass size={14}/> {targetLock?.id === selectedPoi.id ? 'Bussola puntata (tocca per togliere)' : 'Punta con la bussola'}
                            </button>
                            <button
                                onClick={() => exportPoisToGpx('single', selectedPoi)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer"
                            >
                                <Download size={14} className="text-emerald-400"/> Scarica Waypoint .GPX
                            </button>
                            {selectedPoi.wikipediaLink && (
                                <a href={selectedPoi.wikipediaLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors">
                                    <BookOpen size={14} className="text-blue-400"/> Wikipedia
                                </a>
                            )}
                            {selectedPoi.website && (
                                <a href={selectedPoi.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors">
                                    <Globe size={14} className="text-emerald-400"/> Sito Ufficiale
                                </a>
                            )}
                        </div>
                    </div>

                    {/* --- [MODULAR FEATURE 2] ORE DI LUCE & EFFEMERIDI SOLARI --- */}
                    {(() => {
                        const solar = computeSolarTimes(
                            selectedPoi.coordinates.lat,
                            selectedPoi.coordinates.lng,
                            selectedPoi.altitude || 0
                        );
                        return (
                            <div className="bg-zinc-900 rounded-3xl p-5 border border-zinc-800 space-y-4">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                                        <Sunrise size={16} className="text-amber-400"/> Ore di Luce & Effemeridi Quota
                                    </h3>
                                    <span className="text-xs font-mono font-semibold text-amber-300">{solar.remainingLightLabel}</span>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Alba</div>
                                        <div className="text-lg font-bold text-amber-300 font-mono">☀ {solar.sunrise}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Tramonto</div>
                                        <div className="text-lg font-bold text-orange-400 font-mono">☾ {solar.sunset}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Fine Crepuscolo</div>
                                        <div className="text-lg font-bold text-indigo-300 font-mono">{solar.civilTwilightEnd}</div>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}

                    {/* NEAREST WATER SOURCES */}
                    {nearestWaterSources.length > 0 && (
                        <div>
                            <h3 className="text-sm font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2"><Droplets size={16}/> Fonti d'acqua più vicine</h3>
                            <div className="space-y-3">
                                {nearestWaterSources.map(water => {
                                    const distKm = (water as any).distance as number;
                                    const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${fmtNum(distKm)} km`;
                                    const brg = computeBearing(
                                        selectedPoi.coordinates.lat,
                                        selectedPoi.coordinates.lng,
                                        water.coordinates.lat,
                                        water.coordinates.lng
                                    );
                                    const hasBothAlts = water.altitude > 0 && selectedPoi.altitude > 0;
                                    const deltaH = hasBothAlts ? Math.round(water.altitude - selectedPoi.altitude) : null;
                                    const deltaLabel =
                                        deltaH !== null ? ` (${deltaH >= 0 ? `+${deltaH}` : `${deltaH}`} m)` : '';
                                    return (
                                        <div
                                            key={water.id}
                                            onClick={() => {
                                                if (selectedPoi) {
                                                    setPoiDetailHistory(prev => [...prev, selectedPoi]);
                                                }
                                                setSelectedPoi(water);
                                                if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
                                            }}
                                            className="flex items-center justify-between p-4 bg-zinc-900/50 hover:bg-zinc-900 border border-zinc-800 rounded-2xl cursor-pointer transition-colors group"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-full bg-blue-900/20 text-blue-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors border border-blue-500/20">
                                                    <Droplets size={18}/>
                                                </div>
                                                <div>
                                                    <div className="text-base font-bold text-zinc-200">{water.name}</div>
                                                    <div className="text-xs text-zinc-400 font-mono">
                                                        {water.altitude > 0 ? `${water.altitude} m${deltaLabel}` : 'Quota...'} • {distLabel} {itCardinal(brg.cardinal)}
                                                    </div>
                                                </div>
                                            </div>
                                            <ChevronRight size={20} className="text-zinc-600 group-hover:text-white transition-colors"/>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ENVIRONMENT ANALYSIS (PHYSICS BASED) */}
                    <div className="bg-zinc-900 rounded-3xl p-6 border border-zinc-800">
                        <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                            <Mountain size={16} className="text-zinc-500"/> Dati Ambientali & Meteo
                        </h3>
                        {isLoadingAnalysis ? (
                            <div className="flex flex-col items-center justify-center gap-3 text-zinc-500 py-8">
                                <Loader2 size={24} className="animate-spin text-orange-500"/> 
                                <p>Calcolo esposizione e meteo...</p>
                            </div>
                        ) : geoAnalysis ? (
                            <div className="space-y-6">
                                {/* Signal & Terrain */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/50">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-2">Segnale cellulare (stima)</div>
                                        <div className={`text-2xl font-bold ${geoAnalysis.signalEstimate.level === SignalStrength.NONE ? 'text-red-400' : 'text-emerald-400'}`}>{geoAnalysis.signalEstimate.level}</div>
                                        <div className="text-xs text-zinc-500 leading-tight mt-1">{geoAnalysis.signalEstimate.reason}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/50">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-2">Morfologia</div>
                                        <div className="text-lg font-bold text-white leading-tight">{geoAnalysis.terrainType}</div>
                                        <div className="text-xs text-zinc-500 leading-tight mt-1">Esposizione: {geoAnalysis.exposure}</div>
                                    </div>
                                </div>

                                {!geoAnalysis.weather && geoAnalysis.expiredWeatherAt && (
                                    <p className="text-xs text-zinc-400">Meteo non disponibile senza rete: la previsione salvata è troppo vecchia ({savedAtLabel(geoAnalysis.expiredWeatherAt)}).</p>
                                )}
                                {/* Live Weather Data - Altitude Specific */}
                                {geoAnalysis.weather && (
                                    <div className="bg-gradient-to-br from-blue-950/40 to-zinc-950 p-5 rounded-2xl border border-blue-900/30">
                                        <SavedWeatherNote savedAt={geoAnalysis.weather.savedAt} savedKm={geoAnalysis.weather.savedKm} />
                                        <div className="flex justify-between items-center mb-6">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                                                    {getWeatherIcon(geoAnalysis.weather.conditionCode)}
                                                </div>
                                                <div>
                                                    <span className="block text-lg font-bold text-zinc-100">{geoAnalysis.weather.description}</span>
                                                    <span className="text-xs text-blue-300 font-bold">Meteo a quota {selectedPoi.altitude} m</span>
                                                </div>
                                            </div>
                                            <div className="text-3xl font-bold text-white">{Math.round(geoAnalysis.weather.temp)}°</div>
                                        </div>
                                        
                                        {/* ENHANCED SNOW/ICE WIDGET */}
                                        {(geoAnalysis.weather.snowDepth > 0 || (selectedPoi.altitude > geoAnalysis.weather.freezingLevel && geoAnalysis.weather.temp < 2)) && (
                                            <div className={`p-4 rounded-2xl border mb-4 flex items-center justify-between ${
                                                geoAnalysis.weather.snowDepth > 0 
                                                ? 'bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border-blue-400/30' 
                                                : 'bg-cyan-900/20 border-cyan-500/30'
                                            }`}>
                                                <div className="flex items-center gap-3">
                                                    <div className={`p-2.5 rounded-full ${geoAnalysis.weather.snowDepth > 0 ? 'bg-white/10' : 'bg-cyan-500/20'}`}>
                                                        <Snowflake size={24} className={geoAnalysis.weather.snowDepth > 0 ? "text-white" : "text-cyan-400"} />
                                                    </div>
                                                    <div>
                                                        <h4 className="font-bold text-zinc-100 text-sm uppercase tracking-wide">
                                                            {geoAnalysis.weather.snowDepth > 0 ? 'Copertura Nevosa' : 'Rischio Ghiaccio'}
                                                        </h4>
                                                        <p className="text-xs text-zinc-400">
                                                            {geoAnalysis.weather.snowDepth > 0 
                                                                ? 'Stima del modello meteo, al suolo' 
                                                                : `Temperatura sotto zero (${Math.round(geoAnalysis.weather.temp)}°C)`}
                                                        </p>
                                                    </div>
                                                </div>
                                                {geoAnalysis.weather.snowDepth > 0 && (
                                                    <div className="text-right">
                                                        <span className="block text-2xl font-bold text-white leading-none">{fmtNum(geoAnalysis.weather.snowDepth, 2)}</span>
                                                        <span className="text-[10px] text-blue-200 uppercase">Metri</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* HOURLY FORECAST SCROLL (Timeline Style) */}
                                        {geoAnalysis.weather.hourly && geoAnalysis.weather.hourly.length > 0 && (
                                            <div className="mb-6">
                                                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3 pl-1 flex items-center gap-2">
                                                    <Clock size={12}/> Prossime 24 Ore
                                                </h4>
                                                <div className="flex overflow-x-auto pb-4 gap-3 hide-scrollbar snap-x">
                                                    {geoAnalysis.weather.hourly.map((h, i) => (
                                                        <div key={i} className="flex flex-col items-center min-w-[60px] p-2 bg-white/5 rounded-xl border border-white/5 snap-start">
                                                            <span className="text-[10px] text-zinc-400 font-mono mb-1">{h.time}</span>
                                                            <div className="mb-1">{getWeatherIcon(h.conditionCode)}</div>
                                                            <span className="text-sm font-bold text-white mb-1">{Math.round(h.temp)}°</span>
                                                            {h.precipProb > 0 ? (
                                                                <div className="flex flex-col items-center w-full">
                                                                    <div className="h-8 w-1.5 bg-zinc-800 rounded-full relative overflow-hidden">
                                                                        <div className="absolute bottom-0 w-full bg-blue-500 rounded-full" style={{ height: `${h.precipProb}%` }}></div>
                                                                    </div>
                                                                    <span className="text-[9px] text-blue-400 font-bold mt-1">{h.precipProb}%</span>
                                                                </div>
                                                            ) : (
                                                                <div className="h-12 w-full flex items-end justify-center">
                                                                    <span className="text-[9px] text-zinc-600">-</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        
                                        <div className="grid grid-cols-2 gap-3 text-center mb-3">
                                            <div className="bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/50">
                                                <div className="text-[10px] text-zinc-500 uppercase mb-1">Vento</div>
                                                <div className="text-sm font-bold text-white">{fmtNum(geoAnalysis.weather.windSpeed)}</div>
                                                <div className="text-[10px] text-zinc-500">km/h {itCardinal(geoAnalysis.weather.windDirText || '')}</div>
                                            </div>
                                            
                                            <div className={`bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/50 ${selectedPoi.altitude > geoAnalysis.weather.freezingLevel ? 'border-blue-500/30 bg-blue-900/10' : ''}`}>
                                                <div className="text-[10px] text-zinc-500 uppercase mb-1">Zero Termico</div>
                                                <div className={`text-sm font-bold ${selectedPoi.altitude > geoAnalysis.weather.freezingLevel ? 'text-blue-300' : 'text-white'}`}>{geoAnalysis.weather.freezingLevel} m</div>
                                            </div>
                                        </div>

                                        {/* Meteoblue & Weather Provider Info */}
                                        <div className="mt-4 pt-3 border-t border-blue-900/40 flex flex-col gap-2">
                                            <div className="flex items-center justify-between text-[11px] text-zinc-400">
                                                <span className="flex items-center gap-1.5 text-zinc-300">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                                                    Dati Live: Open-Meteo (DWD ICON-D2 2.2km / ECMWF)
                                                </span>
                                            </div>
                                            <a 
                                                href={`https://www.meteoblue.com/it/tempo/settimana/${selectedPoi.coordinates.lat.toFixed(4)}N${selectedPoi.coordinates.lng.toFixed(4)}E`}
                                                target="_blank" 
                                                rel="noopener noreferrer"
                                                className="w-full py-2.5 px-3 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 hover:border-blue-400 text-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
                                            >
                                                <Globe size={14} className="text-blue-400"/>
                                                <span>Confronta con Meteoblue ({selectedPoi.coordinates.lat.toFixed(2)}°, {selectedPoi.coordinates.lng.toFixed(2)}°) ↗</span>
                                            </a>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-zinc-500 text-sm p-4 text-center border border-dashed border-zinc-800 rounded-xl">Dati offline non disponibili.</div>
                        )}
                    </div>

                    {/* Note Personali & Tag Rapidi da Campo */}
                    <div className="pb-8">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider">Le tue note da campo</h3>
                            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded-md">
                                Salvate Offline + Backup
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-3">
                            {[
                                'Acqua attiva',
                                'Fonte secca',
                                'Legna presente',
                                'Coperte presenti',
                                'Stufa funzionante',
                                'Sentiero agibile',
                            ].map(tag => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => {
                                        setUserNoteDraft(prev => {
                                            const clean = prev.trim();
                                            if (clean.includes(tag)) return prev;
                                            return clean ? `${clean} • ${tag}` : tag;
                                        });
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                                >
                                    + {tag}
                                </button>
                            ))}
                        </div>
                        <textarea 
                            value={userNoteDraft}
                            onChange={(e) => setUserNoteDraft(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-base text-zinc-200 focus:border-orange-500 outline-none min-h-[120px] resize-none"
                            placeholder="Scrivi qui appunti, condizioni sentiero, legna, stato fonte, ricordi..."
                        />
                        <div className="flex gap-2 mt-3">
                            <button onClick={saveUserNote} className="flex-1 bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold py-3 px-4 rounded-xl transition-colors cursor-pointer shadow">
                                Salva Nota Personale
                            </button>
                            {userNoteDraft.trim().length > 0 && (
                                <button
                                    onClick={() => exportPoisToGpx('single', { ...selectedPoi, userNote: userNoteDraft })}
                                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold py-3 px-4 rounded-xl transition-colors border border-zinc-700 flex items-center gap-1.5 cursor-pointer"
                                    title="Esporta questo Bivacco con la tua nota in formato GPX"
                                >
                                    <Download size={15} className="text-orange-400"/> .GPX
                                </button>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
      </div>
    </>
  );
}

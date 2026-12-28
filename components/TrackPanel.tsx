// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import RouteProfile from './RouteProfile';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import React, { useEffect, useMemo, useState } from 'react';
import { Download, MoveHorizontal, Mountain, Info, Loader2, AlertCircle, Plus, Key, Footprints, Activity, Clock, Calendar, TrendingUp, CloudSun } from 'lucide-react';
import { getWeatherIcon } from './weatherIcons.tsx';
import { CloseButton, GRID, PANEL_TITLE, SheetHandle, Tile } from './PanelUi.tsx';
import { TrackPoint, LoadedTrack } from '../services/trackTypes.ts';
import { candidatesNear, ownCandidate, placesAlong, thinOnMap, type ProfilePlace } from '../services/profilePlaces.ts';
import { mergeWaypoints, samePlace, withKnownPois } from '../services/trackWaypoints.ts';
import { ProMarker } from '../services/mainMap.ts';
import { createCustomIcon } from '../services/mapIcons.ts';
import { distsOf, elesUnknown, fullPoints } from '../services/trackEdit.ts';
import { climbBetween } from '../utils/climb.ts';
import type { POI } from '../types.ts';
import TrackFacts from './TrackFacts.tsx';
import { steepestStretch } from '../services/trackFacts.ts';
import type { NetworkId } from '../services/signalModel.ts';
import type { TrackEditMode } from './TrackEditBar.tsx';

export interface TrackPanelProps {
  mobileOperator: NetworkId | '';
  gpxWeatherDepartureDate: string;
  gpxWeatherDepartureTime: string;
  exportTrack: (t: LoadedTrack) => void;
  walkSpeeds: { horizKmh: number; ascentMh: number };
  allPois: POI[];
  endCompare: () => void;
  isMapReady: boolean;
  favorites: Set<string>;
  selectedPoiId?: string;
  setRoutePinIds: (update: (old: Set<string>) => Set<string>) => void;
  openPoiCardRef: { current: (poi: POI, map: any) => void };
  pairTrackIndex: number | null;
  setPairTrackIndex: (i: number | null) => void;
  trackEditBar: any;
  centerOnTrack: (track: LoadedTrack, withOffset?: boolean) => void;
  colorChartBySlope: any;
  commitGpxDateDraft: any;
  commitGpxTimeDraft: any;
  currentStatsTrack: any;
  fileInputRef: any;
  focusedTrackId: any;
  gpxDateDraft: any;
  gpxTimeDraft: any;
  gpxTrailAnalysis: any;
  gpxWeatherWatch: any;
  hoveredTrackIndex: any;
  isLoadingGpxWeather: any;
  isLoadingTrailAnalysis: any;
  isOffline: any;
  isTrackPanelExpanded: any;
  trackEditActive: TrackEditMode;
  isTrackPanelOpen: any;
  mapRef: any;
  runGpxTrailAnalysis: any;
  setColorChartBySlope: any;
  setFocusedTrackId: any;
  setGpxDateDraft: any;
  setGpxTimeDraft: any;
  setGpxWeatherDepartureDate: any;
  setGpxWeatherDepartureTime: any;
  setHoveredTrackIndex: any;
  setProfileTouching: (v: boolean) => void;
  setIsTrackPanelExpanded: any;
  setIsTrackPanelOpen: any;
  touchStartRef: any;
  tracks: any;
  tryParseIsoDate: (raw: string) => string | null;
}

const PLACES_KEY = 'proexplorer_profile_places_v1';
const NO_PLACES: ProfilePlace[] = [];

export default function TrackPanel(props: TrackPanelProps) {
  const { walkSpeeds, mobileOperator, gpxWeatherDepartureDate, gpxWeatherDepartureTime, exportTrack, allPois, endCompare, isMapReady, favorites, selectedPoiId, setRoutePinIds, openPoiCardRef, pairTrackIndex, setPairTrackIndex, setProfileTouching, trackEditActive, trackEditBar, centerOnTrack, colorChartBySlope, commitGpxDateDraft, commitGpxTimeDraft, currentStatsTrack, fileInputRef, focusedTrackId, gpxDateDraft, gpxTimeDraft, gpxTrailAnalysis, gpxWeatherWatch, hoveredTrackIndex, isLoadingGpxWeather, isLoadingTrailAnalysis, isOffline, isTrackPanelExpanded, isTrackPanelOpen, mapRef, runGpxTrailAnalysis, setColorChartBySlope, setFocusedTrackId, setGpxDateDraft, setGpxTimeDraft, setGpxWeatherDepartureDate, setGpxWeatherDepartureTime, setHoveredTrackIndex, setIsTrackPanelExpanded, setIsTrackPanelOpen, touchStartRef, tracks, tryParseIsoDate } = props;
  const track: LoadedTrack | null = currentStatsTrack;
  const [showPlaces, setShowPlaces] = useState(() => localStorage.getItem(PLACES_KEY) === '1');
  useEffect(() => { localStorage.setItem(PLACES_KEY, showPlaces ? '1' : '0'); }, [showPlaces]);

  // Traccia intera, non i 400 punti del disegno: stessa salita della scheda e chilometro giusto per i punti
  const pairing = pairTrackIndex != null;
  // GPX senza quote (tutte a 0) o percorso senza rilievo: niente numeri inventati
  const noEle = useMemo(() => !!track && elesUnknown(track), [track?.points, track?.stats]);
  // Punti dentro il GPX: sulla mappa sempre, per ogni traccia visibile; sul profilo quelli della traccia scelta
  const own = useMemo(() => withKnownPois(mergeWaypoints(...(tracks as LoadedTrack[]).filter(t => !t.hidden).map(t => t.waypoints)), allPois), [tracks, allPois]);
  const mine = useMemo(() => withKnownPois(track?.waypoints ?? [], allPois), [track?.waypoints, allPois]);
  const needLine = !!track && (pairing || showPlaces || mine.length > 0 || isTrackPanelExpanded);
  const line = useMemo(() => {
    if (!needLine || !track) return null;
    const full = fullPoints(track), dists = distsOf(full);
    // I percorsi in linea retta hanno i km allungati (stima delle curve): si usano quelli del profilo
    const total = track.points[track.points.length - 1]?.dist ?? 0, k = dists.length && dists[dists.length - 1] > 0 ? total / dists[dists.length - 1] : 1;
    const scale = Math.abs(k - 1) < 1e-6 ? 1 : k;
    return full.map((p, i) => ({ lat: p.lat, lng: p.lng, ele: noEle ? NaN : p.ele, dist: dists[i] * scale }));
  }, [needLine, noEle, track?.latlngs, track?.eles, track?.eles ? null : track?.points]);
  const climb = useMemo(() => (pairing && line && !noEle ? climbBetween(line.map(p => p.ele), line.map(p => p.dist)) : undefined), [pairing, line, noEle]);

  const steepest = useMemo(() => (isTrackPanelExpanded && line ? steepestStretch(line) : null), [isTrackPanelExpanded, line]);

  const [places, setPlaces] = useState(NO_PLACES);
  useEffect(() => {
    if (!line || !(showPlaces || mine.length)) { setPlaces(NO_PLACES); return; }
    let stale = false;
    (showPlaces ? candidatesNear(line, allPois) : Promise.resolve([])).then(near => {
      if (!stale) setPlaces(placesAlong(line, [...mine.map(ownCandidate), ...near.filter(c => !mine.some(m => samePlace(m, c.poi)))]));
    });
    return () => { stale = true; };
  }, [showPlaces, line, allPois, mine]);

  // Gli stessi punti lungo la traccia sulla mappa, anche a scheda chiusa: gocce come col filtro acceso, il tocco apre la
  // scheda. Non mentre si modifica la traccia: coprirebbero i punti da spostare
  const pins = useMemo(() => {
    if (trackEditActive) return NO_PLACES;
    const near = track?.hidden ? NO_PLACES : places.filter((p, i) => !p.own && places.findIndex(q => q.poi.id === p.poi.id) === i && !own.some(o => samePlace(o, p.poi)));
    return [...own.map(poi => ({ ...ownCandidate(poi), dist: 0 })), ...near];
  }, [own, places, track?.hidden, trackEditActive]);
  // Da vuoto a vuoto niente: rifarebbe l'indice di tutti i punti a ogni avvio
  useEffect(() => { setRoutePinIds(old => (!old.size && !pins.length ? old : new Set(pins.map(p => p.poi.id)))); }, [pins]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !pins.length) return;
    // Il punto scelto ha già la sua goccia grande, ma tiene il posto: altrimenti spunterebbe il vicino che copriva
    const shown = pins.filter(p => p.poi.id !== selectedPoiId);
    const markers = shown.map(p => {
      const m = new ProMarker(map, [p.lat, p.lng], createCustomIcon(p.poi, false, favorites.has(p.poi.id), true), { zIndex: 450, onClick: () => openPoiCardRef.current(p.poi, map) });
      m.getElement().dataset.mapPlace = p.kind;
      return m;
    });
    // Rifugi e bivacchi sono già disegnati piccoli nella mappa: sotto la goccia non si ripetono
    const hideSmall = (ids: string[]) => { if (map.getLayer('ov-huts')) map.setFilter('ov-huts', ids.length ? ['!', ['in', ['get', 'id'], ['literal', ids]]] : null); };
    let before = '';
    const thin = () => {
      const keep = thinOnMap(pins, p => map.project([p.lng, p.lat]), 28), ids = keep.map(p => p.poi.id);
      markers.forEach((m, i) => { m.getElement().style.display = keep.includes(shown[i]) ? '' : 'none'; });
      if (ids.join() !== before) { before = ids.join(); hideSmall(ids); }
    };
    thin(); map.on('moveend', thin);
    return () => { map.off('moveend', thin); markers.forEach(m => m.remove()); hideSmall([]); };
  }, [pins, isMapReady, favorites, selectedPoiId]);

  const togglePair = () => {
    if (pairing || !track) { endCompare(); return; }
    const pts = track.points, total = pts[pts.length - 1].dist;
    const at = (km: number) => pts.reduce((b, p, i) => (Math.abs(p.dist - km) < Math.abs(pts[b].dist - km) ? i : b), 0);
    // Il punto già scelto resta; l'altro parte dalla metà opposta del percorso
    const first = hoveredTrackIndex != null && pts[hoveredTrackIndex] ? hoveredTrackIndex : at(total / 4);
    setHoveredTrackIndex(first);
    setPairTrackIndex(at(pts[first].dist < total / 2 ? total * 0.75 : total / 4));
  };
  return (
    <>
      <div className={`fixed bottom-0 left-0 right-0 z-[5500] bg-zinc-900 border-t border-zinc-800 shadow-2xl transition-all duration-300 ease-out flex flex-col overflow-hidden ${isTrackPanelOpen && tracks.length > 0 ? (isTrackPanelExpanded ? 'h-full' : 'h-[var(--scheda-traccia)]') : 'h-0 translate-y-full'}`}>
         
         {/* DRAG HANDLE & HEADER */}
         <div 
            className="w-full flex flex-col items-center pt-2 pb-1 bg-zinc-900 border-b border-zinc-800/50 cursor-grab active:cursor-grabbing touch-none shrink-0"
            onClick={() => setIsTrackPanelExpanded(!isTrackPanelExpanded)}
            onTouchStart={(e) => { touchStartRef.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { 
                if (touchStartRef.current !== null) {
                    const diff = touchStartRef.current - e.changedTouches[0].clientY;
                    if (diff > 50 && !isTrackPanelExpanded) setIsTrackPanelExpanded(true); // Swipe Up
                    else if (diff < -50) {
                        if (isTrackPanelExpanded) {
                            setIsTrackPanelExpanded(false); // Swipe Down (Expanded -> Collapsed)
                        } else {
                            setIsTrackPanelOpen(false); // Swipe Down (Collapsed -> Closed)
                            if (currentStatsTrack) centerOnTrack(currentStatsTrack, false); // Recenter map without offset
                        }
                    }
                    touchStartRef.current = null;
                }
            }}
         >
            <SheetHandle className="mb-2" />
            <div className="w-full flex items-center justify-between px-4 pb-1">
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar mask-linear-fade">
                    {tracks.length > 1 ? (
                        <div className="flex items-center gap-1">
                            {tracks.map(t => (
                                <button
                                    key={t.id}
                                    onClick={(e) => { 
                                        e.stopPropagation(); 
                                        setFocusedTrackId(t.id); 
                                        centerOnTrack(t, true); // Added offset centering
                                    }}
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold border transition-all whitespace-nowrap ${focusedTrackId === t.id ? 'bg-zinc-800 border-zinc-600 text-white shadow-sm' : 'bg-transparent border-transparent text-zinc-500 hover:bg-zinc-800/50'}`}
                                >
                                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                                    <span>{t.name}</span>
                                </button>
                            ))}
                        </div>
                    ) : (
                         <div className="flex items-center gap-2">
                             {currentStatsTrack && <h2 className={`${PANEL_TITLE} ${isTrackPanelExpanded ? 'max-w-[210px]' : 'max-w-[70vw]'} truncate`}>{currentStatsTrack.name}</h2>}
                             {isTrackPanelExpanded && <button onClick={(e) => {
                                 e.stopPropagation();
                                 fileInputRef.current?.click();
                             }} className="p-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-400 hover:text-white transition-colors">
                                <Plus size={14} />
                             </button>}
                         </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <CloseButton label="Chiudi traccia" className="-my-1.5 -mr-2" onClick={(e) => {
                        e.stopPropagation();
                        setIsTrackPanelOpen(false);
                        if(currentStatsTrack) centerOnTrack(currentStatsTrack, false);
                    }} />
                </div>
            </div>
         </div>

         {/* CONTENT */}
         <div className={`flex-1 overflow-y-auto ${isTrackPanelExpanded ? 'p-4 space-y-4' : 'px-3 pt-1.5 pb-1 space-y-1.5'}`}>
            {currentStatsTrack && (
               <>
                 {/* GRID STATS - Optimized for Expanded/Collapsed */}
                 <div data-track-stats className={`grid ${isTrackPanelExpanded ? 'grid-cols-4 gap-2 mb-4' : 'grid-cols-5 gap-0'} transition-all duration-300`}>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 font-bold transition-all ${isTrackPanelExpanded ? 'text-xs mb-1' : 'text-[11px] whitespace-nowrap'}`}>Distanza</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {fmtNum(currentStatsTrack.stats.totalDistance)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">km</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 font-bold transition-all ${isTrackPanelExpanded ? 'text-xs mb-1' : 'text-[11px] whitespace-nowrap'}`}>Salita</span>
                        <span className={`font-bold text-orange-400 transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            {currentStatsTrack.stats.elevationUnknown || (noEle && !currentStatsTrack.stats.elevationGain) ? '–' : `+${Math.round(currentStatsTrack.stats.elevationGain)}`}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 font-bold transition-all ${isTrackPanelExpanded ? 'text-xs mb-1' : 'text-[11px] whitespace-nowrap'}`}>Tempo</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            {fmtDuration((currentStatsTrack.stats.totalTimeSeconds || 0) / 60)}
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50'}`}>
                        <span className={`text-zinc-500 font-bold transition-all flex items-center gap-1 ${isTrackPanelExpanded ? 'text-xs mb-1' : 'text-[11px] whitespace-nowrap'}`}>
                          <span>Quota max</span>
                          {isTrackPanelExpanded && gpxTrailAnalysis[currentStatsTrack.id]?.maxElevationSource === 'osm_peak' && (
                            <span className="text-[8px] px-1 py-0.2 rounded bg-orange-500/20 text-orange-400 border border-orange-500/40 font-mono" title={`Quota ufficiale Cima OSM: ${gpxTrailAnalysis[currentStatsTrack.id]?.summitName || 'Vetta'}`}>
                              ▲ OSM
                            </span>
                          )}
                        </span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {noEle && !currentStatsTrack.stats.maxElevation ? '–' : Math.round(currentStatsTrack.stats.maxElevation)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                        {isTrackPanelExpanded && gpxTrailAnalysis[currentStatsTrack.id]?.summitName && (
                          <span className="text-[9px] text-orange-400 font-medium truncate max-w-[110px] mt-0.5" title={gpxTrailAnalysis[currentStatsTrack.id]?.summitName}>
                            ▲ {gpxTrailAnalysis[currentStatsTrack.id]?.summitName}
                          </span>
                        )}
                    </div>
                    {!isTrackPanelExpanded && (
                      <div className="flex flex-col items-center justify-center p-0.5">
                        <span className="text-[11px] whitespace-nowrap font-bold text-zinc-500">Quota min</span>
                        <span className="text-xs font-bold text-white">
                          {noEle && !currentStatsTrack.stats.minElevation ? '–' : Math.round(currentStatsTrack.stats.minElevation)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                      </div>
                    )}
                 </div>

                 {/* EXTRA STATS (If Expanded) */}
                 {isTrackPanelExpanded && (
                     <div className="grid grid-cols-4 gap-2 animate-in fade-in slide-in-from-bottom-2">
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-xs text-zinc-500 font-bold">Pendenza Max</span>
                            <span className="text-sm font-bold text-orange-400">{steepest ? `${Math.abs(Math.round(steepest.max))}%` : '–'}</span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-xs text-zinc-500 font-bold">VAM</span>
                            <span className="text-sm font-bold text-white">{currentStatsTrack.stats.vam || '-'}<span className="text-[10px] font-normal text-zinc-500">m/h</span></span>
                        </div>
                         <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-xs text-zinc-500 font-bold">Discesa</span>
                            <span className="text-sm font-bold text-sky-400">-{Math.round(currentStatsTrack.stats.elevationLoss)}<span className="text-[10px] font-normal text-zinc-400">m</span></span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-xs text-zinc-500 font-bold">Velocità</span>
                            <span className="text-sm font-bold text-white">{fmtNum(currentStatsTrack.stats.avgSpeedKmh || 0)}<span className="text-[10px] font-normal text-zinc-500">km/h</span></span>
                        </div>
                     </div>
                 )}
                 
                 {/* Modifica della traccia (inverti, taglia, unisci, punti): solo a scheda aperta del tutto (richiesta del 25/12/2026),
                     o finché si sta tagliando o unendo */}
                 {(isTrackPanelExpanded || trackEditActive) && trackEditBar}

                 {/* INTERACTIVE CHART (KOMOOT SLOPE-COLORED OR CLASSIC) */}
                 {/* Durante l'anteprima di «Ripara» il profilo lascia il posto alla scelta: conta la mappa */}
                 {(isTrackPanelExpanded || trackEditActive !== 'repair') && <div className="space-y-2">
                   {isTrackPanelExpanded && <div className="flex items-center justify-between px-0.5">
                     <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                       <TrendingUp size={12} className="text-orange-500" /> Profilo altimetrico
                     </span>
                     <button
                       type="button"
                       onClick={() => setColorChartBySlope(prev => !prev)}
                       className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                         colorChartBySlope
                           ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                           : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                       }`}
                       title="Attiva/Disattiva colorazione per pendenza in stile Komoot"
                     >
                       {colorChartBySlope ? 'Colori: sì' : 'Colori: no'}
                     </button>
                   </div>}

                   {/* Dito sul profilo: i pulsanti a destra spariscono e tornano quando si stacca (docs/regole-interazione.md).
                       Il punto resta scelto anche dopo: serve a «Taglia» */}
                   <RouteProfile
                     points={currentStatsTrack.points}
                     totalSeconds={currentStatsTrack.stats.totalTimeSeconds || 0}
                     heightClass={isTrackPanelExpanded ? 'h-48' : 'h-[7.75rem]'}
                     compact={!isTrackPanelExpanded}
                     colored={colorChartBySlope}
                     index={hoveredTrackIndex}
                     onIndex={setHoveredTrackIndex}
                     onHover={p => setProfileTouching(!!p)}
                     pair={pairTrackIndex}
                     onPair={trackEditActive ? undefined : setPairTrackIndex}
                     climb={climb}
                     places={places}
                     favorites={favorites}
                   />
                   {/* Pulsanti solo a scheda intera, sotto il profilo: nella ridotta bastano le dita (proprietario, 27/12/2026).
                       Mentre si taglia conta un punto solo: niente confronto */}
                   {isTrackPanelExpanded && (
                     <div className={GRID}>
                       {!trackEditActive && <div data-tour="track-compare" className="grid"><Tile label="Confronta due punti" icon={<MoveHorizontal size={18} className="shrink-0" />} on={pairing} onToggle={togglePair} /></div>}
                       <div data-tour="track-places" className="grid"><Tile label="Punti sul percorso" icon={<Mountain size={18} className="shrink-0" />} on={showPlaces} onToggle={() => setShowPlaces(v => !v)} /></div>
                     </div>
                   )}
                 </div>}

                 {/* Copia nuova da salvare o mandare: il file di partenza non si tocca */}
                 {isTrackPanelExpanded && !trackEditActive && (
                   <button type="button" data-tour="track-export" onClick={() => exportTrack(track!)} className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-bold text-zinc-200 active:bg-zinc-700">
                     <Download size={14} className="text-orange-400" /> Esporta GPX{mine.length ? ` con ${mine.length} ${mine.length === 1 ? 'punto' : 'punti'}` : ''}
                   </button>
                 )}

                 {/* Il resto solo a scheda intera: ridotta mostra dati e profilo (richiesta del 27/12/2026) */}
                 {isTrackPanelExpanded && <>
                 {line && line.length > 1 && <TrackFacts track={track!} line={line} steepest={steepest} pois={allPois} operator={mobileOperator} departureDate={gpxWeatherDepartureDate} departureTime={gpxWeatherDepartureTime} speeds={walkSpeeds} />}
                 {/* --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI TIPOLOGIA PERCORSO, SUPERFICIE, DIFFICOLTÀ SAC & CIME OSM --- */}
                 <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-3">
                   <div className="flex items-center justify-between gap-2 flex-wrap">
                     <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                       <Footprints size={13} className="text-orange-500" /> Analisi Fondo, Sentiero & Difficoltà SAC
                     </span>

                     <div className="flex items-center gap-1.5">
                       {gpxTrailAnalysis[currentStatsTrack.id] && (() => {
                         const analysis = gpxTrailAnalysis[currentStatsTrack.id];
                         const gradeColors =
                           analysis.overallSacScale === 'T1'
                             ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                             : analysis.overallSacScale === 'T2'
                             ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                             : analysis.overallSacScale === 'T3'
                             ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                             : 'bg-red-500/20 border-red-500/50 text-red-300';
                         return (
                           <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${gradeColors}`}>
                             CAI {analysis.overallCaiGrade} · SAC {analysis.overallSacScale}
                           </span>
                         );
                       })()}
                       <button
                         type="button"
                         onClick={() => runGpxTrailAnalysis(currentStatsTrack)}
                         disabled={isLoadingTrailAnalysis}
                         className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
                         title="Ricalcola analisi cartografica OSM di sentieri, superfici e cime"
                       >
                         {isLoadingTrailAnalysis ? '...' : 'Aggiorna'}
                       </button>
                     </div>
                   </div>

                   {isLoadingTrailAnalysis && !gpxTrailAnalysis[currentStatsTrack.id] ? (
                     <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                       <Loader2 size={14} className="animate-spin text-orange-500" />
                       <span>Analisi cartografica OSM di sentieri, superfici, grado SAC e cime...</span>
                     </div>
                   ) : gpxTrailAnalysis[currentStatsTrack.id] ? (() => {
                     const analysis = gpxTrailAnalysis[currentStatsTrack.id];
                     return (
                         <div className="space-y-3">
                           {/* Descrizione sintetica difficoltà + eventuale avviso Via Ferrata / Tratto Attrezzato */}
                           <div className="flex flex-col gap-1.5">
                             <div className="text-[11px] text-zinc-300 font-medium flex items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800/90 rounded-xl px-2.5 py-1.5">
                               <span>{analysis.overallDifficultyLabel}</span>
                               <div className="flex items-center gap-1 text-[9px] font-mono text-zinc-400 shrink-0">
                                 <span>T1:{analysis.sacDistribution.t1Pct}%</span>
                                 <span>·</span>
                                 <span>T2:{analysis.sacDistribution.t2Pct}%</span>
                                 <span>·</span>
                                 <span className="text-orange-400">T3:{analysis.sacDistribution.t3Pct}%</span>
                                 {analysis.sacDistribution.t4PlusPct > 0 && (
                                   <>
                                     <span>·</span>
                                     <span className="text-red-400 font-bold">T4+:{analysis.sacDistribution.t4PlusPct}%</span>
                                   </>
                                 )}
                               </div>
                             </div>

                             {analysis.hasViaFerrataOrAssisted && (
                               <div className="px-2.5 py-1.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-[11px] font-semibold flex items-center gap-2">
                                 <AlertCircle size={14} className="text-red-400 shrink-0" />
                                 <span>Attenzione: Rilevati tratti attrezzati / Via Ferrata sul percorso (richiesto kit ferrata/casco).</span>
                               </div>
                             )}
                           </div>

                           {/* Cime e Valichi Ufficiali OSM Rilevati lungo la Traccia (con Quota Cartografica Calibrata) */}
                           {analysis.detectedPeaks.length > 0 && (
                             <div className="space-y-1.5">
                               <div className="flex items-center justify-between text-xs text-zinc-400 font-bold">
                                 <span className="flex items-center gap-1">
                                   <Mountain size={12} className="text-orange-400" /> Cime & Valichi Cartografici sul Percorso
                                 </span>
                                 <span className="text-[9px] font-mono text-emerald-400 normal-case">
                                   Quota allineata a mappa OSM
                                 </span>
                               </div>
                               <div className="flex flex-wrap gap-1.5">
                                 {analysis.detectedPeaks.map(pk => (
                                   <button
                                     key={pk.id}
                                     type="button"
                                     onClick={() => {
                                       setHoveredTrackIndex(pk.pointIndex);
                                       if (mapRef.current) {
                                         mapRef.current.panTo([pk.lng, pk.lat]);
                                       }
                                     }}
                                     className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-left transition-colors cursor-pointer flex items-center gap-2"
                                     title={`Tocca per centrare ${pk.name} (${pk.ele} m) su mappa e profilo altimetrico`}
                                   >
                                     <span className={`text-xs font-bold ${pk.kind === 'peak' ? 'text-orange-400' : 'text-cyan-400'}`}>
                                       {pk.kind === 'peak' ? '▲' : '⛌'}
                                     </span>
                                     <div>
                                       <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                                         <span>{pk.name}</span>
                                         <span className="font-mono text-orange-400">{pk.ele} m</span>
                                       </div>
                                       <div className="text-[9px] font-mono text-zinc-400">
                                         km {fmtNum(pk.distKm)}
                                         {Math.abs(pk.ele - pk.rawGpxEle) >= 3 && (
                                           <span className="text-zinc-500 ml-1">
                                             (GPX grezzo: {pk.rawGpxEle} m → Mappa: {pk.ele} m)
                                           </span>
                                         )}
                                       </div>
                                     </div>
                                   </button>
                                 ))}
                               </div>
                             </div>
                           )}

                           {/* 1. Tipologia di Percorso (Waytypes Komoot) */}
                           <div className="space-y-1.5">
                             <div className="text-xs font-bold text-zinc-400">
                               Tipologia di Percorso (Waytypes)
                             </div>
                             <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden flex">
                               {analysis.waytypes.alpinePathPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.alpinePathPct}%` }}
                                   className="bg-orange-500 h-full"
                                   title={`Sentiero Alpino / Singletrack: ${analysis.waytypes.alpinePathPct}% (${fmtNum(analysis.waytypes.alpinePathKm)} km)`}
                                 />
                               )}
                               {analysis.waytypes.hikingPathPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.hikingPathPct}%` }}
                                   className="bg-emerald-500 h-full"
                                   title={`Sentiero Escursionistico / Mulattiera: ${analysis.waytypes.hikingPathPct}% (${fmtNum(analysis.waytypes.hikingPathKm)} km)`}
                                 />
                               )}
                               {analysis.waytypes.forestTrackPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.forestTrackPct}%` }}
                                   className="bg-amber-500 h-full"
                                   title={`Strada Forestale / Carrareccia: ${analysis.waytypes.forestTrackPct}% (${fmtNum(analysis.waytypes.forestTrackKm)} km)`}
                                 />
                               )}
                               {analysis.waytypes.pavedRoadPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.pavedRoadPct}%` }}
                                   className="bg-sky-500 h-full"
                                   title={`Strada Asfaltata / Secondaria: ${analysis.waytypes.pavedRoadPct}% (${fmtNum(analysis.waytypes.pavedRoadKm)} km)`}
                                 />
                               )}
                             </div>
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[9px] font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                                 <span className="truncate">Sent. Alpino {analysis.waytypes.alpinePathPct}% ({fmtNum(analysis.waytypes.alpinePathKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                 <span className="truncate">Sentiero {analysis.waytypes.hikingPathPct}% ({fmtNum(analysis.waytypes.hikingPathKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                 <span className="truncate">Forestale {analysis.waytypes.forestTrackPct}% ({fmtNum(analysis.waytypes.forestTrackKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                                 <span className="truncate">Asfalto {analysis.waytypes.pavedRoadPct}% ({fmtNum(analysis.waytypes.pavedRoadKm)} km)</span>
                               </div>
                             </div>
                           </div>

                           {/* 2. Tipologia di Fondo / Superficie (Surfaces Komoot) */}
                           <div className="space-y-1.5">
                             <div className="text-xs font-bold text-zinc-400">
                               Tipologia di Superficie (Fondo)
                             </div>
                             <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden flex">
                               {analysis.surfaces.rockScreePct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.rockScreePct}%` }}
                                   className="bg-rose-500 h-full"
                                   title={`Roccia / Pietraia / Ghiaione: ${analysis.surfaces.rockScreePct}% (${fmtNum(analysis.surfaces.rockScreeKm)} km)`}
                                 />
                               )}
                               {analysis.surfaces.naturalEarthPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.naturalEarthPct}%` }}
                                   className="bg-emerald-500 h-full"
                                   title={`Fondo Naturale / Terra & Radici: ${analysis.surfaces.naturalEarthPct}% (${fmtNum(analysis.surfaces.naturalEarthKm)} km)`}
                                 />
                               )}
                               {analysis.surfaces.gravelCompactedPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.gravelCompactedPct}%` }}
                                   className="bg-yellow-500 h-full"
                                   title={`Ghiaia / Sterrato Compatto: ${analysis.surfaces.gravelCompactedPct}% (${fmtNum(analysis.surfaces.gravelCompactedKm)} km)`}
                                 />
                               )}
                               {analysis.surfaces.asphaltPavedPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.asphaltPavedPct}%` }}
                                   className="bg-indigo-400 h-full"
                                   title={`Asfalto / Lastricato: ${analysis.surfaces.asphaltPavedPct}% (${fmtNum(analysis.surfaces.asphaltPavedKm)} km)`}
                                 />
                               )}
                             </div>
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[9px] font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                 <span className="truncate">Roccia/Pietraia {analysis.surfaces.rockScreePct}% ({fmtNum(analysis.surfaces.rockScreeKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                 <span className="truncate">Terra/Sentiero {analysis.surfaces.naturalEarthPct}% ({fmtNum(analysis.surfaces.naturalEarthKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-yellow-500 shrink-0" />
                                 <span className="truncate">Sterrato/Ghiaia {analysis.surfaces.gravelCompactedPct}% ({fmtNum(analysis.surfaces.gravelCompactedKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
                                 <span className="truncate">Asfalto/Pietra {analysis.surfaces.asphaltPavedPct}% ({fmtNum(analysis.surfaces.asphaltPavedKm)} km)</span>
                               </div>
                             </div>
                           </div>
                         </div>
                       );
                     })() : (
                       <div className="flex items-center justify-between text-xs text-zinc-400 py-1.5">
                         <span>Tocca "Aggiorna" per avviare l'analisi del percorso.</span>
                         <button
                           type="button"
                           onClick={() => runGpxTrailAnalysis(currentStatsTrack)}
                           className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-bold cursor-pointer"
                         >
                           Analizza Percorso
                         </button>
                       </div>
                     )}
                   </div>

                 {/* --- [MODULAR FEATURE 1] GPX WEATHER WATCH PANEL (CON SELETTORE DATA E ORA DI PARTENZA + CACHE OFFLINE) --- */}
                 {(!isOffline || Boolean(gpxWeatherWatch[currentStatsTrack.id])) && (
                   <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                     <div className="flex items-center justify-between gap-2 flex-wrap">
                       <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                         <CloudSun size={13} className="text-orange-500" /> GPX Weather Watch (Meteo sul Tracciato)
                       </span>
                       {gpxWeatherWatch[currentStatsTrack.id] && (
                         <span className="text-[10px] font-mono text-blue-300 bg-blue-950/60 border border-blue-800/50 px-2 py-0.5 rounded-md">
                           0° Termico: {gpxWeatherWatch[currentStatsTrack.id].freezingLevel} m
                         </span>
                       )}
                     </div>

                     {/* Selettore Data e Ora di Partenza (layout compatto originario con input di testo per apertura tastiera come nella ricerca) */}
                     <div className="flex items-center justify-between gap-2 bg-zinc-900/80 border border-zinc-800/80 rounded-xl px-2.5 py-1.5 flex-wrap">
                       <div className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-300">
                         <Calendar size={12} className="text-orange-400 shrink-0" />
                         <span>Partenza:</span>
                       </div>
                       <div className="flex items-center gap-1.5 flex-wrap">
                         <input
                           type="text"
                           value={gpxDateDraft}
                           onChange={e => {
                             const val = e.target.value;
                             setGpxDateDraft(val);
                             const parsed = tryParseIsoDate(val);
                             if (parsed) {
                               setGpxWeatherDepartureDate(parsed);
                             }
                           }}
                           onBlur={e => commitGpxDateDraft(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               commitGpxDateDraft((e.target as HTMLInputElement).value);
                               (e.target as HTMLInputElement).blur();
                             }
                           }}
                           placeholder="GG/MM/AAAA"
                           className="w-[92px] bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-center"
                           title="Data di partenza (GG/MM/AAAA)"
                         />
                         <input
                           type="text"
                           value={gpxTimeDraft}
                           onChange={e => {
                             const val = e.target.value;
                             setGpxTimeDraft(val);
                             const match = val.trim().match(/^(\d{1,2}):(\d{2})$/);
                             if (match) {
                               const hh = parseInt(match[1], 10);
                               const mm = parseInt(match[2], 10);
                               if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
                                 setGpxWeatherDepartureTime(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
                               }
                             }
                           }}
                           onBlur={e => commitGpxTimeDraft(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               commitGpxTimeDraft((e.target as HTMLInputElement).value);
                               (e.target as HTMLInputElement).blur();
                             }
                           }}
                           placeholder="OO:MM"
                           className="w-[62px] bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-center"
                           title="Ora di partenza (OO:MM)"
                         />
                         <button
                           type="button"
                           onClick={() => {
                             const now = new Date();
                             setGpxWeatherDepartureDate(
                               `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                             );
                             setGpxWeatherDepartureTime(
                               `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
                             );
                           }}
                           className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold text-orange-400 border border-zinc-700 transition-colors cursor-pointer"
                           title="Imposta data e ora attuali"
                         >
                           Adesso
                         </button>
                       </div>
                     </div>

                     {isLoadingGpxWeather ? (
                       <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                         <Loader2 size={14} className="animate-spin text-orange-500" />
                         <span>Calcolo meteo orario per Partenza, Quota Max e Arrivo...</span>
                       </div>
                     ) : gpxWeatherWatch[currentStatsTrack.id] ? (
                       <>
                         {/* Alert Badges */}
                         <div className="space-y-1">
                           {gpxWeatherWatch[currentStatsTrack.id].alerts.map((al, i) => (
                             <div
                               key={i}
                               className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${
                                 al.level === 'danger'
                                   ? 'bg-red-950/50 border-red-500/50 text-red-300'
                                   : al.level === 'warn'
                                   ? 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                                   : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                               }`}
                             >
                               <AlertCircle size={13} className="shrink-0" />
                               <span>{al.message}</span>
                             </div>
                           ))}
                         </div>

                         {/* 3 Key Checkpoints con Orario Stimato di Passaggio */}
                         <div className="grid grid-cols-3 gap-2">
                           {gpxWeatherWatch[currentStatsTrack.id].checkpoints.map((cp, idx) => (
                             <button
                               key={idx}
                               onClick={() => {
                                 setHoveredTrackIndex(cp.pointIndex);
                                 if (mapRef.current) {
                                   mapRef.current.panTo([cp.lng, cp.lat]);
                                 }
                               }}
                               className="bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 rounded-xl p-2 text-left transition-colors cursor-pointer"
                               title="Tocca per evidenziare questo punto sulla mappa e sul grafico"
                             >
                               <div className="flex items-center justify-between gap-1 mb-0.5">
                                 <span className="text-xs font-bold text-zinc-400 truncate">
                                   {cp.label}
                                 </span>
                                 <span className="text-[9px] font-mono text-orange-400">{cp.ele} m</span>
                               </div>
                               {cp.passageTime && (
                                 <div className="text-[9px] font-mono text-emerald-400/90 mb-1 flex items-center gap-1">
                                   <Clock size={9} className="shrink-0" />
                                   <span>ore {cp.passageTime}</span>
                                 </div>
                               )}
                               <div className="flex items-center gap-1.5">
                                 {getWeatherIcon(cp.weatherCode, cp.night)}
                                 <span className="text-xs font-bold text-white">{cp.temp}°C</span>
                               </div>
                               <div className="text-[9px] font-mono text-zinc-400 mt-1 flex items-center justify-between">
                                 <span>Vento {cp.windGusts} km/h</span>
                                 {cp.precipProb > 0 && <span className="text-blue-400">{cp.precipProb}%</span>}
                               </div>
                             </button>
                           ))}
                         </div>
                       </>
                     ) : null}
                   </div>
                 )}
                 </>}
               </>
            )}
         </div>
      </div>
    </>
  );
}

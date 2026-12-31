// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import RouteProfile from './RouteProfile';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Mountain, Info, Loader2, AlertCircle, Plus, Key, Footprints, Activity, CloudSun, Navigation } from 'lucide-react';
import WeatherPassages from './WeatherPassages.tsx';
import { InfoButton, NEEDS_NET, PANEL_TITLE, SheetHeader } from './PanelUi.tsx';
import { TrackPoint, LoadedTrack, GpxWeatherWatchData } from '../services/trackTypes.ts';
import { candidatesNear, ownCandidate, placesAlong, thinOnMap, type ProfilePlace } from '../services/profilePlaces.ts';
import { mergeWaypoints, samePlace, withKnownPois } from '../services/trackWaypoints.ts';
import { ProMarker } from '../services/mainMap.ts';
import { createCustomIcon } from '../services/mapIcons.ts';
import { distsOf, elesUnknown, fullPoints, measuredVam } from '../services/trackEdit.ts';
import { segmentsOnTrailGraph } from '../services/trailRouting.ts';
import { gradeSourceNote } from '../utils/gradeNote.ts';
import { climbBetween } from '../utils/climb.ts';
import { useProfilePlaces } from '../hooks/useProfilePlaces.ts';
import { useSheetDrag, type SheetSize } from '../hooks/useSheetDrag.ts';
import { openNumbers, smallNumbers, type Arrange, type TrackNumber } from '../services/layoutChoices.ts';
import { trackSheetHeight } from '../utils/sheetHeight.ts';
import { lineKey } from '../utils/routeMarks.ts';
import type { POI } from '../types.ts';
import TrackFacts from './TrackFacts.tsx';
import TrackNumberCell from './TrackNumberCell.tsx';
import { steepestStretch } from '../services/trackFacts.ts';
import type { NetworkId } from '../services/signalModel.ts';
import type { useRecorder } from '../hooks/useRecorder.ts';
import DepartureFields from './DepartureFields.tsx';
import { shortDay } from '../services/departure.ts';
import { savedAtLabel } from './SavedWeatherNote.tsx';
import type { TrackEditMode } from './TrackEditBar.tsx';

export interface TrackPanelProps {
  /** Numeri scelti in Impostazioni › Aspetto */
  numbersChoice: Arrange<TrackNumber>;
  mobileOperator: NetworkId | '';
  gpxWeatherDepartureDate: string;
  gpxWeatherDepartureTime: string;
  exportTrack: (t: LoadedTrack) => void;
  gpxWeatherError: string | null;
  walkSpeeds: { horizKmh: number; ascentMh: number };
  recorder: Pick<ReturnType<typeof useRecorder>, 'available' | 'status' | 'start' | 'unfollow'>;
  allPois: POI[];
  isMapReady: boolean;
  favorites: Set<string>;
  selectedPoiId?: string;
  setRoutePinIds: (update: (old: Set<string>) => Set<string>) => void;
  openPoiCardRef: { current: (poi: POI, map: any) => void };
  pairTrackIndex: number | null;
  setPairTrackIndex: (i: number | null) => void;
  trackEditBar: any;
  centerOnTrack: (track: LoadedTrack, withOffset?: boolean) => void;
  currentStatsTrack: any;
  fileInputRef: any;
  focusedTrackId: any;
  gpxTrailAnalysis: any;
  gpxWeatherWatch: Record<string, GpxWeatherWatchData>;
  hoveredTrackIndex: any;
  isLoadingGpxWeather: any;
  isLoadingTrailAnalysis: any;
  isOffline: any;
  isTrackPanelExpanded: any;
  trackEditActive: TrackEditMode;
  isTrackPanelOpen: any;
  mapRef: any;
  runGpxTrailAnalysis: any;
  setFocusedTrackId: any;
  setGpxWeatherDepartureDate: any;
  setGpxWeatherDepartureTime: any;
  setHoveredTrackIndex: any;
  setProfileTouching: (v: boolean) => void;
  trackSize: SheetSize;
  setTrackSize: (s: SheetSize) => void;
  setIsTrackPanelOpen: any;
  tracks: any;
}

const NO_PLACES: ProfilePlace[] = [];

export default function TrackPanel(props: TrackPanelProps) {
  const { numbersChoice, walkSpeeds, recorder, gpxWeatherError, mobileOperator, gpxWeatherDepartureDate, gpxWeatherDepartureTime, exportTrack, allPois, isMapReady, favorites, selectedPoiId, setRoutePinIds, openPoiCardRef, pairTrackIndex, setPairTrackIndex, setProfileTouching, trackEditActive, trackEditBar, centerOnTrack, currentStatsTrack, fileInputRef, focusedTrackId, gpxTrailAnalysis, gpxWeatherWatch, hoveredTrackIndex, isLoadingGpxWeather, isLoadingTrailAnalysis, isOffline, isTrackPanelExpanded, isTrackPanelOpen, mapRef, runGpxTrailAnalysis, setFocusedTrackId, setGpxWeatherDepartureDate, setGpxWeatherDepartureTime, setHoveredTrackIndex, trackSize, setTrackSize, setIsTrackPanelOpen, tracks } = props;
  const track: LoadedTrack | null = currentStatsTrack;
  const following = !!track && recorder.status.route?.id === track.id;
  const [showPlaces] = useProfilePlaces();
  const drag = useSheetDrag(trackSize, setTrackSize, 58, trackSheetHeight);
  // I conti lungo il percorso (circa 100 ms su una traccia vera) partono a scheda ferma: prima la bloccavano mentre si allargava
  const [factsReady, setFactsReady] = useState(false);
  useEffect(() => { if (!isTrackPanelExpanded) { setFactsReady(false); return; } const t = setTimeout(() => setFactsReady(true), 240); return () => clearTimeout(t); }, [isTrackPanelExpanded]);
  // Mentre la scheda sale ha già la sua altezza: se l'ultima volta era più grande, si accorcerebbe salendo (difetto 240)
  const open = isTrackPanelOpen && tracks.length > 0, [arrived, setArrived] = useState(false);
  useEffect(() => { if (!open) { setArrived(false); return; } const t = setTimeout(() => setArrived(true), 320); return () => clearTimeout(t); }, [open]);

  // Traccia intera, non i 400 punti del disegno: stessa salita della scheda e chilometro giusto per i punti
  const pairing = pairTrackIndex != null;
  // GPX senza quote (tutte a 0) o percorso senza rilievo: niente numeri inventati
  const noEle = useMemo(() => !!track && elesUnknown(track), [track?.points, track?.stats]);
  // Punti dentro il GPX: sulla mappa sempre, per ogni traccia visibile; sul profilo quelli della traccia scelta
  const own = useMemo(() => withKnownPois(mergeWaypoints(...(tracks as LoadedTrack[]).filter(t => !t.hidden).map(t => t.waypoints)), allPois), [tracks, allPois]);
  const mine = useMemo(() => withKnownPois(track?.waypoints ?? [], allPois), [track?.waypoints, allPois]);
  const needLine = !!track && (pairing || showPlaces || mine.length > 0 || isTrackPanelExpanded || smallNumbers(numbersChoice).includes('slope'));
  const line = useMemo(() => {
    if (!needLine || !track) return null;
    const full = fullPoints(track), dists = distsOf(full);
    // I percorsi in linea retta hanno i km allungati (stima delle curve): si usano quelli del profilo
    const total = track.points[track.points.length - 1]?.dist ?? 0, k = dists.length && dists[dists.length - 1] > 0 ? total / dists[dists.length - 1] : 1;
    const scale = Math.abs(k - 1) < 1e-6 ? 1 : k;
    return full.map((p, i) => ({ lat: p.lat, lng: p.lng, ele: noEle ? NaN : p.ele, dist: dists[i] * scale }));
  }, [needLine, noEle, track?.latlngs, track?.eles, track?.eles ? null : track?.points]);
  const findSegments = useCallback(() => segmentsOnTrailGraph(line ?? []), [line]);
  const climb = useMemo(() => (pairing && line && !noEle ? climbBetween(line.map(p => p.ele), line.map(p => p.dist)) : undefined), [pairing, line, noEle]);

  const watch = track ? gpxWeatherWatch[track.id] : undefined;
  const watchIsForDeparture = watch?.departureDate === gpxWeatherDepartureDate && watch?.departureTime === gpxWeatherDepartureTime;
  const numbers = isTrackPanelExpanded ? openNumbers(numbersChoice) : smallNumbers(numbersChoice);
  // Serve al numero della pendenza, anche nella scheda ridotta, e sempre alla riga «Più ripido» di quella aperta
  const showSlope = isTrackPanelExpanded || numbers.includes('slope');
  const steepest = useMemo(() => (showSlope && line ? steepestStretch(line) : null), [showSlope, line]);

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

  /** Un numero della traccia. `big`: i primi della scheda aperta */
  const trackNumber = (id: TrackNumber, big: boolean) => {
    const st = track!.stats, open = isTrackPanelExpanded, vam = id === 'vam' ? measuredVam(st) : null;
    // Senza quote «–», non uno zero inventato
    const meters = (v: number, sign = '') => (noEle && !v ? '–' : `${Math.round(v) ? sign : ''}${Math.round(v)}`);
    const [value, unit] = {
      distance: () => [fmtNum(st.totalDistance), 'km'],
      up: () => [st.elevationUnknown ? '–' : meters(st.elevationGain, '+'), 'm'],
      time: () => [fmtDuration((st.totalTimeSeconds || 0) / 60)],
      max: () => [meters(st.maxElevation), 'm'],
      min: () => [meters(st.minElevation), 'm'],
      slope: () => [steepest ? `${Math.abs(Math.round(steepest.max))}%` : '–'],
      vam: () => (vam ? [`${vam}`, 'm/h'] : ['–']),
      down: () => [st.elevationUnknown ? '–' : meters(st.elevationLoss, '-'), 'm'],
      speed: () => [fmtNum(st.avgSpeedKmh || 0), 'km/h'],
    }[id]();
    // La spiegazione dei numeri sta accanto alla VAM; senza la VAM, accanto all'ultimo
    const info = open && id === (numbers.includes('vam') ? 'vam' : numbers[numbers.length - 1]);
    return (
      <TrackNumberCell key={id} id={id} value={value} unit={unit} size={!open ? 'small' : big ? 'big' : 'plain'}
        extra={<>
          {id === 'max' && isTrackPanelExpanded && gpxTrailAnalysis[currentStatsTrack.id]?.maxElevationSource === 'osm_peak' && (
            <span className="text-2xs px-1 py-0.2 rounded-md bg-orange-500/15 text-orange-400 border border-orange-500/50 font-mono" title={`Quota ufficiale Cima OSM: ${gpxTrailAnalysis[currentStatsTrack.id]?.summitName || 'Vetta'}`}>
              ▲ OSM
            </span>
          )}
          {info && <InfoButton id="trackNumbers" className="-my-3.5 -ml-1 -mr-4" />}
        </>}
        below={id === 'max' && open && gpxTrailAnalysis[currentStatsTrack.id]?.summitName && (
          <span className="text-2xs text-orange-400 font-medium truncate max-w-[110px] mt-0.5" title={gpxTrailAnalysis[currentStatsTrack.id]?.summitName}>
            ▲ {gpxTrailAnalysis[currentStatsTrack.id]?.summitName}
          </span>
        )} />
    );
  };

  return (
    <>
      <div data-sheet-box data-track-sheet={trackSize} className={`fixed bottom-0 left-0 right-0 z-[5500] bg-zinc-900 border-t border-zinc-800 shadow-2xl transition-[transform,visibility] duration-300 ease-out flex flex-col ${open ? '' : 'invisible translate-y-full'}`}>
         
         {/* DRAG HANDLE & HEADER */}
         <SheetHeader
            as="div"
            className="border-b border-zinc-800/50 bg-zinc-900"
            closeLabel="Chiudi traccia"
            onClose={() => {
              setIsTrackPanelOpen(false);
              if (currentStatsTrack) centerOnTrack(currentStatsTrack, false);
            }}
            grip={{ ...drag.handle, onClick: () => { if (drag.tapped()) setTrackSize(trackSize === 'third' ? 'mid' : 'third'); } }}
         >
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
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-2xs font-bold border transition-all whitespace-nowrap ${focusedTrackId === t.id ? 'bg-zinc-800 border-zinc-600 text-white shadow-sm' : 'bg-transparent border-transparent text-zinc-500 hover:bg-zinc-800/50'}`}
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
                             }} className="p-1 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-zinc-400 hover:text-white transition-colors">
                                <Plus size={14} />
                             </button>}
                         </div>
                    )}
                </div>
         </SheetHeader>

         {/* CONTENT */}
         <div ref={drag.area} style={arrived ? drag.style : { ...drag.style, transition: 'none' }} className={`shrink-0 overflow-y-auto overscroll-contain ${trackSize === 'low' && !drag.dragging ? 'hidden' : ''} ${isTrackPanelExpanded ? 'px-4 py-3 space-y-3' : 'px-3 pt-1.5 pb-1 space-y-1.5'}`}>
            {currentStatsTrack && (
               <>
                 {/* Numeri scelti in Impostazioni › Aspetto: scheda ridotta i primi cinque, aperta tutti, coi primi quattro più grandi */}
                 {numbers.length > 0 && (
                   <div data-track-stats className={`grid ${isTrackPanelExpanded ? 'grid-cols-4 gap-1.5 mb-1.5' : 'gap-0'} transition-all duration-300`} style={isTrackPanelExpanded ? undefined : { gridTemplateColumns: `repeat(${numbers.length}, minmax(0, 1fr))` }}>
                     {(isTrackPanelExpanded ? numbers.slice(0, 4) : numbers).map(id => trackNumber(id, true))}
                   </div>
                 )}
                 {isTrackPanelExpanded && numbers.length > 4 && (
                   <div data-track-stats-more className="grid grid-cols-4 gap-1.5 animate-in fade-in slide-in-from-bottom-2">
                     {numbers.slice(4).map(id => trackNumber(id, false))}
                   </div>
                 )}

                 {/* Modifica della traccia (inverti, taglia, unisci, punti): solo a scheda aperta del tutto (richiesta del 25/12/2026),
                     o finché si sta tagliando o unendo */}
                 {(isTrackPanelExpanded || trackEditActive) && trackEditBar}

                 {/* INTERACTIVE CHART (KOMOOT SLOPE-COLORED OR CLASSIC) */}
                 {/* Durante l'anteprima di «Ripara» il profilo lascia il posto alla scelta: conta la mappa */}
                 {(isTrackPanelExpanded || trackEditActive !== 'repair') && <div className="space-y-2">
                   {/* Dito sul profilo: i pulsanti a destra spariscono e tornano quando si stacca (docs/regole-interazione.md).
                       Il punto resta scelto anche dopo: serve a «Taglia» */}
                   <RouteProfile
                     points={currentStatsTrack.points}
                     totalSeconds={currentStatsTrack.stats.totalTimeSeconds || 0}
                     heightClass={trackSize === 'full' ? 'h-48' : isTrackPanelExpanded ? 'h-36' : 'h-[7.75rem]'}
                     compact={!isTrackPanelExpanded}
                     segments={track?.plan?.key === lineKey(currentStatsTrack.latlngs) ? track.plan.segments : undefined}
                     findSegments={findSegments}
                     index={hoveredTrackIndex}
                     onIndex={setHoveredTrackIndex}
                     onHover={p => setProfileTouching(!!p)}
                     pair={pairTrackIndex}
                     onPair={trackEditActive ? undefined : setPairTrackIndex}
                     climb={climb}
                     places={places}
                     favorites={favorites}
                   />
                 </div>}

                 {/* Seguire vuol dire anche registrare: l'avviso fuori percorso deve funzionare a schermo spento (richiesta 26) */}
                 {isTrackPanelExpanded && !trackEditActive && recorder.available && track && recorder.status.state !== 'stopped' && (
                   <button type="button" data-track-follow data-tour="track-follow" onClick={() => (following ? recorder.unfollow() : recorder.start(track))} className="flex touch min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-400 active:bg-emerald-700">
                     <Navigation size={14} className="text-emerald-400" /> {following ? 'Smetti di seguire' : recorder.status.state === 'none' ? 'Segui e registra' : 'Segui questo percorso'}
                   </button>
                 )}

                 {/* Copia nuova da salvare o mandare: il file di partenza non si tocca */}
                 {isTrackPanelExpanded && !trackEditActive && (
                   <button type="button" data-tour="track-export" onClick={() => exportTrack(track!)} className="flex touch min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-bold text-zinc-200 active:bg-zinc-700">
                     <Download size={14} className="text-orange-400" /> Esporta GPX{mine.length ? ` con ${mine.length} ${mine.length === 1 ? 'punto' : 'punti'}` : ''}
                   </button>
                 )}

                 {/* Il resto solo a scheda intera: ridotta mostra dati e profilo (richiesta del 27/12/2026) */}
                 {isTrackPanelExpanded && <>
                 {factsReady && line && line.length > 1 && <TrackFacts track={track!} line={line} steepest={steepest} pois={allPois} operator={mobileOperator} departureDate={gpxWeatherDepartureDate} departureTime={gpxWeatherDepartureTime} speeds={walkSpeeds} />}
                 {/* --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI TIPOLOGIA PERCORSO, SUPERFICIE, DIFFICOLTÀ SAC & CIME OSM --- */}
                 <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-3">
                   <div className="flex items-center justify-between gap-2 flex-wrap">
                     <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                       <Footprints size={13} className="text-orange-400" /> Analisi Fondo, Sentiero & Difficoltà SAC
                       <InfoButton id="grade" className="-my-3 -ml-2" />
                     </span>

                     <div className="flex items-center gap-1.5">
                       {gpxTrailAnalysis[currentStatsTrack.id] && (() => {
                         const analysis = gpxTrailAnalysis[currentStatsTrack.id];
                         const gradeColors =
                           analysis.overallSacScale === 'T1'
                             ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-400'
                             : analysis.overallSacScale === 'T2'
                             ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                             : analysis.overallSacScale === 'T3'
                             ? 'bg-orange-500/15 border-orange-500/50 text-orange-400'
                             : 'bg-red-500/20 border-red-500/50 text-red-300';
                         return (
                           <span className={`text-2xs font-mono font-bold px-2 py-0.5 rounded-md border ${gradeColors}`}>
                             CAI {analysis.overallCaiGrade} · SAC {analysis.overallSacScale}
                           </span>
                         );
                       })()}
                       <button
                         type="button"
                         onClick={() => runGpxTrailAnalysis(currentStatsTrack)}
                         disabled={isLoadingTrailAnalysis}
                         className="px-2 py-0.5 rounded-md text-2xs font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
                         title="Ricalcola analisi cartografica OSM di sentieri, superfici e cime"
                       >
                         {isLoadingTrailAnalysis ? '...' : 'Aggiorna'}
                       </button>
                     </div>
                   </div>

                   {isLoadingTrailAnalysis && !gpxTrailAnalysis[currentStatsTrack.id] ? (
                     <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                       <Loader2 size={14} className="animate-spin text-orange-400" />
                       <span>Analisi cartografica OSM di sentieri, superfici, grado SAC e cime...</span>
                     </div>
                   ) : gpxTrailAnalysis[currentStatsTrack.id] ? (() => {
                     const analysis = gpxTrailAnalysis[currentStatsTrack.id], gradeNote = gradeSourceNote(analysis.gradeFromMapPct);
                     return (
                         <div className="space-y-3">
                           {/* Descrizione sintetica difficoltà + eventuale avviso Via Ferrata / Tratto Attrezzato */}
                           <div className="flex flex-col gap-1.5">
                             <div className="text-2xs text-zinc-300 font-medium flex items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800/90 rounded-xl px-2.5 py-1.5">
                               <span>{analysis.overallDifficultyLabel}</span>
                               <div className="flex items-center gap-1 text-2xs font-mono text-zinc-400 shrink-0">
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

                             {gradeNote && <p className="px-1 text-2xs leading-snug text-zinc-400">{gradeNote}</p>}

                             {analysis.hasViaFerrataOrAssisted && (
                               <div className="px-2.5 py-1.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-2xs font-semibold flex items-center gap-2">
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
                                 <span className="text-2xs font-mono text-emerald-400 normal-case">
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
                                       <div className="text-2xs font-bold text-white flex items-center gap-1.5">
                                         <span>{pk.name}</span>
                                         <span className="font-mono text-orange-400">{pk.ele} m</span>
                                       </div>
                                       <div className="text-2xs font-mono text-zinc-400">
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
                                   className="bg-emerald-600 h-full"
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
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-2xs font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                                 <span className="truncate">Sent. Alpino {analysis.waytypes.alpinePathPct}% ({fmtNum(analysis.waytypes.alpinePathKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                                 <span className="truncate">Sentiero {analysis.waytypes.hikingPathPct}% ({fmtNum(analysis.waytypes.hikingPathKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                 <span className="truncate">Forestale {analysis.waytypes.forestTrackPct}% ({fmtNum(analysis.waytypes.forestTrackKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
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
                                   className="bg-emerald-600 h-full"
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
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-2xs font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                 <span className="truncate">Roccia/Pietraia {analysis.surfaces.rockScreePct}% ({fmtNum(analysis.surfaces.rockScreeKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                                 <span className="truncate">Terra/Sentiero {analysis.surfaces.naturalEarthPct}% ({fmtNum(analysis.surfaces.naturalEarthKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-yellow-500 shrink-0" />
                                 <span className="truncate">Sterrato/Ghiaia {analysis.surfaces.gravelCompactedPct}% ({fmtNum(analysis.surfaces.gravelCompactedKm)} km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-xl border border-zinc-800/80">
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
                           className="px-2.5 py-1 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-2xs font-bold cursor-pointer"
                         >
                           Analizza Percorso
                         </button>
                       </div>
                     )}
                   </div>

                 {/* --- [MODULAR FEATURE 1] GPX WEATHER WATCH PANEL (CON SELETTORE DATA E ORA DI PARTENZA + CACHE OFFLINE) --- */}
                   <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                     <div className="flex items-center justify-between gap-2 flex-wrap">
                       <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                         <CloudSun size={13} className="text-orange-400" /> GPX Weather Watch (Meteo sul Tracciato)
                         <InfoButton id="trackWeather" className="-my-3 -ml-2" />
                       </span>
                       {watch && (
                         <span className="text-2xs font-mono text-blue-300 bg-blue-950/60 border border-blue-800/50 px-2 py-0.5 rounded-md">
                           Zero termico: {watch.freezingLevel} m
                         </span>
                       )}
                     </div>

                     {isOffline && !watch ? <p className="text-xs text-zinc-400">{NEEDS_NET}: per questo percorso non c'è una previsione salvata.</p> : <>
                     <DepartureFields date={gpxWeatherDepartureDate} time={gpxWeatherDepartureTime} onDate={setGpxWeatherDepartureDate} onTime={setGpxWeatherDepartureTime} />
                     {!isLoadingGpxWeather && gpxWeatherError && <p data-weather-error className="text-xs text-amber-300">{gpxWeatherError}</p>}
                     {!isLoadingGpxWeather && watch && !watchIsForDeparture && (
                       <p data-weather-saved className="text-xs text-amber-300">Previsione salvata, per la partenza di {shortDay(watch.departureDate)} alle {watch.departureTime}.</p>
                     )}
                     {!isLoadingGpxWeather && watch && <p data-weather-age className="text-2xs text-zinc-400">{watch.savedAt ? `Previsione scaricata ${savedAtLabel(watch.savedAt)}` : 'Previsione salvata: non si sa di quando è'}</p>}

                     {isLoadingGpxWeather ? (
                       <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                         <Loader2 size={14} className="animate-spin text-orange-400" />
                         <span>Calcolo meteo orario per Partenza, Quota Max e Arrivo...</span>
                       </div>
                     ) : watch ? (
                       <>
                         <WeatherPassages checkpoints={watch.checkpoints} alerts={watch.alerts} onPick={cp => {
                           setHoveredTrackIndex(cp.pointIndex);
                           mapRef.current?.panTo([cp.lng, cp.lat]);
                         }} />
                       </>
                     ) : null}
                     </>}
                   </div>
                 </>}
               </>
            )}
         </div>
      </div>
    </>
  );
}

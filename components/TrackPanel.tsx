// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { fmtNum } from '../utils/poiText.ts';
import React from 'react';
import { Mountain, Info, Loader2, AlertCircle, Plus, X, Key, Footprints, Activity, Clock, Calendar, TrendingUp, CloudSun } from 'lucide-react';
import { getWeatherIcon } from './weatherIcons.tsx';
import { TrackPoint, LoadedTrack } from '../services/trackTypes.ts';

export interface TrackPanelProps {
  trackEditBar: any;
  centerOnTrack: (track: LoadedTrack, withOffset?: boolean) => void;
  chartMaxEle: any;
  colorChartBySlope: any;
  commitGpxDateDraft: any;
  commitGpxTimeDraft: any;
  currentStatsTrack: any;
  elePadding: number;
  fileInputRef: any;
  focusedTrackId: any;
  formatDuration: (seconds: number) => string;
  generateChartPath: (points: TrackPoint[], width: number, height: number, minEle: number, maxEle: number, totalDist: number) => string;
  getSlopeBandInfo: (absGrade: number) => { band: "easy"; label: string; stroke: string; gradId: string; textClass: string; bgClass: string; } | { band: "medium"; label: string; stroke: string; gradId: string; textClass: string; bgClass: string; } | { band: "steep"; label: string; stroke: string; gradId: string; textClass: string; bgClass: string; } | { band: "extreme"; label: string; stroke: string; gradId: string; textClass: string; bgClass: string; };
  gpxDateDraft: any;
  gpxTimeDraft: any;
  gpxTrailAnalysis: any;
  gpxWeatherWatch: any;
  handleChartMouseLeave: () => void;
  handleChartMouseMove: (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => void;
  hoveredTrackIndex: any;
  hoveredTrackPoint: any;
  isLoadingGpxWeather: any;
  isLoadingTrailAnalysis: any;
  isOffline: any;
  isTrackPanelExpanded: any;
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
  slopeChartData: any;
  touchStartRef: any;
  tracks: any;
  tryParseIsoDate: (raw: string) => string | null;
}

export default function TrackPanel(props: TrackPanelProps) {
  const { setProfileTouching, trackEditBar, centerOnTrack, chartMaxEle, colorChartBySlope, commitGpxDateDraft, commitGpxTimeDraft, currentStatsTrack, elePadding, fileInputRef, focusedTrackId, formatDuration, generateChartPath, getSlopeBandInfo, gpxDateDraft, gpxTimeDraft, gpxTrailAnalysis, gpxWeatherWatch, handleChartMouseLeave, handleChartMouseMove, hoveredTrackIndex, hoveredTrackPoint, isLoadingGpxWeather, isLoadingTrailAnalysis, isOffline, isTrackPanelExpanded, isTrackPanelOpen, mapRef, runGpxTrailAnalysis, setColorChartBySlope, setFocusedTrackId, setGpxDateDraft, setGpxTimeDraft, setGpxWeatherDepartureDate, setGpxWeatherDepartureTime, setHoveredTrackIndex, setIsTrackPanelExpanded, setIsTrackPanelOpen, slopeChartData, touchStartRef, tracks, tryParseIsoDate } = props;
  return (
    <>
      <div className={`fixed bottom-0 left-0 right-0 z-[5500] bg-zinc-900 border-t border-zinc-800 shadow-2xl transition-all duration-300 ease-out flex flex-col overflow-hidden ${isTrackPanelOpen && tracks.length > 0 ? (isTrackPanelExpanded ? 'h-full' : 'h-[40dvh]') : 'h-0 translate-y-full'}`}>
         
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
            <div className="w-12 h-1.5 bg-zinc-700 rounded-full mb-2"></div>
            <div className="w-full flex items-center justify-between px-4 pb-1">
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar mask-linear-fade">
                    <Activity size={16} className="text-orange-500 shrink-0"/>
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
                             {currentStatsTrack && <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 truncate max-w-[200px]">{currentStatsTrack.name}</span>}
                             <button onClick={(e) => {
                                 e.stopPropagation();
                                 fileInputRef.current?.click();
                             }} className="p-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-400 hover:text-white transition-colors">
                                <Plus size={14} />
                             </button>
                         </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={(e) => { 
                        e.stopPropagation(); 
                        setIsTrackPanelOpen(false); 
                        if(currentStatsTrack) centerOnTrack(currentStatsTrack, false);
                    }} className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-full text-zinc-400">
                        <X size={16}/>
                    </button>
                </div>
            </div>
         </div>

         {/* CONTENT */}
         <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {currentStatsTrack && (
               <>
                 {/* GRID STATS - Optimized for Expanded/Collapsed */}
                 <div className={`grid grid-cols-4 ${isTrackPanelExpanded ? 'gap-2 mb-4' : 'gap-0 mb-1'} transition-all duration-300`}>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Distanza</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {fmtNum(currentStatsTrack.stats.totalDistance)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">km</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Dislivello</span>
                        <span className={`font-bold text-emerald-400 transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            +{Math.round(currentStatsTrack.stats.elevationGain)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Tempo</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            {formatDuration(currentStatsTrack.stats.totalTimeSeconds || 0)}
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all flex items-center gap-1 ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>
                          <span>Quota max</span>
                          {gpxTrailAnalysis[currentStatsTrack.id]?.maxElevationSource === 'osm_peak' && (
                            <span className="text-[8px] px-1 py-0.2 rounded bg-orange-500/20 text-orange-400 border border-orange-500/40 font-mono" title={`Quota ufficiale Cima OSM: ${gpxTrailAnalysis[currentStatsTrack.id]?.summitName || 'Vetta'}`}>
                              ▲ OSM
                            </span>
                          )}
                        </span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {Math.round(currentStatsTrack.stats.maxElevation)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                        {isTrackPanelExpanded && gpxTrailAnalysis[currentStatsTrack.id]?.summitName && (
                          <span className="text-[9px] text-orange-400 font-medium truncate max-w-[110px] mt-0.5" title={gpxTrailAnalysis[currentStatsTrack.id]?.summitName}>
                            ▲ {gpxTrailAnalysis[currentStatsTrack.id]?.summitName}
                          </span>
                        )}
                    </div>
                 </div>

                 {/* EXTRA STATS (If Expanded) */}
                 {isTrackPanelExpanded && (
                     <div className="grid grid-cols-4 gap-2 animate-in fade-in slide-in-from-bottom-2">
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Pendenza Max</span>
                            <span className="text-sm font-bold text-orange-400">{fmtNum(currentStatsTrack.stats.maxGrade || 0)}%</span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">VAM</span>
                            <span className="text-sm font-bold text-white">{currentStatsTrack.stats.vam || '-'}<span className="text-[10px] font-normal text-zinc-500">m/h</span></span>
                        </div>
                         <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Negativo</span>
                            <span className="text-sm font-bold text-red-400">-{Math.round(currentStatsTrack.stats.elevationLoss)}<span className="text-[10px] font-normal text-zinc-400">m</span></span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Avg Speed</span>
                            <span className="text-sm font-bold text-white">{fmtNum(currentStatsTrack.stats.avgSpeedKmh || 0)}<span className="text-[10px] font-normal text-zinc-500">km/h</span></span>
                        </div>
                     </div>
                 )}
                 
                 {/* Modifica della traccia (inverti, taglia, unisci, punti) */}
                 {trackEditBar}

                 {/* INTERACTIVE CHART (KOMOOT SLOPE-COLORED OR CLASSIC) */}
                 <div className="space-y-2 mt-2">
                   <div className="flex items-center justify-between px-0.5">
                     <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                       <TrendingUp size={12} className="text-orange-500" /> Profilo Altimetrico & Pendenze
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
                       {colorChartBySlope ? 'Colori Pendenza: ON' : 'Colore Unico'}
                     </button>
                   </div>

                   <div className={`w-full bg-zinc-900/50 rounded-xl border border-zinc-800 relative overflow-hidden select-none transition-all duration-300 ${isTrackPanelExpanded ? 'h-36' : 'h-20'}`}
                        onMouseMove={handleChartMouseMove}
                        onTouchMove={handleChartMouseMove}
                        // Dito sul profilo: i pulsanti a destra spariscono e tornano quando il dito si stacca (docs/regole-interazione.md)
                        onTouchStart={() => setProfileTouching(true)}
                        onTouchEnd={() => setProfileTouching(false)}
                        onTouchCancel={() => setProfileTouching(false)}
                        onMouseLeave={handleChartMouseLeave}
                   >
                      <svg className="w-full h-full" preserveAspectRatio="none" viewBox={`0 0 1000 200`}>
                          {/* Gradient Definitions */}
                          <defs>
                              <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#ea580c" stopOpacity="0.4"/>
                                  <stop offset="100%" stopColor="#ea580c" stopOpacity="0.0"/>
                              </linearGradient>
                              <linearGradient id="slopeGradEasy" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.45"/>
                                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.03"/>
                              </linearGradient>
                              <linearGradient id="slopeGradMedium" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#eab308" stopOpacity="0.45"/>
                                  <stop offset="100%" stopColor="#eab308" stopOpacity="0.03"/>
                              </linearGradient>
                              <linearGradient id="slopeGradSteep" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.5"/>
                                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.04"/>
                              </linearGradient>
                              <linearGradient id="slopeGradExtreme" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.55"/>
                                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.05"/>
                              </linearGradient>
                          </defs>

                          {colorChartBySlope && slopeChartData ? (
                            <>
                              {/* Segmenti Area Colorati per Pendenza */}
                              {slopeChartData.segments.map((seg, idx) => (
                                <path
                                  key={`area-${idx}`}
                                  d={`M${seg.x1.toFixed(1)},200 L${seg.x1.toFixed(1)},${seg.y1.toFixed(1)} L${seg.x2.toFixed(1)},${seg.y2.toFixed(1)} L${seg.x2.toFixed(1)},200 Z`}
                                  fill={`url(#${seg.gradId})`}
                                />
                              ))}
                              {/* Segmenti Linea Superiore Colorati per Pendenza */}
                              {slopeChartData.segments.map((seg, idx) => (
                                <line
                                  key={`line-${idx}`}
                                  x1={seg.x1.toFixed(1)}
                                  y1={seg.y1.toFixed(1)}
                                  x2={seg.x2.toFixed(1)}
                                  y2={seg.y2.toFixed(1)}
                                  stroke={seg.stroke}
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                />
                              ))}
                            </>
                          ) : (
                            <>
                              {/* Area Classica */}
                              <path 
                                 d={`M0,200 ${generateChartPath(currentStatsTrack.points, 1000, 200, currentStatsTrack.stats.minElevation - elePadding, chartMaxEle, currentStatsTrack.stats.totalDistance)} L1000,200Z`} 
                                 fill="url(#chartGradient)" 
                              />
                              {/* Line Classica */}
                              <path 
                                 d={`M0,200 ${generateChartPath(currentStatsTrack.points, 1000, 200, currentStatsTrack.stats.minElevation - elePadding, chartMaxEle, currentStatsTrack.stats.totalDistance)}`} 
                                 fill="none" 
                                 stroke="#ea580c" 
                                 strokeWidth="2"
                              />
                            </>
                          )}
                      </svg>

                      {/* Linea verticale e Pallino Circolare Perfetto (HTML Overlay non deformato da preserveAspectRatio="none") */}
                      {hoveredTrackPoint && hoveredTrackIndex !== null && currentStatsTrack.points.length > 0 && (() => {
                          const totalDist = currentStatsTrack.stats.totalDistance || 1;
                          const minEle = currentStatsTrack.stats.minElevation - elePadding;
                          const eleRange = (chartMaxEle - minEle) || 1;
                          const xPct = Math.max(0, Math.min(100, (hoveredTrackPoint.dist / totalDist) * 100));
                          const yPct = Math.max(0, Math.min(100, (1 - (hoveredTrackPoint.ele - minEle) / eleRange) * 100));
                          const dotColor =
                            colorChartBySlope && slopeChartData
                              ? getSlopeBandInfo(Math.abs(slopeChartData.pointGrades[hoveredTrackIndex] || 0)).stroke
                              : '#3b82f6';

                          return (
                            <>
                              <div
                                style={{ left: `${xPct}%` }}
                                className="absolute top-0 bottom-0 w-px border-l border-dashed border-white/85 pointer-events-none"
                              />
                              <div
                                style={{
                                  left: `${xPct}%`,
                                  top: `${yPct}%`,
                                  backgroundColor: dotColor,
                                }}
                                className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_8px_rgba(0,0,0,0.8)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                              />
                            </>
                          );
                      })()}
                      
                      {/* Hover Info Tooltip con Pendenza Istantanea Komoot-style */}
                      {hoveredTrackPoint && hoveredTrackIndex !== null && (
                          <div className="absolute top-2 left-2 bg-zinc-900/95 border border-zinc-700 px-2.5 py-1.5 rounded-lg text-[10px] font-mono shadow-xl pointer-events-none flex items-center gap-2.5">
                               <div>
                                 <div className="text-white font-bold">{Math.round(hoveredTrackPoint.ele)} m</div>
                                 <div className="text-zinc-400">{fmtNum(hoveredTrackPoint.dist)} km</div>
                               </div>
                               {slopeChartData && (
                                 <div className="border-l border-zinc-700 pl-2">
                                   <div className="text-[9px] uppercase text-zinc-500 font-sans font-bold">Pendenza</div>
                                   <div className={`font-bold ${getSlopeBandInfo(Math.abs(slopeChartData.pointGrades[hoveredTrackIndex] || 0)).textClass}`}>
                                     {slopeChartData.pointGrades[hoveredTrackIndex] > 0 ? '+' : ''}
                                     {fmtNum(slopeChartData.pointGrades[hoveredTrackIndex] || 0)}%
                                   </div>
                                 </div>
                               )}
                               {(hoveredTrackPoint.hr || hoveredTrackPoint.temp) && (
                                 <div className="border-l border-zinc-700 pl-2">
                                   {hoveredTrackPoint.hr && <div className="text-red-400">♥ {Math.round(hoveredTrackPoint.hr)}</div>}
                                   {hoveredTrackPoint.temp && <div className="text-blue-400">{Math.round(hoveredTrackPoint.temp)}°C</div>}
                                 </div>
                               )}
                          </div>
                      )}
                   </div>

                   {/* --- [MODULAR FEATURE 1.1] LEGENDA CLASSI DI PENDENZA (SENZA BARRA COLORATA) --- */}
                   {colorChartBySlope && slopeChartData && (
                     <div className="mt-2 pt-1.5 border-t border-zinc-800/70 grid grid-cols-4 gap-1 text-[9px] font-mono text-zinc-400">
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                         <span className="truncate">&lt;6% ({slopeChartData.pctGentle}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                         <span className="truncate">6-12% ({slopeChartData.pctModerate}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                         <span className="truncate">12-20% ({slopeChartData.pctSteep}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                         <span className="truncate">&gt;20% ({slopeChartData.pctExtreme}%)</span>
                       </div>
                     </div>
                   )}
                 </div>

                 {/* --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI TIPOLOGIA PERCORSO, SUPERFICIE, DIFFICOLTÀ SAC & CIME OSM --- */}
                 <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-3">
                   <div className="flex items-center justify-between gap-2 flex-wrap">
                     <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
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
                               <div className="flex items-center justify-between text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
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
                                         km {pk.distKm.toFixed(1)}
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
                             <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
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
                             <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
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
                       <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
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
                                 <span className="text-[9px] font-bold uppercase text-zinc-400 truncate">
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
                                 {getWeatherIcon(cp.weatherCode)}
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
               </>
            )}
         </div>
      </div>
    </>
  );
}

// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import React from 'react';
import { Mountain, Signal, Sun, Loader2, Compass, Plus, X, Sunrise, Route, ChevronUp, ChevronDown, MapPin, Copy } from 'lucide-react';
import AvalancheCard from './AvalancheCard.tsx';
import { POI, SignalStrength } from '../types.ts';
import { computeSolarTimes } from '../utils/geo.ts';
import { getWeatherIcon } from './weatherIcons.tsx';

export interface InspectedPointCardProps {
  avalancheError: any;
  avalancheLoading: any;
  avalancheSet: any;
  clearInspectedLocation: any;
  customAreaSelecting: any;
  handleOpenWeatherPanel: (overrideCoords?: { lat: number; lng: number; }) => Promise<void>;
  handleSaveWaypointFromPoint: () => Promise<void>;
  inspectedLocation: any;
  inspectedSwipeRef: any;
  isInspectedExpanded: any;
  isTrackPanelOpen: any;
  microRegions: any;
  pickingTargetOrigin: any;
  refreshAvalanche: any;
  selectedPoi: any;
  setIsInspectedExpanded: any;
  setPickingTargetOrigin: any;
  showSuggestions: any;
  showToast: (msg: string) => void;
  toggleWaypointInTour: any;
  viewMode: any;
  weatherOverlayActive: any;
}

export default function InspectedPointCard(props: InspectedPointCardProps) {
  const { avalancheError, avalancheLoading, avalancheSet, clearInspectedLocation, customAreaSelecting, handleOpenWeatherPanel, handleSaveWaypointFromPoint, inspectedLocation, inspectedSwipeRef, isInspectedExpanded, isTrackPanelOpen, microRegions, pickingTargetOrigin, refreshAvalanche, selectedPoi, setIsInspectedExpanded, setPickingTargetOrigin, showSuggestions, showToast, toggleWaypointInTour, viewMode, weatherOverlayActive } = props;
  return (
    <>
      {viewMode === 'map' && inspectedLocation && !selectedPoi && !isTrackPanelOpen && !customAreaSelecting && !showSuggestions && (
               <div
                 onTouchStart={e => { inspectedSwipeRef.current = e.touches[0].clientY; }}
                 onTouchEnd={e => {
                   // Trascina in su per allargare la scheda, in giù per ridurla (come Mapy)
                   const start = inspectedSwipeRef.current;
                   inspectedSwipeRef.current = null;
                   if (start === null) return;
                   const dy = e.changedTouches[0].clientY - start;
                   if (dy < -40 && !isInspectedExpanded) setIsInspectedExpanded(true);
                   else if (dy > 40 && isInspectedExpanded && e.currentTarget.scrollTop <= 0) setIsInspectedExpanded(false);
                 }}
                 className={`absolute left-2.5 right-[62px] sm:left-4 sm:right-auto ${isInspectedExpanded ? 'sm:w-88 p-3.5 max-h-[72vh] overflow-y-auto overscroll-contain' : 'sm:w-72 p-2.5'} z-[3600] bg-zinc-900/95 backdrop-blur-md border border-orange-500/60 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-bottom-4 transition-all duration-200 ${weatherOverlayActive ? 'bottom-[136px]' : 'bottom-3 sm:bottom-6'}`}>
                 {/* Maniglia: trascinando si allarga o riduce la scheda */}
                 <div className="mx-auto -mt-1 mb-1.5 h-1 w-9 rounded-full bg-zinc-600" />
                 {/* Intestazione compatta (tocca coordinate per copiarle negli appunti) */}
                 <div className="flex items-center justify-between gap-2">
                   <div className="flex items-center gap-2 min-w-0">
                     <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                     <div className="min-w-0">
                       {inspectedLocation.title && (
                         <div className="text-[13px] font-bold text-zinc-100 truncate leading-tight">
                           {inspectedLocation.title}
                           {inspectedLocation.kindLabel && (
                             <span className="ml-1.5 text-[11px] font-medium text-orange-300">{inspectedLocation.kindLabel}</span>
                           )}
                         </div>
                       )}
                       <button
                         type="button"
                         onClick={() => {
                           const coordsStr = `${inspectedLocation.lat.toFixed(5)}, ${inspectedLocation.lng.toFixed(5)}`;
                           navigator.clipboard?.writeText(coordsStr);
                           showToast(`Coordinate copiate: ${coordsStr}`);
                         }}
                         className="text-[11px] font-mono font-bold text-zinc-100 hover:text-orange-300 flex items-center gap-1.5 truncate cursor-pointer"
                         title="Tocca per copiare le coordinate GPS"
                       >
                         <span className="truncate">{inspectedLocation.lat.toFixed(5)}°, {inspectedLocation.lng.toFixed(5)}°</span>
                         <Copy size={10} className="text-zinc-400 shrink-0" />
                       </button>
                       {!isInspectedExpanded && (
                         <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 mt-0.5">
                           <span className="text-orange-400 font-bold">
                             {inspectedLocation.isLoadingAltitude
                               ? '...'
                               : inspectedLocation.altitude !== null
                               ? `${inspectedLocation.altitude} m`
                               : 'N/D'}
                           </span>
                           {inspectedLocation.weather && (
                             <>
                               <span>·</span>
                               <button
                                 type="button"
                                 onClick={() => handleOpenWeatherPanel({ lat: inspectedLocation.lat, lng: inspectedLocation.lng })}
                                 className="px-1 py-2 -mx-1 -my-2 text-sky-300 hover:text-sky-200 underline decoration-sky-500/40 underline-offset-2 cursor-pointer"
                                 title="Apri meteo completo del punto"
                               >
                                 {inspectedLocation.weather.temp}°C{inspectedLocation.weather.savedAt ? ' (salvato)' : ''}
                               </button>
                             </>
                           )}
                         </div>
                       )}
                     </div>
                   </div>
                   <div className="flex items-center gap-2 shrink-0">
                     <button
                       type="button"
                       onClick={() => setIsInspectedExpanded(prev => !prev)}
                       className="p-2 -m-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                       title={isInspectedExpanded ? 'Riduci scheda' : 'Espandi dettagli'}
                     >
                       {isInspectedExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                     </button>
                     <button 
                       onClick={() => {
                         setPickingTargetOrigin(null);
                         clearInspectedLocation();
                       }}
                       className="p-2 -m-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                       title="Deseleziona punto"
                     >
                       <X size={15} />
                     </button>
                   </div>
                 </div>

                 {/* Dati dell'elemento toccato: grado, numero, lunghezza, orari... (ridotta: le prime 4 righe) */}
                 {inspectedLocation.facts && inspectedLocation.facts.length > 0 && (
                   <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
                     {(isInspectedExpanded ? inspectedLocation.facts : inspectedLocation.facts.slice(0, 4)).map(f => (
                       <React.Fragment key={f.label}>
                         <dt className="text-zinc-400">{f.label}</dt>
                         <dd className="text-zinc-100 font-medium truncate">
                           {f.href ? <a href={f.href} target="_blank" rel="noreferrer" className="text-orange-300 underline">{f.value}</a> : f.value}
                         </dd>
                       </React.Fragment>
                     ))}
                   </dl>
                 )}

                 {isInspectedExpanded && (
                   <div className="mt-2.5 space-y-2">
                     <div className="grid grid-cols-2 gap-2">
                       {/* Quota DEM */}
                       <div className="bg-zinc-800/80 border border-zinc-700/60 rounded-xl p-2 flex items-center gap-2">
                         <Mountain size={15} className="text-orange-400 shrink-0" />
                         <div className="min-w-0">
                           <div className="text-[9px] uppercase font-bold text-zinc-400">Quota DEM</div>
                           <div className="text-xs font-mono font-bold text-zinc-100 truncate">
                             {inspectedLocation.isLoadingAltitude ? (
                               <span className="flex items-center gap-1 text-zinc-400 font-sans text-[11px]">
                                 <Loader2 size={11} className="animate-spin text-orange-400" /> Calcolo...
                               </span>
                             ) : inspectedLocation.altitude !== null ? (
                               `${inspectedLocation.altitude} m`
                             ) : (
                               'N/D'
                             )}
                           </div>
                         </div>
                       </div>

                       {/* Meteo Punto (cliccabile per aprire il meteo completo) */}
                       <button
                         type="button"
                         onClick={() => handleOpenWeatherPanel({ lat: inspectedLocation.lat, lng: inspectedLocation.lng })}
                         className="bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/60 hover:border-sky-500/50 rounded-xl p-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
                         title="Apri meteo completo del punto"
                       >
                         <div className="shrink-0">
                           {inspectedLocation.weather ? (
                             getWeatherIcon(inspectedLocation.weather.code)
                           ) : (
                             <Sun size={15} className="text-zinc-500" />
                           )}
                         </div>
                         <div className="min-w-0">
                           <div className={`text-[9px] uppercase font-bold ${inspectedLocation.weather?.savedAt ? 'text-amber-300' : 'text-zinc-400'}`}>
                             {inspectedLocation.weather?.savedAt
                               ? `Salvato ${new Date(inspectedLocation.weather.savedAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                               : 'Meteo Punto'}
                           </div>
                           <div className="text-xs font-mono font-bold text-zinc-100 truncate">
                             {inspectedLocation.isLoadingWeather ? (
                               <span className="flex items-center gap-1 text-zinc-400 font-sans text-[11px]">
                                 <Loader2 size={11} className="animate-spin text-blue-400" /> Meteo...
                               </span>
                             ) : inspectedLocation.weather ? (
                               `${inspectedLocation.weather.temp}°C · ${inspectedLocation.weather.humidity}%`
                             ) : (
                               'N/D'
                             )}
                           </div>
                         </div>
                       </button>
                     </div>

                     {/* Bollettino valanghe della microzona e controllo del pendio nel punto */}
                     <AvalancheCard
                       lat={inspectedLocation.lat}
                       lng={inspectedLocation.lng}
                       bulletins={avalancheSet}
                       regions={microRegions}
                       loading={avalancheLoading}
                       error={avalancheError}
                       onRefresh={refreshAvalanche}
                     />

                     {/* Rete Cellulare stimata & Effemeridi Solari */}
                     {(() => {
                       const solar = computeSolarTimes(
                         inspectedLocation.lat,
                         inspectedLocation.lng,
                         inspectedLocation.altitude || 0
                       );
                       const sigLevel = inspectedLocation.signalEstimate?.level;
                       const sigColor =
                         sigLevel === SignalStrength.EXCELLENT || sigLevel === SignalStrength.HIGH
                           ? 'text-emerald-400'
                           : sigLevel === SignalStrength.MEDIUM
                           ? 'text-amber-400'
                           : sigLevel === SignalStrength.LOW
                           ? 'text-orange-400'
                           : 'text-red-400';
                       return (
                         <div className="grid grid-cols-2 gap-2">
                           <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
                             <Signal size={14} className={`${sigLevel ? sigColor : 'text-zinc-500'} shrink-0`} />
                             <div className="min-w-0">
                               <div className="text-[9px] uppercase font-bold text-zinc-400 truncate">
                                 Rete Cellulare
                               </div>
                               <div className={`text-[11px] font-mono font-bold truncate ${sigLevel ? sigColor : 'text-zinc-300'}`}>
                                 {inspectedLocation.isLoadingSignal
                                   ? 'Stima...'
                                   : sigLevel === SignalStrength.NONE
                                   ? 'Assente (/)'
                                   : sigLevel || 'N/D'}
                               </div>
                             </div>
                           </div>
                           <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
                             <Sunrise size={14} className="text-amber-400 shrink-0" />
                             <div className="min-w-0">
                               <div className="text-[9px] uppercase font-bold text-zinc-400 truncate">
                                 Alba / Tramonto
                               </div>
                               <div className="text-[11px] font-mono font-bold text-zinc-100 truncate">
                                 {solar.sunrise} · {solar.sunset}
                               </div>
                             </div>
                           </div>
                         </div>
                       );
                     })()}
                   </div>
                 )}

                 {/* Azioni ottimizzate smartphone (4 pulsanti bilanciati senza sforamenti su schermi 360px) */}
                 <div className="grid grid-cols-4 gap-1.5 pt-2 mt-2 border-t border-zinc-800">
                   <a
                     href={`https://www.google.com/maps/search/?api=1&query=${inspectedLocation.lat.toFixed(6)},${inspectedLocation.lng.toFixed(6)}`}
                     target="_blank"
                     rel="noopener noreferrer"
                     className="py-1.5 px-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10.5px] sm:text-[11px] font-semibold rounded-lg border border-zinc-700 transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                     title="Apri punto su Google Maps"
                   >
                     <MapPin size={11} className="text-sky-400 shrink-0" /> <span>Maps</span>
                   </a>

                   <button
                     onClick={() => {
                       const wpId = `map-pt-${inspectedLocation.lat.toFixed(4)}-${inspectedLocation.lng.toFixed(4)}`;
                       toggleWaypointInTour({
                         id: wpId,
                         name: inspectedLocation.title || `Punto ${inspectedLocation.altitude ? `${inspectedLocation.altitude} m` : 'Mappa'}`,
                         lat: inspectedLocation.lat,
                         lng: inspectedLocation.lng,
                         altitude: inspectedLocation.altitude,
                         category: 'Punto Mappa',
                       });
                     }}
                     className="py-1.5 px-1.5 bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                     title="Aggiungi questo punto come tappa del Tour"
                   >
                     <Route size={11} className="shrink-0" /> <span>+Tour</span>
                   </button>

                   <button
                     onClick={() => {
                       setPickingTargetOrigin({
                         lat: inspectedLocation.lat,
                         lng: inspectedLocation.lng,
                         altitude: inspectedLocation.altitude,
                         name: `Quota ${inspectedLocation.altitude ? `${inspectedLocation.altitude} m` : 'Mappa'}`,
                       });
                       showToast("Tocca un altro punto sulla mappa per puntarlo!");
                     }}
                     className={`py-1.5 px-1.5 border text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                       pickingTargetOrigin
                         ? 'bg-cyan-600 text-white border-cyan-400'
                         : 'bg-cyan-950/70 hover:bg-cyan-900/70 text-cyan-300 border-cyan-500/40'
                     }`}
                     title="Seleziona un altro punto sulla mappa da puntare"
                   >
                     <Compass size={11} className="shrink-0" /> <span>Punta</span>
                   </button>

                   <button
                     onClick={handleSaveWaypointFromPoint}
                     className="py-1.5 px-1.5 bg-orange-600 hover:bg-orange-500 text-white text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer shadow-sm whitespace-nowrap"
                     title="Salva punto nei tuoi POI"
                   >
                     <Plus size={12} className="shrink-0" /> <span>Salva</span>
                   </button>
                 </div>
               </div>
             )}
    </>
  );
}

// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import React from 'react';
import { Map as MapIcon, Mountain, Droplets, Home, ChevronLeft, Loader2, Compass, Plus, X, Tent, Heart, Building, ChevronDown, Waves, MapPin, Leaf, Check } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { OVERLAY, setOverlayData, featureCollection } from '../services/mainMap.ts';
import { POI, POIType } from '../types.ts';
import { getDistance, computeBearing } from '../utils/geo.ts';

export interface SearchOverlayProps {
  activeSuggestionIndex: any;
  allPois: any;
  clearRecentSearches: any;
  enrichPoiWithOsmAndMeta: any;
  favorites: any;
  fullScreenSearchInputRef: any;
  handleGlobalSearch: (e: React.FormEvent) => Promise<void>;
  handleSuggestionClick: (poi: POI, openFullSheet?: boolean) => Promise<void>;
  isGlobalSearching: any;
  isRemoteAutocompleteLoading: any;
  mapRef: any;
  mapViewState: any;
  recentSearchPois: any;
  searchCategoryFilter: any;
  searchOsmSubkindFilter: any;
  searchQuery: any;
  searchSortMode: any;
  searchSuggestions: any;
  setActiveSuggestionIndex: any;
  setSearchOsmSubkindFilter: any;
  setSearchQuery: any;
  setSearchSortMode: any;
  setShowSuggestions: any;
  setViewMode: any;
  showSuggestions: any;
  toggleWaypointInTour: any;
  tourWaypoints: any;
  userLocation: any;
}

export default function SearchOverlay(props: SearchOverlayProps) {
  const { activeSuggestionIndex, allPois, clearRecentSearches, enrichPoiWithOsmAndMeta, favorites, fullScreenSearchInputRef, handleGlobalSearch, handleSuggestionClick, isGlobalSearching, isRemoteAutocompleteLoading, mapRef, mapViewState, recentSearchPois, searchCategoryFilter, searchOsmSubkindFilter, searchQuery, searchSortMode, searchSuggestions, setActiveSuggestionIndex, setSearchOsmSubkindFilter, setSearchQuery, setSearchSortMode, setShowSuggestions, setViewMode, showSuggestions, toggleWaypointInTour, tourWaypoints, userLocation } = props;
  return (
    <>
      {showSuggestions && (() => {
               const refOrigin = userLocation || mapViewState.current.center;
               const isShortQuery = searchQuery.trim().length < 2;
               const showingRecents =
                 isShortQuery &&
                 recentSearchPois.length > 0 &&
                 searchCategoryFilter === 'all' &&
                 searchOsmSubkindFilter === 'all';

               // Barra vuota + categoria scelta: i punti di quella categoria più vicini (anche senza rete)
               const nearbyByChip =
                 isShortQuery && searchOsmSubkindFilter !== 'all'
                   ? allPois
                       .map(p => enrichPoiWithOsmAndMeta(p))
                       .filter(p => (p.categoryLabel || p.type) === searchOsmSubkindFilter)
                       .map(p => ({ p, d: getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng) }))
                       .sort((a, b) => a.d - b.d)
                       .slice(0, 40)
                       .map(x => x.p)
                   : null;
               const rawBaseList =
                 nearbyByChip ??
                 (showingRecents ? recentSearchPois : searchSuggestions).map(p => enrichPoiWithOsmAndMeta(p));

               // Categorie dinamiche in stile OsmAnd (mostra in cima i chip presenti nei risultati + categorie alpine principali)
               const standardOsmChipDefs: { id: string; label: string }[] = [
                 { id: 'all', label: 'Tutti' },
                 { id: 'Strada', label: 'Strada' },
                 { id: 'Picco montuoso', label: 'Picco montuoso' },
                 { id: 'Ruscello', label: 'Ruscello' },
                 { id: 'Riserva naturale', label: 'Riserva naturale' },
                 { id: 'Valle', label: 'Valle' },
                 { id: 'Pensilina o ricovero', label: 'Pensilina o ricovero' },
                 { id: 'Bivacco', label: 'Bivacco' },
                 { id: 'Rifugio', label: 'Rifugio' },
                 { id: 'Passo montano', label: 'Passo montano' },
                 { id: 'Fontana / Sorgente', label: 'Fontana / Sorgente' },
               ];

               const presentLabels = new Set(
                 (isShortQuery ? ['Rifugio', 'Bivacco', 'Fontana / Sorgente'] : rawBaseList.map(p => p.categoryLabel || p.type)).filter(Boolean)
               );
               const sortedChipDefs = [
                 standardOsmChipDefs[0],
                 ...standardOsmChipDefs.slice(1).filter(c => presentLabels.has(c.id)),
                 ...standardOsmChipDefs.slice(1).filter(c => !presentLabels.has(c.id)),
               ];

               // Filtra per chip categoria selezionato e ordina per Rilevanza o Distanza
               const filteredByChip =
                 searchOsmSubkindFilter === 'all'
                   ? rawBaseList
                   : rawBaseList.filter(
                       p => (p.categoryLabel || p.type) === searchOsmSubkindFilter
                     );

               const displayList =
                 searchSortMode === 'distance'
                   ? [...filteredByChip].sort((a, b) => {
                       const dA = getDistance(
                         refOrigin.lat,
                         refOrigin.lng,
                         a.coordinates.lat,
                         a.coordinates.lng
                       );
                       const dB = getDistance(
                         refOrigin.lat,
                         refOrigin.lng,
                         b.coordinates.lat,
                         b.coordinates.lng
                       );
                       return dA - dB;
                     })
                   : filteredByChip;

               // Icona specifica stile OsmAnd nel box scuro a destra
               const renderOsmAndRightIcon = (poi: POI) => {
                 const sk = poi.osmSubkind;
                 if (sk === 'peak' || poi.categoryLabel === 'Picco montuoso') {
                   return (
                     <svg width="18" height="18" viewBox="0 0 24 24" className="text-orange-500 fill-current">
                       <polygon points="12 4 21 20 3 20" />
                     </svg>
                   );
                 }
                 if (sk === 'stream' || poi.categoryLabel === 'Ruscello') {
                   return <Waves size={19} className="text-orange-500" />;
                 }
                 if (sk === 'reserve' || poi.categoryLabel === 'Riserva naturale') {
                   return (
                     <div className="w-6 h-6 rounded-full border-2 border-orange-500 flex items-center justify-center text-orange-500">
                       <Leaf size={12} className="fill-current" />
                     </div>
                   );
                 }
                 if (sk === 'valley' || poi.categoryLabel === 'Valle') {
                   return <Mountain size={19} className="text-orange-500" />;
                 }
                 if (sk === 'shelter' || poi.categoryLabel === 'Pensilina o ricovero') {
                   return (
                     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-orange-500">
                       <path d="M3 12l9-5 9 5" />
                       <path d="M6 12v7M18 12v7" />
                       <path d="M8 4l-1 2M12 3l-1 2M16 4l-1 2" strokeWidth="1.6" />
                     </svg>
                   );
                 }
                 if (sk === 'bivouac' || poi.type === POIType.BIVOUAC) {
                   return <Tent size={19} className="text-orange-500" />;
                 }
                 if (sk === 'refuge' || poi.type === POIType.REFUGE) {
                   return <Home size={19} className="text-orange-500" />;
                 }
                 if (sk === 'road' || poi.categoryLabel === 'Strada' || poi.categoryLabel === 'Sentiero') {
                   return <Building size={18} className="text-zinc-400" />;
                 }
                 if (sk === 'fountain' || poi.type === POIType.FOUNTAIN) {
                   return <Droplets size={18} className="text-orange-500" />;
                 }
                 if (sk === 'saddle' || poi.categoryLabel === 'Passo montano') {
                   return <Compass size={18} className="text-orange-500" />;
                 }
                 return <MapPin size={18} className="text-orange-500" />;
               };

               return (
                 <div className="fixed inset-0 z-[7000] bg-[#141517] text-zinc-100 flex flex-col pointer-events-auto animate-in fade-in duration-150">
                   {/* 1. Barra Superiore Stile OsmAnd: Freccia Indietro + Input Largo + X */}
                   <div className="h-14 px-3 border-b border-zinc-800/90 bg-[#1c1d21] flex items-center gap-3 shrink-0">
                     <button
                       type="button"
                       onClick={() => setShowSuggestions(false)}
                       className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                       title="Torna alla mappa"
                     >
                       <ChevronLeft size={24} />
                     </button>

                     <form onSubmit={handleGlobalSearch} className="flex-1 flex items-center">
                       <input
                         ref={fullScreenSearchInputRef}
                         type="text"
                         autoFocus
                         value={searchQuery}
                         onChange={e => {
                           setSearchQuery(e.target.value);
                           setSearchOsmSubkindFilter('all');
                         }}
                         onKeyDown={e => {
                           if (e.key === 'ArrowDown') {
                             e.preventDefault();
                             setActiveSuggestionIndex(prev =>
                               displayList.length > 0 ? (prev + 1) % displayList.length : -1
                             );
                           } else if (e.key === 'ArrowUp') {
                             e.preventDefault();
                             setActiveSuggestionIndex(prev =>
                               displayList.length > 0
                                 ? (prev - 1 + displayList.length) % displayList.length
                                 : -1
                             );
                           } else if (e.key === 'Escape') {
                             setShowSuggestions(false);
                           }
                         }}
                         placeholder="Cerca vetta, bivacco, malga, valle, sentiero..."
                         className="w-full bg-transparent text-[17px] font-normal text-zinc-100 placeholder:text-zinc-500 outline-none"
                       />
                     </form>

                     {isGlobalSearching || isRemoteAutocompleteLoading ? (
                       <div className="w-10 h-10 flex items-center justify-center shrink-0">
                         <Loader2 size={19} className="text-orange-500 animate-spin" />
                       </div>
                     ) : (
                       <button
                         type="button"
                         onClick={() => {
                           if (searchQuery.length > 0) {
                             setSearchQuery('');
                             setSearchOsmSubkindFilter('all');
                             fullScreenSearchInputRef.current?.focus();
                           } else {
                             setShowSuggestions(false);
                           }
                         }}
                         className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                         title={searchQuery.length > 0 ? 'Cancella testo' : 'Chiudi ricerca'}
                       >
                         <X size={20} />
                       </button>
                     )}
                   </div>

                   {/* 2. Barra Selettore Ordinamento (Rilevanza / Distanza) + Chip Categorie Scorrevoli Stile OsmAnd */}
                   <div className="px-4 pt-3 pb-3 bg-[#141517] border-b border-zinc-800/80 space-y-3 shrink-0">
                     <div className="flex items-center justify-between gap-2">
                       <button
                         type="button"
                         onClick={() =>
                           setSearchSortMode(prev => (prev === 'relevance' ? 'distance' : 'relevance'))
                         }
                         className="px-3.5 py-1.5 rounded-xl bg-[#1e2024] hover:bg-zinc-800 border border-zinc-700/80 flex items-center gap-2 text-sm font-medium text-zinc-200 transition-colors cursor-pointer"
                       >
                         <span className="text-orange-500 font-bold text-xs tracking-tighter">↓↑</span>
                         <span>{searchSortMode === 'relevance' ? 'Rilevanza' : 'Distanza'}</span>
                         <ChevronDown size={15} className="text-zinc-400 ml-0.5" />
                       </button>

                       <div className="flex items-center gap-2 text-xs text-zinc-400">
                         {showingRecents ? (
                           <button
                             type="button"
                             onClick={clearRecentSearches}
                             className="text-xs text-zinc-400 hover:text-red-400 font-medium cursor-pointer"
                           >
                             Cancella recenti
                           </button>
                         ) : (
                           <span className="text-zinc-500">
                             {displayList.length} {displayList.length === 1 ? 'risultato' : 'risultati'}
                             {isRemoteAutocompleteLoading ? ' • ricerca in corso...' : ''}
                           </span>
                         )}
                       </div>
                     </div>

                     {/* Chip Categorie Scorrevoli Orizzontalmente */}
                     <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                       {sortedChipDefs.map(chip => {
                         const isSelected = searchOsmSubkindFilter === chip.id;
                         return (
                           <button
                             key={chip.id}
                             type="button"
                             onClick={() =>
                               setSearchOsmSubkindFilter(prev =>
                                 prev === chip.id && chip.id !== 'all' ? 'all' : chip.id
                               )
                             }
                             className={`px-4 py-2 rounded-xl text-[13.5px] font-medium whitespace-nowrap transition-all cursor-pointer border ${
                               isSelected
                                 ? 'bg-orange-500/20 border-orange-500 text-orange-400 font-semibold'
                                 : 'bg-[#1e2024] border-zinc-700/70 text-zinc-200 hover:bg-zinc-800'
                             }`}
                           >
                             {chip.label}
                           </button>
                         );
                       })}
                     </div>
                   </div>

                   {/* 3. Lista Risultati a Tutta Larghezza con 3 Righe Pulite Stile OsmAnd */}
                   <div
                     // Come in Mapy: scorrendo la lista la tastiera si chiude e si vedono più risultati
                     onTouchMove={() => { const el = document.activeElement as HTMLElement | null; if (el && el.tagName === 'INPUT') el.blur(); }}
                     className="flex-1 overflow-y-auto divide-y divide-zinc-800/70 bg-[#18191c] pb-24">
                     {displayList.length === 0 ? (
                       <div className="px-6 py-14 text-center space-y-2">
                         <div className="text-base font-medium text-zinc-300">
                           {isRemoteAutocompleteLoading
                             ? `Ricerca di "${searchQuery}" sull'arco alpino...`
                             : `Nessun risultato trovato per "${searchQuery}"`}
                         </div>
                         <div className="text-xs text-zinc-500 max-w-sm mx-auto">
                           Prova a cercare il nome di una cima, malga, bivacco, valle o ruscello (es. "Tolvà", "Pelmo", "Bedin") oppure inserisci coordinate GPS.
                         </div>
                       </div>
                     ) : (
                       displayList.map((suggestion, idx) => {
                         const distKm = getDistance(
                           refOrigin.lat,
                           refOrigin.lng,
                           suggestion.coordinates.lat,
                           suggestion.coordinates.lng
                         );
                         const brg = computeBearing(
                           refOrigin.lat,
                           refOrigin.lng,
                           suggestion.coordinates.lat,
                           suggestion.coordinates.lng
                         );
                         const isFav = favorites.has(suggestion.id);
                         const isHighlighted = idx === activeSuggestionIndex;

                         const formattedDist =
                           distKm < 1
                             ? `${Math.round(distKm * 1000)} m`
                             : `${distKm.toFixed(1).replace('.', ',')} km`;

                         const catLabel = suggestion.categoryLabel || suggestion.type;
                         const locName = suggestion.locality || '';
                         const isRoadLike =
                           suggestion.osmSubkind === 'road' ||
                           catLabel === 'Strada' ||
                           catLabel === 'Sentiero';

                         return (
                           <div
                             key={suggestion.id}
                             onClick={() => handleSuggestionClick(suggestion, false)}
                             className={`px-4 py-3.5 cursor-pointer flex items-center justify-between gap-4 transition-colors ${
                               isHighlighted ? 'bg-zinc-800/90' : 'hover:bg-zinc-900/70 active:bg-zinc-800/70'
                             }`}
                           >
                             {/* Colonna Testuale Sinistra a Tutta Larghezza (Mai schiacciata) */}
                             <div className="min-w-0 flex-1">
                               {/* Riga 1: Titolo Completo in Bianco */}
                               <div className="flex items-center gap-2">
                                 <span className="text-[16.5px] font-normal text-zinc-100 leading-snug break-words">
                                   {suggestion.name}
                                 </span>
                                 {isFav && (
                                   <Heart size={13} className="text-red-500 fill-red-500 shrink-0" />
                                 )}
                               </div>

                               {/* Riga 2: Freccia Direzionale Arancione + Distanza Arancione + • + Tipo Elemento (+ Comune su riga 2 se Strada, come in OsmAnd) */}
                               <div className="flex items-center gap-1.5 text-[13.5px] mt-1 flex-wrap leading-tight">
                                 <svg
                                   width="11"
                                   height="11"
                                   viewBox="0 0 24 24"
                                   style={{ transform: `rotate(${brg.deg}deg)` }}
                                   className="text-orange-500 fill-current shrink-0 transition-transform"
                                 >
                                   <polygon points="12 2 21 21 12 17 3 21" />
                                 </svg>
                                 <span className="text-orange-500 font-medium">
                                   {formattedDist}
                                 </span>
                                 <span className="text-zinc-500">•</span>
                                 <span className="text-zinc-400">
                                   {catLabel}
                                 </span>
                                 {isRoadLike && locName && (
                                   <>
                                     <span className="text-zinc-500">•</span>
                                     <span className="text-zinc-400">{locName}</span>
                                   </>
                                 )}
                                 {suggestion.altitude > 0 && (
                                   <>
                                     <span className="text-zinc-500">•</span>
                                     <span className="text-zinc-400">{suggestion.altitude} m</span>
                                   </>
                                 )}
                               </div>

                               {/* Riga 3: Comune / Località (per vette, malghe, valli, ruscelli, bivacchi, rifugi) */}
                               {!isRoadLike && locName && (
                                 <div className="text-[13.5px] text-zinc-400 mt-0.5 leading-tight">
                                   {locName}
                                 </div>
                               )}
                             </div>

                             {/* Colonna Destra: Singolo Box Quadrato Scuro con Icona Specifica Categoria Stile OsmAnd */}
                             <div className="w-10 h-10 rounded-lg bg-[#121316] border border-zinc-800/90 flex items-center justify-center shrink-0">
                               {renderOsmAndRightIcon(suggestion)}
                             </div>
                             {/* Aggiungi al percorso (o togli, se c'è già) */}
                             {(() => {
                               const inTour = tourWaypoints.some(w => w.id === suggestion.id);
                               return (
                                 <button
                                   type="button"
                                   onClick={e => {
                                     e.stopPropagation();
                                     toggleWaypointInTour({
                                       id: suggestion.id,
                                       name: suggestion.name,
                                       lat: suggestion.coordinates.lat,
                                       lng: suggestion.coordinates.lng,
                                       altitude: suggestion.altitude || null,
                                       category: suggestion.type,
                                     });
                                   }}
                                   className={`w-10 h-10 -ml-2 rounded-lg border flex items-center justify-center shrink-0 ${
                                     inTour ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300' : 'bg-[#121316] border-zinc-800/90 text-emerald-400'
                                   }`}
                                   title={inTour ? 'Togli dal percorso' : 'Aggiungi al percorso'}
                                 >
                                   {inTour ? <Check size={18} /> : <Plus size={18} />}
                                 </button>
                               );
                             })()}
                           </div>
                         );
                       })
                     )}
                   </div>

                   {/* 4. Pulsante Flottante Mappa in Basso a Destra (Stile OsmAnd) per visualizzare i risultati sulla mappa */}
                   <button
                     type="button"
                     onClick={() => {
                       const map = mapRef.current;
                       if (displayList.length > 1 && map) {
                         // Tutti i risultati sulla mappa: un alone per ciascuno e la vista che li contiene
                         const pts = displayList.slice(0, 200);
                         setShowSuggestions(false);
                         setViewMode('map');
                         if (map.getSource(OVERLAY.highlight)) {
                           setOverlayData(map, OVERLAY.highlight, featureCollection(pts.map(p => ({
                             type: 'Feature' as const, properties: { spot: true },
                             geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
                           }))));
                         }
                         const b = new maplibregl.LngLatBounds();
                         pts.forEach(p => b.extend([p.coordinates.lng, p.coordinates.lat]));
                         map.fitBounds(b, { padding: { top: 140, bottom: 140, left: 50, right: 70 }, maxZoom: 15, duration: 700 });
                       } else if (displayList.length === 1) {
                         handleSuggestionClick(displayList[0], false);
                       } else {
                         setShowSuggestions(false);
                       }
                     }}
                     className="fixed bottom-6 right-5 z-[7100] w-14 h-14 rounded-2xl bg-[#4a2e16] hover:bg-[#5c391c] active:scale-95 border border-orange-500/30 text-orange-400 shadow-2xl flex items-center justify-center transition-all cursor-pointer"
                     title="Mostra risultati sulla mappa"
                   >
                     <MapIcon size={24} />
                   </button>
                 </div>
               );
             })()}
    </>
  );
}

// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import React from 'react';
import { Map as MapIcon, ChevronLeft, Loader2, Plus, X, Heart, ChevronDown, Check } from 'lucide-react';
import PoiRow, { ROW_BUTTON } from './PoiRow.tsx';
import * as maplibregl from 'maplibre-gl';
import { ICON_BUTTON } from './PanelUi.tsx';
import StayWhileKeyboardCloses from './StayWhileKeyboardCloses.tsx';
import { setHighlight } from '../services/mainMap.ts';
import { POI, POIType } from '../types.ts';
import { type Found, viewBox } from '../hooks/useFoundOnMap.ts';
import { kindInBox, type searchOrigin } from '../services/kindPlaces.ts';
import { isServiceWord, serviceOf, SERVICES, servicesNear } from '../services/publicServices.ts';
import { kindRank, searchKindOf } from '../services/searchKinds.ts';
import { fmtKm, fmtNum } from '../utils/poiText.ts';
import { listKind } from '../utils/placeKind.ts';
import { KindIcon } from './KindIcon.tsx';
import { getDistance } from '../utils/geo.ts';

/** Righe di servizi nell'elenco: gli altri si vedono sulla mappa */
const SERVICE_ROWS = 30;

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
  /** Da dove si misura per le parole generiche */
  searchFrom: ReturnType<typeof searchOrigin>;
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
  /** Mostra sulla mappa i posti di una categoria (hooks/useFoundOnMap.ts) */
  showOnMap: (f: Found, from: { lat: number; lng: number }) => void;
}

export default function SearchOverlay(props: SearchOverlayProps) {
  const { activeSuggestionIndex, allPois, clearRecentSearches, enrichPoiWithOsmAndMeta, favorites, fullScreenSearchInputRef, handleGlobalSearch, handleSuggestionClick, isGlobalSearching, isRemoteAutocompleteLoading, mapRef, mapViewState, recentSearchPois, searchCategoryFilter, searchOsmSubkindFilter, searchQuery, searchSortMode, searchSuggestions, searchFrom, setActiveSuggestionIndex, setSearchOsmSubkindFilter, setSearchQuery, setSearchSortMode, setShowSuggestions, setViewMode, showSuggestions, toggleWaypointInTour, tourWaypoints, userLocation, showOnMap } = props;
  // Servizi («bagno», «farmacia»): non hanno un nome da cercare, si prendono dal loro elenco
  const service = showSuggestions ? serviceOf(searchQuery) : null;
  const [services, setServices] = React.useState<{ kind: string; pois: POI[] | null } | null>(null);
  // Parola generica: conta la mappa che si vede, non dove si è (proprietario, 31/12/2026)
  const generic = showSuggestions && !service ? searchKindOf(searchQuery) : null, word = service || generic ? searchQuery.trim().toLowerCase() : '';
  const box = word ? viewBox(mapRef.current) : null;
  const [inView, setInView] = React.useState<{ word: string; total: number } | null>(null);
  React.useEffect(() => {
    if (!service) return;
    let off = false;
    void servicesNear(service, searchFrom, SERVICE_ROWS).then(pois => { if (!off) setServices({ kind: service, pois }); });
    return () => { off = true; };
  }, [service, searchFrom]);
  React.useEffect(() => {
    if (!word || !box) return;
    let off = false;
    void kindInBox(word, box, allPois).catch(() => null).then(v => { if (!off) setInView(v && { word, total: v.total }); });
    return () => { off = true; };
  }, [word, box?.south, box?.west, box?.north, box?.east, allPois]);
  const servicePois = service && services?.kind === service ? services.pois ?? [] : [];
  return (
    <StayWhileKeyboardCloses>
      {!!showSuggestions && (() => {
               const refOrigin = word ? searchFrom : userLocation || mapViewState.current.center;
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
               // Un parcheggio con un nome sta in tutti e due gli elenchi
               const serviceRows = isServiceWord(searchQuery) ? servicePois : [];
               const rawBaseList =
                 nearbyByChip ??
                 [...serviceRows, ...(showingRecents ? recentSearchPois : searchSuggestions).filter(p => !serviceRows.some(s => s.name === p.name && getDistance(s.coordinates.lat, s.coordinates.lng, p.coordinates.lat, p.coordinates.lng) < 0.15)).map(p => enrichPoiWithOsmAndMeta(p))];
               // Categoria cercata: una riga in cima la mostra sulla mappa
               const inside: Found['inside'] = b => kindInBox(word, b, allPois);
               const ofKind = generic ? searchSuggestions.filter(p => kindRank(generic, p) === 0) : [];
               const category: Found | null = servicePois.length ? { label: SERVICES[service!].plural, kind: service!, near: servicePois, inside }
                 : generic && ofKind.length > 0 ? { label: generic.words[1] ? generic.words[1][0].toUpperCase() + generic.words[1].slice(1) : searchQuery.trim(), kind: listKind(ofKind[0]), near: ofKind, inside } : null;

               // Categorie dinamiche in stile OsmAnd (mostra in cima i chip presenti nei risultati + categorie alpine principali)
               const standardOsmChipDefs: { id: string; label: string }[] = [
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
                 ...standardOsmChipDefs.filter(c => presentLabels.has(c.id)),
                 ...standardOsmChipDefs.filter(c => !presentLabels.has(c.id)),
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


               return (
                 <div data-search-screen className="fixed inset-0 z-[7000] bg-[#141517] text-zinc-100 flex flex-col pointer-events-auto animate-in fade-in duration-150">
                   {/* 1. Barra Superiore Stile OsmAnd: Freccia Indietro + Input Largo + X */}
                   <div className="h-14 px-3 border-b border-zinc-800/90 bg-[#1c1d21] flex items-center gap-3 shrink-0">
                     <button
                       type="button"
                       onClick={() => setShowSuggestions(false)}
                       className={ICON_BUTTON}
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
                         className="w-full bg-transparent text-base font-normal text-zinc-100 placeholder:text-zinc-500 outline-none"
                       />
                     </form>

                     {isGlobalSearching || isRemoteAutocompleteLoading ? (
                       <div className="w-11 h-11 flex items-center justify-center shrink-0">
                         <Loader2 size={19} className="text-orange-400 animate-spin" />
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
                         className={ICON_BUTTON}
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
                         <span className="text-orange-400 font-bold text-xs tracking-tighter">↓↑</span>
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
                             aria-pressed={isSelected}
                             onClick={() => setSearchOsmSubkindFilter(prev => (prev === chip.id ? 'all' : chip.id))}
                             className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all cursor-pointer border ${
                               isSelected
                                 ? 'bg-orange-500/15 border-orange-500 text-orange-400 font-semibold'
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
                     {category && (
                       <button type="button" data-found-row onClick={() => { setShowSuggestions(false); setViewMode('map'); showOnMap(category, refOrigin); }}
                         className="flex min-h-14 w-full items-center gap-2.5 bg-orange-500/15 py-1.5 pl-2 pr-3 text-left active:bg-zinc-800/70">
                         <span className="flex w-14 shrink-0 justify-center text-orange-400"><KindIcon kind={category.kind} size={22} /></span>
                         <span className="min-w-0 flex-1">
                           <span className="block truncate text-base font-semibold leading-tight text-zinc-100">{category.label}</span>
                           <span className="mt-0.5 block truncate text-xs text-zinc-400">{inView?.word !== word ? '' : inView.total ? `${fmtNum(inView.total, 0)} nella mappa visibile` : `Nessuno qui, il primo a ${fmtKm(getDistance(refOrigin.lat, refOrigin.lng, category.near[0].coordinates.lat, category.near[0].coordinates.lng))}`}</span>
                         </span>
                         <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-orange-400"><MapIcon size={16} /> Sulla mappa</span>
                       </button>
                     )}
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
                         const isFav = favorites.has(suggestion.id);
                         const isHighlighted = idx === activeSuggestionIndex;

                         const inTour = tourWaypoints.some(w => w.id === suggestion.id);

                         return (
                           <PoiRow
                             key={suggestion.id}
                             poi={suggestion}
                             from={refOrigin}
                             onOpen={() => handleSuggestionClick(suggestion, false)}
                             look={isHighlighted ? 'bg-zinc-800/90' : ''}
                             facts={suggestion.id.startsWith('srv-') && suggestion.description !== suggestion.categoryLabel ? suggestion.description : undefined}
                             badge={isFav && <Heart size={12} className="shrink-0 self-center fill-red-500 text-red-500" />}
                           >
                             {/* Destra: aggiungi al percorso (o togli, se c'è già) */}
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
                               className={`${ROW_BUTTON} ${
                                 inTour ? 'bg-emerald-950/60 border-emerald-500 text-emerald-400' : 'bg-[#121316] border-zinc-800/90 text-emerald-400'
                               }`}
                               title={inTour ? 'Togli dal percorso' : 'Aggiungi al percorso'}
                             >
                               {inTour ? <Check size={17} /> : <Plus size={17} />}
                             </button>
                           </PoiRow>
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
                         setHighlight(map, pts.map(p => ({
                           type: 'Feature' as const, properties: { spot: true },
                           geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
                         })));
                         const b = new maplibregl.LngLatBounds();
                         pts.forEach(p => b.extend([p.coordinates.lng, p.coordinates.lat]));
                         map.fitBounds(b, { padding: { top: 140, bottom: 140, left: 50, right: 70 }, maxZoom: 15, duration: 700 });
                       } else if (displayList.length === 1) {
                         handleSuggestionClick(displayList[0], false);
                       } else {
                         setShowSuggestions(false);
                       }
                     }}
                     className="fixed bottom-6 right-5 z-[7100] w-14 h-14 rounded-2xl bg-[#4a2e16] hover:bg-[#5c391c] active:scale-95 border border-orange-500/50 text-orange-400 shadow-2xl flex items-center justify-center transition-all cursor-pointer"
                     title="Mostra risultati sulla mappa"
                   >
                     <MapIcon size={24} />
                   </button>
                 </div>
               );
             })()}
    </StayWhileKeyboardCloses>
  );
}

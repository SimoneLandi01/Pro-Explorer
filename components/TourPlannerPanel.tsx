// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { fetchAltitudeForCoordinate } from '../services/osmService.ts';
import { Loader2, Download, RefreshCw, X, Trash2, Route, BarChart3, Locate, ChevronUp, ChevronDown, PenLine } from 'lucide-react';
import { toMapZoom, getAppZoom } from '../services/mainMap.ts';
import RouteProfile from './RouteProfile';
import { fmtNum } from '../utils/poiText.ts';

export interface TourPlannerPanelProps {
  clearTourPlanner: any;
  computedTourRoute: any;
  exportPlannedTourToGpx: any;
  isComputingTour: any;
  isDrawingTour: any;
  isTourPlannerOpen: any;
  mapRef: any;
  moveTourWaypoint: any;
  promoteTourToActiveTrack: any;
  reverseTourWaypoints: any;
  setIsLayersMenuOpen: any;
  setIsTourPlannerOpen: any;
  setIsTrailsMenuOpen: any;
  setTourLoopBack: any;
  setTourPace: any;
  setTourWaypoints: any;
  showProfilePointOnMap: any;
  showToast: (msg: string) => void;
  startDrawingTour: () => void;
  toggleLegStraight: any;
  toggleWaypointInTour: any;
  tourLoopBack: any;
  tourPace: any;
  tourWaypoints: any;
  userLocation: any;
}

export default function TourPlannerPanel(props: TourPlannerPanelProps) {
  const { clearTourPlanner, computedTourRoute, exportPlannedTourToGpx, isComputingTour, isDrawingTour, isTourPlannerOpen, mapRef, moveTourWaypoint, promoteTourToActiveTrack, reverseTourWaypoints, setIsLayersMenuOpen, setIsTourPlannerOpen, setIsTrailsMenuOpen, setTourLoopBack, setTourPace, setTourWaypoints, showProfilePointOnMap, showToast, startDrawingTour, toggleLegStraight, toggleWaypointInTour, tourLoopBack, tourPace, tourWaypoints, userLocation } = props;
  return (
    <>
      {tourWaypoints.length > 0 && (
            <div data-tour="tour-header" className={`relative ${isTourPlannerOpen ? 'z-[4500]' : 'z-[3100]'} pointer-events-auto mx-auto w-full max-w-md bg-zinc-950/95 backdrop-blur-md border border-emerald-500/50 rounded-2xl px-3 py-2 shadow-2xl animate-in fade-in slide-in-from-top-2`}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setIsTourPlannerOpen(prev => {
                      const next = !prev;
                      if (next) {
                        setIsLayersMenuOpen(false);
                        setIsTrailsMenuOpen(false);
                      }
                      return next;
                    })
                  }
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                  title="Apri / Chiudi dettagli Pianificatore Tour"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0 font-mono text-xs font-black">
                    {isComputingTour ? <Loader2 size={14} className="animate-spin" /> : tourWaypoints.length}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        TOUR PLANNER
                      </span>
                      <span className="text-xs font-bold text-white truncate">
                        {tourWaypoints.length === 1
                          ? `1. ${tourWaypoints[0].name} (Aggiungi 2ª tappa)`
                          : `${tourWaypoints[0].name} → ${tourLoopBack ? tourWaypoints[0].name : tourWaypoints[tourWaypoints.length - 1].name}`}
                      </span>
                    </div>
                    {computedTourRoute ? (
                      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-300 mt-0.5 flex-wrap">
                        <span className="text-emerald-400 font-bold">
                          {fmtNum(computedTourRoute.stats.totalDistance, 1)} km
                        </span>
                        <span>•</span>
                        <span className="text-orange-400">+{computedTourRoute.stats.elevationGain} m</span>
                        <span>•</span>
                        <span className="text-sky-400">-{computedTourRoute.stats.elevationLoss} m</span>
                        <span>•</span>
                        <span className="text-zinc-300">
                          ~{Math.floor((computedTourRoute.stats.totalTimeSeconds || 0) / 3600)}h{' '}
                          {Math.round(((computedTourRoute.stats.totalTimeSeconds || 0) % 3600) / 60)}m
                        </span>
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {isComputingTour
                          ? 'Calcolo percorso sui sentieri OSM in corso...'
                          : 'Seleziona un altro Bivacco, Rifugio o Punto sulla mappa e premi +Tour'}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {computedTourRoute && (
                    <button
                      type="button"
                      onClick={promoteTourToActiveTrack}
                      className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition-colors cursor-pointer shadow"
                      title="Analizza profilo altimetrico, fondo, grado SAC e meteo di questo Tour"
                    >
                      Analizza
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setIsTourPlannerOpen(prev => {
                        const next = !prev;
                        if (next) {
                          setIsLayersMenuOpen(false);
                          setIsTrailsMenuOpen(false);
                        }
                        return next;
                      })
                    }
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 cursor-pointer"
                    title={isTourPlannerOpen ? 'Comprimi' : 'Espandi tappe'}
                  >
                    {isTourPlannerOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {!isDrawingTour && (
                    <button
                      type="button"
                      onClick={startDrawingTour}
                      className="p-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                      title="Disegna sulla mappa: tocca per aggiungere tappe"
                    >
                      <PenLine size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearTourPlanner}
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 border border-zinc-800 cursor-pointer"
                    title="Svuota Tour"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Pannello Espanso Tappe & Azioni Komoot-Style */}
              {isTourPlannerOpen && (
                <div className="mt-2.5 pt-2.5 border-t border-zinc-800/90 space-y-2.5 max-h-[52vh] overflow-y-auto">
                  {/* Azioni Rapide Ordine / Anello / Partenza GPS */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {userLocation && !tourWaypoints.some(w => w.id === 'gps-origin') && (
                        <button
                          type="button"
                          onClick={async () => {
                            const alt = await fetchAltitudeForCoordinate(userLocation.lat, userLocation.lng).catch(() => null);
                            setTourWaypoints(prev => [
                              {
                                id: 'gps-origin',
                                name: 'La Mia Posizione GPS',
                                lat: userLocation.lat,
                                lng: userLocation.lng,
                                altitude: alt,
                                category: 'GPS',
                              },
                              ...prev,
                            ]);
                            showToast("Posizione GPS impostata come Partenza (Tappa 1)");
                          }}
                          className="px-2 py-1 rounded-lg bg-blue-950/70 hover:bg-blue-900/70 border border-blue-500/40 text-blue-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Locate size={11} /> + Parti da GPS
                        </button>
                      )}
                      {tourWaypoints.length >= 2 && (
                        <>
                          <button
                            type="button"
                            onClick={reverseTourWaypoints}
                            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Inverti ordine tappe"
                          >
                            <RefreshCw size={10} /> Inverti Giro
                          </button>
                          <button
                            type="button"
                            onClick={() => setTourLoopBack(prev => !prev)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              tourLoopBack
                                ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-400'
                            }`}
                            title="Chiudi l'itinerario tornando alla prima tappa"
                          >
                            <Route size={11} /> {tourLoopBack ? 'Anello Attivo ✓' : 'Chiudi ad Anello'}
                          </button>
                        </>
                      )}
                    </div>
                    {computedTourRoute && (
                      <span className="text-[9px] font-mono text-zinc-500">
                        {tourWaypoints.length > 1 && tourWaypoints.slice(1).every(w => w.straight) && !tourLoopBack
                          ? 'Linea retta (fuori sentiero)'
                          : computedTourRoute.routingSource === 'offline_trails'
                          ? tourWaypoints.some(w => w.straight) ? 'Sentieri e tratti in linea retta' : 'Sentieri (calcolo nel telefono)'
                          : computedTourRoute.routingSource === 'brouter_hiking'
                          ? 'Sentieri Alpini 3D (BRouter)'
                          : computedTourRoute.routingSource === 'osm_foot'
                          ? 'Sentieri OSM (Foot)'
                          : 'Traccia Diretta DEM'}
                      </span>
                    )}
                  </div>

                  {/* Andatura: cambia i tempi (formula DIN/CAI = normale) */}
                  <div data-tour="planner-pace" className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-zinc-400 mr-1">Andatura</span>
                    {([[1.25, 'Lenta'], [1, 'Normale'], [0.8, 'Veloce']] as const).map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setTourPace(v)}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold ${
                          tourPace === v ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300' : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Profilo altimetrico interattivo (come nella barra del disegno) */}
                  {computedTourRoute && tourWaypoints.length >= 2 && computedTourRoute.points.length >= 2 && !isComputingTour && (
                    <div data-tour="planner-profile" className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-2 py-1.5">
                      <RouteProfile
                        points={computedTourRoute.points}
                        segments={computedTourRoute.segments}
                        totalSeconds={computedTourRoute.stats.totalTimeSeconds}
                        onHover={showProfilePointOnMap}
                      />
                    </div>
                  )}

                  {/* Lista Tappe Riordinabile */}
                  <div className="space-y-1.5">
                    {tourWaypoints.map((wp, idx) => {
                      const legAfter = computedTourRoute?.legs?.[idx];
                      return (
                        <div key={`${wp.id}-${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (mapRef.current) {
                                  mapRef.current.flyTo({ center: [wp.lng, wp.lat], zoom: toMapZoom(Math.max(getAppZoom(mapRef.current), 14)), duration: 600 });
                                }
                              }}
                              className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
                            >
                              <span
                                className={`w-5 h-5 rounded-full text-[10px] font-mono font-black flex items-center justify-center shrink-0 ${
                                  idx === 0
                                    ? 'bg-emerald-600 text-white'
                                    : idx === tourWaypoints.length - 1 && !tourLoopBack
                                    ? 'bg-orange-600 text-white'
                                    : 'bg-zinc-800 text-emerald-400 border border-emerald-500/40'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-white truncate">{wp.name}</div>
                                <div className="text-[9px] font-mono text-zinc-400">
                                  {wp.category ? `${wp.category} · ` : ''}
                                  {wp.altitude ? `${wp.altitude} m` : `${wp.lat.toFixed(4)}, ${wp.lng.toFixed(4)}`}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveTourWaypoint(idx, -1)}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-300 cursor-pointer"
                                title="Sposta tappa in su"
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === tourWaypoints.length - 1}
                                onClick={() => moveTourWaypoint(idx, 1)}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-300 cursor-pointer"
                                title="Sposta tappa in giù"
                              >
                                <ChevronDown size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleWaypointInTour(wp)}
                                className="p-1 rounded bg-zinc-800 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 cursor-pointer"
                                title="Rimuovi tappa"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>

                          {/* Inter-tappa: distanza, dislivello e tempo parziale CAI */}
                          {legAfter && (
                            <div className="pl-6 flex items-center gap-2 text-[9px] font-mono text-zinc-400">
                              <span className="text-emerald-500">↓</span>
                              <span>{fmtNum(legAfter.distanceKm, 1)} km</span>
                              <span>·</span>
                              <span className="text-orange-400">+{legAfter.elevationGain} m</span>
                              <span>·</span>
                              <span className="text-sky-400">-{legAfter.elevationLoss} m</span>
                              <span>·</span>
                              <span>
                                ~{Math.floor(legAfter.durationMinutes / 60) > 0 ? `${Math.floor(legAfter.durationMinutes / 60)}h ` : ''}
                                {legAfter.durationMinutes % 60}m
                              </span>
                              {idx + 1 < tourWaypoints.length && (
                                <button
                                  type="button"
                                  onClick={() => toggleLegStraight(idx + 1)}
                                  className={`ml-auto px-1.5 py-0.5 rounded border text-[9px] font-sans font-bold ${
                                    tourWaypoints[idx + 1].straight
                                      ? 'border-amber-500/60 text-amber-300 bg-amber-950/40'
                                      : 'border-zinc-700 text-zinc-300 bg-zinc-900'
                                  }`}
                                  title="Tratto sui sentieri o in linea retta"
                                >
                                  {tourWaypoints[idx + 1].straight ? 'Linea retta' : 'Sentiero'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* CTA Finali: Analisi Completa nel Pannello GPX & Esportazione .GPX */}
                  {computedTourRoute && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={promoteTourToActiveTrack}
                        className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
                      >
                        <BarChart3 size={14} /> Analizza Profilo & Meteo
                      </button>
                      <button
                        type="button"
                        onClick={exportPlannedTourToGpx}
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download size={14} className="text-orange-400" /> Esporta Tour .GPX
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
    </>
  );
}

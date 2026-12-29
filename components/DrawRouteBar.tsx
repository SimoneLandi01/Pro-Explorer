// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Mountain, Loader2, Plus, X, Crosshair, Undo2, ArrowLeftRight, ArrowUpDown, Repeat, Check } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import RouteProfile from './RouteProfile';
import { pointsAt } from '../services/mapInspect.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { INFO_CORNER, InfoButton } from './PanelUi.tsx';

export interface DrawRouteBarProps {
  addTapWaypointRef: any;
  computedTourRoute: any;
  crossPos: any;
  drawStraight: any;
  /** Luogo scelto dalla ricerca durante il disegno: si aggiunge con un tocco */
  drawPlace: { name: string } | null;
  addDrawPlace: () => void;
  clearDrawPlace: () => void;
  finishDrawingTour: () => void;
  isComputingTour: any;
  isDrawingTour: any;
  mapRef: any;
  outAndBackTour: any;
  reverseTourWaypoints: any;
  setDrawStraight: any;
  setTourLoopBack: any;
  setTourProfile: any;
  showProfilePointOnMap: any;
  tourHistoryLen: any;
  tourLoopBack: any;
  tourProfile: any;
  tourWaypoints: any;
  undoTourEdit: any;
}

export default function DrawRouteBar(props: DrawRouteBarProps) {
  const { addTapWaypointRef, computedTourRoute, crossPos, drawStraight, finishDrawingTour, isComputingTour, isDrawingTour, mapRef, outAndBackTour, reverseTourWaypoints, setDrawStraight, setTourLoopBack, setTourProfile, showProfilePointOnMap, tourHistoryLen, tourLoopBack, tourProfile, tourWaypoints, undoTourEdit } = props;
  return (
    <>
      {isDrawingTour && (() => {
        const st = computedTourRoute && tourWaypoints.length >= 2 ? computedTourRoute.stats : null;
        const mins = st ? Math.round(st.totalTimeSeconds / 60) : 0;
        const time = fmtDuration(mins);
        const gaps = computedTourRoute?.gapLegs ?? 0;
        const btn = 'flex flex-col items-center justify-center gap-0.5 rounded-xl border border-zinc-700 bg-zinc-800/90 py-1.5 text-[10px] font-bold text-zinc-100 active:bg-zinc-700 disabled:opacity-40';
        return (
          <div
            data-tour="draw-bar"
            data-cross-bar
            className="fixed left-2 right-2 bottom-2 z-[3600] rounded-2xl border border-emerald-500/50 bg-zinc-900/95 p-3 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
          >
            <div className="flex items-center justify-between gap-2 text-white min-h-[26px]">
              {st ? (
                <>
                  <span className="text-base font-black">{st.totalDistance < 1 ? `${Math.round(st.totalDistance * 1000)} m` : `${fmtNum(st.totalDistance, 1)} km`}</span>
                  <span className="text-base font-black whitespace-nowrap">{time}</span>
                  <span className="text-sm font-bold whitespace-nowrap text-orange-400">↑ {st.elevationUnknown ? '–' : st.elevationGain} m</span>
                  <span className="text-sm font-bold whitespace-nowrap text-sky-400">↓ {st.elevationUnknown ? '–' : st.elevationLoss} m</span>
                </>
              ) : (
                <span className="text-xs text-zinc-300">
                  {tourWaypoints.length === 0 ? 'Tocca la mappa per mettere la partenza.' : 'Tocca la mappa per la prossima tappa.'}
                </span>
              )}
              {isComputingTour && <Loader2 size={16} className="animate-spin text-emerald-400 shrink-0" />}
            </div>
            {props.drawPlace && (
              <div data-draw-place className="mt-2 flex gap-1.5">
                <button type="button" onClick={props.addDrawPlace} className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-[13px] font-black text-white">
                  <Plus size={17} className="shrink-0" /> <span className="truncate">Aggiungi {props.drawPlace.name}</span>
                </button>
                <button type="button" aria-label="Non aggiungerlo" onClick={props.clearDrawPlace} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 text-zinc-300"><X size={17} /></button>
              </div>
            )}
            {gaps > 0 && !isComputingTour && (
              <div className="mt-1 text-[11px] leading-snug text-amber-300">
                {computedTourRoute?.routingSource === 'direct_trail'
                  ? 'Linea retta: per seguire i sentieri anche senza rete scarica la mappa Montagna da Impostazioni › Mappe offline.'
                  : `${gaps === 1 ? 'Un tratto è' : `${gaps} tratti sono`} in linea retta: avvicina la tappa a un sentiero.`}
              </div>
            )}
            {tourProfile === 'hike' && computedTourRoute?.profileIgnored && !isComputingTour && (
              <div data-profile-ignored className="mt-1 text-[11px] leading-snug text-amber-300">
                {computedTourRoute.profileIgnored === 'no-map'
                  ? 'Qui «Escursionismo» non evita ferrate e tratti difficili: scarica la mappa Montagna da Impostazioni › Mappe offline.'
                  : 'Qui «Escursionismo» non evita ferrate e tratti difficili: la mappa Montagna non ha sentieri che uniscono tutte le tappe.'}
              </div>
            )}
            {st && computedTourRoute && computedTourRoute.points.length >= 2 && !isComputingTour && (
              <div data-tour="draw-profile-chart" className="mt-2">
                <RouteProfile
                  points={computedTourRoute.points}
                  segments={computedTourRoute.segments}
                  totalSeconds={st.totalTimeSeconds}
                  onHover={showProfilePointOnMap}
                />
              </div>
            )}
            <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              data-tour="draw-center"
              onClick={() => {
                const map = mapRef.current;
                if (!map || !crossPos) return;
                const r = map.getContainer().getBoundingClientRect();
                const pt = new maplibregl.Point(crossPos.x - r.left, crossPos.y - r.top);
                addTapWaypointRef.current(map.unproject(pt), pointsAt(map, pt));
              }}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-emerald-500/70 bg-emerald-950/60 py-2.5 text-[13px] font-black text-emerald-200 active:bg-emerald-900"
            >
              <Crosshair size={17} /> Tappa al mirino
            </button>
            <div className="relative flex w-[42%] shrink-0">
            <button
              type="button"
              data-tour="draw-mode"
              onClick={() => setDrawStraight(v => !v)}
              className={`flex-1 flex flex-col items-center justify-center rounded-xl border py-1 text-[11px] font-black leading-tight ${
                drawStraight ? 'border-amber-500/70 bg-amber-950/50 text-amber-200' : 'border-zinc-700 bg-zinc-800/90 text-zinc-100'
              }`}
            >
              <span className="text-[9px] font-semibold text-zinc-400">Prossimi tratti</span>
              {drawStraight ? 'Linea retta' : 'Sui sentieri'}
            </button>
            <InfoButton id="drawModes" className={INFO_CORNER} />
            </div>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <button type="button" data-tour="draw-undo" className={btn} onClick={undoTourEdit} disabled={!tourHistoryLen}><Undo2 size={15} />Annulla</button>
              <button type="button" className={btn} onClick={reverseTourWaypoints} disabled={tourWaypoints.length < 2}><ArrowUpDown size={15} />Inverti</button>
              <button type="button" data-tour="draw-back" className={btn} onClick={outAndBackTour} disabled={tourWaypoints.length < 2}><ArrowLeftRight size={15} />Andata e ritorno</button>
              <button type="button" className={`${btn} ${tourLoopBack ? 'border-emerald-500 text-emerald-300' : ''}`} onClick={() => setTourLoopBack(v => !v)} disabled={tourWaypoints.length < 2}><Repeat size={15} />Anello</button>
              <button type="button" data-tour="draw-profile" className={btn} onClick={() => setTourProfile(p => (p === 'hike' ? 'alpine' : 'hike'))}><Mountain size={15} />{tourProfile === 'hike' ? 'Escursionismo' : 'Alpinismo'}</button>
              <button type="button" data-tour="draw-done" className={`${btn} border-emerald-500 bg-emerald-700 text-white`} onClick={finishDrawingTour}><Check size={15} />Fine</button>
            </div>
          </div>
        );
      })()}
    </>
  );
}

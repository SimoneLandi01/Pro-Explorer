// Pianificatore: barra bassa sempre alta uguale, così il mirino non si sposta; i comandi rari stanno nel menu ⋮, tappe e
// profilo nel pannello che si tira su (richieste del proprietario, 30/12/2026; docs/gruppo-6-pianificatore.md).
import { useMemo, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { ArrowLeftRight, ArrowUpDown, Check, ChevronDown, Crosshair, Download, Loader2, Locate, Maximize2, Minimize2, MoreVertical, Plus, Repeat, Route, Trash2, Undo2 } from 'lucide-react';
import type { ComputedTourRoute, TourWaypoint } from '../services/osmService.ts';
import { attrKind, attrSac, type TrailProfile } from '../services/trailGraph.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { repeatedKm } from '../utils/routeMarks.ts';
import { hutAt } from '../utils/tripPlan.ts';
import { useRoutePlaces, useRoutePoints } from '../hooks/useRoutePlaces.ts';
import { useSheetDrag, type SheetSize } from '../hooks/useSheetDrag.ts';
import { POIType, type POI } from '../types.ts';
import { Choice, CloseButton, ICON_BUTTON, InfoButton, SECTION_TITLE, SheetHandle } from './PanelUi.tsx';
import RouteProfile, { type ProfilePoint } from './RouteProfile.tsx';
import PlannerDetails, { type PlannerDetailsProps } from './PlannerDetails.tsx';
import StopList from './StopList.tsx';

/** bar: solo la barra; menu: i tre puntini; stops, profile, details e loop (proponi un giro): pannello tirato su */
export type PlannerView = 'bar' | 'menu' | 'stops' | 'profile' | 'details' | 'loop';
export const isPlannerSheet = (v: PlannerView) => v === 'stops' || v === 'profile' || v === 'details' || v === 'loop';

export interface PlannerBarProps {
  view: PlannerView;
  setView: (v: PlannerView) => void;
  /** Altezza del pannello; conta solo quando è aperto (view diversa da bar e menu) */
  size: SheetSize;
  setSize: (s: SheetSize) => void;
  /** Si sta guardando la scheda di un punto: la barra si fa da parte, ma tiene il suo posto */
  aside?: boolean;
  stops: TourWaypoint[];
  loop: boolean;
  route: ComputedTourRoute | null;
  computing: boolean;
  profile: TrailProfile;
  setProfile: (p: TrailProfile) => void;
  straight: boolean;
  setStraight: (on: boolean) => void;
  pace: number;
  setPace: (p: number) => void;
  canUndo: boolean;
  /** Luogo scelto dalla ricerca: si aggiunge con un tocco */
  place: { name: string } | null;
  /** Tappa toccata sulla mappa: il tocco non la toglie più da solo, chiede cosa fare */
  picked: number | null;
  onDropPick: () => void;
  onAddPlace: () => void;
  onDropPlace: () => void;
  onAddAtCross: () => void;
  onUndo: () => void;
  onReverse: () => void;
  onOutAndBack: () => void;
  onToggleLoop: () => void;
  onStartHere?: () => void;
  onProposeLoop: () => void;
  /** «Proponi un giro»: il contenuto del pannello quando view è loop. area e style: la parte che cambia altezza */
  loopFinder: (area: Ref<HTMLDivElement>, style: CSSProperties) => ReactNode;
  /** Ci sono giri trovati: abbassando il pannello si riduce, non si chiude */
  loopFound: boolean;
  onClear: () => void;
  onExport: () => void;
  onSave: () => void;
  onClose: () => void;
  onSearch: () => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onToggleStraight: (index: number) => void;
  onShow: (stop: TourWaypoint) => void;
  onProfilePoint: (p: ProfilePoint | null, second?: ProfilePoint | null, held?: boolean) => void;
  onNight: (index: number | null) => void;
  /** «Dettagli»: partenza, meteo, acqua, rifugi e notte */
  details: Omit<PlannerDetailsProps, 'route' | 'stops' | 'loop' | 'places' | 'points'>;
  pois: POI[];
  favorites?: Set<string>;
}

const PACES = [[1.25, 'Lenta'], [1, 'Normale'], [0.8, 'Veloce']] as const;
const km = (n: number) => (n < 1 ? `${Math.round(n * 1000)} m` : `${fmtNum(n, 1)} km`);

/** Il tratto più difficile del percorso, dai dati di OpenStreetMap */
function hardest(route: ComputedTourRoute): string {
  const segs = route.segments ?? [], sac = Math.max(0, ...segs.map(s => attrSac(s.attr)));
  const parts = [segs.some(s => attrKind(s.attr) === 4) ? 'via ferrata' : '', sac ? `T${sac}` : ''].filter(Boolean);
  return parts.length ? parts.join(', ') : 'non indicata';
}

/** Sotto, ripassare sulla stessa strada è normale (partenza da un parcheggio, ultimo pezzo) */
const REPEATED_KM = 0.5;

function warning({ route, computing, profile, stops, loop }: PlannerBarProps, twice: number): string {
  if (!route || computing || stops.length < 2) return '';
  const gaps = route.gapLegs ?? 0;
  if (gaps && route.routingSource === 'direct_trail') return 'Linea retta: per seguire i sentieri anche senza rete scarica la mappa Montagna da Impostazioni › Mappe offline.';
  if (gaps) return `${gaps === 1 ? 'Una tappa è lontana' : 'Alcune tappe sono lontane'} dai sentieri: il pezzo tratteggiato va dritto.`;
  if (profile === 'hike' && route.profileIgnored) {
    return `Qui «Escursionismo» non evita ferrate e tratti difficili: ${route.profileIgnored === 'no-map'
      ? 'scarica la mappa Montagna da Impostazioni › Mappe offline.' : 'la mappa Montagna non ha sentieri che uniscono tutte le tappe.'}`;
  }
  return loop && twice >= REPEATED_KM ? `L'anello ripassa sulla stessa strada per ${km(twice)}.` : '';
}

export default function PlannerBar(props: PlannerBarProps) {
  const { view, setView, stops, loop, route, computing, place, picked } = props;
  const twice = useMemo(() => (route ? repeatedKm(route.latlngs) : 0), [route]);
  const held = picked === null ? null : stops[picked];
  const st = route && stops.length >= 2 ? route.stats : null;
  const ready = !!st && !computing, two = stops.length >= 2, sheet = isPlannerSheet(view), note = warning(props, twice);
  const huts = useMemo(() => {
    const all = sheet ? props.pois.filter(p => p.type === POIType.REFUGE || p.type === POIType.BIVOUAC) : [];
    return stops.map(s => !!hutAt(s, all));
  }, [sheet, stops, props.pois]);
  /** Ultimo percorso finito con le sue tappe: durante un ricalcolo «Dettagli» resta fermo invece di sparire e tornare in cima */
  const settled = useRef<{ route: ComputedTourRoute; stops: TourWaypoint[]; loop: boolean } | null>(null);
  if (!two) settled.current = null;
  else if (route && !computing && route.legs.length === stops.length - (loop ? 0 : 1)) settled.current = { route, stops, loop };
  const shownRoute = sheet && view !== 'loop' ? settled.current?.route : null, points = useRoutePoints(shownRoute), places = useRoutePlaces(points, props.pois);
  const inLoop = view === 'loop', size: SheetSize = sheet ? props.size : 'low';
  const resize = (s: SheetSize) => {
    if (s === 'low' && !(inLoop && props.loopFound)) setView('bar');
    else { if (!sheet) setView('stops'); props.setSize(s); }
  };
  const drag = useSheetDrag(size, resize, inLoop && props.loopFound ? 34 : 44);
  const open = sheet || drag.dragging;

  const Item = ({ icon, label, onClick, off, on, tour }: { icon: ReactNode; label: string; onClick: () => void; off?: boolean; on?: boolean; tour?: string }) => (
    <button type="button" data-tour={tour} disabled={off} aria-pressed={on} onClick={() => { onClick(); setView('bar'); }}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm font-semibold text-zinc-100 active:bg-zinc-800 disabled:text-zinc-600">
      {icon}<span className="flex-1">{label}</span>{on && <Check size={17} className="text-orange-400" />}
    </button>
  );

  return (
    <>
      {/* Toccando fuori il menu si chiude, senza mettere una tappa */}
      {view === 'menu' && <div data-planner-menu-close className="fixed inset-0 z-[3590]" onClick={() => setView('bar')} />}
      <div data-tour="draw-bar" data-cross-bar data-sheet-box data-size={sheet ? size : undefined} className={`fixed inset-x-0 bottom-0 z-[3600] mx-auto max-w-xl rounded-t-2xl border-t border-emerald-500/50 bg-zinc-900 px-3 shadow-2xl sm:border-x ${props.aside ? 'invisible' : ''}`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}>

        {/* Avvisi sopra la barra, non dentro: la barra resta alta uguale e il mirino fermo */}
        {view === 'bar' && (place || held || note) && (
          <div data-cross-extra className="absolute z-10 bottom-full left-0 right-14 mb-2">
            {place ? (
              <div data-draw-place className="flex gap-1.5">
                <button type="button" onClick={props.onAddPlace} className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white shadow-xl">
                  <Plus size={17} className="shrink-0" /> <span className="truncate">Aggiungi {place.name}</span>
                </button>
                <CloseButton label="Non aggiungerlo" onClick={props.onDropPlace} className="border border-zinc-700 bg-zinc-900" />
              </div>
            ) : held && picked !== null ? (
              <div data-picked-stop className="flex items-center rounded-xl border border-zinc-700 bg-zinc-900/95 pl-3 shadow-xl">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">{picked + 1}. {held.name}</span>
                <button type="button" onClick={() => props.onRemove(picked)} className="flex min-h-11 items-center gap-1.5 px-3 text-sm font-bold text-red-300"><Trash2 size={16} /> Togli</button>
                <CloseButton label="Lascia la tappa" onClick={props.onDropPick} />
              </div>
            ) : (
              <p data-profile-ignored={route?.profileIgnored && props.profile === 'hike' ? '' : undefined} data-planner-note className="rounded-xl border border-amber-500/40 bg-zinc-900/95 px-3 py-2 text-xs leading-snug text-amber-300 shadow-xl">{note}</p>
            )}
          </div>
        )}

        {view === 'menu' && (
          <div data-planner-menu className="absolute z-10 bottom-full left-0 mb-2 max-h-[70vh] w-[290px] max-w-full overflow-y-auto scroll-tondo rounded-2xl border border-zinc-700 bg-zinc-900 p-2 shadow-2xl">
            <button type="button" data-tour="draw-loop" onClick={props.onProposeLoop} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm font-semibold text-emerald-300 active:bg-zinc-800"><Route size={18} /> Proponi un giro</button>
            <div className="my-1 border-t border-zinc-800" />
            <Item icon={<ArrowUpDown size={18} className="text-zinc-400" />} label="Inverti il verso" onClick={props.onReverse} off={!two} />
            <Item tour="draw-back" icon={<ArrowLeftRight size={18} className="text-zinc-400" />} label="Andata e ritorno" onClick={props.onOutAndBack} off={!two} />
            <Item icon={<Repeat size={18} className="text-zinc-400" />} label="Chiudi ad anello" onClick={props.onToggleLoop} off={!two} on={loop} />
            {props.onStartHere && <Item icon={<Locate size={18} className="text-zinc-400" />} label="Parti dalla mia posizione" onClick={props.onStartHere} />}
            <div className="my-1 border-t border-zinc-800" />
            <div className="flex items-center justify-between pl-2"><p className={SECTION_TITLE}>Sentieri da usare</p><InfoButton id="drawModes" className="-my-1" /></div>
            <div data-tour="draw-profile" role="radiogroup" aria-label="Sentieri da usare" className="mb-2 grid grid-cols-2 gap-2 px-2">
              <Choice label="Escursionismo" on={props.profile === 'hike'} onPick={() => props.setProfile('hike')} />
              <Choice label="Alpinismo" on={props.profile === 'alpine'} onPick={() => props.setProfile('alpine')} />
            </div>
            <p className={`${SECTION_TITLE} mb-1.5 pl-2`}>Prossimi tratti</p>
            <div data-tour="draw-mode" role="radiogroup" aria-label="Prossimi tratti" className="mb-2 grid grid-cols-2 gap-2 px-2">
              <Choice label="Sui sentieri" on={!props.straight} onPick={() => props.setStraight(false)} />
              <Choice label="Linea retta" on={props.straight} onPick={() => props.setStraight(true)} />
            </div>
            <div className="my-1 border-t border-zinc-800" />
            <Item icon={<Download size={18} className="text-zinc-400" />} label="Esporta GPX" onClick={props.onExport} off={!ready} />
            <Item icon={<Trash2 size={18} className="text-red-400" />} label="Svuota il percorso" onClick={props.onClear} off={!stops.length} />
          </div>
        )}

        <div className="flex h-14 items-center">
          <button type="button" data-planner-head aria-expanded={size !== 'low'} aria-label={inLoop ? 'Pannello dei giri' : sheet ? 'Chiudi tappe, profilo e dettagli' : 'Tappe, profilo e dettagli'} disabled={!stops.length && !sheet}
            className="flex h-full min-w-0 flex-1 sheet-grip flex-col justify-center gap-1.5 text-left"
            {...drag.handle}
            onClick={() => { if (drag.tapped()) resize(size === 'mid' ? 'low' : 'mid'); }}>
            <SheetHandle className={`translate-x-7 ${stops.length || sheet ? '' : 'opacity-0'}`} />
            <span data-planner-stats className="flex h-6 w-full items-center justify-between gap-2 whitespace-nowrap pr-1 text-white">
              {view === 'loop' ? <span className="text-[15px] font-black">Proponi un giro</span> : st ? (
                <>
                  <span className="text-[15px] font-black">{km(st.totalDistance)}</span>
                  <span className="text-[15px] font-black">{fmtDuration(Math.round(st.totalTimeSeconds / 60))}</span>
                  <span className="text-sm font-bold text-orange-400">↑ {st.elevationUnknown ? '–' : st.elevationGain} m</span>
                  <span className="text-sm font-bold text-sky-400">↓ {st.elevationUnknown ? '–' : st.elevationLoss} m</span>
                </>
              ) : (
                <span className="truncate text-sm text-zinc-300">{!stops.length ? 'Tocca la mappa: da dove parti?' : computing ? 'Cerco i sentieri…' : 'Tocca la mappa per la prossima tappa'}</span>
              )}
            </span>
          </button>
          <span className="flex w-5 shrink-0 justify-center">{computing && <Loader2 size={16} className="animate-spin text-emerald-400" />}</span>
          {inLoop ? <CloseButton label="Chiudi i giri" className="-mr-2" onClick={() => setView('bar')} /> : <CloseButton label="Chiudi il pianificatore" className="-mr-2" onClick={props.onClose} />}
        </div>

        {inLoop ? <div data-planner-sheet>{props.loopFinder(drag.area, drag.style)}</div> : open && (
          <div data-planner-sheet>
            <div role="tablist" className="mb-2 grid grid-cols-3 gap-2">
              <Choice label={`Tappe (${stops.length})`} on={view === 'stops'} onPick={() => setView('stops')} />
              <Choice label="Profilo" on={view === 'profile'} onPick={() => setView('profile')} />
              <Choice label="Dettagli" on={view === 'details'} onPick={() => setView('details')} />
            </div>
            <div data-planner-scroll ref={drag.area} style={drag.style} className="mb-2 overflow-y-auto overscroll-contain">
              {view === 'stops' || !sheet ? (
                <StopList stops={stops} loop={loop} route={computing ? null : route} onMove={props.onMove} onRemove={props.onRemove} onToggleStraight={props.onToggleStraight} onShow={props.onShow} onSearch={props.onSearch} huts={huts} onNight={props.onNight} />
              ) : view === 'details' ? (
                settled.current && settled.current.route.points.length >= 2
                  ? <div className={computing ? 'opacity-50' : ''}><PlannerDetails {...props.details} {...settled.current} points={points} places={places} /></div>
                  : <p className="py-6 text-center text-sm text-zinc-400">{two ? 'Cerco i sentieri…' : 'I dettagli compaiono con due tappe.'}</p>
              ) : st && route && route.points.length >= 2 ? (
                <div className={computing ? 'opacity-50' : ''}>
                  <div data-tour="planner-profile">
                    <RouteProfile points={route.points} segments={route.segments} totalSeconds={st.totalTimeSeconds} heightClass="h-28" eleUnknown={route.profileUnknown} onHover={props.onProfilePoint} places={shownRoute === route ? places : undefined} favorites={props.favorites} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3">
                    <div><dt className="text-xs text-zinc-400">Quota</dt><dd className="text-sm font-bold text-zinc-100">{route.profileUnknown ? '–' : `${st.minElevation}–${st.maxElevation} m`}</dd></div>
                    <div data-planner-grade><dt className="text-xs text-zinc-400">Difficoltà massima</dt><dd className="text-sm font-bold text-zinc-100">{hardest(route)}</dd></div>
                    {twice >= 0.1 && <div data-planner-twice className="mt-2"><dt className="text-xs text-zinc-400">Stessa strada due volte</dt><dd className="text-sm font-bold text-zinc-100">{km(twice)}</dd></div>}
                  </dl>
                  <p className={`${SECTION_TITLE} mb-1.5 mt-3`}>Andatura</p>
                  <div data-tour="planner-pace" role="radiogroup" aria-label="Andatura" className="grid grid-cols-3 gap-2">
                    {PACES.map(([v, label]) => <Choice key={v} label={label} on={props.pace === v} onPick={() => props.setPace(v)} />)}
                  </div>
                </div>
              ) : <p className="py-6 text-center text-sm text-zinc-400">Il profilo compare con due tappe.</p>}
            </div>
          </div>
        )}

        {!inLoop && <div className="flex items-center gap-2">
          <button type="button" data-tour="draw-menu" aria-label="Altri comandi" aria-expanded={view === 'menu'} onClick={() => setView(view === 'menu' ? 'bar' : 'menu')} className={`${ICON_BUTTON} border border-zinc-700 bg-zinc-800 text-zinc-200`}><MoreVertical size={19} /></button>
          <button type="button" data-tour="draw-undo" aria-label="Annulla l'ultima modifica" disabled={!props.canUndo} onClick={props.onUndo} className={`${ICON_BUTTON} border border-zinc-700 bg-zinc-800 text-zinc-200 disabled:opacity-40`}><Undo2 size={19} /></button>
          {sheet ? (
            <button type="button" onClick={() => setView('bar')} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-[13px] font-bold text-zinc-100"><ChevronDown size={17} /> Alla mappa</button>
          ) : (
            <button type="button" data-tour="draw-center" onClick={props.onAddAtCross}
              className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border text-[13px] font-black ${props.straight ? 'border-amber-500/70 bg-amber-950/60 text-amber-200' : 'border-emerald-500/70 bg-emerald-950/60 text-emerald-200 active:bg-emerald-900'}`}>
              <Crosshair size={17} /> {props.straight ? 'Tappa · dritta' : 'Tappa al mirino'}
            </button>
          )}
          {sheet && <button type="button" data-planner-full aria-label={size === 'full' ? 'Riduci il pannello' : 'Pannello a tutto schermo'} onClick={() => resize(size === 'full' ? 'mid' : 'full')} className={`${ICON_BUTTON} border border-zinc-700 bg-zinc-800 text-zinc-200`}>{size === 'full' ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>}
          <button type="button" data-tour="draw-done" disabled={!ready} onClick={props.onSave} className="h-11 shrink-0 rounded-xl bg-emerald-700 px-3.5 text-[13px] font-black text-white active:bg-emerald-800 disabled:bg-zinc-800 disabled:text-zinc-500">Salva</button>
        </div>}
      </div>
    </>
  );
}

/** Percorso non ancora salvato, a pianificatore chiuso: una riga in alto per riaprirlo o buttarlo */
export function PlannerPill({ stops, loop, route, computing, onOpen, onClear }: { stops: TourWaypoint[]; loop: boolean; route: ComputedTourRoute | null; computing: boolean; onOpen: () => void; onClear: () => void }) {
  if (!stops.length) return null;
  const st = stops.length >= 2 ? route?.stats : null;
  return (
    <div data-tour="tour-header" className="pointer-events-auto relative z-[3100] mx-auto flex w-full max-w-md items-center rounded-2xl border border-emerald-500/50 bg-zinc-900/95 pl-3 shadow-2xl">
      <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left">
        {computing ? <Loader2 size={17} className="shrink-0 animate-spin text-emerald-400" /> : <Route size={17} className="shrink-0 text-emerald-400" />}
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-bold text-zinc-100">{stops.length === 1 ? `Da ${stops[0].name}` : loop ? `Anello da ${stops[0].name}` : `${stops[0].name} → ${stops[stops.length - 1].name}`}</span>
          <span className="block truncate text-xs text-zinc-400">{st ? <>{km(st.totalDistance)} · {fmtDuration(Math.round(st.totalTimeSeconds / 60))} · <span className="text-orange-400">↑ {st.elevationUnknown ? '–' : st.elevationGain} m</span></> : computing ? 'Cerco i sentieri…' : 'Tocca per continuare il percorso'}</span>
        </span>
      </button>
      <CloseButton label="Svuota il percorso" onClick={onClear} />
    </div>
  );
}

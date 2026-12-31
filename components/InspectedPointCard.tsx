// Scheda in basso, uguale per tutti i punti della mappa (scelta del proprietario, 23/12/2026): rifugi e bivacchi
// dell'elenco, cime, sentieri, punti vuoti. Ridotta: nome, quota, meteo, segnale. Allargata: tutto il resto.
import React from 'react';
import { ChevronDown, ChevronUp, Compass, Copy, Heart, Info, Loader2, MapPin, Mountain, Plus, Route, Sun, Sunrise } from 'lucide-react';
import AvalancheCard from './AvalancheCard.tsx';
import { computeSolarTimes, isNightAt } from '../utils/geo.ts';
import type { CardPoint } from '../utils/mapPoint.ts';
import type { POI } from '../types.ts';
import GpxPointButton, { type GpxPoint } from './GpxPointButton.tsx';
import SignalBox, { OperatorSignal } from './SignalBox';
import type { NetworkId } from '../services/signalModel';
import { getWeatherIcon } from './weatherIcons.tsx';
import { ACTION, ACTION_LOOK, Action, CloseButton, ICON_BUTTON, PANEL_TITLE, SheetHandle } from './PanelUi.tsx';
import RouteProfile from './RouteProfile.tsx';
import SiteLink from './SiteLink.tsx';
import { trailSignSvg } from '../services/trailSign.ts';
import { walkSeconds } from '../services/trackEdit.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import type { TrailSummary } from '../services/mapInspect.ts';
import type { WeatherTarget } from '../services/weatherPlaces.ts';

export interface InspectedPointCardProps {
  /** Punto da mostrare; null: scheda chiusa. */
  point: CardPoint | null;
  /** Punto dell'elenco dell'app (rifugio, bivacco...); null per un punto qualsiasi della mappa. */
  poi: POI | null;
  /** Traccia a cui si può aggiungere il punto; null: nessuna traccia visibile qui vicino. */
  gpxPoint: GpxPoint | null;
  onClose: () => void;
  openDetails: () => void;
  isFavorite: boolean;
  toggleFavorite: (e: React.MouseEvent, poi: POI) => void;
  isTarget: boolean;
  toggleTarget: (poi: POI) => void;
  isInRoute: (id: string) => boolean;
  mobileOperator: NetworkId | '';
  avalancheError: any;
  avalancheLoading: any;
  avalancheSet: any;
  handleOpenWeatherPanel: (place?: WeatherTarget) => Promise<void>;
  handleSaveWaypointFromPoint: () => Promise<void>;
  inspectedSwipeRef: any;
  isInspectedExpanded: any;
  microRegions: any;
  pickingTargetOrigin: any;
  refreshAvalanche: any;
  setIsInspectedExpanded: any;
  setPickingTargetOrigin: any;
  showToast: (msg: string) => void;
  toggleWaypointInTour: any;
  /** Pianificatore aperto: il pulsante del percorso è quello principale e dice «Tappa» */
  planning?: boolean;
  weatherOverlayActive: any;
  /** Andatura del profilo, per il tempo dei sentieri */
  walkSpeeds: { horizKmh: number; ascentMh: number };
}

/** Misure di un sentiero intero: stesso aspetto e stesso profilo della scheda dei GPX ridotta. */
function TrailStats({ trail, speeds, expanded }: { trail: TrailSummary; speeds: InspectedPointCardProps['walkSpeeds']; expanded: boolean }) {
  const { km, climb } = trail;
  const seconds = climb ? walkSeconds({ totalDistance: km, elevationGain: climb.up }, speeds) : 0;
  const cells: [string, string, string, string?][] = [['Distanza', fmtNum(km), 'km']];
  if (climb) cells.push(['Salita', `+${climb.up}`, 'm', 'text-orange-400'], ['Discesa', `-${climb.down}`, 'm', 'text-sky-400'], ['Tempo', fmtDuration(seconds / 60), '']);
  return (
    <div data-trail-stats className="mt-2 space-y-1.5">
      <div className="flex">
        {cells.map(([label, value, unit, color = 'text-white']) => (
          <div key={label} className="flex flex-1 flex-col items-center border-r border-zinc-800/50 p-0.5 last:border-0">
            <span className="whitespace-nowrap text-[11px] font-bold text-zinc-500">{label}</span>
            <span className={`whitespace-nowrap text-xs font-bold ${color}`}>{value}{unit && <span className="ml-0.5 text-[9px] font-normal text-zinc-500">{unit}</span>}</span>
          </div>
        ))}
      </div>
      {climb && <RouteProfile points={climb.profile} totalSeconds={seconds} heightClass={expanded ? 'h-24' : 'h-16'} compact={!expanded} />}
    </div>
  );
}

/** Altezza di tutta la colonna dei pulsanti a destra: Bussola, Mappe, Posizione, + e − */
const SIDE_BUTTONS = 246;
/** La scheda è larga come lo schermo: i pulsanti della mappa le salgono sopra (--scheda-punto, letta in App.tsx).
 *  Se non c'è posto per tutti spariscono + e −: si zooma con due dita. */
const measureCard = (card: HTMLDivElement) => {
  const root = document.documentElement, bar = document.querySelector('header');
  const set = () => {
    root.style.setProperty('--scheda-punto', `${card.offsetHeight}px`);
    root.toggleAttribute('data-scheda-alta', card.offsetTop - 12 - SIDE_BUTTONS < (bar ? bar.offsetTop + bar.offsetHeight : 0) + 4);
  };
  const watch = new ResizeObserver(set);
  watch.observe(card);
  if (bar) watch.observe(bar); // i filtri accesi aggiungono una riga alla barra
  set();
  return () => { watch.disconnect(); root.style.removeProperty('--scheda-punto'); root.removeAttribute('data-scheda-alta'); };
};

export default function InspectedPointCard(props: InspectedPointCardProps) {
  const { walkSpeeds, gpxPoint, point, poi, onClose, openDetails, isFavorite, toggleFavorite, isTarget, toggleTarget, isInRoute, mobileOperator, avalancheError, avalancheLoading, avalancheSet, handleOpenWeatherPanel, handleSaveWaypointFromPoint, inspectedSwipeRef, isInspectedExpanded, microRegions, pickingTargetOrigin, refreshAvalanche, setIsInspectedExpanded, setPickingTargetOrigin, showToast, toggleWaypointInTour, planning, weatherOverlayActive } = props;
  if (!point) return null;
  const { lat, lng, weather } = point;
  // Senza nome il titolo è solo il tipo: «Cima», oppure «Passo» per «Passo o forcella»
  const openWeather = () => handleOpenWeatherPanel({ lat, lng, name: point.title, unnamed: !point.kindLabel || point.kindLabel.startsWith(point.title || ' ') });
  const altText = point.isLoadingAltitude ? '...' : point.altitude !== null ? `${point.altitude} m` : 'Quota non nota';
  const routeId = poi ? poi.id : `map-pt-${lat.toFixed(4)}-${lng.toFixed(4)}`;
  const inRoute = isInRoute(routeId);
  const solar = isInspectedExpanded ? computeSolarTimes(lat, lng) : null;
  return (
    <div
      data-point-card
      ref={measureCard}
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
      className={`absolute left-2.5 right-2.5 sm:left-4 sm:right-auto ${isInspectedExpanded ? 'sm:w-[22rem] max-h-[72vh] overflow-y-auto scroll-tondo overscroll-contain' : 'sm:w-80'} p-3 z-[3600] bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-bottom-4 transition-all duration-200 ${weatherOverlayActive ? 'bottom-[136px]' : 'bottom-3 sm:bottom-6'}`}
    >
      {/* Maniglia: trascinando si allarga o riduce la scheda */}
      <SheetHandle className="-mt-1 mb-1.5" />
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1">
          <h2 className={`${PANEL_TITLE} line-clamp-2 leading-snug`}>
            {point.trail?.sign && <span aria-hidden="true" data-trail-sign className="mr-1.5 inline-block align-[-2px]" dangerouslySetInnerHTML={{ __html: trailSignSvg(point.trail.sign, 1.15) }} />}
            {point.title || 'Punto sulla mappa'}
          </h2>
          <div className="text-xs text-zinc-300">
            {point.kindLabel && <>{point.kindLabel} · </>}<b className="text-zinc-100">{altText}</b>
          </div>
        </div>
        <div className="-mr-2 -mt-1.5 flex shrink-0">
          <button
            type="button"
            onClick={() => setIsInspectedExpanded((prev: boolean) => !prev)}
            className={ICON_BUTTON}
            title={isInspectedExpanded ? 'Riduci scheda' : 'Espandi dettagli'}
          >
            {isInspectedExpanded ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
          </button>
          <CloseButton label="Chiudi scheda" onClick={onClose} className="-ml-1.5" />
        </div>
      </div>

      {!isInspectedExpanded && (
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-300">
          {weather && (
            <button
              type="button"
              onClick={() => openWeather()}
              className="-my-2 max-w-full truncate py-2 text-sky-300 underline decoration-sky-500/40 underline-offset-2 cursor-pointer"
              title="Apri meteo completo del punto"
            >
              {weather.temp}°C{weather.description ? ` · ${weather.description}` : ''}{weather.savedAt ? ' (salvato)' : ''}
            </button>
          )}
          <OperatorSignal lat={lat} lng={lng} operator={mobileOperator} />
        </div>
      )}

      {/* Tocca le coordinate per copiarle: subito per un punto senza nome, altrimenti a scheda allargata */}
      {(isInspectedExpanded || !point.title) && (
        <button
          type="button"
          onClick={() => {
            const coordsStr = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            navigator.clipboard?.writeText(coordsStr);
            showToast(`Coordinate copiate: ${coordsStr}`);
          }}
          className="flex min-h-8 max-w-full items-center gap-1.5 text-xs font-mono text-zinc-200 cursor-pointer"
          title="Tocca per copiare le coordinate GPS"
        >
          <span className="truncate">{lat.toFixed(5)}°, {lng.toFixed(5)}°</span>
          <Copy size={12} className="text-zinc-400 shrink-0" />
        </button>
      )}

      {point.trail && point.trail.km > 0 && <TrailStats trail={point.trail} speeds={walkSpeeds} expanded={isInspectedExpanded} />}

      {/* Dati dell'elemento: grado, numero, posti letto, orari... (ridotta: le prime 4 righe; 2 sotto il profilo di un sentiero) */}
      {point.facts && point.facts.length > 0 && (
        <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {(isInspectedExpanded ? point.facts : point.facts.slice(0, point.trail?.climb ? 2 : 4)).map(f => (
            <React.Fragment key={f.label}>
              <dt className="text-zinc-400">{f.label}</dt>
              <dd className={`text-zinc-100 font-medium ${isInspectedExpanded ? 'break-words' : 'truncate'}`}>
                {!f.href ? f.value : /^(tel|mailto):/.test(f.href)
                  ? <a href={f.href} className="text-orange-300 underline">{f.value}</a>
                  : <SiteLink href={f.href} className="inline-flex max-w-full items-baseline gap-1 text-orange-300 underline"><span className={`min-w-0 ${isInspectedExpanded ? 'break-words' : 'truncate'}`}>{f.value}</span></SiteLink>}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}

      {isInspectedExpanded && solar && (
        <div className="mt-2.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
              <Mountain size={15} className="text-zinc-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-zinc-400">Quota</div>
                <div className="text-xs font-bold text-zinc-100 truncate">
                  {point.isLoadingAltitude ? <span className="flex items-center gap-1 font-normal text-zinc-400"><Loader2 size={11} className="animate-spin" /> Calcolo...</span> : altText}
                </div>
              </div>
            </div>

            {/* Meteo del punto: si tocca per aprire il meteo completo */}
            <button
              type="button"
              onClick={() => openWeather()}
              className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2 text-left active:bg-zinc-700 cursor-pointer"
              title="Apri meteo completo del punto"
            >
              <div className="shrink-0">
                {weather ? getWeatherIcon(weather.code, isNightAt(lat, lng, new Date())) : <Sun size={15} className="text-zinc-400" />}
              </div>
              <div className="min-w-0">
                <div className={`text-xs ${weather?.savedAt ? 'text-amber-300' : 'text-zinc-400'}`}>
                  {weather?.savedAt
                    ? `Salvato ${new Date(weather.savedAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                    : 'Meteo'}
                </div>
                <div className="text-xs font-bold text-zinc-100 truncate">
                  {point.isLoadingWeather && !weather
                    ? <span className="flex items-center gap-1 font-normal text-zinc-400"><Loader2 size={11} className="animate-spin" /> Cerco...</span>
                    : weather ? `${weather.temp}°C${weather.humidity == null ? '' : ` · ${weather.humidity}%`}` : 'Non disponibile'}
                </div>
              </div>
            </button>
          </div>

          {/* Bollettino valanghe della microzona e controllo del pendio nel punto */}
          <AvalancheCard
            lat={lat}
            lng={lng}
            bulletins={avalancheSet}
            regions={microRegions}
            loading={avalancheLoading}
            error={avalancheError}
            onRefresh={refreshAvalanche}
          />

          <SignalBox lat={lat} lng={lng} operator={mobileOperator} />

          <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
            <Sunrise size={15} className="text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs text-zinc-400">Alba e tramonto</div>
              <div className="text-xs font-bold text-zinc-100">{solar.sunrise} · {solar.sunset}</div>
            </div>
          </div>
        </div>
      )}

      {/* Quattro azioni, tutte alte uguali: la prima cambia tra punto dell'elenco e punto qualsiasi */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {poi ? (
          <Action icon={<Info size={17} />} label="Dettagli" look="main" onClick={openDetails} title="Apri la scheda completa" />
        ) : (
          <SiteLink
            data-card-action
            href={`https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`}
            className={`${ACTION} ${ACTION_LOOK.plain}`}
            title="Apri il punto in Google Maps"
          >
            <MapPin size={17} /><span>Maps</span>
          </SiteLink>
        )}
        <Action
          icon={<Route size={17} />}
          label={planning ? 'Tappa' : 'Percorso'}
          look={inRoute ? 'on' : 'route'}
          pressed={inRoute}
          title={inRoute ? 'Togli dal percorso' : 'Aggiungi al percorso'}
          onClick={() => toggleWaypointInTour({
            id: routeId,
            name: point.title || `Punto ${point.altitude ? `${point.altitude} m` : 'sulla mappa'}`,
            lat, lng, altitude: point.altitude,
            category: poi ? poi.type : 'Punto Mappa',
          })}
        />
        {poi ? (
          <Action icon={<Compass size={17} />} label="Punta" look={isTarget ? 'on' : 'plain'} pressed={isTarget} title="Direzione e distanza dalla tua posizione" onClick={() => toggleTarget(poi)} />
        ) : (
          <Action
            icon={<Compass size={17} />}
            label="Punta"
            look={pickingTargetOrigin ? 'on' : 'plain'}
            pressed={!!pickingTargetOrigin}
            title="Scegli un altro punto da puntare da qui"
            onClick={() => {
              setPickingTargetOrigin({ lat, lng, altitude: point.altitude, name: `Quota ${point.altitude ? `${point.altitude} m` : 'Mappa'}` });
              showToast('Tocca un altro punto sulla mappa per puntarlo!');
            }}
          />
        )}
        {poi ? (
          <Action icon={<Heart size={17} className={isFavorite ? 'fill-red-400 text-red-400' : ''} />} label="Preferito" look={isFavorite ? 'on' : 'plain'} pressed={isFavorite} title={isFavorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'} onClick={e => toggleFavorite(e, poi)} />
        ) : (
          <Action icon={<Plus size={17} />} label="Salva" look="main" onClick={handleSaveWaypointFromPoint} title="Salva nei tuoi punti" />
        )}
      </div>
      <GpxPointButton gpxPoint={gpxPoint} className="mt-1.5" />
    </div>
  );
}

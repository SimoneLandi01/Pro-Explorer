// Scheda completa di un punto (richiesta 44, 1.9.27): nome, quota e azioni in alto; poi dati, meteo, luce, acqua vicina,
// segnale, note e il resto in fondo. Un solo livello di riquadri, con gli stessi pezzi della scheda in basso.
import React from 'react';
import { AlertCircle, BookOpen, ChevronLeft, ChevronRight, Compass, Download, Globe, Heart, List, Loader2, Map as MapIcon, Navigation, Route, Snowflake } from 'lucide-react';
import { useOnline } from '../hooks/useOnline.ts';
import { formatDataDate } from '../services/poiBundle.ts';
import type { GeoAnalysis } from '../services/analysisService.ts';
import type { NetworkId } from '../services/signalModel';
import type { POI } from '../types.ts';
import { computeBearing, computeSolarTimes } from '../utils/geo.ts';
import { detailFacts, detailText, drinkableText, iceRisk } from '../utils/mapPoint.ts';
import { fmtNum, itCardinal } from '../utils/poiText.ts';
import GpxPointButton, { type GpxPoint } from './GpxPointButton.tsx';
import HourlyStrip from './HourlyStrip.tsx';
import { Action, PANEL_TITLE } from './PanelUi.tsx';
import SavedWeatherNote, { savedAtLabel } from './SavedWeatherNote.tsx';
import SignalBox from './SignalBox';
import SiteLink from './SiteLink.tsx';
import { getWeatherIcon } from './weatherIcons.tsx';

export interface PoiDetailPanelProps {
  mobileOperator: NetworkId | '';
  detailPanelRef: any;
  detailScrollRef: any;
  gpxPoint: GpxPoint | null;
  exportPoisToGpx: (mode: "saved" | "filtered" | "single", singlePoi?: POI) => void;
  favorites: Set<string>;
  geoAnalysis: GeoAnalysis | null;
  handleShowInList: () => void;
  handleShowOnMap: () => void;
  isDetailPanelOpen: boolean;
  isLoadingAnalysis: boolean;
  /** Con la distanza dal punto, in km */
  nearestWaterSources: (POI & { distance: number })[];
  poiDetailHistory: POI[];
  /** Chiede di nuovo il meteo del punto */
  retryAnalysis: () => void;
  saveUserNote: () => Promise<void>;
  selectedPoi: POI | null;
  setIsDetailPanelOpen: any;
  setPoiDetailHistory: any;
  setSelectedPoi: any;
  setUserNoteDraft: any;
  setViewMode: any;
  targetLock: { id?: string } | null;
  toggleFavorite: (e: React.MouseEvent, poi: POI) => void;
  toggleTarget: (poi: POI) => void;
  toggleWaypointInTour: any;
  tourWaypoints: { id: string }[];
  userNoteDraft: string;
}

// flex-wrap: senza rete «Serve la rete» (SiteLink) va a capo sotto il nome
const LINK = 'flex min-h-11 min-w-0 cursor-pointer flex-wrap content-center items-center gap-x-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-left text-xs font-semibold text-zinc-200 active:bg-zinc-700 [&>span]:text-xs';
const NOTE_TAGS = ['Acqua attiva', 'Fonte secca', 'Legna presente', 'Coperte presenti', 'Stufa funzionante', 'Sentiero agibile'];

/** Riquadro della scheda: come quello del segnale. Dentro non se ne mettono altri. */
function Box({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section data-box className="rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-3">
      <div className="mb-2 flex flex-wrap justify-between gap-x-3 text-xs text-zinc-400">
        <h3 className="font-bold">{title}</h3>{aside && <span>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Dato con il nome sopra, più d'uno per riga. */
const Value = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-zinc-400">{label}</dt>
    <dd className="text-sm font-bold text-zinc-100">{children}</dd>
  </div>
);

function WeatherBox({ poi, analysis, loading, retry }: { poi: POI; analysis: GeoAnalysis | null; loading: boolean; retry: () => void }) {
  const w = analysis?.weather, online = useOnline();
  return (
    <Box title="Meteo" aside={poi.altitude > 0 ? `a ${Math.round(poi.altitude)} m` : undefined}>
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-zinc-300"><Loader2 size={16} className="animate-spin" /> Cerco il meteo…</p>
      ) : !w ? (
        <div className="space-y-2 text-sm text-zinc-300">
          <p>
            {analysis?.expiredWeatherAt && `La previsione salvata è troppo vecchia (${savedAtLabel(analysis.expiredWeatherAt)}). `}
            {online ? 'Il servizio meteo non risponde.' : 'Serve la rete: quando torna, il meteo si carica da solo.'}
          </p>
          {online && <button type="button" onClick={retry} className="min-h-11 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-xs font-semibold text-zinc-200 active:bg-zinc-700">Riprova</button>}
        </div>
      ) : (
        <div className="space-y-3">
          <SavedWeatherNote savedAt={w.savedAt} savedKm={w.savedKm} plain />
          <div className="flex items-center gap-2.5">
            {getWeatherIcon(w.conditionCode, w.night)}
            <span className="min-w-0 flex-1 text-base text-zinc-100">{w.description}</span>
            <span className="text-2xl font-bold text-white">{Math.round(w.temp)}°</span>
          </div>
          {(w.snowDepth > 0 || iceRisk(poi.altitude, w)) && (
            <p className="flex items-start gap-2.5 text-sm text-sky-200">
              <Snowflake size={16} className="mt-0.5 shrink-0" />
              {w.snowDepth > 0
                ? <span><b>Neve al suolo {fmtNum(w.snowDepth, 2)} m</b>, stima del modello meteo</span>
                : <span><b>Rischio ghiaccio:</b> {Math.round(w.temp)}° e quota sopra lo zero termico</span>}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3">
            <Value label="Vento">{fmtNum(w.windSpeed)} km/h {w.windDirText}</Value>
            <Value label="Zero termico">{fmtNum(w.freezingLevel, 0)} m</Value>
          </dl>
          {w.hourly?.length > 0 && <HourlyStrip hours={w.hourly} />}
        </div>
      )}
    </Box>
  );
}

export default function PoiDetailPanel(props: PoiDetailPanelProps) {
  const { gpxPoint, mobileOperator, detailPanelRef, detailScrollRef, exportPoisToGpx, favorites, geoAnalysis, handleShowInList, handleShowOnMap, isDetailPanelOpen, isLoadingAnalysis, nearestWaterSources, poiDetailHistory, retryAnalysis, saveUserNote, selectedPoi, setIsDetailPanelOpen, setPoiDetailHistory, setSelectedPoi, setUserNoteDraft, setViewMode, targetLock, toggleFavorite, toggleTarget, toggleWaypointInTour, tourWaypoints, userNoteDraft } = props;
  const previous = poiDetailHistory[poiDetailHistory.length - 1];
  const toTop = () => { if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0; };
  const goBack = () => {
    if (!previous) { setIsDetailPanelOpen(false); return; }
    setPoiDetailHistory((prev: POI[]) => prev.slice(0, -1));
    setSelectedPoi(previous);
    toTop();
  };
  const toMap = () => { setIsDetailPanelOpen(false); setViewMode('map'); };

  const content = (poi: POI) => {
    const { lat, lng } = poi.coordinates;
    const isFavorite = favorites.has(poi.id), isTarget = targetLock?.id === poi.id, inRoute = tourWaypoints.some(w => w.id === poi.id);
    const text = detailText(poi), solar = computeSolarTimes(lat, lng), dataDate = formatDataDate(poi.dataDate);
    // Una sola esposizione in tutta la scheda, la stessa del filtro (difetto 152)
    const facts = detailFacts(poi, geoAnalysis, poi.aspect ?? geoAnalysis?.exposure);
    return (
      <>
        <div>
          <div className="grid grid-cols-4 gap-1.5">
            <Action icon={<MapIcon size={17} />} label="Mappa" look="plain" onClick={handleShowOnMap} title="Vedi sulla mappa" />
            <Action
              icon={<Route size={17} />}
              label="Percorso"
              look={inRoute ? 'on' : 'route'}
              pressed={inRoute}
              title={inRoute ? 'Togli dal percorso' : 'Aggiungi al percorso'}
              onClick={() => { toggleWaypointInTour({ id: poi.id, name: poi.name, lat, lng, altitude: poi.altitude || null, category: poi.type }); toMap(); }}
            />
            <Action icon={<Compass size={17} />} label="Punta" look={isTarget ? 'on' : 'plain'} pressed={isTarget} title="Direzione e distanza dalla tua posizione" onClick={() => { toggleTarget(poi); toMap(); }} />
            <Action icon={<Heart size={17} className={isFavorite ? 'fill-red-400 text-red-400' : ''} />} label="Preferito" look={isFavorite ? 'on' : 'plain'} pressed={isFavorite} title={isFavorite ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'} onClick={e => toggleFavorite(e, poi)} />
          </div>
          <GpxPointButton gpxPoint={gpxPoint} className="mt-1.5" />
        </div>

        {poi.id.startsWith('reg-') && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs leading-snug text-amber-100">
            <AlertCircle size={15} className="mt-px shrink-0" />
            <span>Dato dal catalogo regionale dell'app, non verificato: posizione, quota, acqua e posti letto potrebbero essere errati. Controlla su fonti ufficiali (CAI, gestore) prima di partire.</span>
          </div>
        )}

        {text && <p className="text-sm leading-relaxed text-zinc-300">{text}</p>}
        {facts.length > 0 && (
          <dl data-facts className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {facts.map(f => (
              <React.Fragment key={f.label}>
                <dt className="text-zinc-400">{f.label}</dt>
                <dd className="min-w-0 break-words font-medium text-zinc-100">{f.value}</dd>
              </React.Fragment>
            ))}
          </dl>
        )}

        <WeatherBox poi={poi} analysis={geoAnalysis} loading={isLoadingAnalysis} retry={retryAnalysis} />

        <Box title="Ore di luce" aside={solar.remainingLightLabel}>
          <dl className="grid grid-cols-3 gap-3">
            <Value label="Alba">{solar.sunrise}</Value>
            <Value label="Tramonto">{solar.sunset}</Value>
            <Value label="Buio">{solar.civilTwilightEnd}</Value>
          </dl>
        </Box>

        {nearestWaterSources.length > 0 && (
          <Box title="Acqua più vicina">
            <div className="-mb-2 divide-y divide-zinc-700/60">
              {nearestWaterSources.map(water => {
                const { lat: wLat, lng: wLng } = water.coordinates, km = water.distance;
                const rise = water.altitude > 0 && poi.altitude > 0 ? Math.round(water.altitude - poi.altitude) : null;
                return (
                  <button
                    key={water.id}
                    type="button"
                    data-water
                    onClick={() => { setPoiDetailHistory((prev: POI[]) => [...prev, poi]); setSelectedPoi(water); toTop(); }}
                    className="flex min-h-12 w-full cursor-pointer items-center gap-2 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-zinc-100">{water.name}</span>
                      <span className="block text-xs text-zinc-300">
                        a {km < 1 ? `${Math.round(km * 1000)} m` : `${fmtNum(km)} km`}, {itCardinal(computeBearing(lat, lng, wLat, wLng).cardinal)}
                        {water.altitude > 0 && ` · quota ${Math.round(water.altitude)} m${rise === null ? '' : ` (${rise > 0 ? '+' : ''}${rise})`}`}
                        {` · ${drinkableText(water).toLowerCase()}`}
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-zinc-400" />
                  </button>
                );
              })}
            </div>
          </Box>
        )}

        <SignalBox lat={lat} lng={lng} operator={mobileOperator} />

        <Box title="Le tue note" aside="solo sul telefono e nel backup">
          <div className="mb-2 grid grid-cols-2 gap-1.5">
            {NOTE_TAGS.map(tag => (
              <button
                key={tag}
                type="button"
                onClick={() => setUserNoteDraft((prev: string) => {
                  const clean = prev.trim();
                  return clean.includes(tag) ? prev : clean ? `${clean} • ${tag}` : tag;
                })}
                className="min-h-11 cursor-pointer rounded-xl border border-zinc-700 px-2 text-xs text-zinc-200 active:bg-zinc-700"
              >
                + {tag}
              </button>
            ))}
          </div>
          <textarea
            value={userNoteDraft}
            onChange={e => setUserNoteDraft(e.target.value)}
            aria-label="Le tue note"
            className="block min-h-[96px] w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-base text-zinc-100 outline-none focus:border-orange-500"
            placeholder="Condizioni del sentiero, legna, stato della fonte…"
          />
          <button type="button" onClick={saveUserNote} className="mt-2 min-h-12 w-full cursor-pointer rounded-xl bg-orange-600 text-sm font-bold text-white active:bg-orange-700">Salva nota</button>
        </Box>

        <section>
          <h3 className="mb-2 text-xs font-bold text-zinc-400">Altro</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {poi.website && <SiteLink href={poi.website} className={LINK}><Globe size={16} className="shrink-0" /> Sito ufficiale</SiteLink>}
            {poi.wikipediaLink && <SiteLink href={poi.wikipediaLink} className={LINK}><BookOpen size={16} className="shrink-0" /> Wikipedia</SiteLink>}
            <SiteLink href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${poi.name} ${lat},${lng}`)}`} className={LINK}><Navigation size={16} className="shrink-0" /> Google Maps</SiteLink>
            <SiteLink href={`https://www.meteoblue.com/it/tempo/settimana/${lat.toFixed(4)}N${lng.toFixed(4)}E`} className={LINK}><Globe size={16} className="shrink-0" /> Meteoblue</SiteLink>
            <button type="button" onClick={handleShowInList} className={LINK}><List size={16} className="shrink-0" /> Vedi nella lista</button>
            {/* Con la nota scritta sopra, anche se non ancora salvata */}
            <button type="button" onClick={() => exportPoisToGpx('single', { ...poi, userNote: userNoteDraft })} className={LINK}><Download size={16} className="shrink-0" /> Scarica GPX</button>
          </div>
        </section>

        <p className="text-xs leading-snug text-zinc-400">
          {poi.source === 'OpenStreetMap' && <>Punto: © OpenStreetMap{dataDate ? `, dati del ${dataDate}` : ''}. </>}
          Meteo: Open-Meteo (DWD ICON-D2, ECMWF).
        </p>
      </>
    );
  };

  return (
    <div ref={detailPanelRef} data-detail-page className={`fixed inset-0 z-[6000] flex flex-col bg-zinc-950 transition-transform duration-300 ease-in-out ${isDetailPanelOpen && selectedPoi ? 'translate-x-0' : 'translate-x-full'}`}>
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-800 px-4 py-3">
        <button type="button" onClick={goBack} aria-label={previous ? `Torna a ${previous.name}` : 'Chiudi dettagli'} title={previous ? `Torna a ${previous.name}` : 'Chiudi dettagli'} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 active:bg-zinc-700">
          <ChevronLeft size={18} className="text-orange-400" />
        </button>
        {selectedPoi && (
          <div className="min-w-0">
            <h2 className={`${PANEL_TITLE} break-words leading-snug`}>{selectedPoi.name}</h2>
            <div className="text-xs text-zinc-300">
              {selectedPoi.categoryLabel || selectedPoi.type} · <b className="text-zinc-100">{selectedPoi.altitude > 0 ? `${Math.round(selectedPoi.altitude)} m` : isLoadingAnalysis ? '...' : 'Quota non nota'}</b>
            </div>
          </div>
        )}
      </header>
      <div ref={detailScrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 pb-20">
        {selectedPoi && content(selectedPoi)}
      </div>
    </div>
  );
}

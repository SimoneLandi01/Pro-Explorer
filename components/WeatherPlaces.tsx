import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChevronUp, MapPin, Plus, Trash2 } from 'lucide-react';
import { refreshPlacesWeather, savedWeatherFor } from '../services/analysisService.ts';
import { nearestSettlement, searchedPart } from '../services/nameIndex.ts';
import { loadPlaces, MAX_PLACES, placeName, samePlace, savePlaces, type WeatherPlace, type WeatherTarget } from '../services/weatherPlaces.ts';
import { useOnline } from '../hooks/useOnline.ts';
import { canAlert, WeatherAlerts } from '../services/weatherAlerts.ts';
import { NEEDS_NET, PANEL_TITLE, Tile } from './PanelUi.tsx';
import PlaceSearch from './PlaceSearch.tsx';
import { agoText } from './SavedWeatherNote.tsx';
import { getWeatherIcon } from './weatherIcons.tsx';

const CHIP = 'flex min-h-12 shrink-0 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-1 text-xs font-semibold';
const PLAIN = 'border-zinc-700 bg-zinc-800 text-zinc-200 active:bg-zinc-700';
const ON = 'border-orange-500 bg-orange-500/15 text-white';
const BUTTON = `flex touch min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${PLAIN}`;
/** Oltre un'ora la temperatura della striscia si mostra con la sua età */
const OLD_MS = 3600_000;

/** Posti del meteo: la striscia per passare dall'uno all'altro, poi il nome del punto aperto con «Aggiungi» o «Togli». */
export default function WeatherPlaces({ target, onOpen, mapCenter, shown, searching, setSearching }: {
  target: WeatherTarget | null;
  /** Senza posto: il meteo al centro della mappa */
  onOpen: (place?: WeatherPlace) => void;
  mapCenter: () => { lat: number; lng: number };
  /** Il meteo aperto sotto: quando cambia o si ricarica, si rilegge e si aggiorna anche la striscia */
  shown: unknown;
  /** Sta in App, che con Indietro chiude prima la ricerca e poi il pannello */
  searching: boolean;
  setSearching: (on: boolean) => void;
}) {
  const [places, setPlaces] = useState(loadPlaces);
  const [notSaved, setNotSaved] = useState(false);
  const [noRoom, setNoRoom] = useState(false);
  const [refreshed, setRefreshed] = useState(0);
  const online = useOnline();

  // Una richiesta sola per tutti: così ogni posto ha la sua previsione anche quando poi manca la rete
  useEffect(() => {
    let alive = true;
    refreshPlacesWeather(places).then(result => { if (alive && result !== 'none') { setNoRoom(result === 'full'); setRefreshed(n => n + 1); } });
    return () => { alive = false; };
  }, [places, online, shown]);
  const weather = useMemo(() => savedWeatherFor(places), [places, refreshed, shown, online]);

  const latest = useRef(places);
  const change = (next: WeatherPlace[]) => { latest.current = next; setPlaces(next); setNotSaved(!savePlaces(next)); };
  const saved = target && places.find(p => samePlace(p, target));
  const full = places.length >= MAX_PLACES;

  // Con tanti posti quello aperto può essere fuori dalla striscia
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { strip.current?.querySelector('[data-weather-place][aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [saved]);

  const addTarget = async () => {
    if (!target) return;
    const town = target.name && !target.unnamed ? '' : await nearestSettlement(target.lat, target.lng).catch(() => '');
    // Mentre si cercava il paese l'elenco può essere cambiato, per esempio con un secondo tocco
    if (latest.current.length >= MAX_PLACES || latest.current.some(p => samePlace(p, target))) return;
    change([...latest.current, { name: placeName(target, town), lat: target.lat, lng: target.lng }]);
  };
  const [blocked, setBlocked] = useState(false);
  const toggleAlerts = async (place: WeatherPlace) => {
    const on = !place.alerts;
    change(latest.current.map(p => (p === place ? { name: p.name, lat: p.lat, lng: p.lng, ...(on && { alerts: true }) } : p)));
    setBlocked(on && !(await WeatherAlerts.allow().catch(() => ({ allowed: false }))).allowed);
  };
  const pick = (hit: WeatherPlace, term: string) => {
    const place = places.find(p => samePlace(p, hit)) ?? { name: searchedPart(hit.name, term), lat: hit.lat, lng: hit.lng };
    if (!places.includes(place)) change([...places, place]);
    onOpen(place);
  };

  return (
    <div data-weather-places className="overflow-y-auto border-b border-zinc-900 px-4 py-3">
      <div ref={strip} data-tour="weather-places" className="flex gap-2 overflow-x-auto hide-scrollbar">
        <button type="button" aria-pressed={!saved && !!target?.onMap} onClick={() => onOpen()} className={`${CHIP} ${!saved && target?.onMap ? ON : PLAIN}`}>
          <MapPin size={16} /> Sulla mappa
        </button>
        <button type="button" aria-expanded={searching} disabled={full && !searching} onClick={() => setSearching(!searching)} className={`${CHIP} ${PLAIN} disabled:text-zinc-500`}>
          {searching ? <ChevronUp size={16} /> : <Plus size={16} />} {searching ? 'Chiudi ricerca' : full ? `Massimo ${MAX_PLACES} posti` : 'Cerca posto'}
        </button>
        {places.map((p, i) => {
          const w = weather[i], old = !!w && Date.now() - w.savedAt > OLD_MS;
          return (
            <button key={`${p.lat},${p.lng}`} type="button" data-weather-place aria-pressed={p === saved} onClick={() => onOpen(p)} className={`${CHIP} ${p === saved ? ON : PLAIN}`}>
              <span className="line-clamp-2 max-w-36 text-left">{p.name}</span>
              {w ? (
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  {getWeatherIcon(w.conditionCode, w.night)} {Math.round(w.temp)}°
                  {old && <span className="text-xs font-normal text-amber-300">{agoText(w.savedAt)}</span>}
                </span>
              ) : <span className="font-normal text-zinc-400">{online ? '–' : NEEDS_NET}</span>}
            </button>
          );
        })}
      </div>

      {searching && (
        <div className="mt-3">
          <PlaceSearch autoFocus label="Paese, cima, passo o rifugio" empty="Nessun luogo trovato in Trentino, Alto Adige e Veneto." center={mapCenter} onPick={pick} />
        </div>
      )}

      {target && !searching && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <h3 data-weather-name className={`${PANEL_TITLE} min-w-0 line-clamp-2`}>{saved?.name || target.name || (target.onMap ? 'Centro della mappa' : 'Punto sulla mappa')}</h3>
          {saved ? (
            <button type="button" onClick={() => change(places.filter(p => p !== saved))} className={BUTTON}><Trash2 size={16} /> Togli</button>
          ) : !full && (
            <button type="button" onClick={addTarget} className={BUTTON}><Plus size={16} /> Aggiungi</button>
          )}
        </div>
      )}
      {saved && !searching && canAlert() && (
        <div data-tour="weather-alerts" className="mt-3">
          <Tile wide label="Avvisi di pericolo" note="Notifica se nelle prossime 24 ore c'è un pericolo" icon={<Bell size={18} className="shrink-0" />} info="weatherAlerts" on={!!saved.alerts} onToggle={() => void toggleAlerts(saved)} />
          {blocked && saved.alerts && <p role="alert" className="mt-1 text-xs leading-snug text-amber-300">Le notifiche di Pro Explorer sono spente: accendile nelle impostazioni del telefono.</p>}
        </div>
      )}
      {!searching && !places.length && <p className="mt-1 text-xs leading-snug text-zinc-400">Con «Aggiungi» o «Cerca posto» crei il tuo elenco: il meteo di ogni posto resta salvato anche per quando non c'è rete.</p>}
      {noRoom && !notSaved && <p role="alert" className="mt-1 text-xs leading-snug text-amber-300">Memoria del telefono piena: senza rete queste previsioni non ci saranno.</p>}
      {notSaved && <p role="alert" className="mt-1 text-xs leading-snug text-amber-300">Memoria del telefono piena: l'elenco vale solo finché non chiudi il meteo.</p>}
    </div>
  );
}

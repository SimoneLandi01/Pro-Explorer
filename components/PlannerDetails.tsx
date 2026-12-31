// «Dettagli» del pianificatore: quando si parte, quando si arriva e con quanta luce, meteo all'ora di passaggio, acqua e
// rifugi con l'ora, terreno, notte in un rifugio (richiesta 32, passo 3; docs/gruppo-6-pianificatore.md).
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Moon } from 'lucide-react';
import { POIType } from '../types.ts';
import type { ComputedTourRoute, TourWaypoint } from '../services/osmService.ts';
import { TERRAINS } from '../services/elevationProfile.ts';
import { hourMin, shortDay } from '../services/departure.ts';
import type { ProfilePlace } from '../services/profilePlaces.ts';
import { freezingLevel, weatherAlerts, weatherAlong, type Check } from '../services/routeWeather.ts';
import { longestGap, type Stretch } from '../services/trackFacts.ts';
import { fmtDuration, fmtKm, fmtNum } from '../utils/poiText.ts';
import { canSleepAt, hutAt, legMarks, MORNING, nightAt, nightOf, passageAt, percents, terrainKm, tripChecks, tripDays, valueAt, walkClock, waterGap } from '../utils/tripPlan.ts';
import { drinkableText } from '../utils/water.ts';
import { DayArrival } from './DayArrivals.tsx';
import type { AvalancheData } from '../services/avalancheService.ts';
import AvalancheRouteBox from './AvalancheRouteBox.tsx';
import DepartureFields from './DepartureFields.tsx';
import { KindIcon } from './KindIcon.tsx';
import { Box, ColorLegend, InfoButton, NEEDS_NET } from './PanelUi.tsx';
import WeatherPassages from './WeatherPassages.tsx';

export interface PlannerDetailsProps {
  route: ComputedTourRoute;
  stops: TourWaypoint[];
  loop: boolean;
  /** Punti lungo il percorso (hooks/useRoutePlaces.ts): qui servono acqua, rifugi e bivacchi */
  places: ProfilePlace[];
  points: { lat: number; lng: number; ele: number; dist: number }[];
  date: string;
  time: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
  offline: boolean;
  /** Si dorme in questo rifugio: se non è già una tappa lo diventa. null: nessuna notte */
  onSleep: (hut: ProfilePlace | null) => void;
  onMorning: (time: string) => void;
  onShowPlace: (at: { lat: number; lng: number }) => void;
  avalanche: AvalancheData;
}

const HUTS = [POIType.REFUGE, POIType.BIVOUAC];
/** Più di così l'elenco nasconde il resto: si apre con un tocco */
const SHOWN = 6;
const gapText = (g: Stretch | null, none: string) => (g ? `${fmtKm(g.km)}, dal km ${fmtNum(g.fromKm)}` : none);

type Weather = { state: 'calcolo' | 'errore' } | { state: 'pronto'; checks: Check[] };

export default function PlannerDetails({ route, stops, loop, places, points, date, time, onDate, onTime, offline, onSleep, onMorning, onShowPlace, avalanche }: PlannerDetailsProps) {
  const st = route.stats, total = route.points[route.points.length - 1].dist;
  const trip = useMemo(() => {
    const marks = legMarks(points, route.legBreaks, route.legs) ?? [[0, 0], [total, st.totalTimeSeconds]] as [number, number][];
    return { marks, clock: walkClock(points, marks), dists: points.map(p => p.dist) };
  }, [points, route]);
  const nightIndex = nightAt(stops, loop), night = nightOf(stops, loop, trip.marks), sec = trip.marks[trip.marks.length - 1][1];
  const timed = !st.elevationUnknown; // salita ignota: i tempi sarebbero come in piano
  const days = useMemo(() => tripDays(total, sec, night, date, time), [total, sec, night?.km, night?.sec, night?.morning, date, time]);

  const water = places.filter(p => p.poi.type === POIType.FOUNTAIN), huts = places.filter(p => HUTS.includes(p.poi.type));
  const along = places.filter(p => p.poi.type === POIType.FOUNTAIN || HUTS.includes(p.poi.type));
  const floor = useMemo(() => terrainKm(route.segments, total), [route.segments, total]);
  const [all, setAll] = useState(false);

  const checks = useMemo(() => tripChecks(points, trip.clock, days), [points, trip, days]);
  const [weather, setWeather] = useState<Weather>({ state: 'calcolo' });
  useEffect(() => {
    if (offline || !timed) return;
    let live = true;
    setWeather({ state: 'calcolo' });
    // Mentre si sposta l'ora o si aggiungono tappe si chiede una volta sola
    const t = setTimeout(() => weatherAlong(points, checks)
      .then(w => { if (live) setWeather({ state: 'pronto', checks: w.checks }); })
      .catch(err => { console.warn('Meteo sul percorso pianificato:', err); if (live) setWeather({ state: 'errore' }); }), 400);
    return () => { live = false; clearTimeout(t); };
  }, [checks, points, offline, timed]);

  const pointAt = (km: number) => ({ lat: valueAt(trip.dists, points.map(p => p.lat), km), lng: valueAt(trip.dists, points.map(p => p.lng), km) });
  const passage = (km: number) => { const p = passageAt(days, km, valueAt(trip.dists, trip.clock, km)); return `${hourMin(p.when)}${days.length > 1 ? `, giorno ${p.day + 1}` : ''}`; };
  /** Il rifugio è già la tappa dove si dorme */
  const sleepsHere = (p: ProfilePlace) => nightIndex > 0 && !!hutAt(stops[nightIndex], [p.poi]);
  /** Alla partenza e all'arrivo non si può: non c'è un giorno prima o dopo */
  const canSleep = (p: ProfilePlace) => {
    const i = stops.findIndex(s => !!hutAt(s, [p.poi]));
    return i < 0 ? p.dist > 0.1 && p.dist < total - 0.1 : stops.some((s, k) => canSleepAt(stops.length, loop, k) && !!hutAt(s, [p.poi]));
  };
  const legsOf = (d: number) => (days.length < 2 ? route.legs : d ? route.legs.slice(nightIndex) : route.legs.slice(0, nightIndex));

  return (
    <div data-planner-details data-tour="planner-details" className="space-y-2 pb-1">
      <DepartureFields date={date} time={time} onDate={onDate} onTime={onTime} />

      <Box title={days.length > 1 ? 'Due giorni' : 'Arrivo'} aside="tempi senza soste">
        {!timed ? <p className="text-xs text-zinc-300">Salita non nota: senza, le ore sarebbero sbagliate.</p> : (
          <div className="space-y-2">
            {days.map((d, i) => {
              const legs = legsOf(i), sum = (k: 'distanceKm' | 'elevationGain' | 'elevationLoss') => legs.reduce((n, l) => n + l[k], 0);
              return (
                <div key={i} data-trip-day={i + 1} className="text-xs leading-snug text-zinc-100">
                  {days.length > 1 && (
                    <p className="flex flex-wrap justify-between gap-x-2 font-bold"><span>Giorno {i + 1}, {shortDay(d.date)}</span> <span className="whitespace-nowrap">{fmtNum(sum('distanceKm'))} km · {fmtDuration(Math.round(d.sec / 60))} · <span className="text-orange-400">↑ {sum('elevationGain')}</span> <span className="text-sky-400">↓ {sum('elevationLoss')}</span> m</span></p>
                  )}
                  <p>{days.length > 1 && i === 0 ? `A ${stops[nightIndex].name} ` : 'Arrivo '}<DayArrival end={pointAt(d.toKm)} day={d} /></p>
                </div>
              );
            })}
            {nightIndex > 0 && (
              <div data-night className="flex items-center gap-2 border-t border-zinc-700/50 pt-2 text-xs text-zinc-300">
                <Moon size={15} className="shrink-0 text-orange-400" />
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2">Riparti alle
                  <input type="time" aria-label="Ora di ripartenza" value={stops[nightIndex].night ?? MORNING} onChange={e => { if (/^\d{2}:\d{2}/.test(e.target.value)) onMorning(e.target.value.slice(0, 5)); }}
                    className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-800 px-2 font-bold text-zinc-100 outline-none [color-scheme:dark] focus:border-orange-500 [&::-webkit-calendar-picker-indicator]:hidden" />
                </label>
                <button type="button" data-night-off onClick={() => onSleep(null)} className="min-h-11 shrink-0 px-2 font-bold text-orange-400">Togli la notte</button>
              </div>
            )}
          </div>
        )}
      </Box>

      <section data-planner-weather className="space-y-2 rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-3">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <h3 className="flex items-center font-bold">Meteo quando passi<InfoButton id="trackWeather" className="-my-3" /></h3>
          {!offline && timed && weather.state === 'pronto' && <span>Zero termico {freezingLevel(weather.checks)} m</span>}
        </div>
        {offline ? <p className="text-xs text-zinc-300">{NEEDS_NET}</p>
          : !timed ? <p className="text-xs text-zinc-300">Senza la salita non si sa a che ora passi.</p>
          : weather.state === 'calcolo' ? <p className="flex items-center gap-2 text-xs text-zinc-300"><Loader2 size={14} className="animate-spin text-orange-500" /> Cerco le previsioni…</p>
          : weather.state === 'errore' ? <p data-weather-error className="text-xs text-amber-300">Meteo non disponibile per questa partenza. Riprova più tardi o scegli un altro giorno.</p>
          : <WeatherPassages checkpoints={weather.checks} alerts={weatherAlerts(weather.checks)} onPick={onShowPlace} />}
      </section>

      <AvalancheRouteBox avalanche={avalanche} points={points} onShowPlace={onShowPlace}
        whenAt={km => passageAt(days, km, timed ? valueAt(trip.dists, trip.clock, km) : 0).when} />

      <Box title="Acqua e rifugi" aside="entro 100 m dal percorso">
        <dl className="mb-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-zinc-400">Senza acqua</dt><dd data-gap="water" className="font-medium text-zinc-100">{gapText(waterGap(water, total), 'nessuna fonte segnata')}</dd>
          <dt className="text-zinc-400">Senza rifugi</dt><dd data-gap="huts" className="font-medium text-zinc-100">{gapText(longestGap(huts.map(p => p.dist), total), 'nessun rifugio o bivacco')}</dd>
        </dl>
        <ul>
          {(all ? along : along.slice(0, SHOWN)).map(p => {
            const hut = HUTS.includes(p.poi.type), here = hut && sleepsHere(p);
            return (
              <li key={p.id} data-along={p.kind} className="flex items-center border-t border-zinc-700/50">
                <button type="button" onClick={() => onShowPlace(p)} title="Mostra sulla mappa" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
                  <KindIcon kind={p.kind} size={18} className={p.poi.type === POIType.REFUGE ? 'text-red-400' : hut ? 'text-orange-400' : 'text-sky-400'} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-zinc-100">{p.name}</span>
                    <span className="block truncate text-xs text-zinc-400">km {fmtNum(p.dist)}{timed ? ` · ${passage(p.dist)}` : ''}{hut ? '' : ` · ${drinkableText(p.poi).toLowerCase()}`}</span>
                  </span>
                </button>
                {hut && timed && (here || canSleep(p)) && (
                  <button type="button" data-sleep={p.name} aria-pressed={here} onClick={() => onSleep(here ? null : p)}
                    className={`touch ml-2 flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${here ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 text-zinc-300'}`}>
                    <Moon size={14} /> Dormi qui
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {along.length > SHOWN && <button type="button" onClick={() => setAll(v => !v)} className="min-h-11 text-xs font-bold text-orange-400">{all ? 'Mostra meno' : `Mostra tutti (${along.length})`}</button>}
        {along.length > 0 && <p className="mt-1 text-[11px] leading-snug text-zinc-400">Rifugi chiusi e fontane senz'acqua fuori stagione: controlla prima di partire.</p>}
      </Box>

      <Box title="Terreno">
        {!floor ? <p className="text-xs text-zinc-300">Si vede con i sentieri della mappa Montagna scaricata.</p> : (() => {
          const pct = percents(floor), shown = TERRAINS.map(({ label, color }, i) => ({ label, color, i })).filter(f => pct[f.i] > 0).sort((a, b) => floor[b.i] - floor[a.i]);
          return (
            <div data-floor className="space-y-2">
              <div className="flex h-2.5 overflow-hidden rounded-full">{shown.map(f => <i key={f.label} className="block h-full" style={{ width: `${pct[f.i]}%`, background: f.color }} />)}</div>
              <ColorLegend items={shown.map(f => [`${f.label} ${pct[f.i]}% (${fmtKm(floor[f.i])})`, f.color])} />
            </div>
          );
        })()}
      </Box>
    </div>
  );
}

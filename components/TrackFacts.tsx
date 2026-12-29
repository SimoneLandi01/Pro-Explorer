// «Il percorso in breve»: quello che il file racconta (descrizione, attività, pagina) e quello che si ricava da posizione,
// quote e dati dell'app. Solo a scheda GPX intera (richiesta 35).
import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Route } from 'lucide-react';
import { POIType, type POI } from '../types.ts';
import { activityName } from '../services/gpxFile.ts';
import { ownCandidate, placesAlong } from '../services/profilePlaces.ts';
import { signalAt } from '../services/signalData.ts';
import { LEVELS, NETWORKS, type NetworkId } from '../services/signalModel.ts';
import { altitudeBands, arrivalAndSunset, BAND_M, longestClimb, longestGap, routeShape, signalAlong, signalStops, type LinePoint, type steepestStretch, type Stretch } from '../services/trackFacts.ts';
import { tripSeconds } from '../services/departure.ts';
import type { LoadedTrack } from '../services/trackTypes.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import SiteLink from './SiteLink.tsx';

interface Props {
  track: LoadedTrack;
  line: LinePoint[];
  steepest: ReturnType<typeof steepestStretch>;
  pois: POI[];
  operator: NetworkId | '';
  departureDate: string;
  departureTime: string;
  /** Andatura del profilo: gli orari di chi ha registrato la traccia non dicono quando arriva chi la rifà */
  speeds: { horizKmh: number; ascentMh: number };
}

const len = (km: number) => (km < 1 ? `${Math.round(km * 100) * 10} m` : `${fmtNum(km)} km`);
const pct = (grade: number) => `${Math.abs(Math.round(grade))}%`;
const where = (s: Stretch) => `dal km ${fmtNum(s.fromKm)}`;

type Signal = 'calcolo' | 'no' | ReturnType<typeof signalAlong>;
/** Già calcolati in questa apertura dell'app: ogni punto del percorso guarda le antenne in 20 km */
const known = new WeakMap<object, Map<string, Signal>>();

/** Campo lungo il percorso per la rete del profilo; senza una scelta, la migliore in ogni punto. */
function useSignalAlong(track: LoadedTrack, line: LinePoint[], operator: NetworkId | ''): Signal {
  const [signal, setSignal] = useState<Signal>('calcolo');
  useEffect(() => {
    const saved = known.get(track.latlngs)?.get(operator);
    if (saved) { setSignal(saved); return; }
    let live = true;
    setSignal('calcolo');
    (async () => {
      const stops = signalStops(line), levels = [];
      for (const p of stops) {
        const r = await signalAt(p);
        if (!live) return;
        if (r.status !== 'ok') { setSignal('no'); return; }
        const dbm = Math.max(...r.networks.filter(n => !operator || n.id === operator).map(n => n.dbm));
        levels.push(LEVELS.find(l => dbm >= l.min)!.level);
        await new Promise(next => setTimeout(next)); // la pagina resta libera tra un punto e l'altro
      }
      if (!live) return;
      const result = levels.length ? signalAlong(stops, levels) : 'no';
      if (!known.has(track.latlngs)) known.set(track.latlngs, new Map());
      known.get(track.latlngs)!.set(operator, result);
      setSignal(result);
    })().catch(() => { if (live) setSignal('no'); });
    return () => { live = false; };
  }, [track.latlngs, operator]);
  return signal;
}

export default function TrackFacts({ track, line, steepest, pois, operator, departureDate, departureTime, speeds }: Props) {
  const total = line[line.length - 1]?.dist ?? 0;
  const shape = useMemo(() => routeShape(line), [line]);
  const climb = useMemo(() => longestClimb(line), [line]);
  const bands = useMemo(() => altitudeBands(line), [line]);
  const stops = useMemo(() => {
    const at = (types: POIType[]) => {
      const all = new Map([...pois, ...(track.waypoints ?? [])].filter(p => types.includes(p.type)).map(p => [p.id, p]));
      return longestGap(placesAlong(line, [...all.values()].map(ownCandidate)).map(p => p.dist), total);
    };
    return { water: at([POIType.FOUNTAIN]), hut: at([POIType.REFUGE, POIType.BIVOUAC]) };
  }, [line, pois, track.waypoints]);
  const signal = useSignalAlong(track, line, operator);
  const [open, setOpen] = useState(false);
  const { desc, link, type } = track.info ?? {}, activity = activityName(type), longText = !!desc && desc.length > 180;
  const end = line[line.length - 1], sun = end && track.stats.elevationUnknown !== true && arrivalAndSunset(end, departureDate, departureTime, tripSeconds(track.stats, speeds));
  const gap = (g: Stretch | null, none: string) => (!g ? none : `per ${len(g.km)}, ${where(g)}`);

  const rows: [string, React.ReactNode][] = [];
  if (activity) rows.push(['Attività', activity]);
  if (shape) rows.push(['Forma', shape]);
  if (steepest) rows.push(['Più ripido', `${pct(steepest.grade)} in ${steepest.grade > 0 ? 'salita' : 'discesa'} per ${len(steepest.km)}, ${where(steepest)}${pct(steepest.max) === pct(steepest.grade) ? '' : `; punta ${pct(steepest.max)}`}`]);
  if (climb) rows.push(['Salita più lunga', `+${Math.round(climb.gain)} m in ${len(climb.km)}, ${where(climb)}`]);
  rows.push(['Senza acqua', gap(stops.water, 'nessuna fonte segnata lungo il percorso')]);
  rows.push(['Senza rifugi', gap(stops.hut, 'nessun rifugio o bivacco lungo il percorso')]);
  if (signal !== 'no') rows.push([`Segnale ${NETWORKS.find(n => n.id === operator)?.name ?? ''}`.trim(), signal === 'calcolo' ? 'calcolo…'
    : `circa ${signal.pct}% del percorso${signal.none ? `; assente per ${len(signal.none.km)}, ${where(signal.none)}` : ''} (stima)`]);
  if (sun) {
    const dark = sun.beforeSunrise || sun.marginMin < 0;
    const light = sun.beforeSunrise ? `col buio, prima dell'alba (${sun.sunrise})` : `${fmtDuration(Math.abs(sun.marginMin))} ${sun.marginMin < 0 ? 'dopo il' : 'prima del'} tramonto (${sun.sunset})`;
    rows.push(['Arrivo', <span key="sun" className={dark ? 'text-red-300' : sun.marginMin < 60 ? 'text-amber-300' : ''}>
      circa alle {sun.arrival}{sun.days ? (sun.days === 1 ? ' del giorno dopo' : `, ${sun.days} giorni dopo`) : ''} col tuo passo, partendo alle {departureTime}: {light}</span>]);
  }

  return (
    <div data-track-facts data-tour="track-facts" className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-3">
      <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5"><Route size={13} className="text-orange-500" /> Il percorso in breve</span>
      {desc && (
        <div className="text-xs leading-relaxed text-zinc-200">
          <p className={`whitespace-pre-line break-words ${longText && !open ? 'line-clamp-3' : ''}`}>{desc}</p>
          {longText && <button type="button" onClick={() => setOpen(v => !v)} className="-ml-1 min-h-11 px-1 font-bold text-orange-400">{open ? 'Mostra meno' : 'Leggi tutto'}</button>}
        </div>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
        {rows.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-zinc-400">{label}</dt>
            <dd className="min-w-0 font-medium text-zinc-100">{value}</dd>
          </React.Fragment>
        ))}
      </dl>
      {bands.length > 1 && (
        <div className="space-y-1" data-altitude-bands>
          <div className="text-xs font-bold text-zinc-400">Km per quota</div>
          {[...bands].reverse().map(b => (
            <div key={b.from} className="grid grid-cols-[86px_1fr_52px] items-center gap-2 text-[11px] text-zinc-300">
              <span className="whitespace-nowrap">{b.from}–{b.from + BAND_M} m</span>
              <span className="h-2 overflow-hidden rounded-full bg-zinc-800"><i style={{ width: `${(b.km / total) * 100}%` }} className="block h-full rounded-full bg-orange-500" /></span>
              <span className="whitespace-nowrap text-right">{len(b.km)}</span>
            </div>
          ))}
        </div>
      )}
      {link && (
        <SiteLink href={link} className="flex min-h-11 items-center gap-1.5 text-xs font-bold text-orange-300">
          <ExternalLink size={14} className="shrink-0" /> Pagina del percorso su {new URL(link).hostname.replace(/^www\./, '')}
        </SiteLink>
      )}
    </div>
  );
}

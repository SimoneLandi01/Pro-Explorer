// Profilo altimetrico colorato per pendenza, uguale in tutta l'app: visualizzatore GPX, disegno del percorso
// e pianificatore (scelta del proprietario, 23/12/2026: aspetto del visualizzatore GPX). Tenendo il dito sopra
// si leggono quota, km, pendenza, tempo dalla partenza e tipo di sentiero; il punto si vede anche sulla mappa.
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { attrKind, attrSac, attrSurface, KIND_NAMES, SURFACE_NAMES } from '../services/trailGraph';
import { profileData, TERRAINS, terrainRuns, SLOPE_BANDS, slopeBand, type ProfilePoint } from '../services/elevationProfile';
import { thinPlaces, type ProfilePlace } from '../services/profilePlaces.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { percents, terrainKm } from '../utils/tripPlan.ts';
import { createCustomIcon } from '../services/mapIcons.ts';
import { ArrowLeftRight, Mountain, MoveHorizontal } from 'lucide-react';
import { useProfilePlaces } from '../hooks/useProfilePlaces.ts';
import { climbBetween } from '../utils/climb.ts';

export type { ProfilePoint };
export interface ProfileSegment { fromKm: number; toKm: number; attr: number; ref: string }

interface Props {
  points: ProfilePoint[];
  segments?: ProfileSegment[];
  totalSeconds: number;
  /** Altezza del grafico (classe Tailwind). */
  heightClass?: string;
  /** Traccia senza `segments`: cerca i sentieri che percorre, solo quando si sceglie «Terreno». Funzione stabile (useCallback). */
  findSegments?: () => Promise<ProfileSegment[] | null>;
  /** Punto scelto, se lo tiene chi usa il profilo: resta anche a dito staccato (serve a «Taglia»). */
  index?: number | null;
  onIndex?: (i: number | null) => void;
  /** Punto sotto il dito; null quando il dito si stacca. Col confronto p è il punto blu e second quello bianco,
   *  e restano anche a dito staccato (held false) */
  onHover?: (p: ProfilePoint | null, second?: ProfilePoint | null, held?: boolean) => void;
  /** Secondo punto del confronto, se lo tiene chi usa il profilo (insieme a `index`): sopra il grafico si legge la differenza. */
  pair?: number | null;
  /** Con `index`: due dita mettono i due punti; null: confronto finito. Se manca, niente confronto. Senza `index` ci pensa il profilo */
  onPair?: (i: number | null) => void;
  /** Quote non credibili: salita e discesa restano «–» */
  eleUnknown?: boolean;
  /** Salita e discesa tra due km (climbBetween), da dati più fitti di `points`. */
  climb?: (fromKm: number, toKm: number) => { up: number; down: number };
  /** Cime, rifugi, acqua... da segnare sopra la linea. */
  places?: ProfilePlace[];
  favorites?: Set<string>;
  key?: string;
  /** Scheda ridotta: niente legenda; un dito da solo chiude il confronto invece di spostare il punto più vicino. */
  compact?: boolean;
}

const W = 1000, H = 200;
const COLORS_KEY = 'proexplorer_profile_colors_v1';
/** Larghezza di un simbolo rispetto al grafico: più vicini si coprirebbero. */
const PLACE_GAP = 0.075;
const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${fmtNum(km, 1)} km`);
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** Quota della linea a un certo km. */
const eleAt = (points: ProfilePoint[], km: number) => {
  const j = points.findIndex(p => p.dist >= km);
  if (j <= 0) return points[j < 0 ? points.length - 1 : 0].ele;
  const a = points[j - 1], b = points[j], len = b.dist - a.dist;
  return len > 0 ? a.ele + ((km - a.dist) / len) * (b.ele - a.ele) : b.ele;
};

/** Pulsantino del profilo: basso da vedere, 44 px per il dito. on: acceso o spento; senza, è un'azione */
function Pill({ label, tour, on, onClick, children }: { label: string; tour: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-tour={tour} aria-label={label} title={label} aria-pressed={on} onClick={onClick}
      className={`relative flex h-6 min-w-9 shrink-0 items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-bold after:absolute after:-inset-x-[3px] after:-inset-y-2.5 after:content-[''] ${on ? 'border-orange-500 bg-orange-500/15 text-orange-400' : 'border-zinc-700 bg-zinc-800 text-zinc-300'}`}>
      {children}
    </button>
  );
}

export default function RouteProfile({ points, segments: known, findSegments, totalSeconds, heightClass = 'h-20', index, onIndex, onHover, pair: pairGiven, onPair: onPairGiven, eleUnknown, climb: climbGiven, places, favorites, compact = false }: Props) {
  const gradId = useId().replace(/\W/g, '');
  const [ownIdx, setOwnIdx] = useState<number | null>(null);
  const [touching, setTouching] = useState(0); // dita sul profilo
  const fingers = useRef(new Map<number, 'index' | 'pair'>()); // quale punto sposta ogni dito
  const moving = useRef<'index' | 'pair'>('index');
  const controlled = index !== undefined;
  const idx = controlled ? index : ownIdx;
  const [ownPair, setOwnPair] = useState<number | null>(null);
  const pair = controlled ? pairGiven : ownPair, onPair = controlled ? onPairGiven : compact ? undefined : setOwnPair;
  // Percorso cambiato o profilo chiuso: i due punti non valgono più, nemmeno sulla mappa
  const leave = useRef(() => {});
  leave.current = () => { if (!controlled && ownPair != null) onHover?.(null, null); };
  useEffect(() => {
    if (!controlled) { setOwnPair(null); setOwnIdx(null); }
    return () => leave.current();
  }, [points]);
  const [placesOn, togglePlaces] = useProfilePlaces();
  // Colori per pendenza o per terreno: la scelta vale per tutti i profili che conoscono i sentieri
  const [found, setFound] = useState<{ by: unknown; segments: ProfileSegment[] | null } | null>(null);
  const segments = known ?? (found?.by === findSegments ? found?.segments ?? undefined : undefined);
  const hasFloor = !compact && (!!findSegments || !!segments?.length);
  const [byFloor, setByFloor] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem(COLORS_KEY) === 'fondo');
  const floor = hasFloor && byFloor, bands: readonly { color: string }[] = floor ? TERRAINS : SLOPE_BANDS;
  const missing = floor && !known, searching = missing && found?.by !== findSegments;
  useEffect(() => {
    if (!searching || !findSegments) return;
    let off = false;
    findSegments().catch(() => null).then(s => { if (!off) setFound({ by: findSegments, segments: s }); });
    return () => { off = true; };
  }, [searching, findSegments]);
  const pickColors = (on: boolean) => { setByFloor(on); localStorage.setItem(COLORS_KEY, on ? 'fondo' : 'pendenza'); };

  const data = useMemo(() => profileData(points, totalSeconds), [points, totalSeconds]);
  const shapes = useMemo(() => {
    if (!data) return [];
    const x = (i: number) => ((points[i].dist / data.total) * W).toFixed(1);
    const y = (i: number) => (H - ((points[i].ele - data.lo) / (data.hi - data.lo)) * H).toFixed(1);
    const runs = floor ? terrainRuns(points, segments ?? []) : data.runs;
    return runs.map(({ band, from, to }) => {
      let line = '';
      for (let i = from; i <= to; i++) line += `${i === from ? 'M' : 'L'}${x(i)},${y(i)}`;
      return { band, line, area: `${line}L${x(to)},${H}L${x(from)},${H}Z` };
    });
  }, [data, points, floor, segments]);
  const floorPct = useMemo(() => { const f = floor && data ? terrainKm(segments, data.total) : null; return f && percents(f); }, [floor, segments, data]);

  // I punti scritti dentro un GPX si vedono sempre
  const shown = useMemo(() => {
    const some = placesOn ? places : places?.filter(p => p.own);
    return data && some?.length ? thinPlaces(some, data.total * PLACE_GAP) : [];
  }, [data, places, placesOn]);
  const pairing = pair != null;
  const climb = useMemo(() => climbGiven ?? (pairing && !controlled && !eleUnknown ? climbBetween(points.map(p => p.ele), points.map(p => p.dist)) : undefined), [climbGiven, pairing, controlled, eleUnknown, points]);

  if (!data) return null;
  const second = pair != null && idx != null && points[pair] && points[idx] ? points[pair] : null;

  const indexAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * data.total;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].dist - d) < Math.abs(points[best].dist - d)) best = i;
    return best;
  };
  const move = (role: 'index' | 'pair', i: number) => {
    moving.current = role;
    if (role === 'pair') onPair?.(i);
    else { setOwnIdx(i); onIndex?.(i); }
    const [a, b] = role === 'pair' ? [idx, i] : [i, pair];
    if (a != null && b != null) onHover?.(points[a], points[b]); else onHover?.(points[i], null);
  };
  const press = (e: PointerEvent<HTMLDivElement>) => {
    const down = fingers.current;
    if (e.isPrimary) down.clear(); // primo dito: niente resti di un tocco interrotto da Android
    if (down.size >= (onPair ? 2 : 1)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const i = indexAt(e);
    let role: 'index' | 'pair' = 'index';
    if (down.size) role = [...down.values()][0] === 'index' ? 'pair' : 'index';
    else if (second && compact) onPair?.(null);
    else if (second && Math.abs(second.dist - points[i].dist) < Math.abs(points[idx!].dist - points[i].dist)) role = 'pair';
    down.set(e.pointerId, role);
    setTouching(down.size);
    move(role, i);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const role = fingers.current.get(e.pointerId);
    if (role) move(role, indexAt(e));
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.delete(e.pointerId)) return;
    setTouching(fingers.current.size);
    if (fingers.current.size) return;
    if (controlled || !second) setOwnIdx(null);
    onHover?.(null, null);
    if (!controlled && second) onHover?.(points[idx!], second, false);
  };
  /** Il punto già scelto resta; l'altro parte dalla metà opposta del percorso */
  const togglePair = () => {
    const set = (i: number | null, other: number | null) => { setOwnIdx(i); onIndex?.(i); onPair?.(other); };
    if (second) { set(null, null); onHover?.(null, null); return; }
    const near = (km: number) => points.reduce((b, p, i) => (Math.abs(p.dist - km) < Math.abs(points[b].dist - km) ? i : b), 0);
    const first = idx != null && points[idx] ? idx : near(data.total / 4), other = near(points[first].dist < data.total / 2 ? data.total * 0.75 : data.total / 4);
    set(first, other);
    if (!controlled) onHover?.(points[first], points[other], false);
  };

  const xOf = (km: number) => Math.min(100, Math.max(0, (km / data.total) * 100));
  const yOf = (ele: number) => (1 - (ele - data.lo) / (data.hi - data.lo)) * 100;
  // Con due punti il riquadro dei dati si vede solo mentre un dito ne sposta uno
  const at = second ? (touching === 1 ? (moving.current === 'pair' ? pair : idx) : null) : idx;
  const p = at != null ? points[at] : null;
  const grade = p ? data.grades[at!] : 0;
  const gradeColor = SLOPE_BANDS[slopeBand(grade)].color;
  const left = p ? xOf(p.dist) : 0;
  const top = p ? yOf(p.ele) : 0;
  const near = p && shown.reduce<ProfilePlace | null>((b, s) => (Math.abs(s.dist - p.dist) < Math.abs((b?.dist ?? Infinity) - p.dist) ? s : b), null);
  const place = near && Math.abs(near.dist - p!.dist) <= (data.total * PLACE_GAP) / 2 ? near.name : '';

  // Differenza tra i due punti, sempre nel senso di marcia
  const span = second ? (() => {
    const [a, b] = [idx!, pair!].sort((x, y) => points[x].dist - points[y].dist);
    const km = points[b].dist - points[a].dist;
    return {
      a, b, km, secs: data.secs[b] - data.secs[a],
      climb: climb?.(points[a].dist, points[b].dist),
      // Senza quote vere niente pendenza: 0% sarebbe inventato
      grade: climb && km > 0.01 ? Math.round((points[b].ele - points[a].ele) / (km * 10)) : null,
    };
  })() : null;
  const seg = p && segments?.find(s => p.dist >= s.fromKm && p.dist <= s.toKm);
  const segText = seg
    ? [
        KIND_NAMES[attrKind(seg.attr)],
        attrSac(seg.attr) ? `T${attrSac(seg.attr)}` : '',
        attrSurface(seg.attr) ? SURFACE_NAMES[attrSurface(seg.attr)].toLowerCase() : '',
        seg.ref ? `n. ${seg.ref}` : '',
      ].filter(Boolean).join(' · ')
    : '';

  return (
    <div className="select-none" data-profile>
      {/* Riga sopra il grafico, sempre alta uguale: sotto, le dita coprivano la differenza tra i due punti (difetto 221) */}
      <div className="mb-1 flex h-5 items-center justify-between gap-2 whitespace-nowrap text-xs">
        {span ? (
          <div data-profile-span className="flex min-w-0 flex-1 items-center justify-between gap-2 font-bold text-white">
            <span>{fmtKm(span.km)}</span>
            <span className="text-orange-400">{span.climb ? `+${Math.round(span.climb.up)} m` : '–'}</span>
            <span className="text-sky-400">{span.climb ? `-${Math.round(span.climb.down)} m` : '–'}</span>
            <span>{fmtDuration(span.secs / 60)}</span>
            <span><span className="font-normal text-zinc-400">media </span>{span.grade == null ? '–' : `${signed(span.grade)}%`}</span>
          </div>
        ) : (
          <span className="min-w-0 truncate text-[11px] text-zinc-400">{compact ? `Un dito: dati del punto${onPair ? ' · due dita: confronto' : ''}` : `Quota ${Math.round(data.min)}–${Math.round(data.max)} m · tieni premuto`}</span>
        )}
      </div>
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50 ${compact ? 'touch-none' : 'touch-pan-y'} ${heightClass}`}
        onPointerDown={press}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <defs>
            {bands.map(({ color: c }, i) => (
              <linearGradient key={c} id={`${gradId}${i}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={c} stopOpacity="0.5" />
                <stop offset="100%" stopColor={c} stopOpacity="0.04" />
              </linearGradient>
            ))}
          </defs>
          {shapes.map((s, i) => (
            <g key={i}>
              <path d={s.area} fill={`url(#${gradId}${s.band})`} />
              <path d={s.line} fill="none" stroke={bands[s.band].color} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>

        {span && (
          <>
            <div style={{ left: `${xOf(points[span.a].dist)}%`, right: `${100 - xOf(points[span.b].dist)}%` }} className="pointer-events-none absolute inset-y-0 border-x border-dashed border-white/85 bg-white/10" />
            {/* Stessi colori dei due punti sulla mappa */}
            {[[idx!, 'bg-blue-500 border-white'], [pair!, 'bg-white border-blue-500']].map(([i, cls]) => (
              <div key={cls} data-profile-cursor style={{ left: `${xOf(points[i as number].dist)}%`, top: `${yOf(points[i as number].ele)}%` }}
                className={`pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-lg ${cls}`} />
            ))}
          </>
        )}
        {shown.map(s => (
          <div key={s.id} data-profile-place={s.kind} data-km={s.dist.toFixed(2)} role="img" aria-label={s.name}
            style={{ left: `clamp(10px, ${xOf(s.dist)}%, calc(100% - 10px))`, top: `max(1px, calc(${yOf(eleAt(points, s.dist))}% - 26px))` }}
            className="pointer-events-none absolute h-7 w-7 -translate-x-1/2" dangerouslySetInnerHTML={{ __html: createCustomIcon(s.poi, false, !!favorites?.has(s.poi.id), true).html }} />
        ))}

        {p ? (
          <>
            {!second && <>
            <div style={{ left: `${left}%` }} className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-white/85" />
            <div
              style={{ left: `${left}%`, top: `${top}%`, backgroundColor: gradeColor }}
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg"
            />
            </>}
            {/* Dati nel lato libero del grafico, così il dito e il punto restano visibili */}
            <div className={`pointer-events-none absolute top-1.5 max-w-[62%] rounded-lg border border-zinc-700 bg-zinc-900/95 px-2 py-1 text-[11px] leading-snug text-zinc-300 shadow-xl ${left < 50 ? 'right-1.5' : 'left-1.5'}`}>
              {place && <div className="truncate font-bold text-white">{place}</div>}
              <div>
                <b className="text-white">{Math.round(p.ele)} m</b> · {fmtKm(p.dist)}
              </div>
              <div>
                <b style={{ color: gradeColor }}>{signed(Math.round(grade))}%</b> · {fmtDuration(data.secs[at!] / 60)}
              </div>
              {segText && <div className="truncate">{segText}</div>}
              {(p.hr || p.temp != null) && (
                <div>
                  {p.hr ? <span className="text-red-400">♥ {Math.round(p.hr)} </span> : null}
                  {p.temp != null && <span className="text-blue-400">{Math.round(p.temp)}°C</span>}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {/* Gli stessi comandi sotto ogni profilo (proprietario, 31/12/2026). Nella scheda ridotta bastano le dita */}
      {!compact && (places || onPair || hasFloor) && (
        <div data-profile-pills className="mt-2 flex items-center gap-2">
          {places && <Pill label="Punti sul percorso" tour="track-places" on={placesOn} onClick={togglePlaces}><Mountain size={13} /></Pill>}
          {onPair && <Pill label="Confronta due punti" tour="track-compare" on={!!span} onClick={togglePair}><MoveHorizontal size={13} /></Pill>}
          {hasFloor && (
            <Pill label={`Colori del profilo: ${floor ? 'terreno' : 'pendenza'}. Cambia`} tour="profile-colors" onClick={() => pickColors(!floor)}>
              {floor ? 'Terreno' : 'Pendenza'} <ArrowLeftRight size={11} className="text-zinc-500" />
            </Pill>
          )}
        </div>
      )}
      {missing && !floorPct && (
        <div data-floor-note role="status" className="mt-2 text-[11px] text-zinc-400">{searching ? 'Cerco i sentieri percorsi…' : 'Qui la mappa scaricata non ha sentieri sotto la traccia.'}</div>
      )}
      {floorPct && (
        <div data-floor-legend className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-zinc-400">
          {floorPct.map((_, i) => i).filter(i => floorPct[i] > 0).sort((a, b) => floorPct[b] - floorPct[a]).map(i => (
            <div key={i} className="flex items-center gap-1 whitespace-nowrap">
              <span style={{ backgroundColor: TERRAINS[i].color }} className="h-2 w-2 shrink-0 rounded-full" />
              {TERRAINS[i].label}<span className="text-zinc-500">{floorPct[i]}%</span>
            </div>
          ))}
        </div>
      )}
      {!compact && !floor && (
        <div data-slope-legend className="mt-2 flex flex-wrap justify-between gap-x-2 text-[11px] text-zinc-400">
          {SLOPE_BANDS.map((b, i) => (
            <div key={b.label} className="flex items-center gap-1 whitespace-nowrap">
              <span style={{ backgroundColor: b.color }} className="h-2 w-2 shrink-0 rounded-full" />
              {b.label}<span className="text-zinc-500">{data.pct[i]}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

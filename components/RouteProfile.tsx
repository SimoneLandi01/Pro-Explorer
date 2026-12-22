// Profilo altimetrico colorato per pendenza, uguale in tutta l'app: visualizzatore GPX, disegno del percorso
// e pianificatore (scelta del proprietario, 23/12/2026: aspetto del visualizzatore GPX). Tenendo il dito sopra
// si leggono quota, km, pendenza, tempo dalla partenza e tipo di sentiero; il punto si vede anche sulla mappa.
import { useId, useMemo, useState, type PointerEvent } from 'react';
import { attrKind, attrSac, attrSurface, KIND_NAMES, SURFACE_NAMES } from '../services/trailGraph';
import { profileData, SLOPE_BANDS, slopeBand, type ProfilePoint } from '../services/elevationProfile';
import { fmtNum } from '../utils/poiText.ts';

export type { ProfilePoint };
export interface ProfileSegment { fromKm: number; toKm: number; attr: number; ref: string }

interface Props {
  points: ProfilePoint[];
  segments?: ProfileSegment[];
  totalSeconds: number;
  /** Altezza del grafico (classe Tailwind). */
  heightClass?: string;
  /** false: un colore solo, senza classi di pendenza. */
  colored?: boolean;
  /** Punto scelto, se lo tiene chi usa il profilo: resta anche a dito staccato (serve a «Taglia»). */
  index?: number | null;
  onIndex?: (i: number | null) => void;
  /** Punto sotto il dito; null quando il dito si stacca. */
  onHover?: (p: ProfilePoint | null) => void;
}

const W = 1000, H = 200;
const PLAIN = '#ea580c';

const fmtTime = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

export default function RouteProfile({ points, segments, totalSeconds, heightClass = 'h-20', colored = true, index, onIndex, onHover }: Props) {
  const gradId = useId().replace(/\W/g, '');
  const [ownIdx, setOwnIdx] = useState<number | null>(null);
  const [touching, setTouching] = useState(false);
  const controlled = index !== undefined;
  const idx = controlled ? index : ownIdx;

  const data = useMemo(() => profileData(points, totalSeconds), [points, totalSeconds]);
  const shapes = useMemo(() => {
    if (!data) return [];
    const x = (i: number) => ((points[i].dist / data.total) * W).toFixed(1);
    const y = (i: number) => (H - ((points[i].ele - data.lo) / (data.hi - data.lo)) * H).toFixed(1);
    const runs = colored ? data.runs : [{ band: -1, from: 0, to: points.length - 1 }];
    return runs.map(({ band, from, to }) => {
      let line = '';
      for (let i = from; i <= to; i++) line += `${i === from ? 'M' : 'L'}${x(i)},${y(i)}`;
      return { band, line, area: `${line}L${x(to)},${H}L${x(from)},${H}Z` };
    });
  }, [data, points, colored]);

  if (!data) return null;

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * data.total;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].dist - d) < Math.abs(points[best].dist - d)) best = i;
    setOwnIdx(best);
    onIndex?.(best);
    onHover?.(points[best]);
  };
  const release = () => { setTouching(false); setOwnIdx(null); onHover?.(null); };

  const p = idx != null ? points[idx] : null;
  const grade = p ? data.grades[idx!] : 0;
  const gradeColor = SLOPE_BANDS[slopeBand(grade)].color;
  const left = p ? Math.min(100, Math.max(0, (p.dist / data.total) * 100)) : 0;
  const top = p ? (1 - (p.ele - data.lo) / (data.hi - data.lo)) * 100 : 0;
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
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50 touch-pan-y ${heightClass}`}
        onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); setTouching(true); pick(e); }}
        onPointerMove={e => { if (touching) pick(e); }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <defs>
            {[...SLOPE_BANDS.map(b => b.color), PLAIN].map((c, i) => (
              <linearGradient key={c} id={`${gradId}${i}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={c} stopOpacity="0.5" />
                <stop offset="100%" stopColor={c} stopOpacity="0.04" />
              </linearGradient>
            ))}
          </defs>
          {shapes.map((s, i) => (
            <g key={i}>
              <path d={s.area} fill={`url(#${gradId}${s.band < 0 ? SLOPE_BANDS.length : s.band})`} />
              <path d={s.line} fill="none" stroke={s.band < 0 ? PLAIN : SLOPE_BANDS[s.band].color} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>

        {p ? (
          <>
            <div style={{ left: `${left}%` }} className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-white/85" />
            <div
              style={{ left: `${left}%`, top: `${top}%`, backgroundColor: colored ? gradeColor : '#3b82f6' }}
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg"
            />
            {/* Dati nel lato libero del grafico, così il dito e il punto restano visibili */}
            <div className={`pointer-events-none absolute top-1.5 max-w-[62%] rounded-lg border border-zinc-700 bg-zinc-900/95 px-2 py-1 text-[11px] leading-snug text-zinc-300 shadow-xl ${left < 50 ? 'right-1.5' : 'left-1.5'}`}>
              <div>
                <b className="text-white">{Math.round(p.ele)} m</b> · {p.dist < 1 ? `${Math.round(p.dist * 1000)} m` : `${fmtNum(p.dist, 1)} km`}
              </div>
              <div>
                <b style={{ color: gradeColor }}>{grade > 0 ? '+' : ''}{Math.round(grade)}%</b> · {fmtTime(data.secs[idx!])}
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
        ) : (
          <div className="pointer-events-none absolute left-2 top-1 text-[11px] text-zinc-400">
            Quota {Math.round(data.min)}–{Math.round(data.max)} m · tieni premuto
          </div>
        )}
      </div>

      {colored && (
        <div className="mt-1 grid grid-cols-4 gap-1 text-[11px] text-zinc-400">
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

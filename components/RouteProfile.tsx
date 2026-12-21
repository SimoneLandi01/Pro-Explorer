// Profilo altimetrico del percorso, colorato per pendenza. Tenendo il dito sopra (e scorrendo) si
// leggono km, quota, pendenza, tempo dalla partenza e tipo di sentiero in quel punto; il punto si
// vede anche sulla mappa (onHover).
import { useMemo, useRef, useState } from 'react';
import { attrKind, attrSac, attrSurface, KIND_NAMES, SURFACE_NAMES } from '../services/trailGraph';
import { fmtNum } from '../utils/poiText.ts';

export interface ProfilePoint { lat: number; lng: number; ele: number; dist: number }
export interface ProfileSegment { fromKm: number; toKm: number; attr: number; ref: string }

interface Props {
  points: ProfilePoint[];
  segments?: ProfileSegment[];
  totalSeconds: number;
  height?: number;
  onHover: (p: ProfilePoint | null) => void;
}

const gradeColor = (g: number) => {
  const a = Math.abs(g);
  if (a < 10) return '#22c55e';
  if (a < 20) return '#eab308';
  if (a < 30) return '#f97316';
  return '#dc2626';
};

const fmtTime = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

export default function RouteProfile({ points, segments, totalSeconds, height = 64, onHover }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState<number | null>(null);

  const data = useMemo(() => {
    if (points.length < 2) return null;
    const total = points[points.length - 1].dist || 1;
    let min = Infinity, max = -Infinity;
    for (const p of points) { if (p.ele < min) min = p.ele; if (p.ele > max) max = p.ele; }
    const pad = Math.max(10, (max - min) * 0.1);
    const lo = min - pad, hi = max + pad;
    // Pendenza smussata su ~100 m (le quote del rilievo hanno piccoli scalini)
    const grades = points.map((p, i) => {
      let j = i;
      while (j > 0 && p.dist - points[j].dist < 0.05) j--;
      let k = i;
      while (k < points.length - 1 && points[k].dist - p.dist < 0.05) k++;
      const dKm = points[k].dist - points[j].dist;
      return dKm > 0.01 ? ((points[k].ele - points[j].ele) / (dKm * 1000)) * 100 : 0;
    });
    // Tempo dalla partenza: DIN 33466 punto per punto, scalato sul totale del percorso
    const cum = [0];
    for (let i = 1; i < points.length; i++) {
      const l = (points[i].dist - points[i - 1].dist) * 1000;
      const d = points[i].ele - points[i - 1].ele;
      const h = l * 0.9, v = d > 0 ? d * 12 : -d * 7.2;
      cum.push(cum[i - 1] + Math.max(h, v) + Math.min(h, v) / 2);
    }
    const k = totalSeconds / (cum[cum.length - 1] || 1);
    return { total, lo, hi, min, max, grades, secs: cum.map(c => c * k) };
  }, [points, totalSeconds]);

  if (!data) return null;
  const W = 1000, H = 100;
  const x = (d: number) => (d / data.total) * W;
  const y = (e: number) => H - ((e - data.lo) / (data.hi - data.lo)) * H;

  // Un trapezio per ogni passo, colorato per pendenza
  const polys = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    polys.push(
      <polygon
        key={i}
        points={`${x(a.dist)},${H} ${x(a.dist)},${y(a.ele)} ${x(b.dist)},${y(b.ele)} ${x(b.dist)},${H}`}
        fill={gradeColor(data.grades[i])}
        fillOpacity={0.55}
        stroke={gradeColor(data.grades[i])}
        strokeOpacity={0.55}
        strokeWidth={0.5}
      />,
    );
  }
  const line = points.map(p => `${x(p.dist)},${y(p.ele)}`).join(' ');

  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const d = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * data.total;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].dist - d) < Math.abs(points[best].dist - d)) best = i;
    setIdx(best);
    onHover(points[best]);
  };
  const release = () => { setIdx(null); onHover(null); };

  const p = idx != null ? points[idx] : null;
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
    <div className="select-none">
      <div className="h-4 text-[11px] font-semibold text-zinc-200 truncate">
        {p ? (
          <>
            {p.dist < 1 ? `${Math.round(p.dist * 1000)} m` : `${fmtNum(p.dist, 1)} km`} · {p.ele} m ·{' '}
            {data.grades[idx!] >= 0 ? '+' : ''}{Math.round(data.grades[idx!])}% · {fmtTime(data.secs[idx!])}
            {segText && <span className="text-zinc-400"> · {segText}</span>}
          </>
        ) : (
          <span className="text-zinc-500">Quota {Math.round(data.min)}–{Math.round(data.max)} m · tieni premuto sul profilo</span>
        )}
      </div>
      <div
        ref={box}
        className="relative mt-1 touch-none"
        style={{ height }}
        onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={e => { if (idx != null) pick(e.clientX); }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {polys}
          <polyline points={line} fill="none" stroke="#f4f4f5" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          {p && <line x1={x(p.dist)} x2={x(p.dist)} y1={0} y2={H} stroke="#fff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
    </div>
  );
}

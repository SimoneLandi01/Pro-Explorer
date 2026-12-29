// Modifica delle tracce GPX caricate: invertire, tagliare, unire, trasformare in tappe del pianificatore.
// Ogni operazione restituisce una traccia nuova (la vecchia resta per «Annulla").
import { applySummits, type SummitUpdate } from './summitCalibration.ts';
import { BIG_GAP } from './trackElevation.ts';
import type { LoadedTrack, TrackPoint } from './trackTypes.ts';
import { getDistance } from '../utils/geo.ts';
import { ascentSeconds, climbAlong } from '../utils/climb.ts';
import type { TourWaypoint } from './osmService.ts';
import type { MatchResult } from './trackMatch.ts';

/** Punto a piena risoluzione: posizione dalla traccia, quota (e ora) ricavate dai punti del profilo. */
export interface FullPoint {
  lat: number;
  lng: number;
  ele: number;
  time?: number;
}

/** Tutti i punti della traccia con quota: `latlngs` è completo, `points` è ridotto (max ~400) ma ha la quota. */
export function fullPoints(t: LoadedTrack): FullPoint[] {
  const pts = t.points;
  if (!t.latlngs.length) return [];
  // Tracce con le quote di tutti i punti: si usano quelle, così salita e discesa restano quelle del file
  if (t.eles && t.eles.length === t.latlngs.length) {
    return t.latlngs.map(([lat, lng], i) => ({ lat, lng, ele: t.eles![i], time: t.times?.[i] }));
  }
  if (!pts.length) return t.latlngs.map(([lat, lng]) => ({ lat, lng, ele: 0 }));
  const out: FullPoint[] = [];
  let d = 0;
  let j = 0;
  t.latlngs.forEach(([lat, lng], i) => {
    if (i > 0) d += getDistance(t.latlngs[i - 1][0], t.latlngs[i - 1][1], lat, lng);
    while (j < pts.length - 2 && pts[j + 1].dist < d) j++;
    const a = pts[j];
    const b = pts[Math.min(j + 1, pts.length - 1)];
    const span = b.dist - a.dist;
    const r = span > 0 ? Math.max(0, Math.min(1, (d - a.dist) / span)) : 0;
    const ele = a.ele + (b.ele - a.ele) * r;
    const time = a.time && b.time ? a.time + (b.time - a.time) * r : undefined;
    out.push({ lat, lng, ele, time });
  });
  return out;
}

/** Vero se le quote dei punti non sono vere: file senza quote (tutte a 0) o percorso pianificato senza rilievo. */
export const elesUnknown = (t: LoadedTrack): boolean =>
  !!t.stats.elevationUnknown || !!t.stats.profileUnknown || t.points.every(p => !p.ele);

/** Km dalla partenza di ogni punto. */
export function distsOf(full: { lat: number; lng: number }[]): number[] {
  const dists = full.length ? [0] : [];
  for (let i = 1; i < full.length; i++) dists.push(dists[i - 1] + getDistance(full[i - 1].lat, full[i - 1].lng, full[i].lat, full[i].lng));
  return dists;
}

/** Tempo stimato a piedi con l'andatura del profilo, senza soste. */
export const walkSeconds = (s: { totalDistance: number; elevationGain: number }, speeds: { horizKmh: number; ascentMh: number }): number =>
  (s.totalDistance / Math.max(1.5, speeds.horizKmh) + s.elevationGain / Math.max(150, speeds.ascentMh)) * 3600;

/** Tempi stimati rifatti quando cambia l'andatura (profilo o sport). Se nessuno cambia torna lo stesso elenco.
 *  I percorsi pianificati (`tour-`) restano com'erano: il pianificatore ha un'andatura sua. */
export function withPace(tracks: LoadedTrack[], speeds: { horizKmh: number; ascentMh: number }): LoadedTrack[] {
  let changed = false;
  const next = tracks.map(t => {
    if (!t.stats?.isEstimatedTime || t.id.startsWith('tour-')) return t;
    const sec = walkSeconds(t.stats, speeds);
    // Meno di mezzo minuto: solo arrotondamenti della salita
    if (!(sec > 0) || Math.abs(sec - (t.stats.totalTimeSeconds ?? 0)) < 30) return t;
    changed = true;
    return { ...t, stats: { ...t.stats, totalTimeSeconds: sec, avgSpeedKmh: t.stats.totalDistance / (sec / 3600) } };
  });
  return changed ? next : tracks;
}

/** Metri di salita all'ora, solo se le ore sono registrate: con un tempo stimato sarebbe l'andatura scelta, non una misura
 *  (difetto 155). Le tracce salvate fino alla 1.9.20 possono averla anche con il tempo stimato: qui non si mostra. */
export const measuredVam = (s: Pick<LoadedTrack['stats'], 'vam' | 'isEstimatedTime'>): number | undefined => (s.isEstimatedTime ? undefined : s.vam);

/** Traccia salvata con una versione vecchia: salita, discesa, tempo stimato e VAM rifatti col calcolo di oggi
 *  (fino alla 1.9.5 si sommava anche il rumore delle quote). Se non cambia nulla torna la stessa traccia. */
export function refreshClimb(t: LoadedTrack, speeds: { horizKmh: number; ascentMh: number }): LoadedTrack {
  if (!t.stats || t.stats.elevationUnknown || !t.latlngs?.length) return t;
  const full = fullPoints(t);
  const dists = distsOf(full);
  const eles = full.map(p => p.ele);
  const { up, down } = climbAlong(eles, dists);
  if (Math.abs(up - t.stats.elevationGain) < 0.5 && Math.abs(down - t.stats.elevationLoss) < 0.5) return t;
  const stats = { ...t.stats, elevationGain: up, elevationLoss: down };
  if (stats.isEstimatedTime) {
    const km = stats.totalDistance;
    stats.totalTimeSeconds = (km / Math.max(1.5, speeds.horizKmh) + up / Math.max(150, speeds.ascentMh)) * 3600;
    stats.avgSpeedKmh = stats.totalTimeSeconds > 0 ? km / (stats.totalTimeSeconds / 3600) : 0;
  } else if (stats.vam) {
    const sec = ascentSeconds(eles, dists, full.map(p => p.time));
    stats.vam = sec > 600 && up > 50 ? Math.round(up / (sec / 3600)) : undefined;
  }
  return { ...t, stats };
}

/** Traccia con le quote corrette (`correctedEles`): profilo, salita, quota massima e minima, tempo stimato. */
export function withEles(t: LoadedTrack, eles: number[], speeds: { horizKmh: number; ascentMh: number }): LoadedTrack {
  const full = fullPoints(t), dists = distsOf(full);
  if (eles.length !== full.length) return t;
  let hi = 0, lo = 0;
  eles.forEach((e, i) => { if (e > eles[hi]) hi = i; if (e < eles[lo]) lo = i; });
  let k = 0;
  const points = t.points.map(p => {
    while (k < dists.length - 1 && dists[k] < p.dist - 1e-6) k++;
    return { ...p, ele: eles[k] };
  });
  // Il punto più alto e il più basso ci sono sempre, anche se il profilo è sfoltito
  for (const i of [hi, lo]) {
    if (points.some(p => Math.abs(p.dist - dists[i]) < 1e-6)) continue;
    const at = points.findIndex(p => p.dist > dists[i]);
    points.splice(at < 0 ? points.length : at, 0, { lat: full[i].lat, lng: full[i].lng, ele: eles[i], dist: dists[i], time: full[i].time });
  }
  return refreshClimb({ ...t, eles, points, stats: { ...t.stats, maxElevation: eles[hi], minElevation: eles[lo] } }, speeds);
}

/** Cime molto più alte della traccia, trovate dall'analisi (indici in `points`): corrette anche in salita e discesa.
 *  null se non ce ne sono. */
export function withSummits(t: LoadedTrack, updates: SummitUpdate[], speeds: { horizKmh: number; ascentMh: number }): LoadedTrack | null {
  if (!updates.some(u => t.points[u.index] && u.newEle - t.points[u.index].ele > BIG_GAP)) return null;
  const full = fullPoints(t), dists = distsOf(full);
  const line = full.map((p, i) => ({ ele: p.ele, dist: dists[i] }));
  const moved = updates.filter(u => t.points[u.index]).map(u => ({ index: fullIndexOfPoint(t, u.index), newEle: u.newEle }));
  return withEles(t, applySummits(line, moved).points.map(p => p.ele), speeds);
}

/** Traccia nuova dai punti, con statistiche ricalcolate. Senza ore valide il tempo è stimato (km/h e m/h). */
export function buildTrack(
  base: LoadedTrack,
  full: FullPoint[],
  speeds: { horizKmh: number; ascentMh: number },
  name?: string
): LoadedTrack {
  const points: TrackPoint[] = [];
  let dist = 0, maxGrade = 0, gradeSum = 0;
  let minEle = Infinity, maxEle = -Infinity, minIdx = 0, maxIdx = 0;
  const hasTime = full.length > 1 && full.every((p, i) => p.time && (i === 0 || p.time >= (full[i - 1].time || 0)));
  full.forEach((p, i) => {
    if (i > 0) {
      const prev = full[i - 1];
      const step = getDistance(prev.lat, prev.lng, p.lat, p.lng);
      dist += step;
      const dEle = p.ele - prev.ele;
      if (step > 0.01) {
        const g = Math.abs((dEle / (step * 1000)) * 100);
        if (g < 100) { maxGrade = Math.max(maxGrade, g); gradeSum += g; }
      }
    }
    if (p.ele < minEle) { minEle = p.ele; minIdx = i; }
    if (p.ele > maxEle) { maxEle = p.ele; maxIdx = i; }
    points.push({ lat: p.lat, lng: p.lng, ele: p.ele, dist, time: hasTime ? p.time : undefined });
  });
  const { up: gain, down: loss } = climbAlong(points.map(p => p.ele), points.map(p => p.dist));
  const step = Math.ceil(points.length / 400);
  const reduced = points.filter((_, i) => i === 0 || i === points.length - 1 || i === minIdx || i === maxIdx || i % step === 0);
  let totalTime: number;
  let estimated = false;
  if (hasTime) totalTime = ((full[full.length - 1].time || 0) - (full[0].time || 0)) / 1000;
  else {
    estimated = true;
    totalTime = (dist / Math.max(1.5, speeds.horizKmh)) * 3600 + (gain / Math.max(150, speeds.ascentMh)) * 3600;
  }
  return {
    ...base,
    name: name ?? base.name,
    latlngs: full.map(p => [p.lat, p.lng] as [number, number]),
    eles: full.map(p => p.ele),
    times: hasTime ? full.map(p => p.time) : undefined,
    points: reduced,
    stats: {
      totalDistance: dist,
      elevationGain: gain,
      elevationLoss: loss,
      minElevation: minEle === Infinity ? 0 : minEle,
      maxElevation: maxEle === -Infinity ? 0 : maxEle,
      totalTimeSeconds: totalTime,
      avgSpeedKmh: totalTime > 0 ? dist / (totalTime / 3600) : 0,
      maxGrade,
      avgGrade: points.length > 1 ? gradeSum / points.length : 0,
      isEstimatedTime: estimated,
      avgHr: hasTime ? base.stats.avgHr : undefined,
      maxHr: hasTime ? base.stats.maxHr : undefined,
    },
  };
}

/** Indice in `latlngs` del punto `points[i]` del profilo. Conta la strada fatta, non la posizione: in un'andata e ritorno
 *  sulla stessa via ogni posto si passa due volte (difetto 127). */
export function fullIndexOfPoint(t: LoadedTrack, pointIndex: number): number {
  const p = t.points[pointIndex];
  if (!p) return 0;
  const dists = distsOf(t.latlngs.map(([lat, lng]) => ({ lat, lng })));
  const total = t.points[t.points.length - 1].dist, k = total > 0 ? dists[dists.length - 1] / total : 1;
  let best = 0;
  dists.forEach((d, i) => { if (Math.abs(d - p.dist * k) < Math.abs(dists[best] - p.dist * k)) best = i; });
  return best;
}

/** Traccia riparata dal calcolo sui sentieri, tutta o solo da `from` ad `to` (indici in `latlngs`). Quote e ore restano
 *  quelle della traccia: mescolarle con quelle del rilievo creerebbe gradini falsi. */
export function repairedPoints(t: LoadedTrack, m: MatchResult, from = 0, to = t.latlngs.length - 1): FullPoint[] {
  const full = fullPoints(t);
  const middle = m.points.map(p => {
    const i = Math.min(from + Math.floor(p.src), to), a = full[i], b = full[Math.min(i + 1, to)], f = from + p.src - i;
    return { lat: p.lat, lng: p.lng, ele: a.ele + (b.ele - a.ele) * f, time: a.time && b.time ? a.time + (b.time - a.time) * f : undefined };
  });
  return [...full.slice(0, from), ...middle, ...full.slice(to + 1)];
}

/** Percorso al contrario (le ore non valgono più: il tempo torna stimato). */
export function reversedPoints(t: LoadedTrack): FullPoint[] {
  return fullPoints(t).reverse().map(p => ({ ...p, time: undefined }));
}

/** Taglio nel punto del profilo: si tiene l'inizio o la fine. */
export function cutPoints(t: LoadedTrack, pointIndex: number, keep: 'start' | 'end'): FullPoint[] | null {
  const full = fullPoints(t);
  const k = fullIndexOfPoint(t, pointIndex);
  const part = keep === 'start' ? full.slice(0, k + 1) : full.slice(k);
  return part.length >= 2 ? part : null;
}

/** Unione: la seconda traccia va in coda alla prima, girata se così le estremità sono più vicine. */
export function joinedPoints(a: LoadedTrack, b: LoadedTrack): { points: FullPoint[]; reversedB: boolean; gapKm: number } {
  const fa = fullPoints(a);
  let fb = fullPoints(b);
  const end = fa[fa.length - 1];
  const dStart = getDistance(end.lat, end.lng, fb[0].lat, fb[0].lng);
  const dEnd = getDistance(end.lat, end.lng, fb[fb.length - 1].lat, fb[fb.length - 1].lng);
  const reversedB = dEnd < dStart;
  if (reversedB) fb = fb.reverse();
  const timeOk = !reversedB && fa[fa.length - 1].time && fb[0].time && fb[0].time >= fa[fa.length - 1].time!;
  const points = [...fa, ...fb].map(p => (timeOk ? p : { ...p, time: undefined }));
  return { points, reversedB, gapKm: Math.min(dStart, dEnd) };
}

/** Douglas-Peucker sui punti (distanze in gradi corretti per la latitudine). */
function simplify(full: FullPoint[], tol: number): number[] {
  const k = Math.cos(((full[0]?.lat || 46) * Math.PI) / 180);
  const keep = new Uint8Array(full.length);
  keep[0] = keep[full.length - 1] = 1;
  const stack: [number, number][] = [[0, full.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const ax = full[s].lng * k, ay = full[s].lat, bx = full[e].lng * k, by = full[e].lat;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const px = full[i].lng * k, py = full[i].lat;
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px, ey = ay + t * dy - py;
      const d = ex * ex + ey * ey;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx >= 0 && maxD > tol * tol) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  const out: number[] = [];
  keep.forEach((v, i) => v && out.push(i));
  return out;
}

/** Tappe per il pianificatore (max `maxPoints`): i tratti sono in linea retta, così la forma resta quella della traccia. */
export function trackToWaypoints(t: LoadedTrack, maxPoints = 12): TourWaypoint[] {
  const full = fullPoints(t);
  if (full.length < 2) return [];
  let tol = 0.00005; // ~5 m
  let idx = simplify(full, tol);
  while (idx.length > maxPoints) { tol *= 1.5; idx = simplify(full, tol); }
  const stamp = Date.now().toString(36);
  return idx.map((i, n) => ({
    id: `gpx-${stamp}-${n}`,
    name: n === 0 ? 'Partenza' : n === idx.length - 1 ? 'Arrivo' : `Punto ${n + 1}`,
    lat: full[i].lat,
    lng: full[i].lng,
    altitude: null, // quota dal rilievo, come le altre tappe: le quote GPX mescolate al rilievo creano picchi falsi
    straight: n > 0 ? true : undefined,
    // Forma originale tra una tappa e l'altra (semplificata a ~5 m, estremi compresi), così la distanza resta quella della traccia
    via: n > 0 ? simplify(full.slice(idx[n - 1], i + 1), 0.00005).map(k => [full[idx[n - 1] + k].lat, full[idx[n - 1] + k].lng] as [number, number]) : undefined,
  }));
}

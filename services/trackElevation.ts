// Quote di una traccia corrette una volta sola, appena si può (difetti 141 e 142):
// 1. file con le quote lisciate (Komoot fa la media su circa 400 m): si rimette il dettaglio preso dal rilievo;
// 2. cime su cui la linea passa davvero: quota ufficiale, anche in salita e discesa.
// Le quote misurate (orologio, telefono) non si toccano: hanno già il loro dettaglio. Misure in `docs/dislivello.md`.
import { smoothAlong } from '../utils/climb.ts';
import { applySummits, summitReached, type SummitUpdate } from './summitCalibration.ts';

interface Point { lat: number; lng: number; ele: number; dist: number }
export interface Peak { lat: number; lng: number; ele: number }

const STEP_KM = 0.025;          // passo del rilievo
const DETAIL_HALF_KM = 0.05;    // dettaglio: scarto dalla media su 100 m
const FILE_HALF_KM = 0.2;       // media che risulta fatta da Komoot: 400 m, uguale nei 5 file provati
/** Dettaglio del file diviso quello del rilievo lisciato allo stesso modo: Komoot 0,5-0,8; altri file e orologi da 2,3 in su. */
const SMOOTHED_BELOW = 1.5;
/** Scarto medio (m) dal terreno: 10-23 nei file Komoot. Oltre, le quote non sono di quel posto e non si completano. */
const MAX_MEAN_GAP = 40;
/** Dettaglio massimo (m): sotto le pareti il rilievo sbaglia di decine di metri e farebbe salite finte. Le cime vere si
 *  rimettono dopo, con la quota ufficiale. */
const MAX_DETAIL = 20;
/** Una cima più alta della traccia di oltre 40 m non è mai successa nei giri registrati: il file è sbagliato. */
export const BIG_GAP = 40;
/** Sotto questo dettaglio (m) il terreno è quasi piano: un file liscio può essere giusto. */
const MIN_TERRAIN_DETAIL = 0.6;

const roughness = (eles: number[], dists: number[]) => {
  const s = smoothAlong(eles, dists, DETAIL_HALF_KM);
  return eles.reduce((sum, e, i) => sum + Math.abs(e - s[i]), 0) / eles.length;
};

/** Riquadro attorno alla linea, largo circa 100 m in più per lato. */
export function boxAround(points: { lat: number; lng: number }[]) {
  const box = { south: 90, north: -90, west: 180, east: -180 };
  for (const { lat, lng } of points) {
    box.south = Math.min(box.south, lat - 0.001); box.north = Math.max(box.north, lat + 0.001);
    box.west = Math.min(box.west, lng - 0.0015); box.east = Math.max(box.east, lng + 0.0015);
  }
  return box;
}

/** Punti ogni 25 m lungo la linea, con la quota del file. at: indice del punto di partenza di ognuno. */
export function denseLine(points: Point[]): { line: Point[]; at: number[] } {
  const line: Point[] = [], at: number[] = [];
  points.forEach((p, i) => {
    const prev = points[i - 1], steps = prev ? Math.max(1, Math.ceil((p.dist - prev.dist) / STEP_KM - 1e-9)) : 1;
    for (let k = 1; k < steps; k++) {
      const f = k / steps, mix = (a: number, b: number) => a + (b - a) * f;
      line.push({ lat: mix(prev.lat, p.lat), lng: mix(prev.lng, p.lng), ele: mix(prev.ele, p.ele), dist: mix(prev.dist, p.dist) });
    }
    at.push(line.length);
    line.push(p);
  });
  return { line, at };
}

const limited = (m: number) => MAX_DETAIL * Math.tanh(m / MAX_DETAIL);

/** Quote del rilievo lungo una linea senza i salti finti sotto le pareti. */
export function calmGround(ground: number[], dists: number[]): number[] {
  const smooth = smoothAlong(ground, dists, FILE_HALF_KM);
  return ground.map((g, i) => smooth[i] + limited(g - smooth[i]));
}

/** Dettaglio (m) da sommare a ogni punto della linea; null se le quote del file non sono lisciate. */
export function missingDetail(line: Point[], ground: number[]): number[] | null {
  const dists = line.map(p => p.dist), smooth = smoothAlong(ground, dists, FILE_HALF_KM);
  if (line.length < 40 || roughness(ground, dists) < MIN_TERRAIN_DETAIL) return null;
  if (roughness(line.map(p => p.ele), dists) > roughness(smooth, dists) * SMOOTHED_BELOW) return null;
  if (line.reduce((sum, p, i) => sum + Math.abs(p.ele - smooth[i]), 0) / line.length > MAX_MEAN_GAP) return null;
  return ground.map((g, i) => limited(g - smooth[i]));
}

/** Cime raggiunte dalla linea: indice del punto più alto lì vicino e quota ufficiale. */
export function summitsOnLine(points: Point[], peaks: Peak[]): SummitUpdate[] {
  const M = 111.195, out: SummitUpdate[] = [];
  for (const k of peaks) {
    if (!(k.ele > 0)) continue;
    const c = Math.cos((k.lat * Math.PI) / 180) * M;
    let best = Infinity, index = -1;
    for (let i = 1; i < points.length; i++) {
      const ax = (points[i - 1].lng - k.lng) * c, ay = (points[i - 1].lat - k.lat) * M;
      const dx = (points[i].lng - k.lng) * c - ax, dy = (points[i].lat - k.lat) * M - ay;
      const len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      const km = Math.hypot(ax + t * dx, ay + t * dy);
      if (km < best) { best = km; index = t < 0.5 ? i - 1 : i; }
    }
    if (index < 0 || best > 0.06) continue;
    // La quota più alta può stare qualche metro prima o dopo
    const from = points[index].dist;
    for (let i = index, j = index; i >= 0 || j < points.length; i--, j++) {
      const back = i >= 0 && from - points[i].dist <= 0.06, ahead = j < points.length && points[j].dist - from <= 0.06;
      if (!back && !ahead) break;
      if (back && points[i].ele > points[index].ele) index = i;
      if (ahead && points[j].ele > points[index].ele) index = j;
    }
    if (summitReached(best, k.ele, points[index].ele) && !out.some(u => u.index === index)) out.push({ index, newEle: k.ele });
  }
  return out;
}

/** Quote corrette. done: false se il file andrebbe controllato col rilievo ma il rilievo non c'è: si riprova più avanti. */
export async function correctedEles(
  points: Point[],
  ground: (pts: { lat: number; lng: number }[]) => Promise<(number | null)[]>,
  peaks: Peak[]
): Promise<{ eles: number[]; done: boolean }> {
  const { line, at } = denseLine(points);
  const g = await ground(line).catch(() => [] as (number | null)[]);
  const done = g.length === line.length && g.every(v => v !== null);
  const detail = done ? missingDetail(line, g as number[]) : null;
  const fixed = detail ? points.map((p, i) => ({ ...p, ele: Math.round((p.ele + detail[at[i]]) * 10) / 10 })) : points;
  // Quote misurate o precise: si corregge solo una cima che manca di molto. Con pochi metri di scarto ha ragione il file
  const updates = summitsOnLine(fixed, peaks).filter(u => detail || u.newEle - points[u.index].ele > BIG_GAP);
  return { eles: (updates.length ? applySummits(fixed, updates).points : fixed).map(p => p.ele), done };
}

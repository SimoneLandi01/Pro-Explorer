// Segni sul percorso del pianificatore: chilometri, tratti ripetuti e tratti toccati mentre si sposta una tappa.
import { getDistance } from './geo.ts';

type Pt = [number, number];

/** Un segno ogni chilometro; ogni 2 o 5 sui percorsi lunghi, se no si coprono a vicenda. Mai sull'arrivo */
export function kmMarks(points: { lat: number; lng: number; dist: number }[]): { lat: number; lng: number; km: number }[] {
  const total = points[points.length - 1]?.dist ?? 0, step = total > 40 ? 5 : total > 16 ? 2 : 1, out = [];
  for (let i = 1, km = step; i < points.length && km < total - 0.15; i++) {
    const a = points[i - 1], b = points[i];
    for (; km <= b.dist && km < total - 0.15; km += step) {
      const t = b.dist > a.dist ? (km - a.dist) / (b.dist - a.dist) : 0;
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, km });
    }
  }
  return out;
}

/** Quanti km si fanno per la seconda volta (in un verso o nell'altro): stessi due punti della rete dei sentieri */
export function repeatedKm(line: Pt[]): number {
  const seen = new Set<string>(), key = (p: Pt) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  let km = 0;
  for (let i = 1; i < line.length; i++) {
    const a = key(line[i - 1]), b = key(line[i]);
    if (a === b) continue;
    const edge = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(edge)) km += getDistance(...line[i - 1], ...line[i]);
    else seen.add(edge);
  }
  return km;
}

/** Tratti che cambiano spostando la tappa i: quello che ci arriva e quello che riparte (nell'anello anche il rientro) */
export function legsAround(count: number, loop: boolean, i: number): { leg: number; from: number; to: number }[] {
  if (count < 2) return [];
  const legs = [];
  if (i > 0) legs.push({ leg: i - 1, from: i - 1, to: i });
  else if (loop) legs.push({ leg: count - 1, from: count - 1, to: 0 });
  if (i < count - 1) legs.push({ leg: i, from: i, to: i + 1 });
  else if (loop) legs.push({ leg: i, from: i, to: 0 });
  return legs;
}

/** Piano salvato con la traccia: vale finché la linea è quella; tagliata, invertita o riparata non lo è più */
export const lineKey = (line: Pt[]): string =>
  [line.length, line[0], line[Math.floor(line.length / 3)], line[line.length - 1]].join('|');

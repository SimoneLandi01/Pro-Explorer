// «Ripara»: traccia riportata sui sentieri (services/trackMatch.ts)
import { describe, expect, it } from 'vitest';
import { matchTrack, type MatchResult } from '../services/trackMatch';
import { findRoute, parseTrailGraph, snapToTrail } from '../services/trailGraph';
import { buildTrack, cutPoints, repairedPoints } from '../services/trackEdit';
import { repairLines } from '../components/TrackRepair';
import { graphFile } from './helpers';

type P = [number, number];
const M = 111195, LAT = 46.45, LNG = 11.8, COS = Math.cos((LAT * Math.PI) / 180);
/** Metri a est e a nord del punto di partenza */
const at = (x: number, y: number): P => [LAT + y / M, LNG + x / M / COS];
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * COS) * M;
const length = (l: P[]) => l.reduce((s, p, i) => (i ? s + dist(l[i - 1], p) : 0), 0);
const net = (v: P[], e: [number, number][]) =>
  parseTrailGraph(graphFile(v, e.map(([a, b]) => ({ a, b, len: Math.round(dist(v[a], v[b])), up: 0, down: 0, attr: 0, ref: 0 })), ['']));
/** Registrazione: un punto ogni 12 m con un errore che cambia piano, come quello del GPS */
const record = (line: P[], error = 7): P[] => {
  const out: P[] = [];
  let n = 0;
  for (let i = 1; i < line.length; i++) {
    const steps = Math.max(1, Math.round(dist(line[i - 1], line[i]) / 12));
    for (let k = 0; k < steps; k++, n++) {
      const f = k / steps, a = line[i - 1], b = line[i];
      out.push([a[0] + (b[0] - a[0]) * f + (error * Math.sin(n / 3)) / M, a[1] + (b[1] - a[1]) * f + (error * Math.cos(n / 4.3)) / M / COS]);
    }
  }
  return [...out, line[line.length - 1]];
};
const lineOf = (m: MatchResult): P[] => m.points.map(p => [p.lat, p.lng]);
const farFrom = (line: P[], q: P) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = (b[1] - a[1]) * COS, dy = b[0] - a[0], l = dx * dx + dy * dy;
  const f = l ? Math.max(0, Math.min(1, ((q[1] - a[1]) * COS * dx + (q[0] - a[0]) * dy) / l)) : 0;
  return Math.hypot((q[1] - a[1]) * COS - dx * f, q[0] - a[0] - dy * f) * M;
}));
const expectOn = (m: MatchResult, truth: P[]) => {
  for (const p of lineOf(m)) expect(farFrom(truth, p)).toBeLessThan(1);
  expect(Math.abs(length(lineOf(m)) / length(truth) - 1)).toBeLessThan(0.04);
};

describe('riparazione della traccia', () => {
  it('dice fondo e numero dei sentieri percorsi, senza inventarli fuori', () => {
    const v = [at(0, 0), at(300, 0), at(600, 0)], e = [{ a: 0, b: 1, attr: 64, ref: 1 }, { a: 1, b: 2, attr: 128, ref: 0 }];
    const g = parseTrailGraph(graphFile(v, e.map(x => ({ ...x, len: 300, up: 0, down: 0 })), ['', '601']));
    const track = record([...v, at(600, 300)]), m = matchTrack(g, track)!, x = (i: number) => Math.round(length(track.slice(0, Math.round(i) + 1)) / 100);
    expect(m.trails.map(t => [t.attr, t.ref, Math.abs(x(t.to) - x(t.from) - 3) <= 1])).toEqual([[64, '601', true], [128, '', true]]);
    expect(m.trails.at(-1)!.to).toBeLessThan(track.length * 0.75);
  });
  it('tornanti a 30 metri uno dall\'altro: li segue tutti, senza scorciatoie', () => {
    const hairpins = [at(0, 0), at(300, 0), at(300, 30), at(0, 30), at(0, 60), at(300, 60), at(300, 90), at(0, 90)];
    const g = net(hairpins, hairpins.slice(1).map((_, i) => [i, i + 1]));
    const m = matchTrack(g, record(hairpins))!;
    expectOn(m, hairpins);
    expect(m.offM).toBe(0);
  });
  it('ai bivi non entra nei sentieri laterali e non salta su quello parallelo', () => {
    const v = [at(0, 0), at(200, 0), at(400, 0), at(600, 0), at(200, 150), at(400, -150), at(0, 25), at(600, 25)];
    const g = net(v, [[0, 1], [1, 2], [2, 3], [1, 4], [2, 5], [6, 7]]);
    expectOn(matchTrack(g, record(v.slice(0, 4)))!, v.slice(0, 4));
  });
  it('andata e ritorno sulla stessa via: restano tutte e due', () => {
    const v = [at(0, 0), at(500, 0), at(900, 200)], g = net(v, [[0, 1], [1, 2]]), truth = [...v, v[1], v[0]];
    expectOn(matchTrack(g, record(truth))!, truth);
  });
  it('dove il sentiero non c\'è la linea resta identica all\'originale', () => {
    const v = [at(0, 0), at(500, 0)], g = net(v, [[0, 1]]), off = record([at(500, 0), at(700, 300), at(1100, 400)]);
    const track = [...record(v), ...off], m = matchTrack(g, track)!;
    const kept = m.points.filter(p => !p.onTrail);
    expect(m.offM).toBeGreaterThan(550);
    for (const p of kept) expect([p.lat, p.lng]).toEqual(track[p.src]);
    expect(dist(lineOf(m)[m.points.length - 1], at(1100, 400))).toBeLessThan(0.1);
  });
  it('dove la traccia lascia il sentiero nessun punto originale va perso (difetto 130)', () => {
    // Finito il sentiero la traccia gira e torna indietro: i primi punti restavano agganciati alla fine del sentiero
    const v = [at(0, 0), at(500, 0)], g = net(v, [[0, 1]]), off = [at(500, 9), at(496, 18), at(490, 27), at(484, 36), at(478, 45), at(470, 60), at(470, 300)];
    for (const back of [false, true]) {
      const track = [...record(v, 3), ...off], m = matchTrack(g, back ? track.reverse() : track)!, line = lineOf(m);
      for (const q of off.slice(1)) expect(farFrom(line, q)).toBeLessThan(0.5);
      expect(m.points.filter((p, i) => i && p.onTrail !== m.points[i - 1].onTrail).length).toBe(1);
    }
  });
  it('un errore forte del GPS in partenza o in arrivo non stacca dal sentiero', () => {
    const g = net([at(-100, 0), at(900, 0)], [[0, 1]]), line = Array.from({ length: 60 }, (_, k) => at(k * 10, [19.5, 11.6, 8.7, 3.9, 3.4][k] ?? 2));
    for (const track of [line, [...line].reverse()]) expect(matchTrack(g, track)!.offM).toBe(0);
  });
  it('sentiero ad anello: segue il giro nei due versi e prende la via più corta (difetto 131)', () => {
    const v = [at(-300, 0), at(0, 0)], mid = [at(100, 80), at(250, 80), at(300, 0), at(250, -80), at(100, -80)], ring = [v[1], ...mid, v[1]];
    const g = parseTrailGraph(graphFile(v, [{ a: 0, b: 1, len: 300, up: 0, down: 0, attr: 0, ref: 0 }, { a: 1, b: 1, len: Math.round(length(ring)), up: 0, down: 0, attr: 0, ref: 0, mid }], ['']));
    for (const way of [ring, [...ring].reverse()]) { const truth = [v[0], ...way, v[0]]; expectOn(matchTrack(g, record(truth, 5))!, truth); }
    for (const p of [at(100, 80), at(100, -80)]) {
      const there = snapToTrail(g, ...p)!, home = snapToTrail(g, ...v[0])!, m = 300 + Math.hypot(100, 80);
      for (const r of [findRoute(g, home, there)!, findRoute(g, there, home)!]) { expect(Math.abs(r.lengthM - m)).toBeLessThan(3); expect(Math.abs(length(r.coords) - m)).toBeLessThan(3); }
    }
  });
  it('un sentiero attraversato in linea retta non cattura chi scende fuori sentiero', () => {
    const g = net([at(-400, 0), at(400, 0)], [[0, 1]]), m = matchTrack(g, record([at(0, 400), at(0, -400)]))!;
    expect(m.onM).toBe(0);
  });
  it('un sentiero a 35 metri non basta: potrebbe essere un altro', () => {
    const g = net([at(0, 35), at(800, 35)], [[0, 1]]);
    expect(matchTrack(g, record([at(0, 0), at(800, 0)], 3))!.onM).toBe(0);
  });
  it('sosta: il groviglio di punti sparisce', () => {
    const v = [at(0, 0), at(600, 0)], g = net(v, [[0, 1]]), walk = record(v), i = 25;
    const pause = Array.from({ length: 40 }, (_, k): P => [walk[i][0] + (9 * Math.sin(k * 2.1)) / M, walk[i][1] + (9 * Math.cos(k * 1.7)) / M / COS]);
    const track = [...walk.slice(0, i), ...pause, ...walk.slice(i)];
    expect(length(track)).toBeGreaterThan(950);
    expect(length(lineOf(matchTrack(g, track)!))).toBeLessThan(620);
  });
  it('buco del GPS: segue il sentiero invece di tagliare dritto', () => {
    const v = [at(0, 0), at(200, 0), at(300, 100), at(400, 0), at(600, 0)], g = net(v, [[0, 1], [1, 2], [2, 3], [3, 4]]);
    const m = matchTrack(g, [...record([v[0], v[1]], 3), ...record([v[3], v[4]], 3)])!;
    expectOn(m, v);
  });
  it('nessun sentiero, un punto solo, rete lontana: niente errori', () => {
    const g = net([at(0, 0), at(100, 0)], [[0, 1]]);
    expect(matchTrack(g, [at(0, 0)])).toBeNull();
    const far = matchTrack(g, record([at(5000, 5000), at(5500, 5000)]))!;
    expect(far.onM).toBe(0);
    expect(matchTrack(g, [at(50, 0), at(50, 0), at(50, 0)])).not.toBeNull();
  });
});

describe('traccia riparata', () => {
  const v = [at(0, 0), at(500, 0), at(900, 200)], g = net(v, [[0, 1], [1, 2]]), speeds = { horizKmh: 4, ascentMh: 350 };
  const track = (line: P[]) => buildTrack({ id: 't', name: 'Prova', color: '#f00', latlngs: [], points: [], stats: {} } as any,
    line.map(([lat, lng], i) => ({ lat, lng, ele: 1500 + i * 4, time: 1e12 + i * 10000 })), speeds);
  it('quote e ore restano quelle della traccia, sempre in avanti', () => {
    const t = track(record(v)), r = buildTrack(t, repairedPoints(t, matchTrack(g, t.latlngs)!), speeds);
    expect(r.stats.minElevation).toBeCloseTo(t.stats.minElevation, 0);
    expect(r.stats.maxElevation).toBeCloseTo(t.stats.maxElevation, 0);
    expect(Math.abs(r.stats.elevationGain - t.stats.elevationGain)).toBeLessThan(8);
    expect(r.stats.isEstimatedTime).toBe(false);
    expect(Math.abs(r.stats.totalTimeSeconds! - t.stats.totalTimeSeconds!)).toBeLessThan(15);
  });
  it('solo un tratto: prima e dopo non cambia nulla', () => {
    const t = track(record(v)), m = matchTrack(g, t.latlngs.slice(20, 41))!, r = repairedPoints(t, m, 20, 40);
    expect(r.slice(0, 20).map(p => [p.lat, p.lng])).toEqual(t.latlngs.slice(0, 20));
    expect(r.slice(-(t.latlngs.length - 41)).map(p => [p.lat, p.lng])).toEqual(t.latlngs.slice(41));
  });
  it('anteprima: pezzi interi sui sentieri e tratteggiati fuori, attaccati', () => {
    const lines = repairLines(matchTrack(g, [...record(v), ...record([v[2], at(1300, 700)])])!);
    expect(lines.map(l => l.onTrail)).toEqual([true, false]);
    expect(lines[1].line[0]).toEqual(lines[0].line[lines[0].line.length - 1]);
  });
  it('andata e ritorno: «Taglia» al ritorno taglia al ritorno (difetto 127)', () => {
    const line = [...record(v, 0), ...record(v, 0).reverse().slice(1)], t = track(line);
    const i = t.points.findIndex(p => p.dist > t.stats.totalDistance * 0.75);
    expect(buildTrack(t, cutPoints(t, i, 'start')!, speeds).stats.totalDistance).toBeCloseTo(t.points[i].dist, 2);
  });
});

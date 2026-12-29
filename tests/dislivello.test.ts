// Dislivello: il rumore delle quote non deve gonfiare la salita (segnalato dal proprietario: 1158 m contro circa 700).
import { describe, expect, it } from 'vitest';
import { buildTrack, fullPoints, measuredVam, refreshClimb } from '../services/trackEdit';
import { climbAlong, climbBetween, climbWithThreshold, smoothAlong } from '../utils/climb';
import { KM_PER_DEG, track } from './helpers';

// Giro finto di 12 km, un punto ogni 10 m: 900 → 1300 → 1200 → 1460 → 900. Salita vera 660, discesa vera 660.
const STEP = 0.01;
const knots = [[0, 900], [4, 1300], [6, 1200], [7, 1460], [12, 900]];
const dists = Array.from({ length: 1201 }, (_, i) => i * STEP);
const truth = dists.map(d => {
  const k = Math.max(1, knots.findIndex(([x]) => x >= d - 1e-9));
  const [x0, y0] = knots[k - 1], [x1, y1] = knots[k];
  return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0);
});
// Rumore ripetibile di ±2 m, senza numeri a caso
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 4 - 2;
const noisy = truth.map((e, i) => (i === 0 || i === 1200 ? e : e + noise()));
const speeds = { horizKmh: 4, ascentMh: 300 };
const line = dists.map(d => [46 + d / KM_PER_DEG, 11] as [number, number]);

describe('dislivello', () => {
  it('con quote rumorose la salita resta entro il 3% di quella vera', () => {
    const raw = noisy.reduce((s, v, i) => s + (i ? Math.max(0, v - noisy[i - 1]) : 0), 0);
    expect(raw).toBeGreaterThan(900); // il calcolo di prima: +40%
    const { up, down } = climbAlong(noisy, dists);
    expect(Math.abs(up - 660)).toBeLessThan(20);
    expect(up - down).toBeCloseTo(0, 6);
  });
  it('fatto al contrario, salita e discesa si scambiano esattamente', () => {
    const go = climbAlong(noisy, dists), back = climbAlong([...noisy].reverse(), dists);
    expect(back.up).toBeCloseTo(go.down, 6);
    expect(back.down).toBeCloseTo(go.up, 6);
  });
  it('i saliscendi veri si contano, il rumore no', () => {
    expect(climbWithThreshold([1000, 1002, 1000, 1002, 1000])).toEqual({ up: 0, down: 0 });
    expect(climbWithThreshold([1000, 1020, 1010, 1050])).toEqual({ up: 60, down: 10 });
    expect(climbWithThreshold([1000, 1009, 1000])).toEqual({ up: 9, down: 9 });
  });
  // Difetto 139: con la media fissa su 100 m l'app stava il 5-10% sotto un orologio col barometro
  it('con quote pulite i saliscendi corti si contano tutti', () => {
    // Un punto ogni 5 m, salita di 400 m in 4 km con un avvallamento ogni 350 m: salita vera nota
    const d = Array.from({ length: 801 }, (_, i) => i * 0.005);
    const e = d.map(km => 1000 + 100 * km + 12 * Math.sin((2 * Math.PI * km) / 0.35));
    const real = e.reduce((s, v, i) => s + (i ? Math.max(0, v - e[i - 1]) : 0), 0);
    const { up, down } = climbAlong(e, d);
    expect(Math.abs(up / real - 1)).toBeLessThan(0.02);
    expect(climbWithThreshold(smoothAlong(e, d), 5).up / real).toBeLessThan(0.95); // il calcolo di prima
    const part = climbBetween(e, d)(0, 4);
    expect([part.up, part.down]).toEqual([up, down]);
  });
  it('con quote lette da un rilievo i salti finti non gonfiano la salita', () => {
    // Traverso quasi in piano su terreno ripido: il rilievo sbaglia di ±12 m ogni 60 m di percorso
    const wrong = truth.map((e, i) => (i === 0 || i === 1200 ? e : e + 12 * Math.sin((2 * Math.PI * dists[i]) / 0.06)));
    const up = climbAlong(wrong, dists).up;
    expect(Math.abs(up / 660 - 1)).toBeLessThan(0.1);
    expect(climbWithThreshold(smoothAlong(wrong, dists, 0.01), 3).up).toBeGreaterThan(660 * 1.5); // con la media corta
  });
  it('in piano il rumore non diventa salita', () => {
    const flat = noisy.map((e, i) => 1000 + e - truth[i]);
    expect(climbAlong(flat, dists).up).toBeLessThan(15);
  });
  it('partenza, arrivo e punti radi restano esatti; una sosta con punti sovrapposti non rompe la media', () => {
    expect(smoothAlong([1000, 1200, 1100], [0, 1, 2])).toEqual([1000, 1200, 1100]);
    const s = smoothAlong(noisy, dists);
    expect([s[0], s[1200]]).toEqual([900, 900]);
    expect(smoothAlong([1000, 1002, 998, 1001, 1010], [0, 0.03, 0.03, 0.03, 0.06]).every(Number.isFinite)).toBe(true);
    expect(climbAlong([], [])).toEqual({ up: 0, down: 0 });
  });
  it('una traccia già salvata col calcolo vecchio si corregge, tempo stimato compreso, una volta sola', () => {
    const t = track(line, noisy);
    const old = { ...t, stats: { ...t.stats, totalDistance: 12, elevationGain: 1100, elevationLoss: 1100, isEstimatedTime: true, totalTimeSeconds: 24000, vam: 300 } };
    const now = refreshClimb(old, speeds);
    expect(Math.abs(now.stats.elevationGain - 660)).toBeLessThan(20);
    expect(now.stats.totalTimeSeconds!).toBeCloseTo((12 / 4 + now.stats.elevationGain / 300) * 3600, 3);
    expect(refreshClimb(now, speeds)).toBe(now);
    expect(buildTrack(now, fullPoints(now), speeds).stats.elevationGain).toBeCloseTo(now.stats.elevationGain, 6);
  });
  it('la VAM si mostra solo se le ore sono registrate, anche per le tracce già salvate (difetto 155)', () => {
    expect(measuredVam({ vam: 400, isEstimatedTime: true })).toBeUndefined();
    expect(measuredVam({ vam: 620, isEstimatedTime: false })).toBe(620);
  });
  it('con le ore registrate il tempo vero non cambia', () => {
    const t = track(line, noisy, dists.map((_, i) => 1e12 + i * 10000));
    const old = { ...t, stats: { ...t.stats, elevationGain: 1100, elevationLoss: 1100, totalTimeSeconds: 12000, isEstimatedTime: false, vam: 700 } };
    const s = refreshClimb(old, speeds).stats;
    expect(s.totalTimeSeconds).toBe(12000);
    expect(s.vam).toBeGreaterThan(250);
    expect(s.vam).toBeLessThan(500);
  });
});

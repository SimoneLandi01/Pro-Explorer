import { describe, expect, it } from 'vitest';
import { buildTrack, cutPoints, fullPoints, joinedPoints, reversedPoints, trackToWaypoints } from '../services/trackEdit';
import { KM_PER_DEG, track } from './helpers';

// Lungo un meridiano le distanze si calcolano a mano: 0,01° = 1,112 km
const north: [number, number][] = [[46, 11], [46.01, 11], [46.02, 11], [46.03, 11]];
const eles = [1000, 1200, 1100, 1500];
const speeds = { horizKmh: 4, ascentMh: 300 };

describe('trackEdit', () => {
  it('calcola distanza, salita, discesa e quote estreme', () => {
    const { stats } = buildTrack(track(north, eles), fullPoints(track(north, eles)), speeds);
    expect(stats.totalDistance).toBeCloseTo(0.03 * KM_PER_DEG, 4);
    expect(stats.elevationGain).toBe(600);
    expect(stats.elevationLoss).toBe(100);
    expect([stats.minElevation, stats.maxElevation]).toEqual([1000, 1500]);
  });

  it('senza ore stima il tempo dalle velocità dell\'utente, con le ore usa quelle', () => {
    const t = track(north, eles);
    const est = buildTrack(t, fullPoints(t), speeds).stats;
    expect(est.isEstimatedTime).toBe(true);
    expect(est.totalTimeSeconds).toBeCloseTo((0.03 * KM_PER_DEG / 4 + 600 / 300) * 3600, 1);
    const timed = track(north, eles, [1e12, 1e12 + 6e5, 1e12 + 12e5, 1e12 + 36e5]);
    const real = buildTrack(timed, fullPoints(timed), speeds).stats;
    expect(real.isEstimatedTime).toBe(false);
    expect(real.totalTimeSeconds).toBe(3600);
  });

  it('invertire scambia salita e discesa e toglie le ore', () => {
    const t = track(north, eles, [1e12, 1e12 + 1, 1e12 + 2, 1e12 + 3]);
    const r = buildTrack(t, reversedPoints(t), speeds);
    expect(r.latlngs[0]).toEqual([46.03, 11]);
    expect([r.stats.elevationGain, r.stats.elevationLoss]).toEqual([100, 600]);
    expect(r.times).toBeUndefined();
    expect(t.latlngs[0]).toEqual([46, 11]); // l'originale resta per «Annulla»
  });

  it('tagliare tiene la parte scelta, con il punto del taglio in entrambe', () => {
    const t = track(north, eles);
    expect(cutPoints(t, 1, 'start')!.map(p => p.lat)).toEqual([46, 46.01]);
    expect(cutPoints(t, 1, 'end')!.map(p => p.lat)).toEqual([46.01, 46.02, 46.03]);
    expect(cutPoints(t, 0, 'start')).toBeNull(); // un punto solo non è una traccia
  });

  it('unire gira la seconda traccia se la sua fine è più vicina e dice quanto è il salto', () => {
    const a = track([[46, 11], [46.01, 11]], [0, 0]);
    const far = track([[46.05, 11], [46.02, 11]], [0, 0]);
    const j = joinedPoints(a, far);
    expect(j.reversedB).toBe(true);
    expect(j.points.map(p => p.lat)).toEqual([46, 46.01, 46.02, 46.05]);
    expect(j.gapKm).toBeCloseTo(0.01 * KM_PER_DEG, 4);
  });

  it('quote mancanti: le ricava dal profilo ridotto', () => {
    const t = track([[46, 11], [46.01, 11], [46.02, 11]]);
    const d = 0.02 * KM_PER_DEG;
    t.points = [{ lat: 46, lng: 11, ele: 1000, dist: 0 }, { lat: 46.02, lng: 11, ele: 1200, dist: d }];
    expect(fullPoints(t).map(p => Math.round(p.ele))).toEqual([1000, 1100, 1200]);
  });

  it('diventare tappe: al massimo 12, estremi uguali, forma conservata', () => {
    const zig = Array.from({ length: 200 }, (_, i) => [46 + i * 0.001, 11 + (i % 2) * 0.002] as [number, number]);
    const w = trackToWaypoints(track(zig, zig.map(() => 0)));
    expect(w.length).toBeGreaterThanOrEqual(2);
    expect(w.length).toBeLessThanOrEqual(12);
    expect([w[0].lat, w[0].lng]).toEqual(zig[0]);
    expect([w.at(-1)!.lat, w.at(-1)!.lng]).toEqual(zig[199]);
    // ogni tratto parte dalla tappa prima e arriva a questa; insieme tengono tutti gli angoli
    w.slice(1).forEach((p, i) => { expect(p.via![0]).toEqual([w[i].lat, w[i].lng]); expect(p.via!.at(-1)).toEqual([p.lat, p.lng]); });
    expect(w.slice(1).reduce((n, p) => n + p.via!.length - 1, 1)).toBe(200);
  });

  it('traccia vuota o di un punto: nessuna tappa e nessun errore', () => {
    expect(trackToWaypoints(track([]))).toEqual([]);
    expect(trackToWaypoints(track([[46, 11]], [1]))).toEqual([]);
  });
});

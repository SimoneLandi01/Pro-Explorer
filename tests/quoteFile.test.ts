// File con le quote lisciate e cime troppo basse (difetti 141 e 142).
import { describe, expect, it } from 'vitest';
import { climbAlong, smoothAlong } from '../utils/climb.ts';
import { calmGround, correctedEles, summitsOnLine } from '../services/trackElevation.ts';
import { withEles, withSummits } from '../services/trackEdit.ts';
import type { LoadedTrack } from '../services/trackTypes.ts';

const KM = 1 / 111.195;
const speeds = { horizKmh: 4, ascentMh: 350 };
// 10 km: su di 500 m fino a metà e poi giù, con dossi di ±25 m ogni 600 m
const truthAt = (km: number) => 1500 + 100 * (5 - Math.abs(5 - km)) + 25 * Math.sin((2 * Math.PI * km) / 0.6);
const dists = Array.from({ length: 401 }, (_, i) => i * 0.025);
const truth = dists.map(truthAt);
const line = (eles: number[]) => dists.map((dist, i) => ({ lat: 46 + dist * KM, lng: 11.8, dist, ele: eles[i] }));
const ground = async (pts: { lat: number }[]) => pts.map(p => truthAt((p.lat - 46) / KM));
const real = climbAlong(truth, dists).up;
const top = { lat: 46 + 5 * KM, lng: 11.8, ele: 2050 };

describe('quote dei file', () => {
  it('a un file lisciato si rimette il dettaglio del terreno', async () => {
    const file = smoothAlong(truth, dists, 0.2);
    expect(climbAlong(file, dists).up / real).toBeLessThan(0.7); // quello che si vedeva prima
    const { eles, done } = await correctedEles(line(file), ground, []);
    expect(done).toBe(true);
    expect(Math.abs(climbAlong(eles, dists).up / real - 1)).toBeLessThan(0.1);
  });
  it('le quote misurate non cambiano, anche se il rilievo è rumoroso', async () => {
    const noisy = async (pts: { lat: number }[]) => (await ground(pts)).map((e, i) => e + (i % 2 ? 6 : -6));
    expect((await correctedEles(line(truth), noisy, [])).eles).toEqual(truth);
  });
  it('in piano un file liscio è giusto così', async () => {
    const flat = dists.map(() => 300);
    expect((await correctedEles(line(flat), async pts => pts.map((_, i) => 300 + (i % 2) * 0.8), [])).eles).toEqual(flat);
  });
  it('quote finte, lontane dal terreno, restano come sono', async () => {
    const ramp = dists.map(km => 2200 + 50 * km);
    expect((await correctedEles(line(ramp), ground, [])).eles).toEqual(ramp);
  });
  it('senza rilievo il file resta com\'è e si riprova', async () => {
    const file = smoothAlong(truth, dists, 0.2);
    expect(await correctedEles(line(file), async pts => pts.map(() => null), [])).toEqual({ eles: file, done: false });
    expect((await correctedEles(line(file), async () => { throw new Error('rete'); }, [])).done).toBe(false);
  });
  it('sulla cima vale la quota ufficiale, esatta, anche nella salita', async () => {
    const low = truth.map(e => Math.min(e, 1960)); // il file taglia la cima di circa 90 m
    const { eles } = await correctedEles(line(low), ground, [top]);
    expect(Math.max(...eles)).toBe(2050);
    expect(climbAlong(eles, dists).up).toBeGreaterThan(climbAlong(low, dists).up + 70);
  });
  it('una cima a 40 m di lato e molto più alta non alza la traccia', () => {
    expect(summitsOnLine(line(truth), [{ ...top, lng: 11.8 + (0.04 * KM) / Math.cos((46 * Math.PI) / 180), ele: 2600 }])).toEqual([]);
  });
  it('due cime vicine tengono ognuna la sua quota', async () => {
    const low = truth.map(e => Math.min(e, 1960));
    const near = { lat: 46 + 5.25 * KM, lng: 11.8, ele: 2020 };
    const { eles } = await correctedEles(line(low), ground, [top, near]);
    expect(eles).toContain(2050);
    expect(eles).toContain(2020);
  });
  it('i salti finti del rilievo sotto le pareti si limitano', () => {
    const wall = truth.map((e, i) => (i % 12 === 0 && i ? e - 90 : e));
    expect(climbAlong(calmGround(wall, dists), dists).up).toBeLessThan(climbAlong(wall, dists).up);
  });
  it('traccia corretta: quota massima, salita e punto più alto nel profilo', () => {
    const pts = line(truth), track = {
      id: 'a', name: 'a', color: '#fff', latlngs: pts.map(p => [p.lat, p.lng] as [number, number]), eles: truth,
      points: pts.filter((_, i) => i % 7 === 0 || i === 400),
      stats: { totalDistance: 10, elevationGain: 1, elevationLoss: 1, minElevation: 0, maxElevation: 0, isEstimatedTime: true, totalTimeSeconds: 1 },
    } as LoadedTrack;
    const eles = truth.map((e, i) => (i === 200 ? 2600 : e)), t = withEles(track, eles, speeds);
    expect(t.stats.maxElevation).toBe(2600);
    expect(t.points.some(p => p.ele === 2600)).toBe(true);
    expect(t.points.every((p, i) => !i || p.dist > t.points[i - 1].dist)).toBe(true);
    expect(t.stats.elevationGain).toBeCloseTo(climbAlong(eles, dists).up, 0);
    expect(t.stats.totalTimeSeconds).toBeGreaterThan(3600);
    // Cima trovata in rete: 30 m li sistema solo il profilo, 90 m anche la salita
    const i = track.points.findIndex(p => p.dist >= 5), at = track.points[i].ele;
    expect(withSummits(track, [{ index: i, newEle: at + 30 }], speeds)).toBeNull();
    const up = withSummits(track, [{ index: i, newEle: at + 90 }], speeds)!;
    expect(up.eles![200]).toBeGreaterThan(at + 60);
    expect(up.stats.maxElevation).toBe(Math.max(...up.eles!));
    expect(up.stats.elevationGain).toBeGreaterThan(climbAlong(truth, dists).up + 50);
  });
});

import { describe, expect, it } from 'vitest';
import { linesOf } from '../hooks/useRecorder.ts';
import { outingGpx, outingName, recorderOptions, routeToFollow, secondsLeft, trueAltitudes, type RecordedPoint } from '../services/recorder.ts';

// Richieste 17, 25 e 26: la parte Android ha le sue prove in android/app/src/test
const LAT = 46.4769, LNG = 11.7706, M = 1 / 111195;
const north = (n: number, step: number): [number, number][] => Array.from({ length: n }, (_, i) => [LAT + i * step * M, LNG]);
const T0 = Date.UTC(2026, 11, 30, 8, 15);
const pt = (i: number, alt: number | null, segment = 0): RecordedPoint => [T0 + i * 5000, LAT + i * 6 * M, LNG, alt, segment];

describe('percorso da seguire', () => {
  it('metri dalla partenza e salita che manca in ogni punto', () => {
    const n = 1001, eles = Array.from({ length: n }, (_, i) => (i <= 500 ? 1500 + i * 0.4 : 1700 - (i - 500) * 0.4));
    const r = routeToFollow({ id: 'a', name: 'Prova', latlngs: north(n, 10), eles });
    expect(r.m[n - 1]).toBeGreaterThan(9950); expect(r.m[n - 1]).toBeLessThan(10050);
    expect(r.upLeft[0]).toBeGreaterThan(190); expect(r.upLeft[0]).toBeLessThan(205);
    expect(r.upLeft[250]).toBeGreaterThan(90); expect(r.upLeft[250]).toBeLessThan(110);
    expect(r.upLeft[n - 1]).toBe(0);
    expect(r.upLeft.every(u => Number.isFinite(u) && u >= 0)).toBe(true);
  });
  it('senza quote la salita resta 0, non un numero inventato', () => {
    expect(new Set(routeToFollow({ id: 'a', name: 'x', latlngs: north(5, 10) }).upLeft)).toEqual(new Set([0]));
  });
  it('arrivo con il passo dell\'utente', () => {
    expect(secondsLeft(4000, 350, { horizKmh: 4, ascentMh: 350 })).toBe(7200);
  });
});

describe('quote dell\'uscita', () => {
  it('barometro spostato di 80 m: torna sul rilievo e tiene le sue differenze', () => {
    const points = Array.from({ length: 100 }, (_, i) => pt(i, 1000 + i));
    const out = trueAltitudes(points, points.map((_, i) => 1080 + i + (i % 2 ? 4 : -4)))!;
    expect(Math.abs(out[50] - 1130)).toBeLessThanOrEqual(4);
    expect(out[60] - out[59]).toBeCloseTo(1, 5);
  });
  it('pressione che cambia durante il giorno: la deriva si toglie', () => {
    const n = 400, points = Array.from({ length: n }, (_, i) => pt(i, 1500 + (20 * i) / (n - 1)));
    const out = trueAltitudes(points, points.map(() => 1500))!;
    expect(Math.max(...out.map(e => Math.abs(e - 1500)))).toBeLessThan(6);
  });
  it('senza barometro vale il rilievo; senza rilievo e senza rete niente quote', () => {
    const points = [pt(0, null), pt(1, null)];
    expect(trueAltitudes(points, [1500, 1503])).toEqual([1500, 1503]);
    expect(trueAltitudes(points, [1500, null])).toBeNull();
    expect(outingGpx('x', points, [null, null])).not.toContain('<ele>');
    expect(trueAltitudes([pt(0, 900), pt(1, 901)], [null, null])).toBeNull();
  });
});

it('il file GPX ha nome, posizione, quota e ora di ogni punto', () => {
  const gpx = outingGpx('Uscita', [pt(0, 900), pt(1, 901)], [1500, 1501]);
  expect(gpx.match(/<trkpt/g)).toHaveLength(2);
  expect(gpx).toContain('<ele>1500</ele><time>2026-12-30T08:15:00.000Z</time>');
});
it('nome leggibile e valido come file', () => {
  expect(outingName(new Date(2026, 11, 30, 9, 5).getTime())).toBe('Uscita 30-12-2026 09.05');
});
it('dopo una pausa la linea si interrompe', () => {
  expect(linesOf([pt(0, 1), pt(1, 1), pt(50, 1, 1), pt(51, 1, 1), pt(90, 1, 2)]).map(l => l.length)).toEqual([2, 2]);
});
it('avviso spento: una distanza che non si raggiunge', () => {
  expect(recorderOptions({ recordMode: 'precisa', recordLockScreen: false, offRouteMeters: 0, recordNetworkAlert: true })).toEqual({ mode: 'precisa', lockScreen: false, network: true, limit: 1e9 });
});

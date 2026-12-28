import { describe, expect, it } from 'vitest';
import { altitudeBands, arrivalAndSunset, longestClimb, longestGap, routeShape, signalAlong, signalStops, steepestStretch, type LinePoint } from '../services/trackFacts';
import { KM_PER_DEG } from './helpers';

/** Verso nord, un punto ogni 20 m, con la quota data per ogni km. */
const north = (km: number, ele: (d: number) => number): LinePoint[] =>
  Array.from({ length: Math.round(km * 50) + 1 }, (_, i) => ({ lat: 46 + (i * 0.02) / KM_PER_DEG, lng: 11, dist: i * 0.02, ele: ele(i * 0.02) }));
const ring = (n = 200, r = 0.01): LinePoint[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (i / n) * 2 * Math.PI;
  return { lat: 46 + r * Math.sin(a), lng: 11 + (r * Math.cos(a)) / Math.cos((46 * Math.PI) / 180), ele: 1000, dist: (i / n) * 2 * Math.PI * r * KM_PER_DEG };
});

describe('dati ricavati dalla traccia (richiesta 35)', () => {
  it('forma del percorso', () => {
    const out = north(4, () => 1000), back = [...out, ...[...out].reverse().slice(1).map((p, i) => ({ ...p, lng: 11.0001, dist: 4 + (i + 1) * 0.02 }))];
    expect(routeShape(out)).toBe('Da un punto a un altro');
    expect(routeShape(back)).toBe('Andata e ritorno');
    expect(routeShape(ring())).toBe('Anello');
    expect(routeShape(north(0.1, () => 1000))).toBeNull();
  });
  it('tratto più ripido: dove, quanto lungo, in salita o in discesa', () => {
    // piano, poi 30% tra il km 1 e il km 1,6, poi piano
    const s = steepestStretch(north(4, d => 1000 + Math.min(180, Math.max(0, (d - 1) * 300))))!;
    expect(s.grade).toBeGreaterThan(25); expect(s.grade).toBeLessThanOrEqual(30.01);
    expect(s.fromKm).toBeCloseTo(1, 0); expect(s.km).toBeGreaterThan(0.55); expect(s.km).toBeLessThan(0.8);
    expect(steepestStretch(north(4, d => 2000 - Math.min(180, Math.max(0, (d - 1) * 300))))!.grade).toBeLessThan(-25);
  });
  it('il rumore delle quote non inventa un tratto ripido', () => {
    const noisy = north(4, d => 1000 + 100 * d + (Math.round(d * 50) % 2 ? 3 : -3)); // 10% con ±3 m a punto
    expect(steepestStretch(noisy)!.grade).toBeLessThan(13);
    expect(steepestStretch(north(4, () => 1000))).toBeNull();
    expect(steepestStretch(north(4, () => NaN))).toBeNull();
  });
  it('salita più lunga: una piccola discesa non la spezza, una vera sì', () => {
    const up = (dip: number) => north(6, d => 1000 + (d < 2 ? d * 200 : d < 2.2 ? 400 - ((d - 2) / 0.2) * dip : 400 - dip + (d - 2.2) * 200));
    expect(longestClimb(up(20))!.gain).toBeCloseTo(1140, -1.5);
    const split = longestClimb(up(200))!;
    expect(split.fromKm).toBeCloseTo(2.2, 0); expect(split.gain).toBeCloseTo(760, -1.5);
    expect(longestClimb(north(3, d => 1000 + d * 10))).toBeNull();
  });
  it('la salita più lunga parte dove si comincia a salire, non nel piano prima', () => {
    const flat = longestClimb(north(9, d => 1000 + 2 * Math.sin(d * 9) + Math.min(800, Math.max(0, (d - 5) * 266))))!;
    expect(flat.fromKm).toBeGreaterThan(4.8); expect(flat.km).toBeLessThan(3.3); expect(flat.gain).toBeGreaterThan(780);
  });
  it('tratto ripido allungato: resta scritta anche la punta', () => {
    const s = steepestStretch(north(4, d => 1000 + (d < 1 ? 0 : d < 1.2 ? (d - 1) * 400 : d < 2 ? 80 + (d - 1.2) * 340 : 352)))!;
    expect(s.max).toBeGreaterThan(36); expect(s.grade).toBeLessThan(s.max);
  });
  it('km per fascia di quota: la somma è tutto il percorso', () => {
    const b = altitudeBands(north(4, d => 1250 + d * 125));
    expect(b.map(x => x.from)).toEqual([1000, 1500]);
    expect(b[0].km).toBeCloseTo(2, 1); expect(b[0].km + b[1].km).toBeCloseTo(4, 6);
    // due punti soli: il tratto si divide tra le fasce che attraversa
    expect(altitudeBands([{ lat: 46, lng: 11, dist: 0, ele: 1000 }, { lat: 46.1, lng: 11, dist: 10, ele: 2000 }]).map(x => Math.round(x.km))).toEqual([5, 5]);
    expect(altitudeBands(north(1, () => NaN))).toEqual([]);
  });
  it('tratto più lungo senza acqua, partenza e arrivo compresi', () => {
    expect(longestGap([3, 2], 10)).toEqual({ fromKm: 3, km: 7 });
    expect(longestGap([9], 10)).toEqual({ fromKm: 0, km: 9 });
    expect(longestGap([], 10)).toBeNull();
  });
  it('arrivo e tramonto', () => {
    const end = { lat: 46.5, lng: 11.8 }, noon = arrivalAndSunset(end, '2026-06-21', '08:00', 4 * 3600)!;
    expect(noon).toMatchObject({ arrival: '12:00', days: 0, beforeSunrise: false }); expect(noon.marginMin).toBeGreaterThan(400);
    expect(arrivalAndSunset(end, '2026-12-21', '15:00', 5 * 3600)!.marginMin).toBeLessThan(0);
    // dopo mezzanotte è notte, non «14 ore prima del tramonto»; idem partendo e arrivando prima dell'alba
    expect(arrivalAndSunset(end, '2026-12-21', '20:00', 6 * 3600)).toMatchObject({ arrival: '02:00', days: 1, beforeSunrise: true });
    expect(arrivalAndSunset(end, '2026-12-21', '02:25', 2 * 3600)).toMatchObject({ days: 0, beforeSunrise: true });
    expect(arrivalAndSunset(end, '2026-06-21', '08:00', 50 * 3600)!.days).toBe(2);
    expect(arrivalAndSunset(end, 'boh', '08:00', 3600)).toBeNull();
  });
  it('segnale lungo il percorso', () => {
    const stops = signalStops(north(10, () => 1000));
    expect(stops).toHaveLength(11);
    const s = signalAlong(stops, stops.map((_, i) => (i >= 4 && i <= 6 ? 'assente' : i === 9 ? 'assente' : 'debole')));
    expect(s.pct).toBe(64); expect(s.none!.fromKm).toBeCloseTo(3.5, 1); expect(s.none!.km).toBeCloseTo(3, 1);
    expect(signalAlong(stops, stops.map(() => 'buono'))).toEqual({ pct: 100, none: null });
    expect(signalStops(north(90, () => 1000))).toHaveLength(20);
    // due soli punti lontani: si misura lungo la linea, non dieci volte l'arrivo
    const far = signalStops([{ lat: 46, lng: 11, dist: 0, ele: 1000 }, { lat: 46.1, lng: 11, dist: 10, ele: 2000 }]);
    expect(far.map(p => p.dist)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect(far[5].lat).toBeCloseTo(46.05, 6);
  });
});

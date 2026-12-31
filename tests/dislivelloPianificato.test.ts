// Pianificatore: salita dalle quote lungo tutto il percorso, non dalla somma dei pezzetti della rete (difetto 140).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KM = 1 / 111.195; // gradi di latitudine per km
let demOk = true;
// 8 km: su di 400 m in 4 km e giù altrettanto, con una conca di 30 m a metà di un tratto dritto
const groundAt = (lat: number) => {
  const km = (lat - 46) / KM;
  const base = 1000 + 100 * (4 - Math.abs(4 - km));
  return Math.round(base - 60 * Math.max(0, 1 - Math.abs(km - 2) / 0.3));
};
vi.mock('../services/demSample', () => ({
  profileDemZoom: () => 12,
  elevationsFromDem: async (pts: { lat: number }[]) => pts.map(p => (demOk ? groundAt(p.lat) : null)),
}));
vi.mock('../services/trailRouting', () => ({
  routeOnTrailGraph: async (w: [number, number][]) => ({
    snapped: w,
    // Un sentiero dritto: due vertici soli per tappa, e una somma dei pezzetti gonfiata
    legs: w.slice(1).map((b, i) => ({ coords: [w[i], b], lengthM: 4000, upM: 700, downM: 650, seconds: 5400, parts: [] })),
  }),
}));
const { computeHikingTourRoute } = await import('../services/osmService');
const stop = (km: number) => ({ id: `t${km}`, name: `Tappa ${km}`, lat: 46 + km * KM, lng: 11, altitude: null });

describe('salita di un percorso disegnato', () => {
  beforeEach(() => { demOk = true; vi.stubGlobal('navigator', { onLine: false }); });
  it('viene dal terreno, tappa per tappa e in tutto', async () => {
    const r = (await computeHikingTourRoute([stop(0), stop(4), stop(8)]))!;
    expect(r.stats.vam).toBeUndefined(); // difetto 155: era sempre 400, il numero con cui si calcolava il tempo
    let real = 0; for (let m = 5; m <= 8000; m += 5) real += Math.max(0, groundAt(46 + (m / 1000) * KM) - groundAt(46 + ((m - 5) / 1000) * KM));
    expect(real).toBeGreaterThan(420);
    expect(Math.abs(r.stats.elevationGain / real - 1)).toBeLessThan(0.04);
    expect(Math.abs(r.legs[0].elevationGain + r.legs[1].elevationGain - r.stats.elevationGain)).toBeLessThanOrEqual(2);
    expect(r.legs[1].elevationGain).toBeLessThan(5);
    expect(r.legs[0].durationMinutes).toBe(90); // i tempi restano quelli dei tratti
    // Tra due vertici lontani le quote ci sono comunque, una ogni 25 m
    expect(Math.max(...r.points.slice(1).map((p, i) => p.dist - r.points[i].dist))).toBeLessThan(0.03);
  });
  it('senza rilievo restano i valori della rete dei sentieri', async () => {
    demOk = false;
    const r = (await computeHikingTourRoute([stop(0), stop(4), stop(8)]))!;
    expect(r.stats.elevationGain).toBe(1400);
    expect(r.legs[0].elevationGain).toBe(700);
  });
  it('un giro lungo tiene un punto ogni 40 m al massimo, come uno corto; oltre 8000 punti si ferma', async () => {
    const r = (await computeHikingTourRoute([stop(0), stop(60)]))!;
    expect(r.points.length).toBeGreaterThan(60000 / 40);
    expect(r.legBreaks).toEqual([0, r.points.length - 1]);
    expect((await computeHikingTourRoute([stop(0), stop(250)]))!.points.length).toBeLessThanOrEqual(8002);
  });
});

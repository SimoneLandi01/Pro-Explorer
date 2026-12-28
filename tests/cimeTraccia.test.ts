import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeGpxTrailAndPeaks } from '../services/osmService';
import { applySummits, summitReached } from '../services/summitCalibration';

// Traccia verso est, un punto ogni 10 m circa, che sale da 2000 a 2100 m e poi scende
const track = (top = 2100) => Array.from({ length: 401 }, (_, i) => ({
  lat: 46.5, lng: 11.8 + i * 0.00013, dist: i * 0.01, ele: top - Math.abs(i - 200) * 0.5,
}));
const steepest = (pts: { ele: number }[]) => Math.max(...pts.slice(1).map((p, i) => Math.abs(p.ele - pts[i].ele)));

/** Una cima di OpenStreetMap a nord del punto più alto, alla distanza data. */
const withPeak = (metersNorth: number, ele: number) => vi.stubGlobal('navigator', { onLine: true }).stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
  elements: [{ type: 'node', id: 7, lat: 46.5 + metersNorth / 111320, lon: 11.826, tags: { natural: 'peak', name: 'Cima Prova', ele: String(ele) } }],
}), { headers: { 'content-type': 'application/json' } })));

describe('quota delle cime sulla traccia (difetto 79)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('passare sotto una cima non cambia la traccia', async () => {
    for (const [far, ele] of [[200, 2130], [200, 2600], [20, 2300], [200, 2040]]) {
      withPeak(far, ele);
      const r = (await analyzeGpxTrailAndPeaks(`t${far}-${ele}`, track(), 2100))!;
      expect(r.detectedPeaks.map(p => p.name), 'la cima resta nell\'elenco di quelle vicine').toEqual(['Cima Prova']);
      expect(r.calibratedPointUpdates, `cima a ${far} m, ${ele} m`).toEqual([]);
      expect(r.calibratedMaxElevation).toBe(2100);
      expect(r.maxElevationSource).toBe('gpx_native');
    }
  });

  it('cima raggiunta: quota ufficiale, senza denti nel profilo', async () => {
    withPeak(10, 2125);
    const pts = track();
    const r = (await analyzeGpxTrailAndPeaks('raggiunta', pts, 2100))!;
    expect(r.calibratedMaxElevation).toBe(2125);
    expect(r.summitName).toBe('Cima Prova');
    const fixed = applySummits(pts, r.calibratedPointUpdates);
    expect(fixed.max).toBe(2125);
    expect(steepest(fixed.points) - steepest(pts), 'al massimo pochi decimetri in più ogni 10 m').toBeLessThan(1.7);
    expect(fixed.points[0]).toBe(pts[0]);
  });

  it('limiti di distanza e dislivello', () => {
    expect(summitReached(0.05, 2125, 2100)).toBe(true);
    expect(summitReached(0.07, 2101, 2100)).toBe(false);
    expect(summitReached(0.02, 2145, 2100)).toBe(false);
    // Difetto 142: la linea passa sopra la cima, ma il file la dà 89 m più bassa
    expect(summitReached(0.005, 3220, 3131)).toBe(true);
    expect(summitReached(0.005, 3220, 3090)).toBe(false);
  });
});

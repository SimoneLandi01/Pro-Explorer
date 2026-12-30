import type * as maplibregl from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { pointsAt } from '../services/mapInspect';
import { kmMarks, legsAround, lineKey, repeatedKm } from '../utils/routeMarks';

const line = (km: number) => Array.from({ length: Math.round(km * 10) + 1 }, (_, i) => ({ lat: 46 + i * 0.0009, lng: 11.8, dist: i / 10 }));

describe('segni sul percorso', () => {
  it('un chilometro alla volta, più radi sui percorsi lunghi, mai sull\'arrivo', () => {
    expect(kmMarks(line(4)).map(m => m.km)).toEqual([1, 2, 3]);
    expect(kmMarks(line(20)).map(m => m.km)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18]);
    expect(kmMarks(line(2.6))[0].lat).toBeCloseTo(46 + 10 * 0.0009, 6);
    expect(kmMarks([])).toEqual([]);
    // Tratto lungo con due soli punti (linea retta): tutti i segni, non uno
    expect(kmMarks([{ lat: 46, lng: 11.8, dist: 0 }, { lat: 46.04, lng: 11.8, dist: 4.4 }]).map(m => m.km)).toEqual([1, 2, 3, 4]);
  });
  it('conta la strada fatta due volte, in un verso e nell\'altro', () => {
    const go: [number, number][] = [[46, 11.8], [46.01, 11.8], [46.02, 11.8]];
    expect(repeatedKm(go)).toBe(0);
    expect(repeatedKm([...go, [46.01, 11.8], [46, 11.8]])).toBeCloseTo(2.22, 1);
    expect(repeatedKm([...go, [46.02, 11.82], [46, 11.8]])).toBe(0);
  });
  it('tratti che cambiano spostando una tappa', () => {
    const legs = (n: number, loop: boolean, i: number) => legsAround(n, loop, i).map(l => `${l.from}>${l.to}#${l.leg}`);
    expect(legs(4, false, 0)).toEqual(['0>1#0']);
    expect(legs(4, false, 2)).toEqual(['1>2#1', '2>3#2']);
    expect(legs(4, true, 0)).toEqual(['3>0#3', '0>1#0']);
    expect(legs(4, true, 3)).toEqual(['2>3#2', '3>0#3']);
    expect(legs(1, true, 0)).toEqual([]);
  });
  it('il piano salvato vale solo per la stessa linea', () => {
    const l: [number, number][] = [[46, 11.8], [46.01, 11.81], [46.02, 11.8], [46.01, 11.79], [46, 11.8]];
    expect(lineKey([...l])).toBe(lineKey(l));
    expect(lineKey([...l].reverse())).not.toBe(lineKey(l));
    expect(lineKey(l.slice(0, 4))).not.toBe(lineKey(l));
  });
});

describe('luogo sotto il dito (difetto 207)', () => {
  it('toccando la scritta di una cima lontana la tappa non salta sulla cima', () => {
    const f = (x: number, y: number) => ({ geometry: { type: 'Point', coordinates: [x, y] }, layer: { id: 'peak-dot' } });
    const map = { getLayer: () => ({}), getZoom: () => 15, project: ([x, y]: number[]) => ({ x, y }), queryRenderedFeatures: () => [f(100, 40), f(108, 100)] } as unknown as maplibregl.Map;
    const at = { x: 100, y: 100 } as maplibregl.Point;
    expect(pointsAt(map, at)).toHaveLength(2);
    expect(pointsAt(map, at, 18).map(x => (x.geometry as GeoJSON.Point).coordinates[0])).toEqual([108]);
  });
});

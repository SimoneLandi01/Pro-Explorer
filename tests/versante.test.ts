// Difetto 152: il filtro «Esposizione del versante» non aveva dati e nascondeva tutti i punti.
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { Exposure, POIType, type POI } from '../types';
import { matchesPoiFilter } from '../utils/poiFilter';

// Un pendio che scende verso nord, e a est di 12° un piano; oltre 13° il rilievo manca
let terrainReady = true;
vi.mock('../services/demSample', () => ({
  profileDemZoom: () => 12,
  elevationsFromDem: async (pts: { lat: number; lng: number }[]) => pts.map(p => (!terrainReady || p.lng > 13 ? null : p.lng > 12 ? 1000 : Math.round(2000 - (p.lat - 46) * 40000))),
}));
const { processOsmElements } = await import('../services/osmService');
const { aspectsFromDem, findAspects } = await import('../services/aspectService');
const { aspectOf } = await import('../utils/aspect');

const facing = (exposures: Exposure[]) => ({
  types: Object.values(POIType), minAltitude: 0, maxAltitude: 4810, exposures, water: null, drinkable: false, roof: false, minCapacity: 0, fireplace: false, fee: false, open: false,
});

it('con i punti veri della zona ogni versante ne trova, e i quattro insieme non trovano quelli in piano', () => {
  const pois = processOsmElements(JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')).elements, 'All');
  const count = (e: Exposure[]) => pois.filter(p => matchesPoiFilter(p, facing(e))).length;
  const sides = [Exposure.NORTH, Exposure.SOUTH, Exposure.EAST, Exposure.WEST], each = sides.map(e => count([e]));
  for (const n of each) expect(n).toBeGreaterThan(1000);
  expect(count(sides)).toBe(each.reduce((a, b) => a + b));
  expect(count(sides)).toBeLessThan(count([]));
});

it('il versante è il lato più basso; in piano nessuno', () => {
  expect(aspectOf([1000, 950, 1050, 1000, 1000]).code).toBe('N');
  expect(aspectOf([1000, 1050, 950, 1000, 1000]).code).toBe('S');
  expect(aspectOf([1000, 1000, 1000, 950, 1050]).code).toBe('E');
  expect(aspectOf([1000, 1000, 1000, 1050, 950]).code).toBe('O');
  expect(aspectOf([1000, 1001, 999, 1002, 998]).code).toBe('');
});

it('i punti salvati si calcolano dal rilievo; il vecchio «Sud» inventato non conta; senza rilievo restano senza', async () => {
  const saved = (id: string, lng: number) => ({ id, type: POIType.VIEWPOINT, altitude: 2000, coordinates: { lat: 46, lng }, exposure: 'Sud' }) as unknown as POI;
  const old = saved('custom-1', 11);
  expect(matchesPoiFilter(old, facing([Exposure.SOUTH]))).toBe(false);
  const found = await aspectsFromDem([old, saved('custom-2', 12.5), saved('custom-3', 14)]);
  expect([...found]).toEqual([['custom-1', Exposure.NORTH], ['custom-2', Exposure.VARIOUS]]);
  expect(matchesPoiFilter({ ...old, aspect: found.get('custom-1') }, facing([Exposure.NORTH]))).toBe(true);
});

it('se il rilievo non era pronto si riprova, e riscrivere il punto (nota, quota) non cancella il versante', async () => {
  const p = { id: 'custom-9', type: POIType.VIEWPOINT, altitude: 2000, coordinates: { lat: 46, lng: 11 } } as unknown as POI;
  terrainReady = false;
  expect(await findAspects([p])).toBeNull();
  terrainReady = true;
  const aspects = (await findAspects([p]))!;
  const rewritten = { ...p, userNote: 'nota' };
  expect(matchesPoiFilter(rewritten, { ...facing([Exposure.NORTH]), aspects })).toBe(true);
  expect(matchesPoiFilter(rewritten, { ...facing([Exposure.SOUTH]), aspects })).toBe(false);
  expect(await findAspects([rewritten])).toBeNull(); // già noto: nessun calcolo in più
});

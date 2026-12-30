import { describe, expect, it } from 'vitest';
import { matchesPoiFilter, type PoiFilter } from '../utils/poiFilter';
import { drinkableWaterNear } from '../utils/nearWater';
import { Exposure, POIType, type POI } from '../types';

const poi = (p: Partial<POI> = {}) => ({
  id: '1', name: 'Bivacco', type: POIType.BIVOUAC, altitude: 2500, aspect: Exposure.SOUTH,
  hasWater: false, hasRoof: true, hasFireplace: false, ...p,
}) as POI;
const all: PoiFilter = {
  types: [POIType.BIVOUAC], minAltitude: 0, maxAltitude: 5000, exposures: [], water: null, drinkable: false, roof: false,
  minCapacity: 0, fireplace: false, fee: false, open: false,
};
const ok = (p: Partial<POI>, f: Partial<PoiFilter>) => matchesPoiFilter(poi(p), { ...all, ...f });

describe('filtri dei punti', () => {
  it('nessun tipo scelto = nessun punto', () => {
    expect(ok({}, {})).toBe(true);
    expect(ok({}, { types: [] })).toBe(false);
    expect(ok({}, { types: [POIType.REFUGE] })).toBe(false);
  });
  it('un luogo cercato (cima, albergo) non è un punto panoramico; preferito o con una nota resta (difetto 112)', () => {
    const f = { ...all, types: [POIType.VIEWPOINT] }, hotel = poi({ id: 'nam-hotel-1', type: POIType.VIEWPOINT, categoryLabel: 'Albergo' });
    expect(matchesPoiFilter(hotel, f)).toBe(false);
    expect(matchesPoiFilter(hotel, f, true)).toBe(true);
    expect(matchesPoiFilter({ ...hotel, userNote: 'x' }, f)).toBe(true);
    expect(matchesPoiFilter(poi({ type: POIType.VIEWPOINT }), f)).toBe(true);
  });
  it('solo i miei preferiti: senza tipi scelti si vedono tutti, e una cima si vede sempre (difetto 217)', () => {
    const f = { ...all, types: [], onlyFavorites: true }, cima = poi({ id: 'nam-peak-1', type: POIType.VIEWPOINT, categoryLabel: 'Picco montuoso' });
    expect(matchesPoiFilter(poi(), f, true)).toBe(true);
    expect(matchesPoiFilter(poi(), f)).toBe(false);
    expect(matchesPoiFilter(cima, f, true)).toBe(true);
    expect(matchesPoiFilter(cima, { ...f, types: [POIType.REFUGE] }, true)).toBe(true);
    expect(matchesPoiFilter(poi(), { ...f, types: [POIType.REFUGE] }, true)).toBe(false);
  });
  it('quota: estremi compresi', () => {
    expect(ok({ altitude: 2500 }, { minAltitude: 2500, maxAltitude: 2500 })).toBe(true);
    expect(ok({ altitude: 2499 }, { minAltitude: 2500 })).toBe(false);
    expect(ok({ altitude: 2501 }, { maxAltitude: 2500 })).toBe(false);
  });
  it('esposizione: nessuna scelta = tutte', () => {
    expect(ok({}, { exposures: [Exposure.NORTH] })).toBe(false);
    expect(ok({}, { exposures: [Exposure.NORTH, Exposure.SOUTH] })).toBe(true);
  });
  it('dotazioni', () => {
    expect(ok({ hasRoof: false }, { roof: true })).toBe(false);
    expect(ok({}, { fireplace: true })).toBe(false);
  });
  it('acqua potabile: nel punto o entro 300 m, e una sorgente senza indicazione non basta (difetto 153)', () => {
    const at = (meters: number, p: Partial<POI>) => poi({ id: String(meters), coordinates: { lat: 46.5 + meters / 111195, lng: 11.77 }, ...p });
    const hut = at(0, {}), near = (...others: POI[]) => matchesPoiFilter(hut, { ...all, water: drinkableWaterNear([hut, ...others]) });
    expect(near()).toBe(false);
    expect(near(at(250, { drinkable: true }))).toBe(true);
    expect(near(at(-250, { drinkable: true }))).toBe(true);
    expect(near(at(350, { drinkable: true }))).toBe(false);
    expect(near(at(100, { type: POIType.FOUNTAIN, hasWater: true }))).toBe(false);
    expect(matchesPoiFilter(at(0, { drinkable: true }), { ...all, water: drinkableWaterNear([]) })).toBe(true);
  });
  it('posti letto: chi non li dichiara è escluso solo se il filtro è acceso', () => {
    expect(ok({}, { minCapacity: 0 })).toBe(true);
    expect(ok({}, { minCapacity: 4 })).toBe(false);
    expect(ok({ capacity: 4 }, { minCapacity: 4 })).toBe(true);
  });
  it('a pagamento e accesso privato si nascondono; senza dato restano (difetto 153)', () => {
    expect(ok({ fee: true }, { fee: true })).toBe(false);
    expect(ok({}, { fee: true })).toBe(true);
    expect(ok({ access: 'private' }, { open: true })).toBe(false);
    expect(ok({ access: 'yes' }, { open: true })).toBe(true);
    expect(ok({}, { open: true })).toBe(true);
    expect(ok({ access: 'unknown' }, { open: true })).toBe(true);
  });
});

// Difetto 153: le fontane fuori zona salvate prima della 1.9.21 non avevano il dato sull'acqua potabile, e scaricarle di nuovo non lo dava.
import { expect, it } from 'vitest';
import type { POI } from '../types';
import { drinkableWaterNear } from '../utils/nearWater';
import { mergeDownloaded } from '../utils/poiMerge';

const point = (id: string, more: Partial<POI> = {}) => ({ id, name: id, coordinates: { lat: 46, lng: 11 }, ...more }) as POI;

it('un punto vecchio riceve il dato sull\'acqua e tiene nota e quota; i nuovi si aggiungono', () => {
  const known = [point('a', { userNote: 'mia', altitude: 1500 }), point('b', { drinkable: false }), point('mio')];
  expect(drinkableWaterNear(known)(known[0])).toBe(false);
  const { all, changed } = mergeDownloaded(known, [point('a', { drinkable: true, altitude: 0 }), point('b', { drinkable: true }), point('c', { drinkable: false })]);
  expect(all.map(p => p.id)).toEqual(['a', 'b', 'mio', 'c']);
  expect(all[0]).toMatchObject({ userNote: 'mia', altitude: 1500, drinkable: true });
  expect(all[1].drinkable).toBe(false);
  expect(changed.map(p => p.id)).toEqual(['a', 'c']);
  expect(drinkableWaterNear(all)(all[0])).toBe(true);
});

it('se non cambia niente l\'elenco resta lo stesso oggetto: nessun ridisegno', () => {
  const known = [point('a', { drinkable: true })];
  expect(mergeDownloaded(known, [point('a', { drinkable: true })]).all).toBe(known);
});

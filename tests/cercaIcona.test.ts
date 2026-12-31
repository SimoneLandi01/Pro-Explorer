// Difetto 235: la mappa disegna 84.000 parcheggi, la ricerca conosceva solo i 2.600 con un nome e solo i più vicini a sé.
// Cercare una categoria è come cercare la sua icona, nella mappa che si vede (proprietario, 31/12/2026).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { inBox, kindInBox, screenAt, searchOrigin, spread, type Box } from '../services/kindPlaces';
import { MAP_POI_LABELS } from '../services/mapPoiLabels';
import { searchOsmPoisByName } from '../services/osmService';
import { parsePoiBundle } from '../services/poiBundle';
import { serviceOf, servicesNear } from '../services/publicServices';
import { searchKindOf } from '../services/searchKinds';
import type { POI } from '../types';
import { getDistance } from '../utils/geo';

const around = (lat: number, lng: number, km: number): Box => ({ south: lat - km / 111, north: lat + km / 111, west: lng - km / 77, east: lng + km / 77 });
const TOWN = around(46.4769, 11.7706, 1.5), PASS = around(46.4881, 11.8128, 1);
let pois: POI[];
beforeAll(() => {
  pois = parsePoiBundle(JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')))!.pois;
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${url}`, 'utf8')) }));
});

describe('una categoria nella mappa visibile', () => {
  it('i parcheggi senza nome si trovano: al Pordoi e a Canazei', async () => {
    for (const [box, least] of [[TOWN, 20], [PASS, 3]] as const) {
      const v = (await kindInBox('parcheggi', box, pois))!;
      expect(v.total).toBeGreaterThanOrEqual(least); expect(v.pois.every(p => inBox(box, p.coordinates) && p.mapKind === 'parking')).toBe(true);
      expect(v.pois.filter(p => p.name === 'Parcheggio').length).toBeGreaterThan(0);
    }
    const [first] = (await servicesNear('parking', { lat: 46.4881, lng: 11.8128 }, 1))!;
    expect(getDistance(46.4881, 11.8128, first.coordinates.lat, first.coordinates.lng)).toBeLessThan(0.3);
  });
  it('ogni icona della mappa ha la sua parola', () => {
    const words: Record<string, string> = { drinking: 'acqua', fountain: 'fontana', water: 'acqua', spring: 'sorgente', camp: 'campeggio', viewpoint: 'panorama', lift: 'funivia', cave: 'grotta', bus: 'fermata', picnic: 'picnic',
      guidepost: 'cartelli', climbing: 'falesia', takeoff: 'parapendio', parking: 'parcheggio', food: 'malga', shelter: 'ricovero', info: 'ufficio turistico', restaurant: 'ristorante', cafe: 'caffè', bar: 'bar', hotel: 'albergo',
      bench: 'panchina', toilets: 'bagno', church: 'chiesa', cross: 'croce', tower: 'antenna', sos: 'telefono sos', board: 'bacheca', lake: 'lago' };
    expect(Object.keys(words).sort()).toEqual(Object.keys(MAP_POI_LABELS).sort());
    for (const w of Object.values(words)) expect(serviceOf(w) ?? searchKindOf(w), w).toBeTruthy();
  });
  it('anche i tipi di sempre: con e senza nome, dentro il riquadro e senza doppioni', async () => {
    const wide = around(46.4769, 11.7706, 6);
    for (const [q, least] of [['rifugi', 8], ['fontane', 5], ['cime', 15], ['picnic', 5], ['chiese', 5], ['ristoranti', 15], ['ricoveri', 1]] as const) {
      const { total, pois: got } = (await kindInBox(q, wide, pois))!;
      expect(total, q).toBeGreaterThanOrEqual(least); expect(got.every(p => inBox(wide, p.coordinates)), q).toBe(true); expect(new Set(got.map(p => p.id)).size, q).toBe(got.length);
      const twice = got.filter((p, i) => got.some((o, j) => j < i && o.name === p.name && !p.id.startsWith('srv-') && o.id.slice(0, 3) !== p.id.slice(0, 3) && getDistance(o.coordinates.lat, o.coordinates.lng, p.coordinates.lat, p.coordinates.lng) < 0.1));
      expect(twice.map(p => p.name), q).toEqual([]);
    }
    expect(await kindInBox('Canazei', wide, pois)).toBeNull();
  });
  it('con la mappa larga ne mostra pochi e sparsi, e dice quanti sono; avvicinando ci sono tutti', async () => {
    const all = { south: 44.8, west: 10.3, north: 47.2, east: 13.2 }, t = performance.now(), v = (await kindInBox('parcheggi', all, pois))!;
    expect(v.total).toBeGreaterThan(50_000); expect(v.pois.length).toBeLessThanOrEqual(336); expect(v.pois.length).toBeGreaterThan(150); expect(performance.now() - t).toBeLessThan(1500);
    expect(spread([{ lat: 46, lng: 11 }], TOWN)).toHaveLength(1);
  });
  it('mappa inclinata o girata: conta quello che si vede, e in basso ci sono tutti', async () => {
    // Trento in 3D: prima ne disegnava 22 su 100 nella metà bassa, e contava anche quelli fuori dallo schermo
    const c = { lat: 46.07, lng: 11.12, zoom: 14, bearing: 30, pitch: 60, fov: 36.87, width: 360, height: 800 }, at = screenAt(c), box: Box = { ...around(46.07, 11.12, 12), at };
    const all = (await kindInBox('parcheggi', { ...around(46.07, 11.12, 12) }, pois))!, v = (await kindInBox('parcheggi', box, pois))!;
    expect(v.total).toBeGreaterThan(50); expect(v.total).toBeLessThan(all.total);
    expect(v.pois.every(p => at(p.coordinates))).toBe(true);
    const flat = around(46.07, 11.12, 12), low = (list: POI[]) => list.filter(p => (at(p.coordinates)?.[1] ?? 0) > 0.5).length, whole = (await servicesNear('parking', c, 5000))!;
    expect(low(v.pois)).toBeGreaterThan(low(whole) * 0.6); expect(inBox(flat, c)).toBe(true);
    // Il centro sta al centro; dietro la camera non si vede niente
    expect(at(c)!.map(x => +x.toFixed(3))).toEqual([0.5, 0.5]); expect(at({ lat: 45.9, lng: 11.0 })).toBeNull();
    const top = screenAt({ ...c, bearing: 0, pitch: 0 }), px = 360 / (512 * 2 ** 14); // 360 gradi di mondo in pixel
    expect(top({ lat: c.lat, lng: c.lng + 90 * px })![0]).toBeCloseTo(0.75, 3);
  });
  it('un tavolo senza nome già aperto non nasconde i vicini, e nella lista tiene le sue informazioni', async () => {
    const wide = around(46.4769, 11.7706, 6), before = (await kindInBox('picnic', wide, pois))!, table = before.pois.find(p => p.id.startsWith('srv-'))!;
    expect((await kindInBox('picnic', wide, [...pois, table]))!.total).toBe(before.total);
    const found = await searchOsmPoisByName('ricoveri', true, { lat: 46.4983, lng: 11.3548 }, undefined, true), near = (await servicesNear('shelter', { lat: 46.4983, lng: 11.3548 }, 30))!;
    const told = near.filter(p => p.description !== p.categoryLabel); expect(told.length).toBeGreaterThan(0);
    for (const p of told) expect(found.find(f => f.id === p.id)?.description, p.id).toBe(p.description);
  });
  it('le distanze partono da sé se si è nella mappa visibile, altrimenti dal suo centro', () => {
    const center = { lat: 46.4769, lng: 11.7706 }, me = { lat: 46.48, lng: 11.775 }, far = { lat: 45.4, lng: 11.9 };
    expect(searchOrigin(me, center, TOWN)).toEqual({ ...me, mine: true });
    expect(searchOrigin(far, center, TOWN)).toEqual({ ...center, mine: false });
    expect(searchOrigin(null, center, TOWN)).toEqual({ ...center, mine: false });
    expect(searchOrigin(far, center, null)).toEqual({ ...far, mine: true });
  });
});

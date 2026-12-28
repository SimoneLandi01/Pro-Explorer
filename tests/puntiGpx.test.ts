import { describe, expect, it } from 'vitest';
import { makeWaypoint } from '../services/gpxFile';
import { ownCandidate, placesAlong, thinOnMap, type ProfilePlace } from '../services/profilePlaces';
import { cardPointToPoi, cleanGpxExtras, findWaypoint, isNearTrack, mergeWaypoints, withAltitude, withKnownPois } from '../services/trackWaypoints';
import { buildTrack, cutPoints, reversedPoints } from '../services/trackEdit';
import { placeKind } from '../utils/placeKind';
import type { CardPoint } from '../utils/mapPoint';
import { track } from './helpers';

const speeds = { horizKmh: 4, ascentMh: 350 };
const wpt = (lat: number, name: string, lng = 11) => makeWaypoint({ lat, lng, name });
const base = () => track([[46, 11], [46.01, 11], [46.02, 11]], [1000, 1100, 1200]);

describe('punti dentro il GPX (richiesta 34)', () => {
  it('lo stesso posto si riconosce anche con un altro id', () => {
    const t = { ...base(), waypoints: [wpt(46.01, 'Rifugio Prova')] };
    const fromList = { ...wpt(46.0101, 'rifugio prova '), id: 'osm-1' };
    expect(findWaypoint(t, fromList)).toBe(t.waypoints[0]);
    expect(findWaypoint(t, { ...fromList, name: 'Fontana' })).toBeUndefined();
    expect(findWaypoint(t, { ...fromList, coordinates: { lat: 46.011, lng: 11 } })).toBeUndefined();
    expect(mergeWaypoints(t.waypoints, undefined, [fromList, wpt(46.02, 'Cima')]).map(w => w.name)).toEqual(['Rifugio Prova', 'Cima']);
  });
  it('un punto che l\'app conosce apre la sua scheda, gli altri restano quelli del file', () => {
    const mine = [wpt(46.01, 'Rifugio Prova'), wpt(46.02, 'Mio punto')], known = { ...wpt(46.01, 'Rifugio Prova'), id: 'osm-1', capacity: 20 };
    expect(withKnownPois(mine, [known])).toEqual([known, mine[1]]);
  });
  it('due panchine senza nome vicine sono due panchine', () => {
    const bench = (lat: number) => ({ ...wpt(lat, 'Panchina'), categoryLabel: 'Panchina' });
    const t = { ...base(), waypoints: [bench(46.01)] };
    expect(findWaypoint(t, bench(46.0102))).toBeUndefined();
    expect(findWaypoint(t, { ...bench(46.01001), id: 'altro' })).toBe(t.waypoints[0]);
    expect(mergeWaypoints([wpt(46.01, 'Punto del GPX'), wpt(46.0102, 'Punto del GPX')])).toHaveLength(2);
  });
  it('500 punti contro 30.000 dell\'app: risposta immediata', () => {
    const many = (n: number, k: string) => Array.from({ length: n }, (_, i) => ({ ...wpt(45.5 + (i % 1000) * 0.001, `${k} ${i}`, 10 + i / n), id: `${k}-${i}` }));
    const mine = many(500, 'a'), app = many(30000, 'b'), t0 = performance.now();
    expect(withKnownPois(mine, app)).toEqual(mine);
    expect(performance.now() - t0).toBeLessThan(150);
  });
  it('copia personale rovinata: si toglie solo il pezzo rotto', () => {
    const t = { ...base(), waypoints: [null, { id: 'x', name: 'senza posto' }, wpt(46.01, 'Buono')], info: { desc: 3, link: 'abc', type: 'hiking' } } as any;
    const c = cleanGpxExtras(t);
    expect(c.waypoints!.map(w => w.name)).toEqual(['Buono']);
    expect(c.info).toEqual({ desc: undefined, type: 'hiking', link: undefined });
    expect(cleanGpxExtras({ ...base(), waypoints: 'x' } as any).waypoints).toBeUndefined();
    const plain = base(); expect(cleanGpxExtras(plain)).toBe(plain);
  });
  it('quota arrivata dopo: completa il punto già aggiunto, non quelli con la loro quota', () => {
    const late = { ...wpt(46.01, 'Punto 2100 m'), altitude: 2100 };
    const t = { ...base(), waypoints: [wpt(46.01, 'Punto sulla mappa')] };
    expect(withAltitude(t, late).waypoints![0]).toMatchObject({ name: 'Punto 2100 m', altitude: 2100 });
    const own = { ...base(), waypoints: [{ ...wpt(46.01, 'Mio'), altitude: 2050 }] };
    expect(withAltitude(own, late)).toBe(own);
  });
  it('invertire o tagliare la linea non perde i punti', () => {
    const t = { ...base(), waypoints: [wpt(46.01, 'A')] };
    expect(buildTrack(t, reversedPoints(t), speeds).waypoints).toBe(t.waypoints);
    expect(buildTrack(t, cutPoints(t, 1, 'end')!, speeds).waypoints).toBe(t.waypoints);
  });
  it('punto toccato sulla mappa: nome, simbolo e id stabile mentre arriva la quota', () => {
    const p: CardPoint = { lat: 46.123456, lng: 11.5, altitude: null, isLoadingAltitude: true, weather: null, isLoadingWeather: false };
    expect(cardPointToPoi(p).name).toBe('Punto sulla mappa');
    expect(cardPointToPoi({ ...p, altitude: 2100 }).id).toBe(cardPointToPoi(p).id);
    expect(placeKind(cardPointToPoi({ ...p, title: 'Croce', pinKind: 'cross' }))).toBe('cross');
    expect(cardPointToPoi({ ...p, title: 'Sorgente', pinKind: 'spring' })).toMatchObject({ type: 'Fontana', categoryLabel: 'Sorgente' });
  });
  it('solo per punti nei dintorni della traccia', () => {
    expect(isNearTrack(base(), 46.05, 11)).toBe(true);
    expect(isNearTrack(base(), 46.2, 11)).toBe(false);
  });
  it('sul profilo solo quelli sul percorso; se si coprono vince il punto del GPX', () => {
    const line = base().points.map(p => ({ ...p }));
    const got = placesAlong(line, [ownCandidate(wpt(46.01, 'Sul percorso')), ownCandidate(wpt(46.01, 'Di lato', 11.01))]);
    expect(got.map(p => [p.name, p.own])).toEqual([['Sul percorso', true]]);
    const peak: ProfilePlace = { ...got[0], id: 'x', kind: 'peak', name: 'Cima', own: undefined };
    expect(thinOnMap([peak, got[0]], () => ({ x: 0, y: 0 }), 28).map(p => p.name)).toEqual(['Sul percorso']);
  });
});

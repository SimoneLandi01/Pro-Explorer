import { describe, expect, it } from 'vitest';
import { parseTrailGraph, routeStops } from '../services/trailGraph';
import { dropIndex, followTrails, MAX_STOPS, moveStop, nameStops, outAndBack, placeStop, removeStop, reverseStops, type Stop } from '../utils/tourStops';
import { graphFile } from './helpers';

const stop = (id: string, lat: number, extra: Partial<Stop> = {}): Stop => ({ id, name: 'Punto 9', lat, lng: 11.8, ...extra });
const names = (s: Stop[], loop = false) => nameStops(s, loop).map(x => x.name);
const ids = (s: Stop[]) => s.map(x => x.id).join('');
const abcd = () => [stop('a', 46.1), stop('b', 46.2), stop('c', 46.3, { name: 'Rifugio Boè' }), stop('d', 46.4)];

describe('tappa trascinata', () => {
  it('prende il nome della posizione, non quello del luogo da cui è stata tolta (difetto 209)', () => {
    const at = (s: Stop) => ({ ...s, altitude: 2871 as number | null }), stops = abcd().map(at);
    const moved = nameStops(placeStop(stops, 2, 46.35, 11.81, 'nuova'));
    expect(moved.map(s => s.name)).toEqual(['Partenza', 'Punto 2', 'Punto 3', 'Arrivo']);
    expect(moved[2]).toMatchObject({ id: 'nuova', lat: 46.35, lng: 11.81, altitude: null });
  });
});

describe('nomi e ordine delle tappe', () => {
  it('i nomi seguono la posizione, quelli dei luoghi restano', () => {
    expect(names(abcd())).toEqual(['Partenza', 'Punto 2', 'Rifugio Boè', 'Arrivo']);
    expect(names(reverseStops(nameStops(abcd())))).toEqual(['Partenza', 'Rifugio Boè', 'Punto 3', 'Arrivo']);
    expect(names(moveStop(nameStops(abcd()), 3, 0))).toEqual(['Partenza', 'Punto 2', 'Punto 3', 'Rifugio Boè']);
    expect(names(abcd(), true)[3]).toBe('Punto 4');
  });
  it('andata e ritorno: «(ritorno)» resta sul secondo passaggio anche invertendo', () => {
    const go = nameStops(outAndBack(abcd().slice(0, 3))!), want = ['Partenza', 'Punto 2', 'Rifugio Boè', 'Punto 2 (ritorno)', 'Partenza (ritorno)'];
    expect(go.map(x => x.name)).toEqual(want);
    expect(names(reverseStops(go))).toEqual(want);
    expect(new Set(go.map(x => x.id)).size).toBe(5);
  });
  it('troppe tappe: niente ritorno a metà', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => stop(String(i), 46 + i / 100));
    expect(outAndBack(many(15))).toHaveLength(29);
    expect(outAndBack(many(16))).toBeNull(); expect(MAX_STOPS).toBe(30);
  });
  it('un anello invertito parte dallo stesso posto e tiene il tipo di ogni tratto', () => {
    const s = abcd(); s[1].straight = true; // a→b
    const r = reverseStops(s, true);
    expect(ids(r)).toBe('adcb');
    expect(r.map(x => !!x.straight)).toEqual([true, false, false, false]); // ora b→a, il rientro
    expect(reverseStops(r, true).map(x => [x.id, !!x.straight])).toEqual(s.map(x => [x.id, !!x.straight]));
  });
  it('riga trascinata: finisce dove passa il suo centro', () => {
    const c = [20, 60, 120, 160];
    expect([dropIndex(c, 0, 20), dropIndex(c, 0, 61), dropIndex(c, 0, 500), dropIndex(c, 3, 59), dropIndex(c, 3, -5), dropIndex(c, 2, 100)]).toEqual([0, 1, 3, 1, 0, 2]);
  });
});

describe('niente linee dritte non chieste', () => {
  it('spostando una tappa in linea retta i tratti nuovi seguono i sentieri', () => {
    const s = abcd(); s[2].straight = true; // b→c scelto dritto
    expect(moveStop(s, 2, 0).some(x => x.straight)).toBe(false);
    expect(moveStop(s, 3, 0).map(x => [x.id, !!x.straight])).toEqual([['d', false], ['a', false], ['b', false], ['c', true]]); // b→c c'è ancora
  });
  it('tolta una tappa, resta dritto solo se lo erano tutti e due i tratti', () => {
    const s = abcd(); s[1].straight = true;
    expect(removeStop(s, 1).some(x => x.straight)).toBe(false);
    s[2].straight = true; expect(removeStop(s, 1)[1].straight).toBe(true);
  });
  it('tappe da un GPX: chi si sposta segue i sentieri, le altre la traccia', () => {
    const s = abcd().map((x, i, all) => (i ? { ...x, straight: true, via: [[all[i - 1].lat, 11.8], [x.lat - 0.05, 11.81], [x.lat, 11.8]] as [number, number][] } : x));
    expect(followTrails(s)).toBe(s);
    const moved = followTrails(s.map((x, i) => (i === 1 ? { ...x, lng: 11.85 } : x)));
    expect(moved.map(x => !!x.straight)).toEqual([false, false, false, true]);
  });
  it('mille modifiche a caso: mai un tratto dritto', () => {
    let seed = 5; const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    let s: Stop[] = abcd(), loop = false, k = 0;
    for (let i = 0; i < 1000; i++) {
      const at = rnd(s.length), op = rnd(6);
      if (op === 0) s = moveStop(s, at, rnd(s.length));
      else if (op === 1 && s.length > 2) s = removeStop(s, at);
      else if (op === 2 && s.length < 12) s = [...s.slice(0, at), stop(`n${k++}`, 46 + rnd(1000) / 1000, { straight: s[at].straight }), ...s.slice(at)];
      else if (op === 3) s = s.map((x, j) => (j === at ? { ...x, lat: 46 + rnd(1000) / 1000 } : x));
      else if (op === 4) s = reverseStops(s, loop);
      else loop = !loop;
      s = nameStops(followTrails(s), loop);
      expect(s.some(x => x.straight || x.via)).toBe(false);
      expect(s[0].name === 'Partenza' || s[0].name === 'Rifugio Boè').toBe(true);
    }
  });
});

describe('aggancio ai sentieri', () => {
  // 0–1–2 in fila; 3–4 pezzetto isolato 50 m a nord del vertice 1
  const g = parseTrailGraph(graphFile(
    [[46.40, 11.80], [46.40, 11.81], [46.40, 11.82], [46.4005, 11.8095], [46.4005, 11.8105]],
    [{ a: 0, b: 1, len: 767, up: 0, down: 0, attr: 0, ref: 0 }, { a: 1, b: 2, len: 767, up: 0, down: 0, attr: 0, ref: 0 }, { a: 3, b: 4, len: 77, up: 0, down: 0, attr: 0, ref: 0 }], ['']));
  it('un sentiero isolato vicino alla tappa non spezza il percorso', () => {
    const { legs, snaps } = routeStops(g, [[46.40, 11.80], [46.4006, 11.81], [46.40, 11.82]], 'hike');
    expect(legs.map(l => Math.round(l!.lengthM))).toEqual([767, 767]);
    expect(snaps[1]!.dist).toBeCloseTo(66.7, 0);
  });
  it('se tutte le tappe sono sul pezzetto isolato si usa quello', () =>
    expect(routeStops(g, [[46.4005, 11.8096], [46.4005, 11.8104]], 'hike').legs[0]!.lengthM).toBeCloseTo(61, -1));
  it('tappa a 900 m dai sentieri: percorso fino al punto più vicino, non una linea dritta intera; oltre 1,5 km niente', () => {
    expect(routeStops(g, [[46.40, 11.80], [46.3919, 11.81]], 'hike').legs[0]!.lengthM).toBeCloseTo(767, -1);
    expect(routeStops(g, [[46.40, 11.80], [46.38, 11.81]], 'hike').legs[0]).toBeNull();
  });
});

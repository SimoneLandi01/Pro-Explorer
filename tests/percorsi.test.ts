import { describe, expect, it } from 'vitest';
import { attrKind, attrSac, attrSurface, findRoute, parseTrailGraph, snapToTrail, walkSeconds } from '../services/trailGraph';
import { reverseWaypointLegs } from '../services/osmService';
import { climbWithThreshold } from '../utils/climb';

type Edge = { a: number; b: number; len: number; up: number; down: number; attr: number; ref: number };
/** Scrive un file della rete come descritto in maps-build/build-trails.mjs (senza punti intermedi). */
const graphFile = (v: [number, number][], edges: Edge[], refs: string[]) => {
  const r = new TextEncoder().encode(JSON.stringify(refs));
  const e = edges.length, n = v.length;
  const buf = new ArrayBuffer(24 + n * 8 + e * 8 + (e + 1) * 4 + e * 8 + e + r.length);
  const dv = new DataView(buf);
  [...'PXRN'].forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
  [1, n, e, 0, r.length].forEach((x, i) => dv.setUint32(4 + i * 4, x, true));
  let o = 24;
  const w32 = (x: number) => { dv.setInt32(o, x, true); o += 4; };
  const w16 = (x: number) => { dv.setUint16(o, x, true); o += 2; };
  v.forEach(p => w32(Math.round(p[0] * 1e6))); v.forEach(p => w32(Math.round(p[1] * 1e6)));
  edges.forEach(x => w32(x.a)); edges.forEach(x => w32(x.b)); for (let i = 0; i <= e; i++) w32(0);
  edges.forEach(x => w16(x.len)); edges.forEach(x => w16(x.up)); edges.forEach(x => w16(x.down)); edges.forEach(x => w16(x.ref));
  edges.forEach(x => dv.setUint8(o++, x.attr)); new Uint8Array(buf, o).set(r);
  return buf;
};

// 0 --(ferrata diretta)-- 1, oppure 0 -- 2 -- 1 sul sentiero, poco più lungo
const FERRATA = 4, SENTIERO = 0;
const g = parseTrailGraph(graphFile(
  [[46.40, 11.80], [46.40, 11.82], [46.405, 11.81]],
  [
    { a: 0, b: 1, len: 1534, up: 100, down: 0, attr: FERRATA, ref: 0 },
    { a: 0, b: 2, len: 950, up: 200, down: 0, attr: SENTIERO, ref: 1 },
    { a: 2, b: 1, len: 950, up: 0, down: 100, attr: SENTIERO, ref: 1 },
  ], ['', '601']));
const start = snapToTrail(g, 46.40, 11.80)!, end = snapToTrail(g, 46.40, 11.82)!;

describe('tempi di cammino (DIN 33466: 4 km/h, 300 m/h su, 500 m/h giù, maggiore + metà del minore)', () => {
  it.each([
    ['4 km in piano', 4000, 0, 0, 1],
    ['300 m di salita', 0, 300, 0, 1],
    ['500 m di discesa', 0, 0, 500, 1],
    ['8 km con 600 m di salita', 8000, 600, 0, 3],
    ['4 km, 600 su e 500 giù', 4000, 600, 500, 3.5],
  ])('%s', (_n, len, up, down, hours) => expect(walkSeconds(len, up, down) / 3600).toBeCloseTo(hours, 6));
});

describe('rete dei sentieri', () => {
  it('legge tipo, grado SAC e fondo dai bit', () => {
    const a = 1 | (5 << 3) | (2 << 6);
    expect([attrKind(a), attrSac(a), attrSurface(a)]).toEqual([1, 5, 2]);
  });
  it('rifiuta un file che non è una rete di sentieri', () => {
    expect(() => parseTrailGraph(new ArrayBuffer(64))).toThrow(/non valido/);
  });
  it('un escursionista evita la ferrata, un alpinista no', () => {
    const hike = findRoute(g, start, end, 'hike')!;
    expect(hike.lengthM).toBeCloseTo(1900, 0);
    expect([hike.upM, hike.downM]).toEqual([200, 100]);
    expect(hike.parts).toEqual([{ attr: SENTIERO, ref: '601', lengthM: 1900 }]);
    expect(findRoute(g, start, end, 'alpine')!.lengthM).toBeCloseTo(1534, 0);
  });
  it('al ritorno salita e discesa si scambiano', () => {
    const back = findRoute(g, end, start, 'hike')!;
    expect([back.upM, back.downM]).toEqual([100, 200]);
    expect(back.coords[0]).toEqual([46.40, 11.82]);
  });
  it('non aggancia un punto lontano dai sentieri', () => {
    expect(snapToTrail(g, 46.45, 11.80)).toBeNull();
    // 0,001° di latitudine = 111 m a sud della ferrata
    expect(snapToTrail(g, 46.399, 11.81)!.dist).toBeCloseTo(111.2, 0);
  });
});

describe('dislivello e tappe', () => {
  it('il rumore sotto 5 m non si somma', () => {
    expect(climbWithThreshold([1000, 1003, 1000, 1003, 1000])).toEqual({ up: 0, down: 0 });
  });
  it('salita meno discesa = arrivo meno partenza; nei due versi cambia meno della soglia (5 m)', () => {
    const e = [1000, 1004, 1050, 1047, 1100, 1020, 1022];
    const go = climbWithThreshold(e), back = climbWithThreshold([...e].reverse());
    expect(go.up - go.down).toBe(22);
    expect(back.up - back.down).toBe(-22);
    expect(Math.abs(back.up - go.down)).toBeLessThan(5);
  });
  it('invertire le tappe tiene linea retta e forma sul tratto giusto', () => {
    const wp = (id: string, extra = {}) => ({ id, name: id, lat: 0, lng: 0, altitude: null, ...extra });
    const r = reverseWaypointLegs([wp('a'), wp('b', { straight: true, via: [[1, 1], [2, 2]] }), wp('c')] as any);
    expect(r.map((w: any) => w.id)).toEqual(['c', 'b', 'a']);
    expect(r.map((w: any) => !!w.straight)).toEqual([false, false, true]); // b→a era a→b
    expect(r[2].via).toEqual([[2, 2], [1, 1]]);
  });
});

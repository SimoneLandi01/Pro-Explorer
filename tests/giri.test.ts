import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { attrKind, attrSac, findRoute, parseTrailGraph, routeStops, snapToTrail, walkSeconds } from '../services/trailGraph';
import { generateLoops, LOOP_MAX_STOPS, tidy, type LoopProposal, type LoopRequest } from '../services/loopGenerator';
import { graphFile } from './helpers';

const LAT = 46.4, LON = 11.8, M = 1 / 111195, ML = M / Math.cos((LAT * Math.PI) / 180);
/** Punto a metri est (x) e nord (y) dalla partenza */
const at = (x: number, y: number): [number, number] => [LAT + y * M, LON + x * ML];
type E = { a: number; b: number; attr?: number; up?: number; down?: number; len?: number; mid?: [number, number][] };
const net = (v: [number, number][], edges: E[]) => parseTrailGraph(graphFile(v.map(p => at(...p)),
  edges.map(e => ({ len: Math.round(Math.hypot(v[e.a][0] - v[e.b][0], v[e.a][1] - v[e.b][1])), up: 0, down: 0, attr: 0, ref: 0, ...e })), ['']));
const sac = (n: number) => n << 3, FERRATA = 4, ROAD = 3, ASPHALT = 1 << 6;

/** Griglia di sentieri 9 x 9, un incrocio ogni 500 m, partenza al centro (vertice 40). attr: per cambiare qualche tratto */
const SIDE = 9, id = (c: number, r: number) => r * SIDE + c;
function gridNet(attr: (c: number, r: number, right: boolean) => number = () => 0, climb = 0) {
  const v: [number, number][] = [], e: E[] = [];
  for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) v.push([(c - 4) * 500, (r - 4) * 500]);
  for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) {
    if (c < SIDE - 1) e.push({ a: id(c, r), b: id(c + 1, r), attr: attr(c, r, true), up: climb });
    if (r < SIDE - 1) e.push({ a: id(c, r), b: id(c, r + 1), attr: attr(c, r, false) });
  }
  return net(v, e);
}
const ask = (r: Partial<LoopRequest> = {}): LoopRequest => ({ start: at(0, 0), maxSac: 3, ferrata: false, via: [], roads: 'some', ...r });
/** Distanza in metri di un punto dalla linea */
const toLine = (p: [number, number], co: [number, number][]) => Math.min(...co.slice(1).map((b, i) => {
  const a = co[i], ax = (a[1] - p[1]) / ML, ay = (a[0] - p[0]) / M, dx = (b[1] - a[1]) / ML, dy = (b[0] - a[0]) / M, l2 = dx * dx + dy * dy;
  const f = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + dx * f, ay + dy * f);
}));
/** Punti ogni 50 m circa lungo un giro, e quanta parte di un giro passa entro `m` metri da un altro */
const dots = (p: LoopProposal) => p.coords.slice(1).flatMap((b, i) => {
  const a = p.coords[i], n = Math.ceil(Math.hypot((b[0] - a[0]) / M, (b[1] - a[1]) / ML) / 50);
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n] as [number, number]);
});
const inside = (p: LoopProposal, q: LoopProposal, m = 5) => { const d = dots(p); return d.filter(x => toLine(x, q.coords) < m).length / d.length; };
/** Quello che vale per ogni giro, qualunque sia la richiesta */
function check(g: ReturnType<typeof net>, p: LoopProposal, r: LoopRequest) {
  const first = p.coords[0], last = p.coords[p.coords.length - 1];
  expect(toLine(first, [last, last])).toBeLessThan(0.5);
  expect(p.stops.length).toBeGreaterThan(1); expect(p.stops.length).toBeLessThanOrEqual(LOOP_MAX_STOPS);
  // il pianificatore, con queste tappe, rifà la stessa linea con gli stessi numeri
  const legs = routeStops(g, [...p.stops, p.stops[0]].map(s => [s.lat, s.lng]), p.profile).legs.map(l => l!);
  expect(legs.reduce((s, l) => s + l.lengthM, 0)).toBeCloseTo(p.lengthM, 3);
  expect(legs.reduce((s, l) => s + l.seconds, 0) * (r.pace ?? 1)).toBeCloseTo(p.seconds, 3);
  for (const c of legs.flatMap(l => l.coords)) expect(toLine(c, p.coords)).toBeLessThan(0.5);
  for (const x of p.parts) { expect(attrSac(x.attr)).toBeLessThanOrEqual(r.maxSac); if (!r.ferrata) expect(attrKind(x.attr)).not.toBe(4); }
}

describe('giri ad anello', () => {
  const g = gridNet();

  it('tre giri di 6 km, chiusi, senza code e diversi tra loro', () => {
    const r = ask({ km: 6 }), { loops } = generateLoops(g, r);
    expect(loops).toHaveLength(3);
    for (const p of loops) { check(g, p, r); expect(p.good).toBe(true); expect(Math.abs(p.off.km!)).toBeLessThanOrEqual(0.15); expect(p.repeatedM).toBe(0); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) expect(inside(loops[i], loops[j])).toBeLessThan(0.65);
  });
  it('stessa richiesta, stessa risposta', () => {
    const keys = () => generateLoops(g, ask({ km: 6, budgetMs: 20_000 })).loops.map(p => p.key);
    expect(keys()).toEqual(keys());
  });
  it('ore, con il passo personale: lo stesso tempo a passo lento è un giro più corto', () => {
    const fast = ask({ hours: 2 }), slow = ask({ hours: 2, pace: 1.5 }), a = generateLoops(g, fast).loops[0], b = generateLoops(g, slow).loops[0];
    check(g, a, fast); check(g, b, slow);
    expect(Math.abs(a.off.hours!)).toBeLessThan(0.15); expect(Math.abs(b.off.hours!)).toBeLessThan(0.15);
    expect(b.lengthM).toBeLessThan(a.lengthM * 0.8);
    expect(b.seconds).toBeCloseTo(walkSeconds(b.lengthM, 0, 0) * 1.5, 3);
  });
  it('distanza e salita insieme', () => {
    const hilly = gridNet(undefined, 40), r = ask({ km: 8, up: 240 }), p = generateLoops(hilly, r).loops[0];
    check(hilly, p, r); expect(p.good).toBe(true); expect(Math.abs(p.off.up!)).toBeLessThanOrEqual(0.15);
  });

  it('il grado massimo non si supera mai, nemmeno se accorcia: tutto il lato est è T4', () => {
    const hard = gridNet(c => (c >= 4 ? sac(4) : sac(2)));
    const r = ask({ km: 6, maxSac: 3 }), { loops } = generateLoops(hard, r);
    expect(loops.length).toBeGreaterThan(0);
    for (const p of loops) { check(hard, p, r); expect(p.maxSac).toBe(2); expect(p.unknownSacM).toBe(0); }
  });
  it('grado sconosciuto: permesso, ma detto', () => expect(generateLoops(g, ask({ km: 6, maxSac: 1 })).loops[0]).toMatchObject({ maxSac: 0, unknownSacM: 6000 }));
  it('ferrate escluse, o ammesse se richieste', () => {
    // anello di 4 km con un lato ferrata: senza ferrata non c'è nessun giro
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], ring = (attr: number) => net(v, [{ a: 0, b: 1 }, { a: 1, b: 2, attr }, { a: 2, b: 3 }, { a: 3, b: 0 }]);
    expect(generateLoops(ring(FERRATA), ask({ km: 4 }))).toMatchObject({ loops: [], why: 'isolated' });
    const r = ask({ km: 4, ferrata: true }), p = generateLoops(ring(FERRATA), r).loops[0];
    check(ring(FERRATA), p, r); expect(p).toMatchObject({ ferrata: true, good: true }); expect(p.lengthM).toBeCloseTo(4000, 0);
  });
  it('partenza accanto a un tratto vietato: si parte dal sentiero permesso più vicino', () => {
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [-600, -100], [600, -100]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 4, b: 5, attr: sac(6) }, { a: 5, b: 1, attr: sac(6) }]);
    const r = ask({ km: 4, start: at(300, -90) }), p = generateLoops(n, r).loops[0];
    check(n, p, r); expect(toLine([p.stops[0].lat, p.stops[0].lng], [at(300, 0), at(300, 0)])).toBeLessThan(1);
  });

  it('i posti obbligati si toccano sempre, anche a metà di un tratto, e tengono il nome', () => {
    const via = [at(1250, 500), at(-700, 1000), at(0, -1250)], r = ask({ km: 12, via, prefer: [{ lat: via[0][0], lon: via[0][1], name: 'Rifugio', kind: 'hut' }] });
    const { loops } = generateLoops(g, r); expect(loops.length).toBeGreaterThan(0);
    for (const p of loops) { check(g, p, r); via.forEach(x => expect(toLine(x, p.coords)).toBeLessThan(1)); expect(p.stops.filter(s => s.name === 'Rifugio')).toHaveLength(1); }
    expect(Math.abs(loops[0].off.km!)).toBeLessThan(0.15);
  });
  it('posto obbligato in fondo a una coda: si va e si torna, il resto è un anello', () => {
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [1800, 1000]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 2, b: 4 }]);
    const free = generateLoops(n, ask({ km: 5 })).loops[0]; expect(free.lengthM).toBeCloseTo(4000, 0); expect(free.repeatedM).toBe(0); // senza chiederlo, niente coda
    const r = ask({ km: 5, via: [at(1800, 1000)] }), p = generateLoops(n, r).loops[0];
    check(n, p, r); expect(p.lengthM).toBeCloseTo(5600, 0); expect(p.repeatedM).toBeCloseTo(1600, 0);
  });
  it('posti obbligati oltre la richiesta: il giro più corto e quanto serve almeno', () => {
    const r = ask({ km: 3, via: [at(1500, 1500)] }), a = generateLoops(g, r);
    expect(a.minimum!.km).toBeCloseTo(6, 1); expect(a.loops[0].off.km).toBeCloseTo(1, 1); expect(a.loops[0].good).toBe(false); check(g, a.loops[0], r);
  });
  it('posto obbligato senza sentieri vicini', () => expect(generateLoops(g, ask({ km: 6, via: [at(500, 0), at(9000, 0)] }))).toMatchObject({ loops: [], why: 'via-too-far', unreachableVia: [1] }));

  it('richiesta impossibile: il giro più vicino con il suo scarto, non un rifiuto', () => {
    const ring = net([[0, 0], [1000, 0], [1000, 1000], [0, 1000]], [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }]);
    const p = generateLoops(ring, ask({ km: 10, up: 500 })).loops[0];
    expect(p.good).toBe(false); expect(p.off.km).toBeCloseTo(-0.6, 2); expect(p.off.up).toBe(-1);
    expect(generateLoops(ring, ask({ km: 1 })).loops[0].off.km).toBeCloseTo(3, 2);
  });
  it('partenza isolata, senza anelli o senza sentieri', () => {
    const v: [number, number][] = [[0, 0], [300, 0], [5000, 0], [6000, 0], [6000, 1000]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 2, b: 3 }, { a: 3, b: 4 }, { a: 4, b: 2 }]);
    expect(generateLoops(n, ask({ km: 5 }))).toMatchObject({ loops: [], why: 'isolated' });
    expect(generateLoops(net(v.slice(0, 2), [{ a: 0, b: 1 }]), ask({ km: 5 }))).toMatchObject({ loops: [], why: 'isolated' });
    expect(generateLoops(n, ask({ km: 5, start: at(0, 20_000) }))).toMatchObject({ loops: [], why: 'no-trail' });
  });
  it('partenza a metà di un tratto lungo che chiude un anello da solo', () => {
    const n = net([[0, 0], [1000, 0]], [{ a: 0, b: 1 }, { a: 0, b: 1, len: 3000, mid: [at(0, 1000), at(1000, 1000)] }]);
    const r = ask({ km: 4, start: at(400, 0) }), p = generateLoops(n, r).loops[0];
    check(n, p, r); expect(p.lengthM).toBeCloseTo(4000, -1); expect(p.repeatedM).toBe(0);
  });

  it('direzione e cime preferite spostano la scelta', () => {
    const middle = (p: LoopProposal) => p.coords.reduce((s, c) => s + (c[1] - LON) / ML, 0) / p.coords.length;
    expect(middle(generateLoops(g, ask({ km: 6, direction: 90 })).loops[0])).toBeGreaterThan(200);
    expect(middle(generateLoops(g, ask({ km: 6, direction: 270 })).loops[0])).toBeLessThan(-200);
    const [la, lo] = at(1000, 1000), r = ask({ km: 6, prefer: [{ lat: la, lon: lo, name: 'Cima', kind: 'peak' }] }), p = generateLoops(g, r).loops[0];
    check(g, p, r); expect(p.goals).toEqual(['Cima']); expect(p.stops.some(s => s.name === 'Cima')).toBe(true);
  });
  it('meno strade: si sceglie il lato con i sentieri', () => {
    const half = gridNet(c => (c >= 4 ? 3 : 0)), p = generateLoops(half, ask({ km: 6, roads: 'few' })).loops[0];
    expect(p.roadM).toBeLessThan(p.lengthM * 0.2);
  });
  it('altre proposte: mai un giro già mostrato, né un suo pezzo', () => {
    const old: LoopProposal[] = [];
    for (let i = 0; i < 5; i++) {
      const { loops } = generateLoops(g, ask({ km: 6, skip: old.map(p => p.key) }));
      if (i === 1) expect(loops.length).toBeGreaterThan(0);
      for (const p of loops) for (const q of old) { expect(inside(p, q)).toBeLessThan(0.65); expect(inside(q, p)).toBeLessThan(0.65); }
      old.push(...loops);
    }
    // due anelli di 4 km con un lato in comune: fatto il giro di 6 km che li contiene, uno solo ne sarebbe un pezzo
    const n = net([[0, 0], [1000, 0], [2000, 0], [2000, 1000], [1000, 1000], [0, 1000]], [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 4 }, { a: 4, b: 5 }, { a: 5, b: 0 }, { a: 1, b: 4 }]);
    const big = generateLoops(n, ask({ km: 6 })).loops[0]; expect(big.lengthM).toBeCloseTo(6000, 0);
    expect(generateLoops(n, ask({ km: 5, skip: [big.key] })).loops).toEqual([]);
  });
  it('altre proposte: finiti i giri come quello chiesto lo si dice, senza mostrare avanzi', () => {
    // un anello di 4 km e, dall'altra parte, uno di 1,2 km che con la richiesta non c'entra
    const n = net([[0, 0], [1000, 0], [1000, 1000], [0, 1000], [-300, 0], [-300, -300], [0, -300]],
      [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 0, b: 4 }, { a: 4, b: 5 }, { a: 5, b: 6 }, { a: 6, b: 0 }]);
    const first = generateLoops(n, ask({ km: 4 })).loops[0]; expect(first.lengthM).toBeCloseTo(4000, 0);
    expect(generateLoops(n, ask({ km: 4, skip: [first.key] }))).toMatchObject({ loops: [], why: 'nothing' });
  });
  it('posto obbligato su un tratto vietato: detto, non spostato sul sentiero accanto', () => {
    // il tratto T5 passa 200 m a sud dell'anello permesso
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [200, -200], [800, -200]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 0, b: 4, attr: sac(5) }, { a: 4, b: 5, attr: sac(5) }, { a: 5, b: 1, attr: sac(5) }]);
    const via = [at(500, -200)];
    expect(generateLoops(n, ask({ km: 4, start: at(0, 500), via }))).toMatchObject({ loops: [], why: 'via-too-far', unreachableVia: [0] });
    const r = ask({ km: 4, start: at(0, 500), via, maxSac: 5 }), p = generateLoops(n, r).loops[0];
    check(n, p, r); expect(toLine(via[0], p.coords)).toBeLessThan(1);
  });
  it('posto obbligato a cui si arriva solo per una ferrata: si dice quale', () => {
    // un sentierino in mezzo all'anello, attaccato con una ferrata a ogni capo
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [300, 500], [700, 500]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 0, b: 4, attr: FERRATA }, { a: 4, b: 5 }, { a: 5, b: 2, attr: FERRATA }]);
    expect(generateLoops(n, ask({ km: 4, via: [at(1000, 500), at(500, 500)] }))).toMatchObject({ loops: [], why: 'via-too-far', unreachableVia: [1] });
  });
  it('minimo con i posti obbligati: nessuna proposta è più corta', () => {
    // al posto si va per la via corta e ripida (1 km) o per due in piano, più lunghe ma più veloci
    const n = net([[0, 0], [0, 1000]], [{ a: 0, b: 1, up: 500 }, { a: 0, b: 1, len: 1800, mid: [at(700, 500)] }, { a: 0, b: 1, len: 1900, mid: [at(-750, 500)] }]);
    const a = generateLoops(n, ask({ km: 1, via: [at(0, 1000)] }));
    expect(a.loops.length).toBeGreaterThan(0);
    for (const p of a.loops) expect(p.lengthM / 1000).toBeGreaterThanOrEqual(a.minimum!.km - 0.001);
  });
  it('richiesta più corta del primo anello che c\'è: quello, non un rifiuto', () => {
    const v: [number, number][] = [[0, 0], [800, 0], [1600, 0], [2400, 0], [3400, 0], [3400, 1000], [2400, 1000]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 4 }, { a: 4, b: 5 }, { a: 5, b: 6 }, { a: 6, b: 3 }]);
    const r = ask({ km: 0.5 }), p = generateLoops(n, r).loops[0];
    check(n, p, r); expect(p.lengthM).toBeCloseTo(8800, 0); expect(p.good).toBe(false);
  });

  it('tre giri diversi anche a vista: due sentieri a 30 metri l\'uno dall\'altro sono la stessa escursione', () => {
    // dalla partenza due stradine; ogni anello grande ha il suo, 30 m più in fuori
    const n = net([[0, 0], [1000, 0], [1000, 1000], [0, 1000], [30, -30], [1030, -30], [1030, 1030], [-30, 1030], [-30, 0]],
      [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 0, b: 4 }, { a: 4, b: 5 }, { a: 5, b: 6 }, { a: 6, b: 7 }, { a: 7, b: 8 }, { a: 8, b: 0 }]);
    expect(generateLoops(n, ask({ km: 4 })).loops).toHaveLength(1);
  });
  it('andata e ritorno su due sentieri a 35 metri non è un giro buono', () => {
    const n = net([[0, 0], [2000, 0], [2000, 35], [0, 35]], [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }]), p = generateLoops(n, ask({ km: 4 })).loops[0];
    expect(p.repeatedM).toBeGreaterThan(2500); expect(p.good).toBe(false);
  });
  it('un giro si ripulisce: tratto rifatto nello stesso verso, anellino in mezzo, coda; i posti scelti restano', () => {
    // incroci in fila 0-1-2-3-4, con un anello da 2 a 1 (5) e uno piccolo attorno a 3 (6 e 7); 8 chiude da 4 a 0
    const pairs = [[0, 1], [1, 2], [2, 5], [5, 1], [2, 3], [3, 6], [6, 7], [7, 3], [3, 4], [4, 8], [8, 0]];
    const C = { a: pairs.map(p => p[0]), b: pairs.map(p => p[1]), len: [500, 300, 900, 900, 500, 100, 100, 100, 500, 900, 900] }, none = new Uint8Array(9);
    const go = (...k: number[]) => k.map(x => x * 2), back = (x: number) => x * 2 + 1;
    expect(tidy(go(0, 1, 2, 3, 1, 4, 8, 9, 10), C, none)).toEqual([0, back(3), back(2), ...go(4, 8, 9, 10)]);
    expect(tidy(go(0, 1, 4, 5, 6, 7, 8, 9, 10), C, none)).toEqual(go(0, 1, 4, 8, 9, 10));
    const hut = none.slice(); hut[6] = 1; expect(tidy(go(0, 1, 4, 5, 6, 7, 8, 9, 10), C, hut)).toEqual(go(0, 1, 4, 5, 6, 7, 8, 9, 10));
    expect(tidy([...go(0, 1, 4), back(4), ...go(2, 3), back(0)], C, none)).toEqual([...go(0, 1, 2, 3), back(0)]);
    // senza l'anellino resterebbe solo un andata e ritorno: si tiene
    expect(tidy([...go(0, 1, 4, 5, 6, 7), back(4), back(1), back(0)], C, none)).toEqual([...go(0, 1, 4, 5, 6, 7), back(4), back(1), back(0)]);
  });
  it('poche strade: si cerca ancora, anche se i primi giri tornano con i numeri', () => {
    // dieci reti con strade sparse a caso, quasi metà dei tratti
    let seed = 0, share = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 1; i <= 10; i++) {
      seed = i * 7717;
      const attr = Array.from({ length: SIDE * SIDE * 2 }, () => (rnd() < 0.45 ? ROAD : 0)), n = gridNet((c, r, right) => attr[id(c, r) * 2 + (right ? 1 : 0)]);
      const p = generateLoops(n, ask({ km: 6, roads: 'few' })).loops[0]; share += p.roadM / p.lengthM / 10;
    }
    expect(share).toBeLessThan(0.14);
  });
  it('anche i vialetti asfaltati pesano come strade, e si dicono', () => {
    const half = gridNet(c => (c >= 4 ? ASPHALT : 0)), p = generateLoops(half, ask({ km: 6, roads: 'few' })).loops[0];
    expect(p.asphaltM).toBeLessThan(p.lengthM * 0.2);
    expect(generateLoops(gridNet(() => ASPHALT), ask({ km: 6 })).loops[0]).toMatchObject({ asphaltM: 6000, roadM: 0 });
  });
  it('una cima più in su della prima zona si va a cercare', () => {
    // a est un anello in piano, a ovest uno uguale ma 300 m più in alto, con la cima
    const v: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [-1000, 0], [-1000, -1000], [0, -1000]];
    const n = net(v, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 3, b: 0 }, { a: 0, b: 4, up: 300 }, { a: 4, b: 5 }, { a: 5, b: 6 }, { a: 0, b: 6, up: 300 }]);
    const [lat, lon] = at(-1000, -500), r = ask({ km: 4, prefer: [{ lat, lon, name: 'Cima', kind: 'peak' }] }), { loops } = generateLoops(n, r);
    expect(loops.some(p => p.goals.includes('Cima'))).toBe(true);
  });
  it('il percorso fra due tappe è davvero il più rapido, anche dove le lunghezze sono arrotondate', () => {
    // verso l'arrivo 10 tratti di 1,45 m, contati 1 m: con la stima presa alla lettera vinceva l'altra via, di 112 m
    const v: [number, number][] = [[0, 0], [100, 0], ...Array.from({ length: 10 }, (_, i) => [100, (i + 1) * 1.45] as [number, number])];
    const n = net(v, [{ a: 0, b: 1 }, ...Array.from({ length: 10 }, (_, i) => ({ a: i + 1, b: i + 2, len: 1 })), { a: 0, b: 11, len: 112, mid: [at(48, 25)] }]);
    const a = snapToTrail(n, ...at(0, 0))!, b = snapToTrail(n, ...at(100, 14.5))!;
    expect(findRoute(n, a, b, 'alpine')!.lengthM).toBeCloseTo(110, 0);
  });
  // Città fitte di vie: qui i giri più belli chiedevano troppe tappe, o una quasi pari li faceva scartare, e non ne usciva nessuno
  const REAL = 'maps-build/out/rilievo/sentieri-nordest.bin.gz';
  it.skipIf(!fs.existsSync(REAL))('posti obbligati raggiungibili sulla rete vera: un giro esce sempre', () => {
    const b = gunzipSync(fs.readFileSync(REAL)), real = parseTrailGraph(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    const trento = ask({ start: [46.058325, 11.122786], km: 7.3, via: [[46.0832697, 11.1355629], [46.0651176, 11.1525410]] });
    const pordenone = ask({ start: [45.955926, 12.665684], km: 6.3, via: [[45.93394, 12.696703], [45.9397691, 12.6631627], [45.9309327, 12.6576178]] });
    for (const r of [trento, pordenone]) { const { loops } = generateLoops(real, r); expect(loops.length).toBeGreaterThan(0); for (const p of loops) check(real, p, r); }
  }, 60_000);
  it('rispetta il tempo massimo', () => {
    // 90.000 incroci e una richiesta che non si può soddisfare: senza limite cercherebbe fino in fondo
    const N = 300, v: [number, number][] = [], e: E[] = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { v.push([(c - 150) * 100, (r - 150) * 100]); const i = r * N + c; if (c) e.push({ a: i - 1, b: i }); if (r) e.push({ a: i - N, b: i }); }
    const big = net(v, e), r = ask({ km: 40, up: 3000 });
    generateLoops(big, { ...r, budgetMs: 100 }); // la prima volta prepara la rete
    const a = generateLoops(big, { ...r, budgetMs: 1000 });
    expect(a.ms).toBeLessThan(1000 * 1.2);
  });
});

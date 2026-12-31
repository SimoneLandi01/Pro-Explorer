// Generatore di giri ad anello, senza rete, sulla rete dei sentieri (services/trailGraph.ts).
// Come funziona:
// 1. zona: i sentieri raggiungibili dalla partenza entro circa metà del tempo chiesto, senza mai passare dove è vietato;
// 2. nocciolo: via le code cieche, e i sentieri senza bivi diventano un pezzo solo: resta una rete piccola;
// 3. ricerca: si fissa un punto di svolta e si guardano insieme TUTTI i punti per cui si può rientrare, con le strade già
//    fatte che costano molto di più; si provano davvero i più vicini alla richiesta, tolti code e anellini inutili;
// 4. tappe: le poche che bastano perché il pianificatore, unendole con findRoute, rifaccia la stessa linea. Si controlla
//    con lo stesso calcolo del pianificatore e i numeri mostrati sono i suoi.
import { crossingsOf } from '../utils/crossings.ts';
import {
  adjacency, attrKind, attrSac, attrSurface, connected, edgeCoords, FAR_TRAIL_M, Heap, metersPerDeg, NEAR_TRAIL_M, nearTrail,
  pointAt, profilePenalty, routeStops, sliceCoords, snapToTrail, walkSeconds,
  type RouteResult, type Snap, type TrailGraph, type TrailProfile,
} from './trailGraph.ts';

export interface LoopRequest {
  start: [number, number];
  /** Obiettivi: almeno uno, al massimo due insieme */
  km?: number; up?: number; hours?: number;
  /** Grado SAC massimo, 1..6: divieto, non preferenza */
  maxSac: number;
  ferrata: boolean;
  /** Quota massima in metri: divieto, come il grado. Vale solo con `anchorEle` */
  maxEle?: number;
  /** Quote dei due punti dati da `loopAnchor`, dal rilievo: dal primo si ricava quella di tutti gli incroci, il secondo è la partenza */
  anchorEle?: [number, number];
  /** Giorni, 1..5. Con più di uno gli obiettivi sono al giorno, e ogni notte è in uno dei `beds` (services/tripGenerator.ts) */
  days?: number;
  beds?: Bed[];
  /** Posizioni in `via` dei posti dove si dorme */
  sleepVia?: number[];
  /** Posti obbligati, 0..5: quelli in più non si guardano */
  via: [number, number][];
  /** Verso dove deve andare il giro, in gradi (0 = nord); senza = ovunque */
  direction?: number;
  roads: 'few' | 'some' | 'any';
  /** Cime e rifugi preferiti vicino alla partenza */
  prefer?: { lat: number; lon: number; name: string; kind: 'peak' | 'hut' }[];
  /** Moltiplica i tempi (passo personale), di solito 1 */
  pace?: number;
  /** `key` dei giri già mostrati, per «altre proposte» */
  skip?: string[];
  budgetMs?: number;
}

export interface Bed { lat: number; lon: number; name: string; kind: 'hut' | 'bivouac' }

export interface LoopProposal {
  key: string;
  coords: [number, number][];
  lengthM: number; upM: number; downM: number;
  /** Somma dei tratti fra le tappe, come nel pianificatore, per `pace` */
  seconds: number;
  /** Grado più alto fra i tratti che ne hanno uno */
  maxSac: number;
  /** Metri di sentiero senza grado noto: da dire, non da nascondere */
  unknownSacM: number;
  ferrata: boolean;
  /** Metri su vie percorse più di una volta, contati a ogni passaggio (andata e ritorno puro = tutta la lunghezza), compresi i
   *  sentieri paralleli a meno di 40 m */
  repeatedM: number;
  /** Metri su strade, minori comprese */
  roadM: number;
  /** Metri su asfalto: strade, ma anche ciclabili e vialetti */
  asphaltM: number;
  parts: RouteResult['parts'];
  /** Scarto dalla richiesta con il segno: 0.1 = 10% in più */
  off: { km?: number; up?: number; hours?: number };
  /** Entro il 15% su ogni obiettivo e meno del 20% ripetuto */
  good: boolean;
  goals: string[];
  /** Prima = partenza; il rientro all'ultima è sottinteso (anello chiuso dal pianificatore). night: qui si dorme */
  stops: { lat: number; lng: number; name?: string; night?: boolean }[];
  /** Giri di più giorni: i numeri di ogni giorno */
  days?: LoopDay[];
  /** Profilo con cui il pianificatore rifà la stessa linea */
  profile: TrailProfile;
}

export interface LoopDay { lengthM: number; upM: number; downM: number; seconds: number }

export interface LoopAnswer {
  loops: LoopProposal[];
  /** 'too-high': la partenza è sopra la quota massima; 'no-beds': nessun posto dove dormire a una giornata di cammino;
   *  'via-days': i posti dove dormire ci sono, ma passando dalle tappe obbligate i giorni vengono troppo lunghi;
   *  'crossings': i giri trovati si incrociano tutti più di un «8»;
   *  'no-ele': quota della partenza non nota, il limite non si può rispettare (services/trailRouting.ts) */
  why?: 'no-trail' | 'isolated' | 'via-too-far' | 'nothing' | 'too-high' | 'no-beds' | 'via-days' | 'crossings' | 'no-ele';
  /** Posizioni in `via` dei posti che non si raggiungono con questa difficoltà */
  unreachableVia?: number[];
  /** Quando i soli posti obbligati superano già la richiesta: il più corto fra i giri trovati che li toccano */
  minimum?: { km: number; hours: number };
  /** Giri trovati ma scartati dall'app perché la quota vera supera il limite: non si richiedono (utils/loopForm.ts) */
  dropped?: string[];
  ms: number;
}

export const LOOP_BUDGET_MS = 2500;
export const LOOP_MAX_STOPS = 20, TRIP_MAX_STOPS = 30; // il pianificatore ne tiene 30 (MAX_STOPS)
const OUT = 3, SAME = 0.6;             // proposte; oltre il 60% in comune, anche solo a vista, è lo stesso giro
const MAX_AREA = 250_000;              // incroci nella zona, per la memoria del telefono
const FAR_VIA_S = 8 * 3600;            // un posto obbligato oltre 8 ore di sola andata non è un giro
const MOVED_VIA_M = 30;                // un posto su un tratto vietato si può spostare solo di così poco: oltre, non è più lui
const MAX_VIA = 5, MAX_GOALS = 24, NAMED_GOALS = 5; // posti obbligati; cime e rifugi provati, e toccati che diventano tappe con il nome
/** La quota ricavata dai dislivelli sbaglia di meno di 8 m nel 95% dei casi: ci si tiene più bassi */
const ELE_MARGIN_M = 10;
/** Di più giorni i posti dove dormire sono dove sono: ogni giorno può scostarsi un po' di più */
export const GOOD_DAY = 0.25;
/** Di più giorni il giro può incrociarsi una volta sola, come un «8» (proprietario, 31/12/2026) */
export const MAX_MEETS = 1;
const GOOD_OFF = 0.15, GOOD_BACK = 0.2; // giro buono: scarto dalla richiesta e parte rifatta
const MOSTLY_BACK = 0.4;               // oltre questa parte rifatta è quasi un andata e ritorno
const RING_M = 600;                    // un anellino più corto, in mezzo al giro, non serve a niente
// Quanto si allarga la zona se vicino alla partenza non c'è un giro come quello chiesto. Le ultime due solo per trovarne almeno
// uno: chi chiede 2 km dove l'anello più corto è di 7 riceve quello
const WIDE = [1, 1.8, 3.2, 6, 12], WIDE_USUAL = 3;
// Costo delle strade nella ricerca, peso di strade e asfalto nel voto; `limit`: oltre questa parte di strada si cerca ancora di meglio.
// Anche con 'any' costano un po' di più: il pianificatore fa lo stesso, e un giro che lui non rifarebbe non si può proporre
export const ROADS = {
  few: { minor: 1.5, main: 2.5, score: 1.5, limit: 0.12 },
  some: { minor: 1.25, main: 2, score: 0.25, limit: 0.35 },
  any: { minor: 1.15, main: 1.8, score: 0, limit: 1 },
};

const flatM = (la1: number, lo1: number, la2: number, lo2: number) =>
  Math.hypot(la1 - la2, (lo1 - lo2) * Math.cos((la1 * Math.PI) / 180)) * metersPerDeg;
const bearing = (la0: number, lo0: number, la: number, lo: number) =>
  (Math.atan2((lo - lo0) * Math.cos((la0 * Math.PI) / 180), la - la0) * 180 / Math.PI + 360) % 360;
const angleGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const isRoad = (attr: number) => attrKind(attr) === 2 || attrKind(attr) === 3, isAsphalt = (attr: number) => attrSurface(attr) === 1;

// ---------------------------------------------------------------- zona

/** Rete della zona. I tratti con partenza, posti obbligati o cime sono divisi in quel punto, così le distanze tornano.
 *  Ci sono anche i tratti vietati (ok = 0): servono solo a prevedere che cosa farà findRoute, che non conosce il divieto. */
export interface Area {
  n: number; /** da qui in poi: punti aggiunti in mezzo ai tratti */ real: number; lat: Float64Array; lon: Float64Array;
  a: Int32Array; b: Int32Array; edge: Int32Array; t0: Float64Array; t1: Float64Array;
  len: Float64Array; up: Float64Array; down: Float64Array; attr: Uint8Array; ok: Uint8Array;
  adjStart: Uint32Array; adj: Uint32Array;
  /** incrocio della zona per ogni posto chiesto, -1 se non c'è */
  spot: Int32Array;
  /** posti obbligati a cui non si arriva passando solo dove è permesso */
  lost: number[];
  /** la zona è finita prima del limite: da qui non si va oltre */
  closed: boolean;
}

const scratch = new WeakMap<TrailGraph, Int32Array>();

/** Quota massima, e quota dell'incrocio «da» del tratto della partenza */
export interface Ceiling { max: number; /** quota dell'incrocio «da» del tratto di partenza */ anchor: number; /** quota della partenza */ start: number }

/** spots: partenza, `must` posti obbligati, poi cime e rifugi preferiti */
export function buildArea(g: TrailGraph, ok: Uint8Array, spots: Snap[], must: number, bound: number, deadline: number, ceiling?: Ceiling): Area {
  let local = scratch.get(g);
  if (!local) scratch.set(g, local = new Int32Array(g.n).fill(-1));
  const { attr, from, to, len, up, down, adj, adjStart, vLat, vLon } = g;
  const nodes: number[] = [], dist: number[] = [], state: number[] = []; // state: 1 = nella zona
  /** quota di ogni incrocio: nella rete salita meno discesa di un tratto è la differenza esatta fra i suoi capi */
  const ele: number[] = [], top = ceiling ? ceiling.max - ELE_MARGIN_M : Infinity;
  const heap = new Heap(4096);
  const seen = (v: number, d: number, h: number) => {
    let i = local![v];
    if (i < 0) { local![v] = i = nodes.length; nodes.push(v); dist.push(Infinity); state.push(0); ele.push(h); }
    if (d < dist[i]) { dist[i] = d; heap.push(d, i); }
  };
  /** Quota all'altro capo del tratto, e se ci si può passare: il punto più alto non supera mai partenza più salita */
  const across = (e: number, back: boolean, h: number) => h + (back ? down[e] - up[e] : up[e] - down[e]);
  const pass = (e: number, back: boolean, h: number) => ok[attr[e]] === 1 && h + (back ? down[e] : up[e]) <= top;
  const time = (e: number, f: number, back: boolean) => walkSeconds(len[e] * f, (back ? down[e] : up[e]) * f, (back ? up[e] : down[e]) * f);
  const s = spots[0], h0 = ceiling?.anchor ?? 0, h1 = across(s.edge, false, h0);
  // Partenza a metà di un tratto che poi sale troppo: si va solo dalla parte bassa. Se il tratto sale e scende non si sa dov'è
  // il suo punto più alto, e non si passa
  const slope = ok[attr[s.edge]] === 1 && Math.min(up[s.edge], down[s.edge]) <= ELE_MARGIN_M, whole = pass(s.edge, false, h0);
  // La quota della partenza è quella vera: un sentiero non sale in modo regolare, e la proporzione sbaglia anche di decine di metri
  const hs = ceiling?.start ?? 0, before = whole || (slope && Math.max(h0, hs) <= top), after = whole || (slope && Math.max(h1, hs) <= top);
  if (before) seen(from[s.edge], time(s.edge, s.t, true), h0);
  if (after) seen(to[s.edge], time(s.edge, 1 - s.t, false), h1);
  // posti obbligati ancora da raggiungere (sul tratto della partenza lo sono già, se quel lato è permesso)
  const musts = spots.slice(1, 1 + must).map((x, via) => ({ via, edge: x.edge, t: x.t })), wait = musts.filter(x => x.edge !== s.edge);
  const lost = musts.filter(x => x.edge === s.edge && !(x.t <= s.t ? before : after)).map(x => x.via);
  // Del tratto della partenza e di quelli dei posti obbligati servono tutti e due i capi, anche se il tratto è lungo
  let limit = Math.max(bound, time(s.edge, 1, true), time(s.edge, 1, false)), closed = true, k = 0;
  let laMin = Infinity, laMax = -Infinity, loMin = Infinity, loMax = -Infinity;
  while (heap.n) {
    const d = heap.f[0], i = heap.pop();
    if (state[i]) continue;
    if (d > limit && (!wait.length || d > FAR_VIA_S)) { closed = false; break; }
    if (nodes.length > MAX_AREA || ((++k & 1023) === 0 && performance.now() > deadline)) { closed = false; break; }
    state[i] = 1;
    const v = nodes[i];
    if (vLat[v] < laMin) laMin = vLat[v]; if (vLat[v] > laMax) laMax = vLat[v];
    if (vLon[v] < loMin) loMin = vLon[v]; if (vLon[v] > loMax) loMax = vLon[v];
    for (let w = wait.length - 1; w >= 0; w--) if (from[wait[w].edge] === v || to[wait[w].edge] === v) {
      const e = wait[w].edge, [x] = wait.splice(w, 1);
      if (!pass(e, from[e] !== v, ele[i])) { lost.push(x.via); continue; } // il suo sentiero sale oltre la quota massima
      limit = Math.max(limit, d * 1.15 + 600, d + Math.max(time(e, 1, true), time(e, 1, false)));
    }
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q], e = ad >> 1, r = (ad & 1) === 1;
      if (pass(e, r, ele[i])) seen(r ? from[e] : to[e], d + time(e, 1, r), across(e, r, ele[i]));
    }
  }
  // Tratti vietati dentro la zona, anche in fila (una ferrata ha i suoi incroci)
  for (let i = 0, end = nodes.length; i < nodes.length && nodes.length < end + 50_000; i++) {
    if (!state[i]) continue;
    const v = nodes[i];
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q], e = ad >> 1, r = (ad & 1) === 1; if (pass(e, r, ele[i])) continue;
      const w = r ? from[e] : to[e];
      if (vLat[w] < laMin || vLat[w] > laMax || vLon[w] < loMin || vLon[w] > loMax) continue;
      if (local[w] < 0) { local[w] = nodes.length; nodes.push(w); dist.push(Infinity); state.push(2); ele.push(across(e, r, ele[i])); }
      else if (!state[local[w]]) state[local[w]] = 2;
    }
  }

  const lat: number[] = nodes.map(v => vLat[v] / 1e6), lon: number[] = nodes.map(v => vLon[v] / 1e6);
  const spot = new Int32Array(spots.length).fill(-1);
  const cutsAt = new Map<number, { t: number; spot: number }[]>();
  spots.forEach((x, i) => { let l = cutsAt.get(x.edge); if (!l) cutsAt.set(x.edge, l = []); l.push({ t: x.t, spot: i }); });
  const A: number[] = [], B: number[] = [], E: number[] = [], T0: number[] = [], T1: number[] = [], free: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (!state[i]) continue;
    const v = nodes[i];
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q]; if (ad & 1) continue; // ogni tratto una volta, dal suo incrocio «da»
      const e = ad >> 1, j = local[to[e]];
      if (j < 0 || !state[j]) continue;
      const cuts = cutsAt.get(e), L = len[e], ring = i === j, open = pass(e, false, ele[i]);
      /** Del tratto della partenza che sale troppo resta permessa la parte bassa */
      const part = (t0: number, t1: number) => Number(open || (e === s.edge && (t0 + t1 < 2 * s.t ? before : after)));
      if (!cuts && L < 900 && !(ring && L > 150)) { A.push(i); B.push(j); E.push(e); T0.push(0); T1.push(1); free.push(Number(open)); continue; }
      // Tratti lunghi e anelli in un tratto solo: punti in mezzo, altrimenti non ci si potrebbe girare intorno
      const list = cuts ? [...cuts] : [], extra = Math.max(ring ? 3 : 1, Math.ceil(L / 600));
      for (let c = 1; c < extra; c++) list.push({ t: c / extra, spot: -1 });
      list.sort((x, y) => x.t - y.t);
      let prev = i, t = 0;
      const co = edgeCoords(g, e);
      for (const c of list) {
        if (c.t * L < 0.5) { if (c.spot >= 0) spot[c.spot] = i; continue; }
        if ((1 - c.t) * L < 0.5) { if (c.spot >= 0) spot[c.spot] = j; continue; }
        const id = lat.length, p = pointAt(co, c.t);
        lat.push(p[0]); lon.push(p[1]);
        A.push(prev); B.push(id); E.push(e); T0.push(t); T1.push(c.t); free.push(part(t, c.t));
        if (c.spot >= 0) spot[c.spot] = id;
        prev = id; t = c.t;
      }
      A.push(prev); B.push(j); E.push(e); T0.push(t); T1.push(1); free.push(part(t, 1));
    }
  }
  for (const v of nodes) local[v] = -1;

  const m = A.length, n = lat.length;
  const area: Area = {
    n, real: nodes.length, lat: Float64Array.from(lat), lon: Float64Array.from(lon),
    a: Int32Array.from(A), b: Int32Array.from(B), edge: Int32Array.from(E), t0: Float64Array.from(T0), t1: Float64Array.from(T1),
    len: new Float64Array(m), up: new Float64Array(m), down: new Float64Array(m), attr: new Uint8Array(m), ok: new Uint8Array(m),
    ...adjacency(n, A, B), spot, lost: [...lost, ...wait.map(x => x.via)].sort((x, y) => x - y), closed,
  };
  for (let p = 0; p < m; p++) {
    const e = E[p], f = T1[p] - T0[p];
    area.len[p] = len[e] * f; area.up[p] = up[e] * f; area.down[p] = down[e] * f; area.attr[p] = attr[e]; area.ok[p] = free[p];
  }
  return area;
}

// ---------------------------------------------------------------- nocciolo

/** Sentieri tra due bivi come pezzi unici. arco = pezzo * 2 + verso */
export interface Core {
  n: number; v: Int32Array; of: Int32Array;
  a: Int32Array; b: Int32Array; len: Float64Array; up: Float64Array; down: Float64Array;
  /** metri di strada o di asfalto */
  road: Float64Array;
  /** costo di ogni arco: tempo, più caro sulle strade */
  cost: Float64Array;
  /** lo stesso come lo conta il pianificatore: una via scelta con questo costo si rifà con pochissime tappe */
  plain: Float64Array;
  adjStart: Uint32Array; adj: Uint32Array;
  pieceStart: Int32Array; piece: Int32Array; // pezzi della zona (pezzo * 2 + verso) da a verso b
}

export function buildCore(A: Area, keep: number[], roads: { minor: number; main: number }): Core {
  const m = A.a.length, deg = new Int32Array(A.n), gone = new Uint8Array(m), isCore = new Uint8Array(A.n), fixed = new Uint8Array(A.n);
  for (const v of keep) fixed[v] = 1;
  for (let p = 0; p < m; p++) { if (!A.ok[p] || A.a[p] === A.b[p]) gone[p] = 1; else { deg[A.a[p]]++; deg[A.b[p]]++; } }
  // Code cieche: non portano a nessun giro
  const cut = (v0: number) => {
    let v = v0;
    while (deg[v] === 1 && !fixed[v]) {
      let next = -1;
      for (let q = A.adjStart[v]; q < A.adjStart[v + 1]; q++) {
        const p = A.adj[q] >> 1; if (gone[p]) continue;
        gone[p] = 1; next = A.a[p] === v ? A.b[p] : A.a[p]; break;
      }
      deg[v] = 0; if (next < 0) break;
      deg[next]--; v = next;
    }
  };
  for (let v = 0; v < A.n; v++) cut(v);

  const step = A.n < 500 ? 0 : 500; // un punto possibile almeno ogni 500 m
  const list: number[] = [], a: number[] = [], b: number[] = [], starts: number[] = [0], pieces: number[] = [];
  const add = (v: number) => { if (!isCore[v]) { isCore[v] = 1; list.push(v); } };
  for (const v of keep) add(v);
  for (let v = 0; v < A.n; v++) if (deg[v] > 2) add(v);
  const used = gone; // da qui: tratto già messo in un pezzo
  for (let i = 0; i < list.length; i++) for (let q = A.adjStart[list[i]]; q < A.adjStart[list[i] + 1]; q++) {
    let ad = A.adj[q]; if (used[ad >> 1]) continue;
    const from = pieces.length; let L = 0, v = list[i];
    for (;;) {
      used[ad >> 1] = 1; pieces.push(ad); L += A.len[ad >> 1];
      v = ad & 1 ? A.a[ad >> 1] : A.b[ad >> 1];
      if (isCore[v] || L >= step) { add(v); break; }
      let next = -1;
      for (let r = A.adjStart[v]; r < A.adjStart[v + 1]; r++) if (!used[A.adj[r] >> 1]) { next = A.adj[r]; break; }
      if (next < 0) { add(v); break; }
      ad = next;
    }
    if (v === list[i]) { pieces.length = from; continue; } // anellino corto attorno allo stesso bivio
    a.push(list[i]); b.push(v); starts.push(pieces.length);
  }

  const n = list.length, c = a.length, of = new Int32Array(A.n).fill(-1);
  list.forEach((v, i) => { of[v] = i; });
  const C: Core = {
    n, v: Int32Array.from(list), of, a: Int32Array.from(a, v => of[v]), b: Int32Array.from(b, v => of[v]),
    len: new Float64Array(c), up: new Float64Array(c), down: new Float64Array(c), road: new Float64Array(c), cost: new Float64Array(c * 2), plain: new Float64Array(c * 2),
    ...adjacency(n, a.map(v => of[v]), b.map(v => of[v])), pieceStart: Int32Array.from(starts), piece: Int32Array.from(pieces),
  };
  for (let i = 0; i < c; i++) for (let k = starts[i]; k < starts[i + 1]; k++) {
    const p = pieces[k] >> 1, r = pieces[k] & 1, l = A.len[p], u = r ? A.down[p] : A.up[p], d = r ? A.up[p] : A.down[p];
    // L'asfalto fuori dalle strade pesa nel voto e non qui: il pianificatore non lo evita, e per seguirlo servirebbero troppe tappe
    const kind = attrKind(A.attr[p]), f = kind === 3 ? roads.main : kind === 2 ? roads.minor : 1, f0 = profilePenalty(A.attr[p], 'hike');
    const there = walkSeconds(l, u, d), back = walkSeconds(l, d, u);
    C.len[i] += l; C.up[i] += u; C.down[i] += d; if (isRoad(A.attr[p]) || isAsphalt(A.attr[p])) C.road[i] += l;
    C.cost[i * 2] += there * f; C.cost[i * 2 + 1] += back * f; C.plain[i * 2] += there * f0; C.plain[i * 2 + 1] += back * f0;
  }
  return C;
}

/** Vie più rapide da un punto a tutti (o da tutti a un punto), con lunghezza, salita, discesa, strada e metri già usati */
export class Tree {
  D: Float64Array; L: Float64Array; U: Float64Array; W: Float64Array; O: Float64Array; R: Float64Array;
  /** arco con cui si arriva (o si riparte, se `back`) */
  P: Int32Array; done: Uint8Array; heap = new Heap(4096); C: Core;
  constructor(C: Core) {
    this.C = C;
    const f = () => new Float64Array(C.n);
    this.D = f(); this.L = f(); this.U = f(); this.W = f(); this.O = f(); this.R = f();
    this.P = new Int32Array(C.n); this.done = new Uint8Array(C.n);
  }
  /** used[pezzo]: 1 = già percorso, 2 = di un altro giro; costa `pen` volte. seen[punto]: già toccato, passarci costa `toll` in più.
   *  false se è finito il tempo */
  run(src: number, back: boolean, used: Uint8Array | null, pen: number, maxCost: number, deadline: number, stopAt = -1, cost = this.C.cost, seen: Uint8Array | null = null, toll = 0): boolean {
    const { C, D, L, U, W, O, R, P, done, heap } = this, { a, b, len, up, down, road, adj, adjStart } = C;
    D.fill(Infinity); done.fill(0); heap.n = 0;
    D[src] = L[src] = U[src] = W[src] = O[src] = R[src] = 0; P[src] = -1; heap.push(0, src);
    let k = 0;
    while (heap.n) {
      const v = heap.pop(); if (done[v]) continue;
      if (D[v] > maxCost) break;
      if ((++k & 2047) === 0 && performance.now() > deadline) return false;
      done[v] = 1;
      if (P[v] >= 0) {
        const p = P[v], c = p >> 1, r = p & 1, o = (r === 1) !== back ? b[c] : a[c]; // da dove si è arrivati qui
        L[v] = L[o] + len[c]; U[v] = U[o] + (r ? down[c] : up[c]); W[v] = W[o] + (r ? up[c] : down[c]);
        O[v] = O[o] + road[c]; R[v] = R[o] + (used && used[c] === 1 ? len[c] : 0);
      }
      if (v === stopAt) return true;
      for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
        const out = adj[q], c = out >> 1, w = out & 1 ? a[c] : b[c]; if (done[w]) continue;
        const arc = back ? out ^ 1 : out, d = D[v] + cost[arc] * (used && used[c] ? pen : 1) + (seen && seen[w] ? toll : 0);
        if (d < D[w]) { D[w] = d; P[w] = arc; heap.push(d, w); }
      }
    }
    return true;
  }
  /** Archi dalla radice a v (o da v alla radice, se `back`) */
  path(v: number, back: boolean): number[] {
    const { C, P } = this, out: number[] = [];
    for (let x = v; P[x] >= 0;) { const p = P[x], c = p >> 1; out.push(p); x = ((p & 1) === 1) !== back ? C.b[c] : C.a[c]; }
    return back ? out : out.reverse();
  }
}

// ---------------------------------------------------------------- ricerca

/** La richiesta, con quello che se ne ricava */
export interface Ask {
  km?: number; up?: number; hours?: number; pace: number;
  /** tempo previsto del giro, in secondi a passo normale, e lunghezza che gli corrisponde */
  time: number; guessKm: number;
  roads: keyof typeof ROADS; direction?: number;
  /** giri già mostrati: lunghezza e quadretti presi lungo il giro */
  shown: { len: number; cells: number[] }[];
}

/** Dove passa un giro, un quadretto di terreno ogni 20 m; i tratti rifatti contano una volta */
interface Trace { cells: number[]; metres: number[]; total: number; /** i quadretti del giro e quelli accanto */ near: Set<number> }

export interface Found {
  /** punti di svolta nell'ordine, partenza esclusa, e un percorso (archi) per ogni tratto, rientro compreso */
  pts: number[]; legs: number[][];
  arcs: number[]; len: number; up: number; down: number; road: number; rep: number; dev: number; score: number;
  /** quanto va dalla parte sbagliata, 0..1 */
  way: number;
  /** cime e rifugi preferiti toccati */
  touched: number;
  /** solo per i migliori: dove passa e metri accanto a un altro pezzo dello stesso giro */
  trace?: Trace; beside: number;
  /** passa per i posti obbligati come farebbe da solo il pianificatore */
  plain: boolean;
  /** giri di più giorni: quante volte ripassa da un posto dove è già stato; un «8» una volta */
  meets?: number;
  /** giri di più giorni: si dorme prima dell'arco `arc`, nel posto `bed` della zona; -1, -2…: nel primo, secondo… posto obbligato */
  nights?: { arc: number; bed: number }[];
}

/** Toglie da un giro quello che non serve: code avanti e indietro, tratti rifatti nello stesso verso, anellini in mezzo. I
 *  punti `keep` (posti obbligati, cime e rifugi) non si perdono. Se senza un anellino non resta niente, era lui il giro. */
export function tidy(arcs: number[], C: { a: ArrayLike<number>; b: ArrayLike<number>; len: ArrayLike<number> }, keep: ArrayLike<number>): number[] {
  const head = (x: number) => (x & 1 ? C.a[x >> 1] : C.b[x >> 1]);
  const spurs = (list: number[]) => {
    const out: number[] = [];
    for (const x of list) if (out.length && out[out.length - 1] === (x ^ 1) && !keep[head(x ^ 1)]) out.pop(); else out.push(x);
    return out;
  };
  // Da P a Q, un anello, di nuovo da P a Q: si va da P a Q girando l'anello al contrario, e il tratto doppio sparisce
  const twice = (list: number[]) => {
    const seen = new Map<number, number>();
    for (let j = 0; j < list.length; j++) {
      const i = seen.get(list[j]);
      if (i !== undefined) return [...list.slice(0, i), ...list.slice(i + 1, j).reverse().map(x => x ^ 1), ...list.slice(j + 1)];
      seen.set(list[j], j);
    }
    return null;
  };
  const ring = (list: number[]) => {
    let total = 0, sum = 0, kept = -1; for (const x of list) total += C.len[x >> 1];
    const max = Math.min(RING_M, total * 0.2), last = new Map([[head(list[0] ^ 1), { i: -1, sum: 0 }]]);
    for (let j = 0; j < list.length; j++) {
      const v = head(list[j]), p = last.get(v); sum += C.len[list[j] >> 1];
      if (p && sum - p.sum < max && kept <= p.i) return [...list.slice(0, p.i + 1), ...list.slice(j + 1)];
      last.set(v, { i: j, sum }); if (keep[v]) kept = j;
    }
    return null;
  };
  let out = spurs(arcs);
  for (;;) {
    const cut = out.length ? twice(out) ?? ring(out) : null; if (!cut) return out;
    const next = spurs(cut); if (!next.length) return out;
    out = next;
  }
}

const DOT = 20, CELL_M = 40, BESIDE_M = 40;
const KX = metersPerDeg * Math.cos((46 * Math.PI) / 180); // uguale per tutti: i quadretti di due ricerche si devono confrontare
const cellAt = (x: number, y: number) => Math.floor(y / CELL_M) * 1e6 + Math.floor(x / CELL_M);

/** Parte del giro x che passa a vista del giro y (circa 60 m) */
const within = (x: Trace, y: Trace) => { let m = 0; x.cells.forEach((c, i) => { if (y.near.has(c)) m += x.metres[i]; }); return m / x.total; };
const alike = (x: Trace, y: Trace) => Math.max(within(x, y), within(y, x)) >= SAME;

/** 48 quadretti presi a distanza uguale, con la lunghezza davanti: bastano per riconoscere un giro uguale o un suo pezzo */
function traceKey(t: Trace): string {
  const out = [Math.round(t.total)];
  let acc = 0;
  t.cells.forEach((c, i) => { acc += t.metres[i]; while (out.length <= 48 && acc >= ((out.length - 0.5) / 48) * t.total) out.push(c); });
  return out.map(x => x.toString(36)).join('.');
}
const parseKey = (key: string) => { const [len, ...cells] = key.split('.').map(x => parseInt(x, 36)); return { len, cells }; };

/** Cerca i giri in una zona: prima da ogni parte (o per i posti obbligati), poi ritocca i migliori */
export class LoopSearch {
  pool = new Map<string, Found>();
  protected S: number; protected viaV: number[]; protected goalV: number[]; protected roads: (typeof ROADS)['few'];
  protected isGoal: Uint8Array; protected isVia: Uint8Array; protected keep: Uint8Array;
  /** Settore (16) e scarto di direzione di ogni punto, visto dalla partenza */
  protected sector: Uint8Array; protected wrongWay: Float64Array;
  protected used: Uint8Array; protected count: Uint8Array; protected visits: Uint8Array;
  protected fwd: Tree; protected bwd: Tree; protected home: Tree; protected maxCost: number; private seed: number;
  /** Giri già trovati da cui stare alla larga */
  private others: Found[] = [];
  private dots: { x: number[]; y: number[]; dx: number[]; dy: number[]; w: number }[] = [];
  private g: TrailGraph; protected A: Area; protected C: Core; protected ask: Ask; private wide: number; protected stopAt: number;

  constructor(g: TrailGraph, A: Area, C: Core, ask: Ask, nVia: number, wide: number, stopAt: number) {
    this.g = g; this.A = A; this.C = C; this.ask = ask; this.wide = wide; this.stopAt = stopAt;
    const at = Array.from(A.spot, v => (v < 0 ? -1 : C.of[v])), bytes = () => new Uint8Array(C.n);
    this.S = at[0]; this.viaV = at.slice(1, 1 + nVia); this.goalV = at.slice(1 + nVia).filter(v => v >= 0);
    this.roads = ROADS[ask.roads];
    this.isGoal = bytes(); this.isVia = bytes(); this.keep = bytes();
    for (const v of this.goalV) this.isGoal[v] = this.keep[v] = 1;
    for (const v of this.viaV) this.isVia[v] = this.keep[v] = 1;
    this.sector = bytes(); this.wrongWay = new Float64Array(C.n);
    for (let i = 0; i < C.n; i++) { const az = this.azimuth(A.lat[C.v[i]], A.lon[C.v[i]]); this.sector[i] = Math.floor(az / 22.5) % 16; this.wrongWay[i] = this.astray(az); }
    this.used = new Uint8Array(C.len.length); this.count = new Uint8Array(C.len.length); this.visits = bytes();
    this.fwd = new Tree(C); this.bwd = new Tree(C); this.home = new Tree(C);
    this.maxCost = Math.max(ask.time * 1.6, 1800) * this.roads.minor * wide;
    this.seed = 7 + ask.shown.length * 7919;
  }

  run(): unknown {
    this.home.run(this.S, false, null, 1, Infinity, this.stopAt);
    if (this.viaV.length) this.viaTours(); else this.explore(48);
    this.repair();
    if (this.viaV.length) return;
    // I giri buoni sono pochi e tutti dalla stessa parte: se ne cercano altri che stiano alla larga da quelli
    this.others = this.different();
    if (this.others.filter(f => f.dev <= GOOD_OFF && f.rep + f.beside < f.len * GOOD_BACK).length === OUT) return;
    this.explore(16);
    this.repair();
  }

  /** Tutti i giri trovati, dal più bello; `until`: dopo si smette di misurare quello che costa di più */
  best(until: number): Found[] {
    const list = this.ranked();
    for (const f of list.slice(0, 40)) if (performance.now() < until) this.refine(f);
    return list.sort((x, y) => x.score - y.score);
  }

  /** Se i posti obbligati superano da soli la richiesta: il più corto fra i giri trovati */
  minimum(): LoopAnswer['minimum'] {
    if (!this.viaV.length) return undefined;
    const km = (f: Found) => f.len / 1000, hours = (f: Found) => (walkSeconds(f.len, f.up, f.down) * this.ask.pace) / 3600;
    for (const [want, of] of [[this.ask.km, km], [this.ask.hours, hours]] as const) {
      let min: Found | undefined;
      if (want) for (const f of this.pool.values()) if (!min || of(f) < of(min)) min = f;
      if (min && of(min) > want! * 1.02) return { km: km(min), hours: hours(min) };
    }
    return undefined;
  }

  protected rnd(n: number) { this.seed = (this.seed * 16807) % 2147483647; return Math.floor((this.seed / 2147483647) * n); }
  protected azimuth(la: number, lo: number) { const s = this.A.spot[0]; return bearing(this.A.lat[s], this.A.lon[s], la, lo); }
  /** 0 = verso giusto (fino a 50 gradi di scarto), 1 = opposto */
  protected astray(az: number) { const d = this.ask.direction; return d === undefined ? 0 : Math.max(0, angleGap(az, d) - 50) / 130; }
  protected head(arc: number) { return arc & 1 ? this.C.a[arc >> 1] : this.C.b[arc >> 1]; }
  protected ranked() { return [...this.pool.values()].sort((x, y) => x.score - y.score); }

  protected sum(arcs: number[]) {
    const { C } = this; let len = 0, up = 0, down = 0, road = 0;
    for (const x of arcs) { const c = x >> 1, r = x & 1; len += C.len[c]; road += C.road[c]; up += r ? C.down[c] : C.up[c]; down += r ? C.up[c] : C.down[c]; }
    return { len, up, down, road };
  }

  protected deviation(len: number, up: number, down: number) {
    const { ask } = this, slow = 1.01; // le ore del pianificatore sono la somma dei tratti: un po' più del calcolo sul totale
    let x = 0;
    if (ask.km) x = Math.max(x, Math.abs(len / 1000 / ask.km - 1));
    if (ask.up) x = Math.max(x, Math.abs(up / ask.up - 1));
    if (ask.hours) x = Math.max(x, Math.abs((walkSeconds(len, up, down) * slow) / ask.time - 1));
    return x;
  }

  /** Voto: più basso è meglio. Lo scarto dalla richiesta pesa più di tutto, poi i metri rifatti e le strade */
  protected rate(dev: number, rep: number, road: number, len: number) {
    const { ask, roads } = this;
    return Math.max(0, dev - 0.04) * 3 + dev * 0.4
      + (rep * 1.2 + road * roads.score + Math.max(0, rep - len * MOSTLY_BACK) * 2) / (len || 1)
      + (!ask.km && !ask.hours ? Math.max(0, len / 1000 / ask.guessKm - 1.3) * 0.15 : 0); // solo salita: non girare a vuoto
  }

  /** Giro intero dai suoi tratti: toglie quello che non serve, misura e tiene */
  private consider(pts: number[], legs: number[][], plain = false) {
    const { A, C, count, visits } = this, arcs = tidy(legs.flat(), C, this.keep);
    if (!arcs.length) return;
    const { len, up, down, road } = this.sum(arcs);
    let rep = 0, cross = 0, touched = 0, la = 0, lo = 0, mix = 0;
    for (const x of arcs) {
      const c = x >> 1, k = ++count[c]; if (k === 2) rep += C.len[c] * 2; else if (k > 2) rep += C.len[c];
      mix = (mix + Math.imul(c + 1, 0x9e3779b1)) >>> 0;
    }
    for (const x of arcs) {
      const v = this.head(x), k = ++visits[v], l = C.len[x >> 1];
      if (k === 1 && this.isGoal[v]) touched++;
      if (k === 2 && count[x >> 1] === 1) cross++;
      la += A.lat[C.v[v]] * l; lo += A.lon[C.v[v]] * l;
    }
    for (const x of arcs) { count[x >> 1] = 0; visits[this.head(x)] = 0; }
    const dev = this.deviation(len, up, down), way = this.astray(this.azimuth(la / len, lo / len)); // direzione: dove sta il centro del giro
    const score = this.rate(dev, rep, road, len) + Math.min(cross, 8) * 0.05 - (touched ? 0.15 + Math.min(touched, 3) * 0.05 : 0) + way;
    const key = `${Math.round(len)}/${mix}`, old = this.pool.get(key);
    if (!old || score < old.score) this.pool.set(key, { pts, legs, arcs, len, up, down, road, rep, dev, score, way, touched, beside: 0, plain });
    else if (plain) old.plain = true;
  }

  /** Aggiunge un punto nel buco fra i tratti `before` e `after`. Guarda tutti i punti della zona insieme e prova davvero il
   *  migliore di ogni direzione, più le due cime o rifugi migliori. false se è finito il tempo */
  private insert(ptsA: number[], before: number[][], ptsB: number[], after: number[][]): boolean {
    const { C, fwd, bwd, used } = this, a = ptsA.length ? ptsA[ptsA.length - 1] : this.S, b = ptsB.length ? ptsB[0] : this.S;
    const fixed = [...before, ...after].flat(), f0 = this.sum(fixed);
    let r0 = 0;
    this.avoidOthers();
    for (const x of fixed) { if (used[x >> 1] === 1) r0 += C.len[x >> 1]; used[x >> 1] = 1; }
    if (!fwd.run(a, false, used, 4, this.maxCost, this.stopAt) || !bwd.run(b, true, used, 4, this.maxCost, this.stopAt)) return false;
    const GOAL = 16, bestQ = new Int32Array(18), bestS = new Float64Array(18).fill(Infinity); // 16 settori e 2 posti per le mete
    for (let q = 0; q < C.n; q++) {
      if (!fwd.done[q] || !bwd.done[q] || q === a || q === b) continue;
      // arriva e riparte dalla stessa parte: è una coda, conta solo se lì si vuole andare
      if (!this.keep[q] && fwd.P[q] >> 1 === bwd.P[q] >> 1) continue;
      const len = f0.len + fwd.L[q] + bwd.L[q], up = f0.up + fwd.U[q] + bwd.U[q], down = f0.down + fwd.W[q] + bwd.W[q];
      const s = this.rate(this.deviation(len, up, down), 2 * (r0 + fwd.R[q] + bwd.R[q]), f0.road + fwd.O[q] + bwd.O[q], len) + this.wrongWay[q] * 0.5;
      const k = this.sector[q]; if (s < bestS[k]) { bestS[k] = s; bestQ[k] = q; }
      if (this.isGoal[q]) {
        if (s < bestS[GOAL]) { bestS[GOAL + 1] = bestS[GOAL]; bestQ[GOAL + 1] = bestQ[GOAL]; bestS[GOAL] = s; bestQ[GOAL] = q; }
        else if (s < bestS[GOAL + 1]) { bestS[GOAL + 1] = s; bestQ[GOAL + 1] = q; }
      }
    }
    bestS.forEach((s, k) => { const q = bestQ[k]; if (s < Infinity) this.consider([...ptsA, q, ...ptsB], [...before, fwd.path(q, false), bwd.path(q, true), ...after]); });
    return true;
  }

  private avoidOthers() { this.used.fill(0); for (const f of this.others) for (const x of f.arcs) this.used[x >> 1] = 2; }

  /** Un punto a metà strada in ogni direzione, e da lì il rientro migliore */
  private explore(rounds: number) {
    if (this.others.length) { this.avoidOthers(); if (!this.home.run(this.S, false, this.used, 4, this.maxCost * 4, this.stopAt)) return; }
    const { home, sector, ask } = this, all: number[] = [];
    for (let i = 0; i < this.C.n; i++) if (i !== this.S && home.done[i]) all.push(i);
    let pick = all.filter(i => home.D[i] > ask.time * 0.1 && home.D[i] < ask.time * 0.42 * this.wide);
    if (pick.length < 12) pick = all;
    const bySector = Array.from({ length: 16 }, () => [] as number[]);
    for (const i of pick) bySector[sector[i]].push(i);
    // A salti di 5 settori su 16, per guardare subito da tutte le parti; con una direzione si comincia da lì
    const full = bySector.map((_, i) => bySector[(i * 5) % 16]).filter(x => x.length);
    if (!full.length) return;
    if (ask.direction !== undefined) full.sort((x, y) => this.wrongWay[x[0]] - this.wrongWay[y[0]]);
    const goals = this.goalV.filter(v => home.done[v]);
    for (let i = 0; i < rounds && performance.now() < this.stopAt; i++) {
      const from = full[i % full.length], p = goals.length && i % 2 ? goals[(i >> 1) % goals.length] : from[this.rnd(from.length)];
      if (!this.insert([p], [home.path(p, false)], [], []) || (i >= 5 && i % 3 === 2 && this.enough())) break;
    }
  }

  /** Dai migliori si toglie un punto e si cerca di nuovo il posto giusto, o se ne aggiunge uno */
  private repair() {
    for (let i = 0, still = 0, last = Infinity; i < 80 && performance.now() < this.stopAt; i++) {
      if (i % 4 === 0 && this.enough()) break;
      const top = this.ranked().slice(0, 14); if (!top.length) break;
      if (top[0].score < last - 0.005) { last = top[0].score; still = 0; } else if (++still > 24) break; // non migliora più
      const f = top[Math.min(this.rnd(top.length), this.rnd(top.length))], n = f.pts.length;
      const free = f.pts.flatMap((v, k) => (this.isVia[v] ? [] : [k]));
      if (free.length && (this.rnd(10) < 6 || n >= 3 + this.viaV.length)) {
        const k = free[this.rnd(free.length)];
        this.insert(f.pts.slice(0, k), f.legs.slice(0, k), f.pts.slice(k + 1), f.legs.slice(k + 2));
      } else {
        const k = this.rnd(n + 1);
        this.insert(f.pts.slice(0, k), f.legs.slice(0, k), f.pts.slice(k), f.legs.slice(k + 1));
      }
    }
  }

  /** Ordine dei posti obbligati (tutti: sono al massimo 5), giri che li toccano e, se avanza strada, un punto in più */
  private viaTours() {
    const { fwd, used, S, ask, stopAt } = this, ids = [S, ...this.viaV];
    const cost = ids.map(v => { fwd.run(v, false, null, 1, Infinity, stopAt); return ids.map(w => fwd.D[w]); });
    const orders: { o: number[]; c: number }[] = [];
    const walk = (o: number[], left: number[], c: number) => {
      const last = o.length ? o[o.length - 1] : 0;
      if (!left.length) { orders.push({ o, c: c + cost[last][0] }); return; }
      for (const x of left) walk([...o, x], left.filter(y => y !== x), c + cost[last][x]);
    };
    walk([], this.viaV.map((_, i) => i + 1), 0);
    orders.sort((x, y) => x.c - y.c);
    /** Giro in quell'ordine; `pen`: quanto costano di più le vie già fatte, qui o nei giri `avoid` */
    const tour = (pts: number[], pen: number, avoid: number[][] = [], costs = this.C.cost) => {
      used.fill(0);
      for (const x of avoid.flat()) used[x >> 1] = 1;
      const legs: number[][] = []; let at = S;
      for (const v of [...pts, S]) {
        if (!fwd.run(at, false, used, pen, Infinity, stopAt, v, costs) || !fwd.done[v]) return null;
        const p = fwd.path(v, false); for (const x of p) used[x >> 1] = 1;
        legs.push(p); at = v;
      }
      return legs;
    };
    for (const { o } of orders.slice(0, 6)) {
      const pts = o.map(x => ids[x]), short = tour(pts, 1, [], this.C.plain), loop = tour(pts, 4), mid = tour(pts, 1.8);
      const other = loop && tour(pts, 4, loop), third = other && tour(pts, 4, [...loop, ...other]); // altre vie per gli stessi posti
      if (short) this.consider(pts, short, true);
      for (const legs of [mid, loop, other, third]) if (legs) this.consider(pts, legs);
      if (performance.now() > stopAt) break;
      if (!loop || !short) continue;
      const s = this.sum(short.flat());
      if ((ask.km && s.len / 1000 > ask.km * 1.02) || (ask.hours && walkSeconds(s.len, s.up, s.down) > ask.time * 1.02)) continue; // non avanza strada
      for (let k = 0; k < loop.length; k++) if (!this.insert(pts.slice(0, k), loop.slice(0, k), pts.slice(k), loop.slice(k + 1))) break;
      if (this.enough()) break;
    }
  }

  /** I primi tre diversi fra loro, dal migliore; `best`: solo se vicinissimi alla richiesta e quasi senza metri rifatti */
  protected different(best = false): Found[] {
    const sel: Found[] = [];
    for (const f of this.ranked().slice(0, 400)) {
      if (performance.now() > this.stopAt) break;
      if (best && (f.dev > 0.08 || f.way >= 0.15 || f.road > f.len * this.roads.limit || f.rep >= f.len * 0.12)) continue;
      if (this.shown(f) || sel.some(o => this.same(o, f))) continue;
      this.refine(f);
      if (best && f.rep + f.beside >= f.len * 0.12) continue;
      sel.push(f); if (sel.length === OUT) break;
    }
    return sel;
  }

  /** Tre giri belli e diversi, e almeno uno per una cima o un rifugio preferito se ce ne sono: inutile cercare ancora */
  private enough(): boolean {
    const sel = this.different(true);
    return sel.length === OUT && (!this.goalV.length || sel.some(x => x.touched > 0));
  }

  /** Lo stesso giro: per i pezzi in comune, che si contano in fretta, o a vista */
  same(x: Found, y: Found) {
    let common = 0;
    for (const a of x.arcs) this.count[a >> 1] = 1;
    for (const a of y.arcs) if (this.count[a >> 1]) { common += this.C.len[a >> 1]; this.count[a >> 1] = 0; }
    for (const a of x.arcs) this.count[a >> 1] = 0;
    if (common >= SAME * Math.min(x.len - x.rep / 2, y.len - y.rep / 2)) return true;
    this.refine(x); this.refine(y);
    return alike(x.trace!, y.trace!);
  }

  /** Le misure che costano di più, solo per i migliori: dove passa e quanto va accanto a sé stesso */
  refine(f: Found) {
    if (f.trace) return;
    const cells: number[] = [], metres: number[] = [], near = new Set<number>(), done = new Set<number>();
    let total = 0, last = NaN;
    for (const x of f.arcs) {
      const c = x >> 1; if (done.has(c)) continue; done.add(c);
      const p = this.along(c), n = p.x.length;
      for (let k = 0; k < n; k++) {
        const i = x & 1 ? n - 1 - k : k, cell = cellAt(p.x[i], p.y[i]);
        total += p.w;
        if (cell === last) { metres[metres.length - 1] += p.w; continue; }
        cells.push(last = cell); metres.push(p.w);
        for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) near.add(cell + r * 1e6 + q);
      }
    }
    f.trace = { cells, metres, total, near };
    f.beside = this.beside(f.arcs);
    f.score += (f.beside * 1.2) / f.len;
  }

  /** Già mostrato, o pezzo di un giro già mostrato, o il contrario */
  shown(f: Found) {
    if (!this.ask.shown.length) return false;
    this.refine(f);
    const { near, total } = f.trace!;
    return this.ask.shown.some(s => (s.cells.filter(c => near.has(c)).length / s.cells.length) * s.len >= SAME * Math.min(s.len, total));
  }

  /** Punti lungo un pezzo del nocciolo, circa uno ogni 20 m: posizione, direzione e metri che ognuno rappresenta */
  private along(c: number) {
    if (this.dots[c]) return this.dots[c];
    const { g, A, C } = this, X: number[] = [], Y: number[] = [], x: number[] = [], y: number[] = [], dx: number[] = [], dy: number[] = [];
    for (let k = C.pieceStart[c]; k < C.pieceStart[c + 1]; k++) {
      const p = C.piece[k] >> 1, back = C.piece[k] & 1;
      for (const q of sliceCoords(g, A.edge[p], back ? A.t1[p] : A.t0[p], back ? A.t0[p] : A.t1[p])) { X.push(q[1] * KX); Y.push(q[0] * metersPerDeg); }
    }
    let total = 0; for (let k = 1; k < X.length; k++) total += Math.hypot(X[k] - X[k - 1], Y[k] - Y[k - 1]);
    const n = Math.max(1, Math.round(total / DOT)), w = total / n;
    for (let k = 1, at = w / 2; k < X.length; k++) {
      const ex = X[k] - X[k - 1], ey = Y[k] - Y[k - 1], d = Math.hypot(ex, ey);
      for (; at < d && x.length < n; at += w) { x.push(X[k - 1] + (ex * at) / d); y.push(Y[k - 1] + (ey * at) / d); dx.push(ex / d); dy.push(ey / d); }
      at -= d;
    }
    return (this.dots[c] = { x, y, dx, dy, w });
  }

  /** Metri fatti accanto a un altro pezzo dello stesso giro, a meno di 40 m e nella stessa direzione (o contraria). I tornanti
   *  non contano: lungo il giro devono distare almeno 600 m. I tratti rifatti uguali sono già contati a parte. */
  private beside(arcs: number[]): number {
    const { count } = this, x: number[] = [], y: number[] = [], dx: number[] = [], dy: number[] = [], w: number[] = [], pos: number[] = [], again: boolean[] = [];
    let total = 0;
    for (const a of arcs) count[a >> 1]++;
    for (const a of arcs) {
      const p = this.along(a >> 1), n = p.x.length;
      for (let k = 0; k < n; k++) {
        const i = a & 1 ? n - 1 - k : k;
        x.push(p.x[i]); y.push(p.y[i]); dx.push(p.dx[i]); dy.push(p.dy[i]); w.push(p.w); again.push(count[a >> 1] > 1); pos.push(total); total += p.w;
      }
    }
    for (const a of arcs) count[a >> 1] = 0;
    const cells = new Map<number, number[]>();
    for (let i = 0; i < x.length; i++) if (!again[i]) { const k = cellAt(x[i], y[i]), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
    const close = (i: number) => {
      const cell = cellAt(x[i], y[i]);
      for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) for (const j of cells.get(cell + r * 1e6 + q) ?? []) {
        const gap = Math.abs(pos[i] - pos[j]);
        if (Math.min(gap, total - gap) > RING_M && Math.hypot(x[i] - x[j], y[i] - y[j]) < BESIDE_M && Math.abs(dx[i] * dx[j] + dy[i] * dy[j]) > 0.8) return true;
      }
      return false;
    };
    let run = 0, sum = 0; // meno di 60 m di fila è un incrocio, non un sentiero parallelo
    for (let i = 0; i <= x.length; i++) {
      if (i < x.length && !again[i] && close(i)) run += w[i]; else { if (run >= 60) sum += run; run = 0; }
    }
    return sum;
  }
}

// ---------------------------------------------------------------- richiesta e risposta

export interface Place { snap: Snap; /** dove mettere la tappa */ at: [number, number] }
export interface NamedPlace { name: string; snap: Snap; /** posti dove si dorme: la tappa va messa qui, non sul sentiero */ at?: [number, number] }
export interface Zone { g: TrailGraph; A: Area; C: Core; ok: Uint8Array; req: LoopRequest; ask: Ask; start: Place; vias: Place[]; goals: NamedPlace[]; maker: StopMaker; beds?: NamedPlace[] }

/** Che cosa è permesso con il grado chiesto, e come si aggancia un punto ai sentieri permessi */
function rules(g: TrailGraph, req: Pick<LoopRequest, 'maxSac' | 'ferrata'>) {
  const ok = Uint8Array.from({ length: 256 }, (_, a) => (attrSac(a) <= req.maxSac && (req.ferrata || attrKind(a) !== 4) ? 1 : 0));

  // Aggancio come nel pianificatore (snapStops). Se il tratto più vicino è vietato si prende il più vicino permesso, e la
  // tappa va messa lì sopra: dal punto toccato il pianificatore tornerebbe sul tratto vietato. `moved`: di quanto si può spostare
  const { of, main } = connected(g), allowed = (e: number) => ok[g.attr[e]] === 1;
  const place = (p: [number, number], max: number, moved: number): Place | null => {
    let s = nearTrail(g, p, max);
    if (s && of[g.from[s.edge]] !== main) s = nearTrail(g, p, max, main);
    if (s && allowed(s.edge)) return { snap: s, at: p };
    const other = s && nearTrail(g, p, max, main, allowed);
    return other && other.dist - s!.dist <= moved ? { snap: other, at: [other.lat, other.lon] } : null;
  };
  return { ok, main, allowed, place };
}

/** Punti di cui serve la quota (`anchorEle`) per rispettare la quota massima: un incrocio e la partenza sul sentiero; null: qui non ci sono sentieri */
export function loopAnchor(g: TrailGraph, req: Pick<LoopRequest, 'start' | 'maxSac' | 'ferrata'>): [[number, number], [number, number]] | null {
  const s = rules(g, req).place(req.start, FAR_TRAIL_M, Infinity)?.snap;
  return s ? [[g.vLat[g.from[s.edge]] / 1e6, g.vLon[g.from[s.edge]] / 1e6], [s.lat, s.lon]] : null;
}

/** Richiesta letta: partenza, posti obbligati e mete agganciati ai sentieri. `why`: perché non si può nemmeno cercare.
 *  goalReach: di quanto le mete possono stare più lontane che in un giro di un giorno */
export function readRequest(g: TrailGraph, req: LoopRequest, goalReach = 1) {
  const { ok, main, allowed, place } = rules(g, req);
  const start = place(req.start, FAR_TRAIL_M, Infinity);
  if (!start) return { why: nearTrail(g, req.start, FAR_TRAIL_M) ? 'isolated' as const : 'no-trail' as const };
  const ceiling = req.maxEle !== undefined && req.anchorEle ? { max: req.maxEle, anchor: req.anchorEle[0], start: req.anchorEle[1] } : undefined;
  if (ceiling && ceiling.start > ceiling.max - ELE_MARGIN_M) return { why: 'too-high' as const };
  const found = req.via.slice(0, MAX_VIA).map(p => place(p, NEAR_TRAIL_M, MOVED_VIA_M));
  const lost = found.flatMap((v, i) => (v ? [] : [i]));
  if (lost.length) return { why: 'via-too-far' as const, unreachableVia: lost };
  const vias = found as Place[];

  // Tempo previsto del giro, da quello che è stato chiesto
  const positive = (x?: number) => (x && x > 0 ? x : undefined), km = positive(req.km), up = positive(req.up), hours = positive(req.hours);
  const pace = positive(req.pace) ?? 1, guessKm = km ?? (up ? up / 90 : 8), guessUp = up ?? guessKm * 55;
  const time = hours ? (hours * 3600) / pace : walkSeconds(guessKm * 1000, guessUp, guessUp);
  const ask: Ask = { km, up, hours, pace, time, guessKm, roads: ROADS[req.roads] ? req.roads : 'some', direction: req.direction, shown: (req.skip ?? []).map(parseKey) };

  // Cime e rifugi: solo quelli a portata e vicini a un sentiero permesso, sparsi per distanza
  const reachM = (time / 3600) * 4000 * 0.45 * goalReach;
  let goals: NamedPlace[] = (req.prefer ?? []).map(p => ({ ...p, m: flatM(req.start[0], req.start[1], p.lat, p.lon) }))
    .filter(p => p.m < reachM && p.m > 150).sort((x, y) => x.m - y.m || (x.name < y.name ? -1 : 1))
    .flatMap(p => { const snap = snapToTrail(g, p.lat, p.lon, 100, main, allowed); return snap ? [{ name: p.name, snap }] : []; });
  if (goals.length > MAX_GOALS) goals = Array.from({ length: MAX_GOALS }, (_, i) => goals[Math.floor((i * goals.length) / MAX_GOALS)]);

  return { ok, start, vias, ask, goals, ceiling, place };
}

export function generateLoops(g: TrailGraph, req: LoopRequest): LoopAnswer {
  const t0 = performance.now(), budget = req.budgetMs ?? LOOP_BUDGET_MS;
  const answer = (a: Omit<LoopAnswer, 'ms'>): LoopAnswer => ({ ...a, ms: performance.now() - t0 });
  const read = readRequest(g, req);
  if ('why' in read) return answer({ loops: [], ...read });
  const { ok, start, vias, ask, goals, ceiling } = read, { up, km, hours, time } = ask;
  const spots = [start.snap, ...vias.map(v => v.snap), ...goals.map(x => x.snap)];
  /** Quanto il primo giro è lontano dalla richiesta; un andata e ritorno con un anellino in fondo non è un giro */
  const gap = ({ loops: [p] }: LoopAnswer) => (p ? Math.max(0, ...Object.values(p.off).map(Math.abs)) + Math.max(0, p.repeatedM / p.lengthM - MOSTLY_BACK) : Infinity);
  const fine = up && (km || hours) ? 0.5 : 0.15; // due misure insieme: spesso il terreno non le dà, e più lontano non cambia
  /** Cime e rifugi possono stare più in su della prima zona: se sono stati chiesti si va a vedere */
  const reached = (a: LoopAnswer) => !goals.length || a.loops.some(p => p.goals.length);
  let result: LoopAnswer = { loops: [], why: 'nothing', ms: 0 };
  for (let w = 0; w < WIDE.length; w++) {
    if (w && performance.now() > t0 + budget * 0.4) break;
    if (w >= WIDE_USUAL && (gap(result) <= 1 || ask.shown.length)) break;
    const A = buildArea(g, ok, spots, vias.length, time * 0.62 * WIDE[w], t0 + budget * 0.35, ceiling);
    if (A.lost.length) return answer({ loops: [], why: 'via-too-far', unreachableVia: A.lost });
    if (A.spot[0] < 0) break; // tempo finito mentre si leggeva la zona
    const C = buildCore(A, [...new Set(A.spot)].filter(v => v >= 0), ROADS[ask.roads]);
    if (!C.len.length) { if (!w) result.why = 'isolated'; if (A.closed) break; continue; }
    const search = new LoopSearch(g, A, C, ask, vias.length, WIDE[w], t0 + budget * (w ? 0.8 : 0.6));
    search.run();
    const r = choose(search, { g, A, C, ok, req, ask, start, vias, goals, maker: new StopMaker(g, A) }, t0, budget);
    if (!result.loops.length || gap(r) < gap(result) - 0.02 || (!reached(result) && reached(r) && gap(r) <= fine)) result = r;
    if (A.closed || result.minimum || (gap(result) <= fine && reached(result))) break;
  }
  return answer(result);
}

/** I tre giri da mostrare: dal più bello, diversi fra loro, e solo se il pianificatore li sa rifare */
export function choose(search: LoopSearch, z: Zone, t0: number, budget: number): LoopAnswer {
  const minimum = search.minimum(), again = z.ask.shown.length > 0;
  // «Altre proposte»: finiti i giri come quello chiesto, meglio dirlo che mostrare avanzi
  const leftover = (f: Found) => again && ((f.dev > 0.3 && !minimum) || (f.rep + f.beside > f.len * MOSTLY_BACK && !z.vias.length));
  const loops: { p: LoopProposal; f: Found }[] = [], list = search.best(t0 + budget * 0.7);
  let slowest = 0, failed = 0;
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (loops.length === OUT || (loops.length && f.score > loops[0].f.score + 1)) break;
    const now = performance.now();
    if (now + slowest * 1.2 > t0 + budget) break;
    if ((f.meets ?? 0) > MAX_MEETS || loops.some(o => search.same(o.f, f)) || search.shown(f)) continue;
    search.refine(f);
    if (leftover(f)) continue;
    const p = propose(z, f);
    slowest = Math.max(slowest, performance.now() - now);
    if (p) loops.push({ p, f });
    // I più belli chiedono tutti troppe tappe: si passa subito alle vie che il pianificatore farebbe da sé
    else if (++failed === 8 && !loops.length) list.splice(i + 1, 0, ...list.filter(x => x.plain));
  }
  loops.sort((x, y) => Number(y.p.good) - Number(x.p.good) || x.f.score - y.f.score);
  const why = z.A.closed && !search.pool.size ? 'isolated' as const : list.length && list.every(f => (f.meets ?? 0) > MAX_MEETS) ? 'crossings' as const : 'nothing' as const;
  return { loops: loops.map(x => x.p), ...(loops.length ? {} : { why }), ...(minimum ? { minimum } : {}), ms: 0 };
}

function propose({ A, C, ok, req, ask, start, vias, goals, maker, beds = [] }: Zone, f: Found): LoopProposal | null {
  const seq: number[] = [], from: number[] = []; // from: primo pezzo di ogni arco
  for (const x of f.arcs) {
    from.push(seq.length);
    const c = x >> 1, s = C.pieceStart[c], e = C.pieceStart[c + 1];
    if (x & 1) for (let k = e - 1; k >= s; k--) seq.push(C.piece[k] ^ 1); else for (let k = s; k < e; k++) seq.push(C.piece[k]);
  }
  // Tappe obbligate: posti chiesti e, con il loro nome, cime e rifugi toccati
  const heads = seq.map(x => (x & 1 ? A.a[x >> 1] : A.b[x >> 1])), at = (v: number) => heads.indexOf(v) + 1;
  // Le notti prima di tutto: dal rifugio si può passare anche un altro giorno
  const nights = f.nights ?? [], fixed: FixedStop[] = nights.map(n => ({ i: from[n.arc], at: n.bed < 0 ? vias[-n.bed - 1].at : beds[n.bed].at!, ...(n.bed < 0 ? {} : { name: beds[n.bed].name }), night: true }));
  const slept = (v: number) => nights.some(n => A.spot[n.bed < 0 ? -n.bed : A.spot.length - beds.length + n.bed] === v), names = new Set<string>();
  for (let i = 0; i < vias.length; i++) {
    const v = A.spot[1 + i], k = v === A.spot[0] ? 0 : at(v);
    if (slept(v)) continue;
    if (!k) { if (v === A.spot[0]) continue; return null; }
    const name = (req.prefer ?? []).find(p => flatM(p.lat, p.lon, req.via[i][0], req.via[i][1]) < 60)?.name;
    fixed.push({ i: k, at: vias[i].at, ...(name ? { name } : {}) });
  }
  goals.forEach(({ name, snap }, i) => {
    const v = A.spot[1 + vias.length + i], k = v < 0 || slept(v) ? 0 : at(v); if (!k) return;
    names.add(name);
    if (names.size <= NAMED_GOALS && !fixed.some(o => o.i === k || o.name === name)) fixed.push({ i: k, at: [snap.lat, snap.lon], name });
  });
  fixed.sort((x, y) => x.i - y.i);
  const made = maker.make(seq, start.at, fixed.filter(x => x.i < seq.length), ok, nights.length ? TRIP_MAX_STOPS : LOOP_MAX_STOPS);
  if (!made) return null;

  // Da qui solo i numeri del pianificatore
  const coords: [number, number][] = [], parts: RouteResult['parts'] = [];
  let lengthM = 0, upM = 0, downM = 0, seconds = 0;
  const days: LoopDay[] = [];
  for (const [i, leg] of made.legs.entries()) {
    if (!i || made.stops[i].night) days.push({ lengthM: 0, upM: 0, downM: 0, seconds: 0 });
    const day = days[days.length - 1];
    day.lengthM += leg.lengthM; day.upM += leg.upM; day.downM += leg.downM; day.seconds += leg.seconds * ask.pace;
    lengthM += leg.lengthM; upM += leg.upM; downM += leg.downM; seconds += leg.seconds * ask.pace;
    for (let i = coords.length ? 1 : 0; i < leg.coords.length; i++) coords.push(leg.coords[i]);
    for (const x of leg.parts) {
      const last = parts[parts.length - 1];
      if (last && last.attr === x.attr && last.ref === x.ref) last.lengthM += x.lengthM; else parts.push({ ...x });
    }
  }
  // La ricerca conta gli incroci ai bivi: qui si vedono anche i ponti e i sentieri che si incrociano senza bivio
  if (nights.length && crossingsOf(coords) > MAX_MEETS) return null;
  const metres = (is: (attr: number) => boolean) => parts.reduce((s, x) => s + (is(x.attr) ? x.lengthM : 0), 0);
  // Di più giorni si chiede quanto fare al giorno: lo scarto è quello della media, e `good` guarda ogni giorno
  const offOf = (d: LoopDay, n: number): LoopProposal['off'] => ({
    ...(ask.km ? { km: d.lengthM / n / 1000 / ask.km - 1 } : {}), ...(ask.up ? { up: d.upM / n / ask.up - 1 } : {}),
    ...(ask.hours ? { hours: d.seconds / n / 3600 / ask.hours - 1 } : {}),
  });
  const repeatedM = Math.min(lengthM, f.rep + f.beside), off = offOf({ lengthM, upM, downM, seconds }, days.length);
  const near = days.length > 1 ? days.every(d => Object.values(offOf(d, 1)).every(x => Math.abs(x) <= GOOD_DAY)) : Object.values(off).every(x => Math.abs(x) <= GOOD_OFF);
  return {
    key: traceKey(f.trace!), coords, lengthM, upM, downM, seconds,
    maxSac: Math.max(0, ...parts.map(x => attrSac(x.attr))),
    unknownSacM: metres(a => !attrSac(a) && (attrKind(a) === 0 || attrKind(a) === 4)),
    ferrata: parts.some(x => attrKind(x.attr) === 4),
    repeatedM, roadM: metres(isRoad), asphaltM: metres(isAsphalt), parts, off,
    good: near && repeatedM < lengthM * GOOD_BACK,
    goals: [...names], stops: made.stops, profile: made.profile, ...(nights.length ? { days } : {}),
  };
}

// ---------------------------------------------------------------- tappe

type FixedStop = { i: number; at: [number, number]; name?: string; night?: boolean };
interface Pos { /** pezzo della sequenza */ i: number; /** frazione nel verso di marcia; 0 = all'inizio del pezzo */ t: number; at?: [number, number]; name?: string; night?: boolean }

/** Le poche tappe tra cui findRoute rifà il giro. Da ogni tappa si allarga la ricerca finché la via più rapida è quella del
 *  giro: dove smette di esserlo serve una tappa, messa in mezzo al sentiero perché non ci siano dubbi su quale sia. */
export class StopMaker {
  private D: Float64Array; private stamp: Int32Array; private tie: Int32Array; private heap = new Heap(4096); private run = 0;
  private g: TrailGraph; private A: Area; private max = LOOP_MAX_STOPS;
  constructor(g: TrailGraph, A: Area) { this.g = g; this.A = A; this.D = new Float64Array(A.n); this.stamp = new Int32Array(A.n); this.tie = new Int32Array(A.n); }

  make(seq: number[], start: [number, number], fixed: FixedStop[], ok: Uint8Array, max: number): { stops: LoopProposal['stops']; legs: RouteResult[]; profile: TrailProfile } | null {
    this.max = max;
    for (const profile of ['hike', 'alpine'] as const) {
      const pos = this.choose(seq, fixed, profile); if (!pos) continue;
      const r = this.verify(seq, start, pos, profile, ok);
      if (r) return { ...r, profile };
    }
    return null;
  }

  private choose(seq: number[], fixed: FixedStop[], profile: TrailProfile): Pos[] | null {
    const { A, D, stamp, tie, heap } = this, N = seq.length;
    const pen = Float64Array.from({ length: 256 }, (_, a) => profilePenalty(a, profile));
    const cost = (x: number) => { const p = x >> 1, r = x & 1; return walkSeconds(A.len[p], r ? A.down[p] : A.up[p], r ? A.up[p] : A.down[p]) * pen[A.attr[p]]; };
    const head = (x: number) => (x & 1 ? A.a[x >> 1] : A.b[x >> 1]), tail = (x: number) => (x & 1 ? A.b[x >> 1] : A.a[x >> 1]);
    const out: Pos[] = [];
    let cur: Pos = { i: 0, t: 0 }, nextFixed = 0;
    while (out.length < this.max) {
      const goal = nextFixed < fixed.length ? fixed[nextFixed].i : N; // si deve arrivare all'inizio del pezzo `goal`
      if (goal > cur.i) {
        const run = ++this.run, seen = -run, x0 = seq[cur.i]; heap.n = 0;
        const reach = (v: number, d: number) => {
          if (stamp[v] === run) return;
          if (stamp[v] === seen && Math.abs(d - D[v]) < 0.01) tie[v] = run; // due vie uguali: non si sa quale prenderebbe
          else if (stamp[v] !== seen || d < D[v]) tie[v] = 0;
          if (stamp[v] !== seen || d < D[v]) { stamp[v] = seen; D[v] = d; heap.push(d, v); }
        };
        let along: number, k: number; // il giro è giusto fino all'inizio del pezzo k, a costo `along`
        if (cur.t === 0) { reach(tail(x0), 0); along = 0; k = cur.i; }
        else { reach(tail(x0), cost(x0 ^ 1) * cur.t); reach(head(x0), cost(x0) * (1 - cur.t)); along = cost(x0) * (1 - cur.t); k = cur.i + 1; }
        let bad = -1; // costo vero, più basso, dell'incrocio dove il giro smette di essere la via più rapida
        const ahead = () => {
          for (;;) {
            const v = k < N ? tail(seq[k]) : head(seq[N - 1]);
            if (stamp[v] !== run) return true;
            if (D[v] < along - 1e-3 || tie[v] === run) { bad = D[v]; return false; }
            if (k >= goal) return false;
            along += cost(seq[k]); k++;
          }
        };
        while (heap.n) { const v = heap.pop(); if (stamp[v] === run) continue; stamp[v] = run; if (!ahead()) break;
          const d = D[v];
          for (let q = A.adjStart[v]; q < A.adjStart[v + 1]; q++) { const x = A.adj[q]; reach(head(x), d + cost(x)); }
        }
        if (bad < 0 && k < goal) return null;
        if (bad >= 0) {
          // Tappa sul pezzo prima (k - 1): né così avanti che convenga arrivarci dall'altra parte, né così indietro che convenga ripartire al contrario
          const j = k - 1, x = seq[j], c = cost(x), cr = cost(x ^ 1), t0 = j === cur.i ? cur.t : 0, before = j === cur.i ? 0 : along - c;
          if (c + cr <= 0) return null;
          const hi = Math.min(1, (bad - before + cr + t0 * c) / (c + cr)), lo = Math.max(t0, (c - (bad - before)) / (c + cr));
          const t = lo < hi ? (lo + hi) / 2 : hi;
          // Costo lungo il giro a cui metterla, qualche secondo prima del punto in cui le due vie si equivalgono
          const from = cur.t * cost(x0), limit = before + (hi - t0) * c;
          let w = Math.min(before + (t - t0) * c, limit - Math.min(5, limit / 10)) + from, i = cur.i;
          while (i < j && w > cost(seq[i])) w -= cost(seq[i++]);
          const next: Pos = { i, t: Math.min(1, Math.max(0, w / (cost(seq[i]) || 1))) };
          if (!(limit > 0) || (next.i === cur.i && next.t <= cur.t + 1e-6)) return null;
          out.push(cur = next);
          continue;
        }
      }
      if (goal === N) return out;
      const f = fixed[nextFixed++];
      out.push(cur = { i: f.i, t: 0, at: f.at, name: f.name, night: f.night });
    }
    return null;
  }

  private verify(seq: number[], start: [number, number], pos0: Pos[], profile: TrailProfile, ok: Uint8Array) {
    const { A, g } = this, N = seq.length, L = new Float64Array(N + 1), U = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) { const p = seq[i] >> 1; L[i + 1] = L[i] + A.len[p]; U[i + 1] = U[i] + (seq[i] & 1 ? A.down[p] : A.up[p]); }
    const sum = (S: Float64Array, p: Pos) => S[p.i] + (p.i < N ? (S[p.i + 1] - S[p.i]) * p.t : 0);
    const point = (p: Pos): [number, number] => {
      if (p.at) return p.at;
      const x = seq[p.i], q = x >> 1, f = x & 1 ? 1 - p.t : p.t;
      return pointAt(edgeCoords(g, A.edge[q]), A.t0[q] + (A.t1[q] - A.t0[q]) * f);
    };
    let pos = pos0;
    for (let round = 0; round < 3; round++) {
      if (pos.length + 1 > this.max) return null;
      const pts = [start, ...pos.map(point), start], { legs } = routeStops(g, pts, profile);
      const marks: Pos[] = [{ i: 0, t: 0 }, ...pos, { i: N, t: 0 }], wrong: number[] = [];
      legs.forEach((leg, i) => {
        // stessi numeri, stessi incroci nello stesso ordine e niente di vietato
        const end = marks[i + 1].t > 0 ? marks[i + 1].i : marks[i + 1].i - 1;
        for (let k = marks[i].i + 1, c = 0; leg && k <= end; k++) {
          const v = seq[k] & 1 ? A.b[seq[k] >> 1] : A.a[seq[k] >> 1]; if (v >= A.real) continue; // punto in mezzo a un tratto
          while (c < leg.coords.length && !(Math.abs(leg.coords[c][0] - A.lat[v]) < 1e-7 && Math.abs(leg.coords[c][1] - A.lon[v]) < 1e-7)) c++;
          if (c === leg.coords.length) { wrong.push(i); return; }
        }
        const l = sum(L, marks[i + 1]) - sum(L, marks[i]), u = sum(U, marks[i + 1]) - sum(U, marks[i]);
        if (!leg || Math.abs(leg.lengthM - l) > 3 + l * 0.002 || Math.abs(leg.upM - u) > 3 + u * 0.01 || leg.parts.some(x => x.lengthM > 0.01 && !ok[x.attr])) wrong.push(i);
      });
      if (!wrong.length) return { stops: [start, ...pos.map(point)].map((p, i) => ({ lat: p[0], lng: p[1], ...(i && pos[i - 1].name ? { name: pos[i - 1].name } : {}), ...(i && pos[i - 1].night ? { night: true } : {}) })), legs: legs as RouteResult[] };
      // La rete intera ha una scorciatoia che la zona non vede: una tappa in più a metà del tratto
      const more: Pos[] = [];
      for (const i of wrong) {
        const half = (sum(L, marks[i]) + sum(L, marks[i + 1])) / 2;
        let k = marks[i].i; while (k < N - 1 && L[k + 1] < half) k++;
        const t = (half - L[k]) / ((L[k + 1] - L[k]) || 1); if (t > 0 && t < 1) more.push({ i: k, t });
      }
      if (!more.length) return null;
      pos = [...pos, ...more].sort((x, y) => x.i - y.i || x.t - y.t);
    }
    return null;
  }
}

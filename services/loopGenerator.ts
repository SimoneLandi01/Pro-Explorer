// Generatore di giri ad anello, senza rete, sulla rete dei sentieri (services/trailGraph.ts).
// Come funziona:
// 1. zona: i sentieri raggiungibili dalla partenza entro circa metà del tempo chiesto, senza mai passare dove è vietato;
// 2. nocciolo: via le code cieche, e i sentieri senza bivi diventano un pezzo solo: resta una rete piccola;
// 3. ricerca: si fissa un punto di svolta e si guardano insieme TUTTI i punti per cui si può rientrare, con le strade già
//    fatte che costano molto di più; si provano davvero i più vicini alla richiesta;
// 4. tappe: le poche che bastano perché il pianificatore, unendole con findRoute, rifaccia la stessa linea. Si controlla
//    con lo stesso calcolo del pianificatore e i numeri mostrati sono i suoi.
import {
  attrKind, attrSac, connected, edgeCoords, NEAR_TRAIL_M, profilePenalty, routeStops, snapToTrail, walkSeconds,
  type RouteResult, type Snap, type TrailGraph, type TrailProfile,
} from './trailGraph.ts';

export interface LoopRequest {
  start: [number, number];
  /** Obiettivi: almeno uno, al massimo due insieme */
  km?: number; up?: number; hours?: number;
  /** Grado SAC massimo, 1..6: divieto, non preferenza */
  maxSac: number;
  ferrata: boolean;
  /** Posti obbligati, 0..5 */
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
   *  sentieri paralleli a meno di 25 m */
  repeatedM: number;
  roadM: number;
  parts: RouteResult['parts'];
  /** Scarto dalla richiesta con il segno: 0.1 = 10% in più */
  off: { km?: number; up?: number; hours?: number };
  /** Entro il 15% su ogni obiettivo e meno del 20% ripetuto */
  good: boolean;
  goals: string[];
  /** Prima = partenza; il rientro all'ultima è sottinteso (anello chiuso dal pianificatore) */
  stops: { lat: number; lng: number; name?: string }[];
  /** Profilo con cui il pianificatore rifà la stessa linea */
  profile: TrailProfile;
}

export interface LoopAnswer {
  loops: LoopProposal[];
  why?: 'no-trail' | 'isolated' | 'via-too-far' | 'nothing';
  /** Posizioni in `via` dei posti che non si raggiungono */
  unreachableVia?: number[];
  /** Quando i soli posti obbligati superano già la richiesta: il giro più corto che li tocca */
  minimum?: { km: number; hours: number };
  ms: number;
}

export const LOOP_BUDGET_MS = 2500;
export const LOOP_MAX_STOPS = 20;
const OUT = 3, SAME = 0.6;             // proposte; oltre il 60% in comune è lo stesso giro
const START_M = 1500;                  // partenza lontana dai sentieri: come il pianificatore
const MAX_AREA = 250_000;              // incroci nella zona, per la memoria del telefono
const FAR_VIA_S = 8 * 3600;            // un posto obbligato oltre 8 ore di sola andata non è un giro
const NAMED_STOPS = 5;
// Costo delle strade nella ricerca e nel voto. Anche con 'any' costano un po' di più: il pianificatore fa lo stesso, e un giro
// che lui non rifarebbe non si può proporre
const ROADS = {
  few: { minor: 1.5, main: 2.5, score: 0.5 },
  some: { minor: 1.25, main: 2, score: 0.25 },
  any: { minor: 1.15, main: 1.8, score: 0 },
};

const crowM = (la1: number, lo1: number, la2: number, lo2: number) =>
  Math.hypot(la1 - la2, (lo1 - lo2) * Math.cos((la1 * Math.PI) / 180)) * 111195;
const bearing = (la0: number, lo0: number, la: number, lo: number) =>
  (Math.atan2((lo - lo0) * Math.cos((la0 * Math.PI) / 180), la - la0) * 180 / Math.PI + 360) % 360;
const angleGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** Coda con priorità su vettori fissi; cresce solo se serve */
class Heap {
  f: Float64Array; v: Int32Array; n = 0;
  constructor(cap = 1024) { this.f = new Float64Array(cap); this.v = new Int32Array(cap); }
  push(f: number, v: number) {
    if (this.n === this.f.length) {
      const F = new Float64Array(this.n * 2), V = new Int32Array(this.n * 2);
      F.set(this.f); V.set(this.v); this.f = F; this.v = V;
    }
    const F = this.f, V = this.v;
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; V[i] = V[p]; i = p; }
    F[i] = f; V[i] = v;
  }
  pop(): number {
    const F = this.f, V = this.v, top = V[0], n = --this.n, lf = F[n], lv = V[n];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1; if (c >= n) break;
      if (c + 1 < n && F[c + 1] < F[c]) c++;
      if (F[c] >= lf) break;
      F[i] = F[c]; V[i] = V[c]; i = c;
    }
    F[i] = lf; V[i] = lv;
    return top;
  }
}

// ---------------------------------------------------------------- zona

/** Rete della zona. I tratti con partenza, posti obbligati o cime sono divisi in quel punto, così le distanze tornano.
 *  Ci sono anche i tratti vietati (ok = 0): servono solo a prevedere che cosa farà findRoute, che non conosce il divieto. */
interface Area {
  n: number; /** da qui in poi: punti aggiunti in mezzo ai tratti */ real: number; lat: Float64Array; lon: Float64Array;
  a: Int32Array; b: Int32Array; edge: Int32Array; t0: Float64Array; t1: Float64Array;
  len: Float64Array; up: Float64Array; down: Float64Array; attr: Uint8Array; ok: Uint8Array;
  adjStart: Int32Array; adj: Int32Array;
  /** incrocio della zona per ogni posto chiesto, -1 se non si raggiunge */
  spot: Int32Array;
  /** la zona è finita prima del limite: da qui non si va oltre */
  closed: boolean;
}

const scratch = new WeakMap<TrailGraph, Int32Array>();

function buildArea(g: TrailGraph, ok: Uint8Array, spots: Snap[], must: number, bound: number, deadline: number): Area {
  let local = scratch.get(g);
  if (!local) scratch.set(g, local = new Int32Array(g.n).fill(-1));
  const { attr, from, to, len, up, down, adj, adjStart, vLat, vLon } = g;
  const nodes: number[] = [], dist: number[] = [], state: number[] = []; // state: 1 = nella zona
  const heap = new Heap(4096);
  const seen = (v: number, d: number) => {
    let i = local![v];
    if (i < 0) { local![v] = i = nodes.length; nodes.push(v); dist.push(Infinity); state.push(0); }
    if (d < dist[i]) { dist[i] = d; heap.push(d, i); }
  };
  const time = (e: number, f: number, back: boolean) => walkSeconds(len[e] * f, (back ? down[e] : up[e]) * f, (back ? up[e] : down[e]) * f);
  const s = spots[0];
  seen(from[s.edge], time(s.edge, s.t, true)); seen(to[s.edge], time(s.edge, 1 - s.t, false));
  // posti obbligati ancora da raggiungere (sul tratto della partenza lo sono già)
  const wait: Snap[] = spots.slice(1, 1 + must).filter(x => x.edge !== s.edge);
  // Del tratto della partenza e di quelli dei posti obbligati servono tutti e due i capi, anche se il tratto è lungo
  let limit = Math.max(bound, time(s.edge, 1, true), time(s.edge, 1, false)), closed = true, laMin = Infinity, laMax = -Infinity, loMin = Infinity, loMax = -Infinity, k = 0;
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
      const e = wait[w].edge; wait.splice(w, 1);
      limit = Math.max(limit, d * 1.15 + 600, d + Math.max(time(e, 1, true), time(e, 1, false)));
    }
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q], e = ad >> 1, r = (ad & 1) === 1;
      if (ok[attr[e]]) seen(r ? from[e] : to[e], d + time(e, 1, r));
    }
  }
  // Tratti vietati dentro la zona, anche in fila (una ferrata ha i suoi incroci)
  for (let i = 0, end = nodes.length; i < nodes.length && nodes.length < end + 50_000; i++) {
    if (!state[i]) continue;
    const v = nodes[i];
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q], e = ad >> 1; if (ok[attr[e]]) continue;
      const w = ad & 1 ? from[e] : to[e];
      if (vLat[w] < laMin || vLat[w] > laMax || vLon[w] < loMin || vLon[w] > loMax) continue;
      if (local[w] < 0) { local[w] = nodes.length; nodes.push(w); dist.push(Infinity); state.push(2); }
      else if (!state[local[w]]) state[local[w]] = 2;
    }
  }

  const lat: number[] = nodes.map(v => vLat[v] / 1e6), lon: number[] = nodes.map(v => vLon[v] / 1e6);
  const spot = new Int32Array(spots.length).fill(-1);
  const cutsAt = new Map<number, { t: number; spot: number }[]>();
  spots.forEach((x, i) => { let l = cutsAt.get(x.edge); if (!l) cutsAt.set(x.edge, l = []); l.push({ t: x.t, spot: i }); });
  const A: number[] = [], B: number[] = [], E: number[] = [], T0: number[] = [], T1: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (!state[i]) continue;
    const v = nodes[i];
    for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
      const ad = adj[q]; if (ad & 1) continue; // ogni tratto una volta, dal suo incrocio «da»
      const e = ad >> 1, j = local[to[e]];
      if (j < 0 || !state[j]) continue;
      const cuts = cutsAt.get(e), L = len[e], ring = i === j;
      if (!cuts && L < 900 && !(ring && L > 150)) { A.push(i); B.push(j); E.push(e); T0.push(0); T1.push(1); continue; }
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
        A.push(prev); B.push(id); E.push(e); T0.push(t); T1.push(c.t);
        if (c.spot >= 0) spot[c.spot] = id;
        prev = id; t = c.t;
      }
      A.push(prev); B.push(j); E.push(e); T0.push(t); T1.push(1);
    }
  }
  for (const v of nodes) local[v] = -1;

  const m = A.length, n = lat.length;
  const area: Area = {
    n, real: nodes.length, lat: Float64Array.from(lat), lon: Float64Array.from(lon),
    a: Int32Array.from(A), b: Int32Array.from(B), edge: Int32Array.from(E), t0: Float64Array.from(T0), t1: Float64Array.from(T1),
    len: new Float64Array(m), up: new Float64Array(m), down: new Float64Array(m), attr: new Uint8Array(m), ok: new Uint8Array(m),
    adjStart: new Int32Array(n + 1), adj: new Int32Array(m * 2), spot, closed,
  };
  for (let p = 0; p < m; p++) {
    const e = E[p], f = T1[p] - T0[p];
    area.len[p] = len[e] * f; area.up[p] = up[e] * f; area.down[p] = down[e] * f; area.attr[p] = attr[e]; area.ok[p] = ok[attr[e]];
  }
  fillAdj(n, area.a, area.b, area.adjStart, area.adj);
  return area;
}

/** Vicini in formato compatto: adj = pezzo * 2 + verso (0 a->b, 1 b->a) */
function fillAdj(n: number, a: Int32Array, b: Int32Array, start: Int32Array, adj: Int32Array) {
  for (let i = 0; i < a.length; i++) { start[a[i] + 1]++; start[b[i] + 1]++; }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const at = start.slice(0, n);
  for (let i = 0; i < a.length; i++) { adj[at[a[i]]++] = i * 2; adj[at[b[i]]++] = i * 2 + 1; }
}

/** Punto alla frazione t della linea, misurata come in trailGraph */
function pointAt(co: [number, number][], t: number): [number, number] {
  const seg = (k: number) => Math.hypot(co[k][0] - co[k - 1][0], (co[k][1] - co[k - 1][1]) * Math.cos((co[k][0] * Math.PI) / 180));
  let total = 0;
  for (let k = 1; k < co.length; k++) total += seg(k);
  let d = t * total;
  for (let k = 1; k < co.length; k++) {
    const s = seg(k);
    if (d <= s && s > 0) return [co[k - 1][0] + (co[k][0] - co[k - 1][0]) * (d / s), co[k - 1][1] + (co[k][1] - co[k - 1][1]) * (d / s)];
    d -= s;
  }
  return co[co.length - 1];
}

// ---------------------------------------------------------------- nocciolo

/** Sentieri tra due bivi come pezzi unici. arco = pezzo * 2 + verso */
interface Core {
  n: number; v: Int32Array; of: Int32Array;
  a: Int32Array; b: Int32Array; len: Float64Array; up: Float64Array; down: Float64Array; road: Float64Array;
  /** costo di ogni arco: tempo, più caro sulle strade */
  cost: Float64Array;
  adjStart: Int32Array; adj: Int32Array;
  pieceStart: Int32Array; piece: Int32Array; // pezzi della zona (pezzo * 2 + verso) da a verso b
}

function buildCore(A: Area, keep: number[], roads: { minor: number; main: number }): Core {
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
    len: new Float64Array(c), up: new Float64Array(c), down: new Float64Array(c), road: new Float64Array(c), cost: new Float64Array(c * 2),
    adjStart: new Int32Array(n + 1), adj: new Int32Array(c * 2), pieceStart: Int32Array.from(starts), piece: Int32Array.from(pieces),
  };
  for (let i = 0; i < c; i++) for (let k = starts[i]; k < starts[i + 1]; k++) {
    const p = pieces[k] >> 1, r = pieces[k] & 1, l = A.len[p], u = r ? A.down[p] : A.up[p], d = r ? A.up[p] : A.down[p];
    const kind = attrKind(A.attr[p]), f = kind === 3 ? roads.main : kind === 2 ? roads.minor : 1;
    C.len[i] += l; C.up[i] += u; C.down[i] += d; if (kind === 2 || kind === 3) C.road[i] += l;
    C.cost[i * 2] += walkSeconds(l, u, d) * f; C.cost[i * 2 + 1] += walkSeconds(l, d, u) * f;
  }
  fillAdj(n, C.a, C.b, C.adjStart, C.adj);
  return C;
}

/** Vie più rapide da un punto a tutti (o da tutti a un punto), con lunghezza, salita, discesa, strada e metri già usati */
class Tree {
  D: Float64Array; L: Float64Array; U: Float64Array; W: Float64Array; O: Float64Array; R: Float64Array;
  /** arco con cui si arriva (o si riparte, se `back`) */
  P: Int32Array; done: Uint8Array; heap = new Heap(4096); C: Core;
  constructor(C: Core) {
    this.C = C;
    const f = () => new Float64Array(C.n);
    this.D = f(); this.L = f(); this.U = f(); this.W = f(); this.O = f(); this.R = f();
    this.P = new Int32Array(C.n); this.done = new Uint8Array(C.n);
  }
  /** used[pezzo] = 1: già percorso, costa `pen` volte. false se è finito il tempo */
  run(src: number, back: boolean, used: Uint8Array | null, pen: number, maxCost: number, deadline: number, stopAt = -1): boolean {
    const { C, D, L, U, W, O, R, P, done, heap } = this, { a, b, len, up, down, road, cost, adj, adjStart } = C;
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
        O[v] = O[o] + road[c]; R[v] = R[o] + (used && used[c] ? len[c] : 0);
      }
      if (v === stopAt) return true;
      for (let q = adjStart[v]; q < adjStart[v + 1]; q++) {
        const out = adj[q], c = out >> 1, w = out & 1 ? a[c] : b[c]; if (done[w]) continue;
        const arc = back ? out ^ 1 : out, d = D[v] + cost[arc] * (used && used[c] ? pen : 1);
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

interface Found {
  /** punti di svolta nell'ordine, partenza esclusa, e un percorso (archi) per ogni tratto, rientro compreso */
  pts: number[]; legs: number[][];
  arcs: number[]; len: number; up: number; down: number; road: number; rep: number; dev: number; score: number;
  /** quanto va dalla parte sbagliata, 0..1 */
  way: number;
}

export function generateLoops(g: TrailGraph, req: LoopRequest): LoopAnswer {
  const t0 = performance.now(), budget = req.budgetMs ?? LOOP_BUDGET_MS;
  const answer = (a: Omit<LoopAnswer, 'ms'>): LoopAnswer => ({ ...a, ms: performance.now() - t0 });
  const pace = req.pace && req.pace > 0 ? req.pace : 1;
  const ok = Uint8Array.from({ length: 256 }, (_, a) => (attrSac(a) <= req.maxSac && (req.ferrata || attrKind(a) !== 4) ? 1 : 0));

  // Aggancio come nel pianificatore (snapStops). Se il tratto più vicino è vietato si prende il più vicino permesso, e la
  // tappa va messa lì sopra: dal punto toccato il pianificatore tornerebbe sul tratto vietato
  const { of, main } = connected(g), allowed = (e: number) => ok[g.attr[e]] === 1;
  const near = (p: [number, number], max: number, part?: number, only?: (e: number) => boolean) =>
    snapToTrail(g, p[0], p[1], Math.min(max, NEAR_TRAIL_M), part, only) ?? (max > NEAR_TRAIL_M ? snapToTrail(g, p[0], p[1], max, part, only) : null);
  const place = (p: [number, number], max: number): { snap: Snap; at: [number, number] } | null => {
    let s = near(p, max);
    if (s && of[g.from[s.edge]] !== main) s = near(p, max, main);
    if (s && allowed(s.edge)) return { snap: s, at: p };
    s = near(p, max, main, allowed);
    return s && { snap: s, at: [s.lat, s.lon] };
  };
  const start = place(req.start, START_M);
  if (!start) return answer({ loops: [], why: near(req.start, START_M) ? 'isolated' : 'no-trail' });
  const via = req.via.slice(0, NAMED_STOPS).map(p => place(p, NEAR_TRAIL_M));
  const lost = via.flatMap((v, i) => (v ? [] : [i]));
  if (lost.length) return answer({ loops: [], why: 'via-too-far', unreachableVia: lost });
  const vias = via as { snap: Snap; at: [number, number] }[];

  // Tempo previsto del giro (a passo normale), da quello che è stato chiesto
  const km = req.km && req.km > 0 ? req.km : undefined, up = req.up && req.up > 0 ? req.up : undefined;
  const hours = req.hours && req.hours > 0 ? req.hours : undefined;
  const guessKm = km ?? (up ? up / 90 : 8), guessUp = up ?? guessKm * 55;
  const T = hours ? (hours * 3600) / pace : walkSeconds(guessKm * 1000, guessUp, guessUp);

  // Cime e rifugi: solo quelli a portata e vicini a un sentiero permesso, sparsi per distanza
  const reachM = (T / 3600) * 4000 * 0.45;
  let wish = (req.prefer ?? []).map(p => ({ ...p, m: crowM(req.start[0], req.start[1], p.lat, p.lon) }))
    .filter(p => p.m < reachM && p.m > 150).sort((x, y) => x.m - y.m || (x.name < y.name ? -1 : 1));
  if (wish.length > 24) wish = Array.from({ length: 24 }, (_, i) => wish[Math.floor((i * wish.length) / 24)]);
  const goals = wish.flatMap(p => { const s = snapToTrail(g, p.lat, p.lon, 100, main, allowed); return s ? [{ name: p.name, snap: s }] : []; });

  const spots = [start.snap, ...vias.map(v => v.snap), ...goals.map(x => x.snap)], nVia = vias.length;
  const searchEnd = t0 + budget * 0.6;
  let result: LoopAnswer | null = null;
  // Di solito basta la prima zona; più larga solo se lì non c'è un giro vicino alla richiesta
  for (const wide of [1, 1.8, 3.2]) {
    if (result && performance.now() > t0 + budget * 0.4) break;
    const A = buildArea(g, ok, spots, nVia, T * 0.62 * wide, t0 + budget * 0.35);
    const missing = vias.flatMap((_, i) => (A.spot[i + 1] < 0 ? [i] : []));
    if (missing.length) return answer({ loops: [], why: 'via-too-far', unreachableVia: missing });
    const r = searchArea(A, result ? t0 + budget * 0.8 : searchEnd);
    if (!result || (r.loops[0] && (!result.loops[0] || worst(r.loops[0]) < worst(result.loops[0]) - 0.02))) result = r;
    const best = result.loops[0];
    if (A.closed || result.minimum || (best && worst(best) <= (up && (km || hours) ? 0.5 : 0.15))) break;
  }
  return answer(result!);

  /** Quanto è lontano dalla richiesta; un andata e ritorno con un anellino in fondo non è un giro */
  function worst(p: LoopProposal) { return Math.max(0, ...Object.values(p.off).map(x => Math.abs(x!))) + Math.max(0, p.repeatedM / p.lengthM - 0.5); }

  function searchArea(A: Area, stopSearch: number): LoopAnswer {
    if (A.spot[0] < 0) return { loops: [], why: 'nothing', ms: 0 }; // tempo finito mentre si leggeva la zona
    const keepV = [...new Set(A.spot)].filter(v => v >= 0), roads = ROADS[req.roads] ?? ROADS.some;
    const C = buildCore(A, keepV, roads);
    if (C.len.length === 0) return { loops: [], why: 'isolated', ms: 0 };
    const S = C.of[A.spot[0]], viaV = Array.from({ length: nVia }, (_, i) => C.of[A.spot[i + 1]]);
    const goalV = goals.map((_, i) => (A.spot[1 + nVia + i] >= 0 ? C.of[A.spot[1 + nVia + i]] : -1));
    const isGoal = new Uint8Array(C.n), isVia = new Uint8Array(C.n), turnOk = new Uint8Array(C.n);
    goalV.forEach(v => { if (v >= 0) isGoal[v] = turnOk[v] = 1; }); viaV.forEach(v => { isVia[v] = turnOk[v] = 1; });

    // Settore e scarto di direzione di ogni punto, visto dalla partenza
    const la0 = A.lat[A.spot[0]], lo0 = A.lon[A.spot[0]];
    const sector = new Uint8Array(C.n), wrongWay = new Float64Array(C.n);
    const off = (az: number) => (req.direction === undefined ? 0 : Math.max(0, angleGap(az, req.direction) - 50) / 130); // 0 = verso giusto, 1 = opposto
    for (let i = 0; i < C.n; i++) {
      const la = A.lat[C.v[i]], lo = A.lon[C.v[i]], az = bearing(la0, lo0, la, lo);
      sector[i] = Math.floor(az / 22.5) % 16; wrongWay[i] = off(az);
    }

    const slow = 1.01; // le ore del pianificatore sono la somma dei tratti: un po' più del calcolo sul totale
    const deviation = (l: number, u: number, d: number) => {
      let x = 0;
      if (km !== undefined) x = Math.max(x, Math.abs(l / 1000 / km - 1));
      if (up !== undefined) x = Math.max(x, Math.abs(u / up - 1));
      if (hours !== undefined) x = Math.max(x, Math.abs((walkSeconds(l, u, d) * slow) / T - 1));
      return x;
    };
    const rate = (dev: number, rep: number, road: number, l: number) =>
      Math.max(0, dev - 0.04) * 3 + dev * 0.4 + ((rep * 1.2 + road * roads.score + Math.max(0, rep - l / 2) * 2) / (l || 1)) // oltre metà ripetuta è quasi un andata e ritorno
      + (km === undefined && hours === undefined ? Math.max(0, l / 1000 / guessKm - 1.3) * 0.15 : 0); // solo salita: non girare a vuoto

    let seed = 7 + (req.skip?.length ?? 0) * 7919;
    const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return Math.floor((seed / 2147483647) * n); };
    const used = new Uint8Array(C.len.length), count = new Uint8Array(C.len.length), visits = new Uint8Array(C.n);
    const fwd = new Tree(C), bwd = new Tree(C), home = new Tree(C);
    const maxCost = Math.max(T * 1.6, 1800) * roads.minor;
    const pool = new Map<string, Found>();
    const head = (arc: number) => (arc & 1 ? C.a[arc >> 1] : C.b[arc >> 1]);

    /** Giro intero dai suoi tratti: toglie le code inutili, misura e tiene */
    const consider = (pts: number[], legs: number[][]) => {
      const arcs: number[] = [];
      for (const leg of legs) for (const x of leg) {
        // si torna subito indietro: va bene solo in un posto obbligato o scelto
        if (arcs.length && arcs[arcs.length - 1] === (x ^ 1) && !turnOk[head(x ^ 1)]) arcs.pop(); else arcs.push(x);
      }
      if (!arcs.length) return;
      let l = 0, u = 0, d = 0, road = 0, rep = 0, cross = 0, touched = 0, la = 0, lo = 0, mix = 0;
      for (const x of arcs) {
        const c = x >> 1, r = x & 1; l += C.len[c]; road += C.road[c]; u += r ? C.down[c] : C.up[c]; d += r ? C.up[c] : C.down[c];
        mix = (mix + Math.imul(c + 1, 0x9e3779b1)) >>> 0;
        const k = ++count[c]; if (k === 2) rep += C.len[c] * 2; else if (k > 2) rep += C.len[c];
      }
      for (const x of arcs) {
        const v = head(x), k = ++visits[v];
        if (k === 1 && isGoal[v]) touched++;
        if (k === 2 && count[x >> 1] === 1) cross++;
        la += A.lat[C.v[v]] * C.len[x >> 1]; lo += A.lon[C.v[v]] * C.len[x >> 1];
      }
      for (const x of arcs) { count[x >> 1] = 0; visits[head(x)] = 0; }
      const key = `${Math.round(l)}/${mix}`, old = pool.get(key);
      const dev = deviation(l, u, d), way = off(bearing(la0, lo0, la / l, lo / l)); // direzione: dove sta il centro del giro
      const score = rate(dev, rep, road, l) + Math.min(cross, 8) * 0.03 - Math.min(touched, 3) * 0.08 + way;
      if (!old || score < old.score) pool.set(key, { pts, legs, arcs, len: l, up: u, down: d, road, rep, dev, score, way });
    };

    /** Aggiunge un punto tra gli ultimi tratti fissati: before = tratti prima del buco, after = dopo. Guarda tutti i punti
     *  della zona insieme e prova davvero il migliore di ogni direzione */
    const buckets = 18, bestQ = new Int32Array(buckets), bestS = new Float64Array(buckets);
    const insert = (ptsA: number[], before: number[][], ptsB: number[], after: number[][]): boolean => {
      const a = ptsA.length ? ptsA[ptsA.length - 1] : S, b = ptsB.length ? ptsB[0] : S;
      used.fill(0);
      let l0 = 0, u0 = 0, d0 = 0, o0 = 0, r0 = 0;
      for (const leg of [...before, ...after]) for (const x of leg) {
        const c = x >> 1, r = x & 1; l0 += C.len[c]; u0 += r ? C.down[c] : C.up[c]; d0 += r ? C.up[c] : C.down[c]; o0 += C.road[c];
        if (used[c]) r0 += C.len[c]; used[c] = 1;
      }
      if (!fwd.run(a, false, used, 4, maxCost, stopSearch) || !bwd.run(b, true, used, 4, maxCost, stopSearch)) return false;
      bestS.fill(Infinity);
      for (let q = 0; q < C.n; q++) {
        if (!fwd.done[q] || !bwd.done[q] || q === a || q === b) continue;
        // arriva e riparte dalla stessa parte: è una coda, conta solo se lì si vuole andare
        if (!turnOk[q] && fwd.P[q] >> 1 === bwd.P[q] >> 1) continue;
        const l = l0 + fwd.L[q] + bwd.L[q], u = u0 + fwd.U[q] + bwd.U[q], d = d0 + fwd.W[q] + bwd.W[q];
        const s = rate(deviation(l, u, d), 2 * (r0 + fwd.R[q] + bwd.R[q]), o0 + fwd.O[q] + bwd.O[q], l) + wrongWay[q] * 0.5;
        const k = sector[q]; if (s < bestS[k]) { bestS[k] = s; bestQ[k] = q; }
        if (isGoal[q]) { if (s < bestS[16]) { bestS[17] = bestS[16]; bestQ[17] = bestQ[16]; bestS[16] = s; bestQ[16] = q; } else if (s < bestS[17]) { bestS[17] = s; bestQ[17] = q; } }
      }
      for (let k = 0; k < buckets; k++) if (bestS[k] < Infinity) {
        const q = bestQ[k];
        consider([...ptsA, q, ...ptsB], [...before, fwd.path(q, false), bwd.path(q, true), ...after]);
      }
      return true;
    };

    const skipSets = (req.skip ?? []).map(k => k.split('.').map(x => parseInt(x, 36)));
    /** Già mostrato: la chiave porta 24 tratti presi a distanza uguale lungo il giro */
    const shown = (f: Found) => {
      if (!skipSets.length) return false;
      const edges = new Set<number>();
      for (const x of f.arcs) for (let k = C.pieceStart[x >> 1]; k < C.pieceStart[(x >> 1) + 1]; k++) edges.add(A.edge[C.piece[k] >> 1]);
      return skipSets.some(s => s.filter(e => edges.has(e)).length >= s.length * SAME);
    };
    const share = (x: Found, y: Found) => {
      for (const p of x.arcs) used[p >> 1] = 1;
      let common = 0;
      for (const p of y.arcs) if (used[p >> 1] === 1) { common += C.len[p >> 1]; used[p >> 1] = 2; }
      for (const p of x.arcs) used[p >> 1] = 0;
      return common / Math.min(x.len - x.rep / 2, y.len - y.rep / 2);
    };
    const ranked = () => [...pool.values()].sort((x, y) => x.score - y.score);
    const isGood = (f: Found) => f.dev <= 0.08 && f.rep < f.len * 0.12 && f.way < 0.15;
    const enough = () => {
      used.fill(0);
      const sel: Found[] = [];
      for (const f of ranked().slice(0, 80)) {
        if (!isGood(f) || shown(f) || sel.some(o => share(o, f) >= SAME)) continue;
        sel.push(f); if (sel.length === OUT) return true;
      }
      return false;
    };

    // Prima ricerca
    home.run(S, false, null, 1, Infinity, stopSearch);
    let minimum: LoopAnswer['minimum'];
    if (nVia) minimum = viaTours();
    else {
      const all: number[] = []; for (let i = 0; i < C.n; i++) if (i !== S && home.done[i]) all.push(i);
      let pick = all.filter(i => home.D[i] > T * 0.1 && home.D[i] < T * 0.42);
      if (pick.length < 12) pick = all;
      const bySector = Array.from({ length: 16 }, () => [] as number[]);
      for (const i of pick) bySector[sector[i]].push(i);
      // A salti di 5 settori su 16, per guardare subito da tutte le parti; con una direzione si comincia da lì
      const full = bySector.map((_, i) => bySector[(i * 5) % 16]).filter(x => x.length);
      if (req.direction !== undefined) full.sort((x, y) => wrongWay[x[0]] - wrongWay[y[0]]);
      const wanted = goalV.filter(v => v >= 0 && home.done[v]);
      for (let i = 0; i < 48; i++) {
        if (performance.now() > stopSearch) break;
        const S1 = full[i % full.length]; if (!S1) break;
        const p = wanted.length && i % 3 === 2 ? wanted[(i / 3 | 0) % wanted.length] : S1[rnd(S1.length)];
        if (!insert([p], [home.path(p, false)], [], [])) break;
        if (i >= 5 && i % 3 === 2 && enough()) break;
      }
    }
    // Riparazione: dai migliori si toglie un punto e si cerca di nuovo il posto giusto, o se ne aggiunge uno
    for (let i = 0, still = 0, last = Infinity; i < 60 && performance.now() < stopSearch; i++) {
      if (i % 4 === 0 && enough()) break;
      const top = ranked().slice(0, 14); if (!top.length) break;
      if (top[0].score < last - 0.005) { last = top[0].score; still = 0; } else if (++still > 24) break; // non migliora più
      const f = top[Math.min(rnd(top.length), rnd(top.length))], n = f.pts.length;
      const free = f.pts.flatMap((v, k) => (isVia[v] ? [] : [k]));
      if (free.length && (rnd(10) < 6 || n >= 3 + nVia)) {
        const k = free[rnd(free.length)];
        insert(f.pts.slice(0, k), f.legs.slice(0, k), f.pts.slice(k + 1), f.legs.slice(k + 2));
      } else {
        const k = rnd(n + 1);
        insert(f.pts.slice(0, k), f.legs.slice(0, k), f.pts.slice(k), f.legs.slice(k + 1));
      }
    }

    /** Ordine dei posti obbligati (tutti: sono al massimo 5), giri che li toccano e, se avanza strada, un punto in più */
    function viaTours(): LoopAnswer['minimum'] {
      const ids = [S, ...viaV], cost = ids.map(v => { fwd.run(v, false, null, 1, Infinity, stopSearch); return ids.map(w => fwd.D[w]); });
      const orders: { o: number[]; c: number }[] = [];
      const walk = (o: number[], left: number[], c: number) => {
        const last = o.length ? o[o.length - 1] : 0;
        if (!left.length) { orders.push({ o, c: c + cost[last][0] }); return; }
        for (const x of left) walk([...o, x], left.filter(y => y !== x), c + cost[last][x]);
      };
      walk([], viaV.map((_, i) => i + 1), 0);
      orders.sort((x, y) => x.c - y.c);
      let min: LoopAnswer['minimum'];
      const tour = (o: number[], pen: number, avoid: number[][] = []) => {
        used.fill(0);
        for (const leg of avoid) for (const x of leg) used[x >> 1] = 1;
        const legs: number[][] = []; let at = S;
        for (const v of [...o.map(x => ids[x]), S]) {
          if (!fwd.run(at, false, used, pen, Infinity, stopSearch, v) || !fwd.done[v]) return null;
          const p = fwd.path(v, false); for (const x of p) used[x >> 1] = 1;
          legs.push(p); at = v;
        }
        return legs;
      };
      for (const { o } of orders.slice(0, 6)) {
        const pts = o.map(x => ids[x]), short = tour(o, 1), loop = tour(o, 4), mid = tour(o, 1.8);
        const other = loop && tour(o, 4, loop), third = other && tour(o, 4, [...loop, ...other]); // altre vie per gli stessi posti
        for (const legs of [short, mid, loop, other, third]) if (legs) consider(pts, legs);
        if (short && !min) {
          let l = 0, u = 0, d = 0;
          for (const leg of short) for (const x of leg) { const c = x >> 1, r = x & 1; l += C.len[c]; u += r ? C.down[c] : C.up[c]; d += r ? C.up[c] : C.down[c]; }
          const h = (walkSeconds(l, u, d) * pace) / 3600;
          if ((km && l / 1000 > km * 1.02) || (hours && h > hours * 1.02)) min = { km: l / 1000, hours: h };
        }
        if (!loop || min) { if (performance.now() > stopSearch) break; continue; }
        for (let k = 0; k < loop.length; k++) if (!insert(pts.slice(0, k), loop.slice(0, k), pts.slice(k), loop.slice(k + 1))) break;
        if (enough()) break;
      }
      return min;
    }

    // ---------------------------------------------------------- scelta e tappe
    used.fill(0);
    const list = ranked().filter(f => !shown(f)).slice(0, 60);
    const lines = new Map<Found, number>();
    const twice = (f: Found) => { let v = lines.get(f); if (v === undefined) lines.set(f, v = parallelM(g, A, C, f.arcs)); return v; };
    list.slice(0, 20).forEach(f => { if (performance.now() < t0 + budget * 0.7) f.score += (twice(f) * 1.2) / f.len; });
    list.sort((x, y) => x.score - y.score);
    const chosen: Found[] = [], loops: { p: LoopProposal; s: number }[] = [], maker = new StopMaker(g, A);
    let tries = 0, slowest = 0;
    for (const f of list) {
      if (loops.length === OUT || tries >= 14) break;
      const now = performance.now();
      if (tries && now + slowest * 1.2 > t0 + budget) break;
      if (chosen.some(o => share(o, f) >= SAME)) continue;
      if (loops.length && f.score > loops[0].s + 1) break;
      tries++;
      const p = proposal(f);
      slowest = Math.max(slowest, performance.now() - now);
      if (p) { chosen.push(f); loops.push({ p, s: f.score }); }
    }
    loops.sort((x, y) => Number(y.p.good) - Number(x.p.good) || x.s - y.s);
    return { loops: loops.map(x => x.p), ...(loops.length ? {} : { why: A.closed && !pool.size ? 'isolated' as const : 'nothing' as const }), ...(minimum ? { minimum } : {}), ms: 0 };

    function proposal(f: Found): LoopProposal | null {
      const seq: number[] = [];
      for (const x of f.arcs) {
        const c = x >> 1, s = C.pieceStart[c], e = C.pieceStart[c + 1];
        if (x & 1) for (let k = e - 1; k >= s; k--) seq.push(C.piece[k] ^ 1); else for (let k = s; k < e; k++) seq.push(C.piece[k]);
      }
      // Tappe obbligate: posti chiesti e, con il loro nome, cime e rifugi toccati
      const at = (area: number) => { for (let i = 0; i < seq.length; i++) if ((seq[i] & 1 ? A.a[seq[i] >> 1] : A.b[seq[i] >> 1]) === area) return i + 1; return -1; };
      const fixed: { i: number; at: [number, number]; name?: string }[] = [];
      for (let i = 0; i < nVia; i++) {
        const k = A.spot[i + 1] === A.spot[0] ? 0 : at(A.spot[i + 1]); if (k < 0) return null;
        const name = (req.prefer ?? []).find(p => crowM(p.lat, p.lon, req.via[i][0], req.via[i][1]) < 60)?.name;
        if (k > 0) fixed.push({ i: k, at: vias[i].at, ...(name ? { name } : {}) });
      }
      const goalNames: string[] = [];
      goals.forEach((x, i) => {
        const v = A.spot[1 + nVia + i], k = v < 0 ? -1 : at(v); if (k <= 0) return;
        goalNames.push(x.name);
        if (goalNames.length <= NAMED_STOPS && !fixed.some(o => o.i === k || o.name === x.name)) fixed.push({ i: k, at: [x.snap.lat, x.snap.lon], name: x.name });
      });
      fixed.sort((x, y) => x.i - y.i);
      const made = maker.make(seq, start!.at, fixed.filter(x => x.i < seq.length), ok);
      if (!made) return null;

      // Da qui solo i numeri del pianificatore
      const coords: [number, number][] = [], parts: RouteResult['parts'] = [];
      let lengthM = 0, upM = 0, downM = 0, sec = 0;
      for (const leg of made.legs) {
        lengthM += leg.lengthM; upM += leg.upM; downM += leg.downM; sec += leg.seconds;
        for (let i = coords.length ? 1 : 0; i < leg.coords.length; i++) coords.push(leg.coords[i]);
        for (const x of leg.parts) {
          const last = parts[parts.length - 1];
          if (last && last.attr === x.attr && last.ref === x.ref) last.lengthM += x.lengthM; else parts.push({ ...x });
        }
      }
      let maxSac = 0, unknownSacM = 0, roadM = 0, ferrata = false;
      for (const x of parts) {
        const kind = attrKind(x.attr), sac = attrSac(x.attr);
        if (sac > maxSac) maxSac = sac;
        if (!sac && (kind === 0 || kind === 4)) unknownSacM += x.lengthM;
        if (kind === 2 || kind === 3) roadM += x.lengthM;
        if (kind === 4) ferrata = true;
      }
      const seconds = sec * pace, repeatedM = Math.min(lengthM, f.rep + twice(f));
      const off: LoopProposal['off'] = {
        ...(km !== undefined ? { km: lengthM / 1000 / km - 1 } : {}), ...(up !== undefined ? { up: upM / up - 1 } : {}),
        ...(hours !== undefined ? { hours: seconds / 3600 / hours - 1 } : {}),
      };
      const good = Object.values(off).every(x => Math.abs(x) <= 0.15) && repeatedM < lengthM * 0.2;
      return { key: loopKey(A, seq), coords, lengthM, upM, downM, seconds, maxSac, unknownSacM, ferrata, repeatedM, roadM, parts, off, good, goals: [...new Set(goalNames)], stops: made.stops, profile: made.profile };
    }
  }
}

/** 24 tratti presi a distanza uguale: bastano per riconoscere un giro uguale o quasi */
function loopKey(A: Area, seq: number[]): string {
  let total = 0; for (const x of seq) total += A.len[x >> 1];
  const out: string[] = []; let acc = 0, k = 0;
  for (const x of seq) { acc += A.len[x >> 1]; while (k < 24 && acc >= ((k + 0.5) / 24) * total) { out.push(A.edge[x >> 1].toString(36)); k++; } }
  return out.join('.');
}

/** Metri fatti accanto a un altro pezzo dello stesso giro, a meno di 25 m e nella stessa direzione (o contraria). I tornanti
 *  non contano: lungo il giro devono distare almeno 600 m. I tratti rifatti uguali sono già contati a parte. */
function parallelM(g: TrailGraph, A: Area, C: Core, arcs: number[]): number {
  const STEP = 20, seen = new Map<number, number>();
  for (const x of arcs) seen.set(x >> 1, (seen.get(x >> 1) ?? 0) + 1);
  const X: number[] = [], Y: number[] = [], DX: number[] = [], DY: number[] = [], skip: boolean[] = [];
  let kx = 0, rest = 0, px = NaN, py = NaN;
  for (const x of arcs) {
    const c = x >> 1, n = C.pieceStart[c + 1] - C.pieceStart[c], twice = seen.get(c)! > 1;
    for (let i = 0; i < n; i++) {
      const pc = x & 1 ? C.piece[C.pieceStart[c + 1] - 1 - i] ^ 1 : C.piece[C.pieceStart[c] + i], p = pc >> 1, e = A.edge[p];
      const la: number[] = [A.lat[A.a[p]]], lo: number[] = [A.lon[A.a[p]]];
      if (A.t0[p] === 0 && A.t1[p] === 1) for (let k = g.ptStart[e]; k < g.ptStart[e + 1]; k++) { la.push(g.pts[k * 2] / 1e6); lo.push(g.pts[k * 2 + 1] / 1e6); }
      la.push(A.lat[A.b[p]]); lo.push(A.lon[A.b[p]]);
      if (pc & 1) { la.reverse(); lo.reverse(); }
      if (!kx) kx = Math.cos((la[0] * Math.PI) / 180) * 111195;
      for (let k = 0; k < la.length; k++) {
        const qx = lo[k] * kx, qy = la[k] * 111195;
        if (px === px) {
          const dx = qx - px, dy = qy - py, d = Math.hypot(dx, dy);
          for (; rest < d; rest += STEP) { X.push(px + (dx * rest) / d); Y.push(py + (dy * rest) / d); DX.push(dx / d); DY.push(dy / d); skip.push(twice); }
          rest -= d;
        }
        px = qx; py = qy;
      }
    }
  }
  const N = X.length, cells = new Map<number, number[]>(), GAP = 600 / STEP, key = (x: number, y: number) => x * 4_000_003 + y;
  for (let i = 0; i < N; i++) { const k = key(Math.floor(X[i] / 25), Math.floor(Y[i] / 25)); const l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  let run = 0, total = 0;
  for (let i = 0; i < N; i++) {
    let hit = false;
    if (!skip[i]) {
      const cx = Math.floor(X[i] / 25), cy = Math.floor(Y[i] / 25);
      for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const j of cells.get(key(cx + a, cy + b)) ?? []) {
        const gap = Math.abs(i - j);
        if (Math.min(gap, N - gap) > GAP && !skip[j] && Math.hypot(X[i] - X[j], Y[i] - Y[j]) < 25 && Math.abs(DX[i] * DX[j] + DY[i] * DY[j]) > 0.8) { hit = true; break; }
      }
    }
    if (hit) run += STEP; else { if (run >= 60) total += run; run = 0; }
  }
  return total + (run >= 60 ? run : 0);
}

// ---------------------------------------------------------------- tappe

type FixedStop = { i: number; at: [number, number]; name?: string };
interface Pos { /** pezzo della sequenza */ i: number; /** frazione nel verso di marcia; 0 = all'inizio del pezzo */ t: number; at?: [number, number]; name?: string }

/** Le poche tappe tra cui findRoute rifà il giro. Da ogni tappa si allarga la ricerca finché la via più rapida è quella del
 *  giro: dove smette di esserlo serve una tappa, messa in mezzo al sentiero perché non ci siano dubbi su quale sia. */
class StopMaker {
  private D: Float64Array; private stamp: Int32Array; private tie: Int32Array; private heap = new Heap(4096); private run = 0;
  private g: TrailGraph; private A: Area;
  constructor(g: TrailGraph, A: Area) { this.g = g; this.A = A; this.D = new Float64Array(A.n); this.stamp = new Int32Array(A.n); this.tie = new Int32Array(A.n); }

  make(seq: number[], start: [number, number], fixed: FixedStop[], ok: Uint8Array): { stops: LoopProposal['stops']; legs: RouteResult[]; profile: TrailProfile } | null {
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
    while (out.length < LOOP_MAX_STOPS) {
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
      out.push(cur = { i: f.i, t: 0, at: f.at, name: f.name });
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
      if (pos.length + 1 > LOOP_MAX_STOPS) return null;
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
      if (!wrong.length) return { stops: [start, ...pos.map(point)].map((p, i) => ({ lat: p[0], lng: p[1], ...(i && pos[i - 1].name ? { name: pos[i - 1].name } : {}) })), legs: legs as RouteResult[] };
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

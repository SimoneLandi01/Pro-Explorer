// Riparazione di una traccia seguendo i sentieri (richiesta 37). Il GPS sbaglia di qualche metro: agganciare ogni punto
// al sentiero più vicino salterebbe tra tornanti, bivi e sentieri paralleli. Qui si sceglie la sequenza intera più
// probabile (map matching: modello di Markov nascosto, algoritmo di Viterbi) tra «su questo sentiero» e «fuori sentiero».
// Dove nessun sentiero spiega bene la traccia (neve, traversate, sentieri che mancano) la linea resta quella originale.
import { edgeCoords, type TrailGraph } from './trailGraph.ts';

type LL = [number, number];

/** Punto della traccia riparata. src: indice (con decimali) nel punto originale, per riportare quota e ora. */
export interface MatchedPoint { lat: number; lng: number; src: number; onTrail: boolean }
export interface MatchResult {
  points: MatchedPoint[];
  /** metri della traccia nuova sui sentieri e fuori */
  onM: number; offM: number;
  /** spostamento dei punti riportati su un sentiero, in metri */
  medianShift: number; maxShift: number;
}

const STEP = 10;         // metri tra due osservazioni
const GAP = 60;          // buco nel GPX: in mezzo non si inventano osservazioni, si segue la rete
const MAX_GAP = 500;     // buco più lungo: resta com'è
const RADIUS = 40;       // sentieri più lontani non contano
const SIGMA = 10;        // errore tipico del GPS
const BETA = 5;          // metri di differenza tollerati tra strada sulla rete e strada della traccia
const OFF = 3.1;         // costo di restare fuori: come un sentiero a 25 m
const SWITCH = 9;        // costo di lasciare o prendere un sentiero
const SPUR = 20;         // andate e ritorni più corti sono rumore
const MAX_CAND = 12;
const M = 111195;
const CELL = 0.005;      // come la griglia di trailGraph.ts

const dist = (a: LL, b: LL) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180)) * M;

interface Edge { co: LL[]; cum: number[]; len: number }
interface Cand { edge: number; s: number; lat: number; lng: number; d: number }
interface Obs { p: LL; src: number; step: number }
type Reach = Map<number, { d: number; via: number }>;
/** Pezzo di sentiero percorso, con le osservazioni che ci stanno sopra (posizione, indice). */
interface Run { edge: number; s0: number; s1: number; k0: number; k1: number; marks: [number, number][] }

const joins = (a: Run, b: Run) => a.edge === b.edge && Math.abs(a.s1 - b.s0) < 0.01;
const absorb = (a: Run, b: Run) => { a.s1 = b.s1; a.k1 = b.k1; a.marks.push(...b.marks); };

/** Toglie i va e vieni corti, dal più corto. Solo a sequenza completa: un ritorno vero comincia anche lui con pochi metri. */
function dropSpurs(runs: Run[]) {
  for (;;) {
    let at = -1, min = SPUR;
    for (let i = 1; i < runs.length; i++) {
      const a = runs[i - 1], b = runs[i];
      if (!joins(a, b)) continue;
      const la = a.s1 - a.s0, lb = b.s1 - b.s0, m = la * lb >= 0 ? 0 : Math.min(Math.abs(la), Math.abs(lb));
      if (m < min) { min = m; at = i; }
    }
    if (at < 0) return;
    absorb(runs[at - 1], runs[at]);
    runs.splice(at, 1);
    if (runs.length > 1 && Math.abs(runs[at - 1].s1 - runs[at - 1].s0) < 0.01) runs.splice(at - 1, 1);
  }
}

function observations(track: LL[]): Obs[] {
  const out: Obs[] = [{ p: track[0], src: 0, step: 0 }];
  let since = 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i], d = dist(a, b);
    if (d > GAP) {
      const last = out[out.length - 1];
      if (last.src < i - 1) out.push({ p: a, src: i - 1, step: dist(last.p, a) });
      out.push({ p: b, src: i, step: d });
      since = 0;
      continue;
    }
    let x = STEP - since;
    for (; x <= d; x += STEP) {
      const f = x / d;
      out.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], src: i - 1 + f, step: STEP });
    }
    since = d - (x - STEP);
  }
  const last = out[out.length - 1], end = track[track.length - 1];
  if (last.src < track.length - 1) out.push({ p: end, src: track.length - 1, step: dist(last.p, end) });
  return out;
}

export function matchTrack(g: TrailGraph, track: LL[]): MatchResult | null {
  if (track.length < 2) return null;
  const edges = new Map<number, Edge>();
  const edge = (i: number): Edge => {
    let e = edges.get(i);
    if (!e) {
      const co = edgeCoords(g, i), cum = [0];
      for (let k = 1; k < co.length; k++) cum.push(cum[k - 1] + dist(co[k - 1], co[k]));
      edges.set(i, e = { co, cum, len: cum[cum.length - 1] });
    }
    return e;
  };

  /** Sentieri vicini a un punto. Un tratto coi tornanti può passare vicino più volte: conta ogni passaggio. */
  const candidates = (p: LL): Cand[] => {
    const cl = Math.cos((p[0] * Math.PI) / 180), dLat = RADIUS / M, dLng = dLat / cl, near = new Set<number>();
    for (let r = Math.floor((p[0] - dLat) / CELL); r <= Math.floor((p[0] + dLat) / CELL); r++)
      for (let c = Math.floor((p[1] - dLng) / CELL); c <= Math.floor((p[1] + dLng) / CELL); c++)
        for (const i of g.grid.get(r * 100000 + c) ?? []) near.add(i);
    const out: Cand[] = [];
    for (const i of near) {
      const { co, cum } = edge(i), hits: Cand[] = [];
      for (let k = 1; k < co.length; k++) {
        const dx = (co[k][1] - co[k - 1][1]) * cl, dy = co[k][0] - co[k - 1][0], l2 = dx * dx + dy * dy;
        const f = l2 > 0 ? Math.max(0, Math.min(1, ((p[1] - co[k - 1][1]) * cl * dx + (p[0] - co[k - 1][0]) * dy) / l2)) : 0;
        const lat = co[k - 1][0] + dy * f, lng = co[k - 1][1] + (co[k][1] - co[k - 1][1]) * f, d = dist(p, [lat, lng]);
        if (d <= RADIUS) hits.push({ edge: i, s: cum[k - 1] + (cum[k] - cum[k - 1]) * f, lat, lng, d });
      }
      hits.sort((a, b) => a.d - b.d);
      const kept: Cand[] = [];
      for (const h of hits) if (!kept.some(q => Math.abs(q.s - h.s) < 25)) kept.push(h);
      out.push(...kept);
    }
    return out.sort((a, b) => a.d - b.d).slice(0, MAX_CAND);
  };

  // Incroci raggiungibili da un incrocio entro `limit` metri
  const reachCache = new Map<number, { limit: number; m: Reach }>();
  const reach = (v: number, limit: number): Reach => {
    const hit = reachCache.get(v);
    if (hit && hit.limit >= limit) return hit.m;
    const m: Reach = new Map([[v, { d: 0, via: -1 }]]), open = new Map([[v, 0]]);
    while (open.size) {
      let u = -1, du = Infinity;
      for (const [w, d] of open) if (d < du) { u = w; du = d; }
      open.delete(u);
      for (let k = g.adjStart[u]; k < g.adjStart[u + 1]; k++) {
        const ad = g.adj[k], w = ad & 1 ? g.from[ad >> 1] : g.to[ad >> 1], d = du + edge(ad >> 1).len;
        if (d <= limit && d < (m.get(w)?.d ?? Infinity)) { m.set(w, { d, via: ad }); open.set(w, d); }
      }
    }
    reachCache.set(v, { limit, m });
    return m;
  };
  const ends = (c: Cand): [number, number][] => [[g.from[c.edge], c.s], [g.to[c.edge], edge(c.edge).len - c.s]];
  const link = (a: Cand, b: Cand, limit: number): { d: number; va?: number; vb?: number } => {
    let best: { d: number; va?: number; vb?: number } = { d: a.edge === b.edge ? Math.abs(a.s - b.s) : Infinity };
    for (const [va, da] of ends(a)) {
      if (da >= best.d || da > limit) continue;
      const m = reach(va, limit);
      for (const [vb, db] of ends(b)) { const d = da + (m.get(vb)?.d ?? Infinity) + db; if (d < best.d) best = { d, va, vb }; }
    }
    return best;
  };

  // Viterbi. Lo stato 0 è «fuori sentiero», gli altri i candidati
  const obs = observations(track), cands = obs.map(o => candidates(o.p));
  const back: Int16Array[] = [];
  const limitOf = (step: number) => step * 2 + 60;
  const emit = (c: Cand) => (c.d * c.d) / (2 * SIGMA * SIGMA);
  let cost = [OFF, ...cands[0].map(emit)];
  for (let k = 1; k < obs.length; k++) {
    const { step } = obs[k], prev = cands[k - 1], next = [Infinity], from = new Int16Array(cands[k].length + 1);
    cost.forEach((c, i) => { const v = c + (i ? SWITCH : 0); if (v < next[0]) { next[0] = v; from[0] = i; } });
    next[0] += OFF * Math.max(1, step / STEP);
    cands[k].forEach((b, j) => {
      let best = cost[0] + SWITCH, bi = 0;
      if (step <= MAX_GAP) prev.forEach((a, i) => {
        if (cost[i + 1] >= best) return;
        const d = link(a, b, limitOf(step)).d, v = cost[i + 1] + Math.abs(d - step) / (BETA + 0.3 * step);
        if (v < best) { best = v; bi = i + 1; }
      });
      next.push(best + emit(b)); from[j + 1] = bi;
    });
    back.push(from); cost = next;
  }
  const state = new Array<number>(obs.length);
  state[obs.length - 1] = cost.indexOf(Math.min(...cost));
  for (let k = obs.length - 1; k > 0; k--) state[k - 1] = back[k - 1][state[k]];
  const at = (k: number): Cand | null => (state[k] ? cands[k][state[k] - 1] : null);

  // Dalla sequenza alla linea: pezzi continui sui sentieri, senza i va e vieni del rumore
  const points: MatchedPoint[] = [], shifts: number[] = [];
  let onM = 0, offM = 0, k = 0, doneSrc = -1;
  const add = (p: MatchedPoint) => {
    const last = points[points.length - 1];
    if (last) { const d = dist([last.lat, last.lng], [p.lat, p.lng]); if (d < 0.05) return; if (last.onTrail && p.onTrail) onM += d; else offM += d; }
    points.push(p);
  };
  while (k < obs.length) {
    const first = k, on = !!at(k);
    while (k + 1 < obs.length && !!at(k + 1) === on && (!on || back[k][state[k + 1]] > 0)) k++;
    if (!on) {
      // Punti originali, tutti: qui la traccia non si tocca
      for (let i = Math.max(Math.ceil(obs[first].src), doneSrc + 1); i <= obs[k].src; i++) add({ lat: track[i][0], lng: track[i][1], src: i, onTrail: false });
      doneSrc = Math.floor(obs[k].src);
    } else {
      const runs: Run[] = [];
      const push = (r: Run) => {
        const last = runs[runs.length - 1];
        if (last && joins(last, r) && (last.s1 - last.s0) * (r.s1 - r.s0) >= 0) absorb(last, r); else runs.push(r);
      };
      const c0 = at(first)!;
      push({ edge: c0.edge, s0: c0.s, s1: c0.s, k0: first, k1: first, marks: [[c0.s, first]] });
      for (let q = first + 1; q <= k; q++) {
        const a = at(q - 1)!, b = at(q)!, l = link(a, b, limitOf(obs[q].step)), lb = edge(b.edge).len;
        if (l.va == null) { push({ edge: b.edge, s0: a.s, s1: b.s, k0: q - 1, k1: q, marks: [[b.s, q]] }); continue; }
        push({ edge: a.edge, s0: a.s, s1: l.va === g.from[a.edge] ? 0 : edge(a.edge).len, k0: q - 1, k1: q, marks: [] });
        const chain: number[] = [], m = reach(l.va, limitOf(obs[q].step));
        for (let v = l.vb!; v !== l.va;) { const ad = m.get(v)!.via; chain.push(ad); v = ad & 1 ? g.to[ad >> 1] : g.from[ad >> 1]; }
        for (const ad of chain.reverse()) { const L = edge(ad >> 1).len; push({ edge: ad >> 1, s0: ad & 1 ? L : 0, s1: ad & 1 ? 0 : L, k0: q - 1, k1: q, marks: [] }); }
        push({ edge: b.edge, s0: l.vb === g.from[b.edge] ? 0 : lb, s1: b.s, k0: q - 1, k1: q, marks: [[b.s, q]] });
      }
      dropSpurs(runs);
      for (let q = first; q <= k; q++) shifts.push(at(q)!.d);
      let kDone = first;
      for (const r of runs) {
        const e = edge(r.edge), dir = r.s1 >= r.s0 ? 1 : -1, inside = (s: number) => (s - r.s0) * dir > 0 && (r.s1 - s) * dir > 0;
        // Osservazioni in ordine di marcia: danno a ogni vertice del sentiero il momento della traccia
        const marks: [number, number][] = [[r.s0, Math.max(kDone, r.k0)]];
        for (const [s, q] of r.marks) if (inside(s) && (s - marks[marks.length - 1][0]) * dir > 1 && q >= marks[marks.length - 1][1]) marks.push([s, q]);
        marks.push([r.s1, Math.max(r.k1, marks[marks.length - 1][1])]);
        const stops = [...marks.map(m => m[0]), ...e.cum.filter(inside)].sort((a, b) => (a - b) * dir);
        let j = 1;
        for (const s of stops) {
          while (j < marks.length - 1 && (s - marks[j][0]) * dir > 0) j++;
          const [sa, ka] = marks[j - 1], [sb, kb] = marks[j], f = sb === sa ? 1 : (s - sa) / (sb - sa), kk = ka + (kb - ka) * f, i = Math.min(Math.floor(kk), obs.length - 2);
          const src = obs[i].src + (obs[i + 1].src - obs[i].src) * (kk - i);
          let n = 1; while (n < e.cum.length - 1 && e.cum[n] < s) n++;
          const h = (s - e.cum[n - 1]) / ((e.cum[n] - e.cum[n - 1]) || 1), a = e.co[n - 1], b = e.co[n];
          add({ lat: a[0] + (b[0] - a[0]) * h, lng: a[1] + (b[1] - a[1]) * h, src, onTrail: true });
        }
        kDone = marks[marks.length - 1][1];
      }
      doneSrc = Math.floor(obs[k].src);
    }
    k++;
  }
  shifts.sort((a, b) => a - b);
  return { points, onM, offM, medianShift: shifts[Math.floor(shifts.length / 2)] ?? 0, maxShift: shifts[shifts.length - 1] ?? 0 };
}

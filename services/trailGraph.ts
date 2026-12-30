// Rete dei sentieri per il calcolo dei percorsi senza rete.
// Il file è costruito da maps-build/build-trails.mjs (vedi lì il formato). Qui: lettura, aggancio di un
// punto toccato al tratto più vicino e ricerca del percorso più rapido (A*), con il tempo di cammino
// della norma DIN 33466 usata da CAI e DAV: 4 km/h in piano, 300 m/h in salita, 500 m/h in discesa,
// tempo = maggiore tra orizzontale e verticale + metà del minore.

export type TrailProfile = 'hike' | 'alpine';

export interface TrailGraph {
  n: number; e: number;
  vLat: Int32Array; vLon: Int32Array;
  from: Uint32Array; to: Uint32Array; ptStart: Uint32Array; pts: Int32Array;
  len: Uint16Array; up: Uint16Array; down: Uint16Array; ref: Uint16Array; attr: Uint8Array;
  refs: string[];
  adjStart: Uint32Array; adj: Uint32Array; // adj = tratto * 2 + verso (0 da->a, 1 a->da)
  grid: Map<number, Uint32Array>;
}

export const KIND_NAMES = ['Sentiero', 'Carrareccia', 'Strada minore', 'Strada', 'Via ferrata'];
export const SURFACE_NAMES = ['Sconosciuto', 'Asfalto', 'Sterrato', 'Roccia'];
export const attrKind = (a: number) => a & 7;
export const attrSac = (a: number) => (a >> 3) & 7;
export const attrSurface = (a: number) => (a >> 6) & 3;

const CELL = 0.005; // gradi, circa 500 m

/** Coda con priorità su vettori fissi: esce sempre il costo più basso. Cresce solo se serve */
export class Heap {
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

/** Per ogni incrocio i tratti che ci toccano, in formato compatto: tratto * 2 + verso (0 da->a, 1 a->da) */
export function adjacency(n: number, from: ArrayLike<number>, to: ArrayLike<number>) {
  const adjStart = new Uint32Array(n + 1), adj = new Uint32Array(from.length * 2);
  for (let i = 0; i < from.length; i++) { adjStart[from[i] + 1]++; adjStart[to[i] + 1]++; }
  for (let i = 0; i < n; i++) adjStart[i + 1] += adjStart[i];
  const at = adjStart.slice(0, n);
  for (let i = 0; i < from.length; i++) { adj[at[from[i]]++] = i * 2; adj[at[to[i]]++] = i * 2 + 1; }
  return { adjStart, adj };
}

export function parseTrailGraph(buf: ArrayBuffer): TrailGraph {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'PXRN') throw new Error('File della rete sentieri non valido');
  const [, n, e, p, refBytes] = [1, 2, 3, 4, 5].map(i => dv.getUint32(i * 4, true));
  let o = 24;
  const i32 = (count: number) => { const a = new Int32Array(buf, o, count); o += count * 4; return a; };
  const u32 = (count: number) => { const a = new Uint32Array(buf, o, count); o += count * 4; return a; };
  const u16 = (count: number) => { const a = new Uint16Array(buf, o, count); o += count * 2; return a; };
  const vLat = i32(n), vLon = i32(n);
  const from = u32(e), to = u32(e), ptStart = u32(e + 1);
  const pts = i32(p * 2);
  const len = u16(e), up = u16(e), down = u16(e), ref = u16(e);
  const attr = new Uint8Array(buf, o, e); o += e;
  const refs = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o, refBytes)));

  const { adjStart, adj } = adjacency(n, from, to);

  // Griglia per trovare in fretta i tratti vicini a un punto
  const cells = new Map<number, number[]>();
  for (let i = 0; i < e; i++) {
    let minLa = vLat[from[i]], maxLa = minLa, minLo = vLon[from[i]], maxLo = minLo;
    const grow = (la: number, lo: number) => { if (la < minLa) minLa = la; if (la > maxLa) maxLa = la; if (lo < minLo) minLo = lo; if (lo > maxLo) maxLo = lo; };
    grow(vLat[to[i]], vLon[to[i]]);
    for (let k = ptStart[i]; k < ptStart[i + 1]; k++) grow(pts[k * 2], pts[k * 2 + 1]);
    const r0 = Math.floor(minLa / 1e6 / CELL), r1 = Math.floor(maxLa / 1e6 / CELL);
    const c0 = Math.floor(minLo / 1e6 / CELL), c1 = Math.floor(maxLo / 1e6 / CELL);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const k = r * 100000 + c;
      let list = cells.get(k);
      if (!list) cells.set(k, list = []);
      list.push(i);
    }
  }
  const grid = new Map<number, Uint32Array>();
  for (const [k, list] of cells) grid.set(k, Uint32Array.from(list));

  return { n, e, vLat, vLon, from, to, ptStart, pts, len, up, down, ref, attr, refs, adjStart, adj, grid };
}

/** Punti del tratto nel verso da -> a, in gradi [lat, lon]. */
export function edgeCoords(g: TrailGraph, i: number): [number, number][] {
  const out: [number, number][] = [[g.vLat[g.from[i]] / 1e6, g.vLon[g.from[i]] / 1e6]];
  for (let k = g.ptStart[i]; k < g.ptStart[i + 1]; k++) out.push([g.pts[k * 2] / 1e6, g.pts[k * 2 + 1] / 1e6]);
  out.push([g.vLat[g.to[i]] / 1e6, g.vLon[g.to[i]] / 1e6]);
  return out;
}

const R = 6371008.8;
export const metersPerDeg = (Math.PI / 180) * R;

export interface Snap {
  edge: number;
  /** frazione di lunghezza dal vertice "da" (0..1) */
  t: number;
  lat: number; lon: number;
  /** distanza dal punto toccato, in metri */
  dist: number;
}

/** Per ogni incrocio, il gruppo di sentieri collegati di cui fa parte; `main` è il gruppo più grande. Si calcola al primo percorso. */
const parts = new WeakMap<TrailGraph, { of: Int32Array; main: number }>();
export function connected(g: TrailGraph) {
  let p = parts.get(g);
  if (p) return p;
  const of = Int32Array.from({ length: g.n }, (_, i) => i);
  const root = (i: number) => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; };
  for (let i = 0; i < g.e; i++) { const a = root(g.from[i]), b = root(g.to[i]); if (a !== b) of[Math.max(a, b)] = Math.min(a, b); }
  const size = new Uint32Array(g.n);
  let main = 0;
  for (let i = 0; i < g.n; i++) { of[i] = root(i); if (++size[of[i]] > size[main]) main = of[i]; }
  parts.set(g, p = { of, main });
  return p;
}

/** Aggancia un punto al tratto più vicino entro maxDist metri. onlyPart: solo tra i sentieri di quel gruppo; allowed: solo tra i tratti accettati. */
export function snapToTrail(g: TrailGraph, lat: number, lon: number, maxDist = 400, onlyPart?: number, allowed?: (edge: number) => boolean): Snap | null {
  const cl = Math.cos((lat * Math.PI) / 180);
  const reach = Math.ceil(maxDist / (CELL * metersPerDeg * cl)) ;
  const r0 = Math.floor(lat / CELL), c0 = Math.floor(lon / CELL);
  const seen = new Set<number>();
  let best: Snap | null = null;
  for (let r = r0 - reach; r <= r0 + reach; r++) for (let c = c0 - reach; c <= c0 + reach; c++) {
    const list = g.grid.get(r * 100000 + c);
    if (!list) continue;
    for (const i of list) {
      if (seen.has(i)) continue;
      seen.add(i);
      if (onlyPart !== undefined && connected(g).of[g.from[i]] !== onlyPart) continue;
      if (allowed && !allowed(i)) continue;
      const co = edgeCoords(g, i);
      // lunghezze in metri piani locali
      let total = 0;
      const segLen: number[] = [];
      for (let k = 1; k < co.length; k++) {
        const dx = (co[k][1] - co[k - 1][1]) * cl, dy = co[k][0] - co[k - 1][0];
        segLen.push(Math.hypot(dx, dy) * metersPerDeg); total += segLen[k - 1];
      }
      let acc = 0;
      for (let k = 1; k < co.length; k++) {
        const ax = co[k - 1][1] * cl, ay = co[k - 1][0], bx = co[k][1] * cl, by = co[k][0];
        const px = lon * cl, py = lat;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const f = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
        const qx = ax + dx * f, qy = ay + dy * f;
        const d = Math.hypot(px - qx, py - qy) * metersPerDeg;
        if (d <= maxDist && (!best || d < best.dist)) {
          best = { edge: i, t: total > 0 ? (acc + segLen[k - 1] * f) / total : 0, lat: qy, lon: qx / cl, dist: d };
        }
        acc += segLen[k - 1];
      }
    }
  }
  return best;
}

/** Tempo di cammino in secondi (DIN 33466). */
export function walkSeconds(lenM: number, upM: number, downM: number): number {
  const h = lenM * 0.9;             // 4 km/h
  const v = upM * 12 + downM * 7.2; // 300 m/h in salita, 500 m/h in discesa
  return Math.max(h, v) + Math.min(h, v) / 2;
}

export function profilePenalty(attr: number, profile: TrailProfile): number {
  const kind = attrKind(attr), sac = attrSac(attr);
  if (profile === 'hike') {
    // si evitano ferrate e tratti alpinistici, ma senza giri enormi
    if (kind === 4) return 6;
    if (sac >= 5) return 4;
    if (sac === 4) return 1.8;
  }
  if (kind === 3) return 2;
  if (kind === 2) return 1.2;
  return 1;
}

export interface RouteResult {
  coords: [number, number][];
  lengthM: number; upM: number; downM: number; seconds: number;
  /** tratti percorsi, per il dettaglio di tipo, fondo, SAC e numero del sentiero */
  parts: { attr: number; ref: string; lengthM: number }[];
}

/** Parte di un tratto, nel verso dato, tra le frazioni t0 e t1. */
function partial(g: TrailGraph, edge: number, t0: number, t1: number) {
  const f = Math.abs(t1 - t0);
  const forward = t1 >= t0;
  const up = forward ? g.up[edge] : g.down[edge];
  const down = forward ? g.down[edge] : g.up[edge];
  return { len: g.len[edge] * f, up: up * f, down: down * f };
}

/** Lunghezza della linea fino a ogni punto, in gradi di latitudine */
function measure(co: [number, number][]): number[] {
  const cum = [0];
  for (let k = 1; k < co.length; k++) cum.push(cum[k - 1] + Math.hypot(co[k][0] - co[k - 1][0], (co[k][1] - co[k - 1][1]) * Math.cos(co[k][0] * Math.PI / 180)));
  return cum;
}

/** Punto alla frazione t (0..1) della linea */
export function pointAt(co: [number, number][], t: number, cum = measure(co)): [number, number] {
  const d = t * (cum[cum.length - 1] || 1);
  for (let k = 1; k < co.length; k++) if (cum[k] >= d) {
    const f = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    return [co[k - 1][0] + (co[k][0] - co[k - 1][0]) * f, co[k - 1][1] + (co[k][1] - co[k - 1][1]) * f];
  }
  return co[co.length - 1];
}

/** Pezzo della linea di un tratto fra le frazioni t0 e t1, nel verso t0 -> t1 */
export function sliceCoords(g: TrailGraph, edge: number, t0: number, t1: number): [number, number][] {
  const co = edgeCoords(g, edge), cum = measure(co), total = cum[cum.length - 1] || 1;
  const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
  const out: [number, number][] = [pointAt(co, lo, cum)];
  for (let k = 1; k < co.length - 1; k++) { const t = cum[k] / total; if (t > lo && t < hi) out.push(co[k]); }
  out.push(pointAt(co, hi, cum));
  return t1 >= t0 ? out : out.reverse();
}

/** Vettori di lavoro di findRoute, grandi come la rete: si tengono pronti e dopo ogni ricerca si rimettono a posto solo gli
 *  incroci visti. Rifarli ogni volta costava più della ricerca. */
const work = new WeakMap<TrailGraph, { dist: Float64Array; prev: Int32Array; heap: Heap }>();
/** Le lunghezze della rete sono in metri interi, quindi la stima verso l'arrivo può superare di poco il vero: la ricerca
 *  continua ancora per questi secondi, altrimenti usciva una via quasi pari invece della più rapida */
const ROUNDING_S = 5;

/** Percorso più rapido tra due punti agganciati. */
export function findRoute(g: TrailGraph, a: Snap, b: Snap, profile: TrailProfile = 'hike'): RouteResult | null {
  const cost = (attr: number, l: number, u: number, d: number) => walkSeconds(l, u, d) * profilePenalty(attr, profile);
  const coslat = Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
  const h = (v: number) => {
    const dy = g.vLat[v] / 1e6 - b.lat, dx = (g.vLon[v] / 1e6 - b.lon) * coslat;
    return Math.hypot(dx, dy) * metersPerDeg * 0.9;
  };

  // Stesso tratto: percorso diretto (si confronta comunque con quello che passa dagli incroci)
  let direct: { c: number } | null = null;
  if (a.edge === b.edge) {
    const p = partial(g, a.edge, a.t, b.t);
    direct = { c: cost(g.attr[a.edge], p.len, p.up, p.down) };
  }

  let w0 = work.get(g);
  if (!w0) work.set(g, w0 = { dist: new Float64Array(g.n).fill(Infinity), prev: new Int32Array(g.n), heap: new Heap(4096) });
  const { dist, prev, heap } = w0, seen: number[] = []; // prev = adj (tratto*2+verso) usato per arrivare, -2 alla partenza
  heap.n = 0;
  const reach = (v: number, c: number, by: number) => {
    if (c >= dist[v]) return;
    if (dist[v] === Infinity) seen.push(v);
    dist[v] = c; prev[v] = by; heap.push(c + h(v), v);
  };

  // partenza: dal punto agganciato verso i due estremi del suo tratto
  const ea = a.edge;
  const toFrom = partial(g, ea, a.t, 0), toTo = partial(g, ea, a.t, 1);
  const startCosts: [number, number][] = [
    [g.from[ea], cost(g.attr[ea], toFrom.len, toFrom.up, toFrom.down)],
    [g.to[ea], cost(g.attr[ea], toTo.len, toTo.up, toTo.down)],
  ];
  for (const [v, c] of startCosts) reach(v, c, -2);

  // arrivo: dai due estremi del tratto di b fino al punto agganciato
  const eb = b.edge;
  const fromFromB = partial(g, eb, 0, b.t), fromToB = partial(g, eb, 1, b.t);
  const endCosts: [number, number][] = [
    [g.from[eb], cost(g.attr[eb], fromFromB.len, fromFromB.up, fromFromB.down)],
    [g.to[eb], cost(g.attr[eb], fromToB.len, fromToB.up, fromToB.down)],
  ];
  // Capo del tratto (0 o 1) da usare per un incrocio: in un anello sono lo stesso incrocio e si prende il verso migliore
  const side = (c: [number, number][], v: number) => (c[1][0] !== v || (c[0][0] === v && c[0][1] <= c[1][1]) ? 0 : 1);
  const endCost = new Map(endCosts.map(([v]) => [v, endCosts[side(endCosts, v)][1]]));
  let bestTotal = direct ? direct.c : Infinity, bestEnd = -1;

  while (heap.n) {
    const f = heap.f[0], v = heap.pop();
    if (f >= bestTotal + ROUNDING_S) break;
    if (f > dist[v] + h(v)) continue; // nel frattempo ci si è arrivati per una via migliore
    const ec = endCost.get(v);
    if (ec !== undefined && dist[v] + ec < bestTotal) { bestTotal = dist[v] + ec; bestEnd = v; }
    for (let k = g.adjStart[v]; k < g.adjStart[v + 1]; k++) {
      const ad = g.adj[k], edge = ad >> 1, rev = ad & 1;
      reach(rev ? g.from[edge] : g.to[edge], dist[v] + cost(g.attr[edge], g.len[edge], rev ? g.down[edge] : g.up[edge], rev ? g.up[edge] : g.down[edge]), ad);
    }
  }

  // Ricostruzione
  type Piece = { edge: number; t0: number; t1: number };
  let pieces: Piece[];
  if (bestEnd < 0) {
    pieces = direct ? [{ edge: ea, t0: a.t, t1: b.t }] : [];
  } else {
    const mid: Piece[] = [];
    let v = bestEnd;
    while (prev[v] >= 0) {
      const ad = prev[v], edge = ad >> 1, rev = ad & 1;
      mid.push({ edge, t0: rev ? 1 : 0, t1: rev ? 0 : 1 });
      v = rev ? g.to[edge] : g.from[edge];
    }
    mid.reverse();
    const startPiece = { edge: ea, t0: a.t, t1: side(startCosts, v) };
    const endPiece = { edge: eb, t0: side(endCosts, bestEnd), t1: b.t };
    pieces = [startPiece, ...mid, endPiece];
  }

  for (const v of seen) dist[v] = Infinity;
  if (!pieces.length) return null;

  const coords: [number, number][] = [];
  const parts: RouteResult['parts'] = [];
  let lengthM = 0, upM = 0, downM = 0;
  for (const pc of pieces) {
    if (pc.t0 === pc.t1) continue;
    const p = partial(g, pc.edge, pc.t0, pc.t1);
    lengthM += p.len; upM += p.up; downM += p.down;
    const seg = sliceCoords(g, pc.edge, pc.t0, pc.t1);
    if (coords.length) seg.shift();
    coords.push(...seg);
    const attr = g.attr[pc.edge], ref = g.refs[g.ref[pc.edge]] || '';
    const last = parts[parts.length - 1];
    if (last && last.attr === attr && last.ref === ref) last.lengthM += p.len;
    else parts.push({ attr, ref, lengthM: p.len });
  }
  return { coords, lengthM, upM, downM, seconds: walkSeconds(lengthM, upM, downM), parts };
}

/** Oltre questa distanza dal sentiero la tappa si considera fuori sentiero */
export const NEAR_TRAIL_M = 400;
export const FAR_TRAIL_M = 1500;

/** Il sentiero più vicino: prima entro la distanza normale, poi, se si accetta, fino a `max` */
export const nearTrail = (g: TrailGraph, [lat, lon]: [number, number], max: number, onlyPart?: number, allowed?: (edge: number) => boolean) =>
  snapToTrail(g, lat, lon, Math.min(max, NEAR_TRAIL_M), onlyPart, allowed) ?? (max > NEAR_TRAIL_M ? snapToTrail(g, lat, lon, max, onlyPart, allowed) : null);

/** Aggancia le tappe in modo che si possano unire. Il sentiero più vicino può essere un pezzetto isolato: da lì non si va da
 *  nessuna parte e tra le tappe restava una linea dritta. Lontano dai sentieri è dritto solo l'ultimo pezzo, non tutto il tratto. */
export function snapStops(g: TrailGraph, points: [number, number][]): (Snap | null)[] {
  const snaps = points.map(p => nearTrail(g, p, FAR_TRAIL_M));
  const { of, main } = connected(g), partOf = (s: Snap) => of[g.from[s.edge]];
  const found = snaps.filter(s => !!s);
  if (found.every(s => partOf(s) === partOf(found[0]))) return snaps;
  return snaps.map((s, i) => (!s || partOf(s) === main ? s : nearTrail(g, points[i], FAR_TRAIL_M, main) ?? s));
}

/** Percorsi tra tappe consecutive; null dove non c'è un sentiero che le unisce */
export function routeStops(g: TrailGraph, points: [number, number][], profile: TrailProfile) {
  const snaps = snapStops(g, points);
  const legs = snaps.slice(1).map((b, i) => { const a = snaps[i]; return a && b ? findRoute(g, a, b, profile) : null; });
  return { snaps, legs };
}

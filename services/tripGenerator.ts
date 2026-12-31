// Giri di più giorni, senza rete: da rifugio a rifugio, con gli obiettivi al giorno (richiesta 32; docs/gruppo-6-pianificatore.md).
// Riusa zona, nocciolo, voto e tappe di services/loopGenerator.ts. Quello che cambia è la ricerca:
// 1. si scelgono le file di rifugi in cui ogni giornata sta nella misura chiesta e l'ultima riporta alla partenza;
// 2. per le file migliori si traccia davvero ogni giorno, evitando le strade già fatte; un giorno troppo corto si allunga
//    passando da un punto in più, quello che lo porta più vicino alla richiesta.
import { getDistance } from '../utils/geo.ts';
import type { TrailGraph } from './trailGraph.ts';
import {
  buildArea, buildCore, choose, GOOD_DAY, LoopSearch, MAX_MEETS, readRequest, ROADS, StopMaker, tidy,
  type Area, type Ask, type Bed, type Core, type Found, type LoopAnswer, type LoopRequest, type NamedPlace,
} from './loopGenerator.ts';

export const TRIP_BUDGET_MS = 5000, MAX_DAYS = 5;
const BED_M = 150;              // un rifugio più lontano di così dal sentiero non è sul giro
const SAME_PLACE_M = 60;        // una tappa così vicina a un rifugio è quel rifugio (come utils/tripPlan.ts)
const NEAR_START_M = 1000;      // dormire accanto alla partenza non è una tappa
const MAX_BEDS = 90, BEAM = 90, SAME_BED = 8; // posti guardati; file tenute a ogni notte, e quante con lo stesso ultimo posto
const LONG_DAY = 1.25;          // una giornata senza deviazioni già più lunga di così non va bene
const SHORT_DAY = 0.93;         // sotto questa parte della richiesta si cerca un punto in più
const VARIANTS = 6, TRIES = 600;  // strade provate per una giornata; giri rifatti con altre strade
const TOLL_S = 1200;            // passare da un posto dove si è già stati: come venti minuti di strada in più
const JOIN_M = 200;             // due incontri così vicini lungo il giro sono lo stesso incrocio

/** Una fila: per ogni giorno i punti da toccare (posizioni in `points`), partenza esclusa e arrivo compreso */
interface Chain { days: number[][]; at: number; seen: number; len: number; up: number; down: number; cost: number }
interface Row { len: Float64Array; up: Float64Array; down: Float64Array }

class TripSearch extends LoopSearch {
  private nDays: number; private nVia: number; private sleepVia: Set<number>; private bedVia: Set<number>;
  /** Punti fra cui si sceglie: partenza, posti obbligati, posti dove dormire (indici del nocciolo) */
  private points: number[]; private bedFrom: number; private spotBeds: number;
  private rows = new Map<number, Row>();
  /** Posti già toccati nei giorni prima */
  private seen: Uint8Array;
  /** Le file dei giri tenuti e le loro giornate, per rifarle in altri modi */
  private made = new Map<string, { c: Chain; days: number[][] }>();

  constructor(g: TrailGraph, A: Area, C: Core, ask: Ask, nVia: number, nBeds: number, nDays: number, sleepVia: number[], bedVia: number[], stopAt: number) {
    super(g, A, C, ask, nVia, 1, stopAt);
    const at = Array.from(A.spot, v => (v < 0 ? -1 : C.of[v]));
    this.spotBeds = at.length - nBeds;
    this.points = [this.S, ...this.viaV, ...at.slice(this.spotBeds)];
    this.seen = new Uint8Array(C.n);
    this.bedFrom = 1 + nVia; this.nVia = nVia; this.nDays = nDays; this.sleepVia = new Set(sleepVia); this.bedVia = new Set(bedVia);
    // I posti dove si dorme si raggiungono, ma non sono cime da toccare per strada
    this.goalV = at.slice(1 + nVia, this.spotBeds).filter(v => v >= 0);
    for (const v of at.slice(this.spotBeds)) if (v >= 0) { this.isGoal[v] = 0; this.keep[v] = 1; }
    for (const v of this.goalV) this.isGoal[v] = 1;
    this.maxCost = Math.max(ask.time, 1800) * 1.5 * this.roads.minor;
  }

  override minimum(): undefined { return undefined; }

  /** Perché non c'è nemmeno una fila di posti dove dormire: mancano, o ce ne sarebbero senza le tappe obbligate */
  none: 'no-beds' | 'via-days' | 'nothing' = 'no-beds';

  override run(): boolean {
    this.home.run(this.S, true, null, 1, Infinity, this.stopAt);
    const all = this.lines(this.nVia);
    if (!all.length) {
      if (this.nVia && this.lines(0).length) this.none = 'via-days';
      // Finito il tempo non si può dire che i rifugi non ci sono
      else if (performance.now() > this.stopAt) this.none = 'nothing';
      return false;
    }
    // Prima le file più vicine alla richiesta, ma senza insistere sempre sugli stessi rifugi
    const times = new Map<number, number>(), left = all.slice(0, 400);
    for (let n = 0; left.length && performance.now() < this.stopAt; n++) {
      let best = 0, low = Infinity;
      left.forEach((c, i) => { const s = c.cost + c.days.reduce((x, d) => x + (times.get(d[d.length - 1]) ?? 0), 0) * 0.12; if (s < low) { low = s; best = i; } });
      const [c] = left.splice(best, 1);
      for (const d of c.days) times.set(d[d.length - 1], (times.get(d[d.length - 1]) ?? 0) + 1);
      this.build(c, []);
      if (n >= 11 && n % 4 === 3 && this.settled()) return true;
    }
    // I giri migliori rifatti: un giorno per volta tenendo fermi gli altri, perché spesso è uno solo a incrociarli o a venire corto;
    // e ogni tanto tutti, con altre strade prese a caso
    for (let n = 0; n < TRIES && performance.now() < this.stopAt; n++) {
      const top = this.ranked().slice(0, 24); if (!top.length) break;
      const t = this.made.get(this.keyOf(top[Math.min(this.rnd(top.length), this.rnd(top.length))]));
      if (t && n % 3) this.redo(t, this.rnd(t.days.length), Math.max(0, this.rnd(6) - 3));
      else if (t) this.build(t.c, t.c.days.map(() => Math.max(0, this.rnd(VARIANTS * 2) - VARIANTS + 1)));
      if (n % 12 === 11 && this.settled()) break;
    }
    return true;
  }

  private keyOf(f: Found) { return `${Math.round(f.len)}/${f.nights!.map(n => `${n.bed}:${n.arc}`).join(',')}`; }

  /** Tre giri buoni e diversi: inutile cercare ancora */
  private settled(): boolean {
    const good = this.different().filter(f => f.meets! <= MAX_MEETS && f.dev < GOOD_DAY * 0.6 && f.way < 0.15 && f.rep + f.beside < f.len * 0.12 && f.road <= f.len * this.roads.limit);
    return good.length === 3 && (!this.goalV.length || good.some(f => f.touched > 0));
  }

  /** Vie più rapide da un punto a tutti gli altri */
  private row(p: number): Row {
    let r = this.rows.get(p);
    if (r) return r;
    const { fwd, points } = this, n = points.length;
    r = { len: new Float64Array(n).fill(Infinity), up: new Float64Array(n), down: new Float64Array(n) };
    if (fwd.run(points[p], false, null, 1, this.maxCost, this.stopAt)) points.forEach((v, i) => {
      if (v >= 0 && i !== p && fwd.done[v]) { r!.len[i] = fwd.L[v]; r!.up[i] = fwd.U[v]; r!.down[i] = fwd.W[v]; }
    });
    this.rows.set(p, r);
    return r;
  }

  /** Quanto una giornata riempie la richiesta: 1 = giusta. `most` è la misura più piena, `least` la più vuota */
  private fill(len: number, up: number, down: number) {
    const { ask } = this, all: number[] = [];
    if (ask.km) all.push(len / 1000 / ask.km);
    if (ask.up) all.push(up / ask.up);
    if (ask.hours) all.push(this.seconds(len, up, down) / ask.time);
    return { most: Math.max(...all), least: Math.min(...all) };
  }
  private seconds(len: number, up: number, down: number) { const h = len * 0.9, v = up * 12 + down * 7.2; return Math.max(h, v) + Math.min(h, v) / 2; }

  /** Tutte le file di posti dove dormire che tornano alla partenza nei giorni chiesti, dalla più vicina alla richiesta.
   *  nVia: tappe obbligate da toccare (0 = senza, per capire se sono loro a non lasciare giri) */
  private lines(nVia: number): Chain[] {
    const { points, home, bedFrom, nDays, ask } = this, every = (1 << nVia) - 1, done: Chain[] = [];
    const isBed = (j: number) => j >= bedFrom || this.sleepVia.has(j - 1) || this.bedVia.has(j - 1);
    const homeDays = points.map(v => (v >= 0 && home.done[v] ? home.D[v] / ask.time : Infinity));
    let level: Chain[] = [{ days: [], at: 0, seen: 0, len: 0, up: 0, down: 0, cost: 0 }];
    for (let day = 1; day <= nDays && level.length; day++) {
      const next: Chain[] = [], last = day === nDays;
      const go = (c: Chain, today: number[]) => {
        if (performance.now() > this.stopAt) return;
        const r = this.row(c.at);
        const reach = (j: number) => {
          if (!(r.len[j] < Infinity)) return null;
          const len = c.len + r.len[j], up = c.up + r.up[j], down = c.down + r.down[j], f = this.fill(len, up, down);
          return f.most > LONG_DAY ? null : { len, up, down, f };
        };
        const end = (j: number, seen: number) => {
          const x = reach(j); if (!x) return;
          const cost = c.cost + Math.max(0, x.f.most - 1) * 5 + Math.max(0, 1 - x.f.least) * 0.3;
          (last ? done : next).push({ days: [...c.days, [...today, j]], at: j, seen, len: 0, up: 0, down: 0, cost });
        };
        for (let v = 0; v < nVia; v++) if (!(c.seen & (1 << v)) && !this.sleepVia.has(v)) {
          const x = reach(1 + v); if (x) go({ ...c, at: 1 + v, seen: c.seen | (1 << v), len: x.len, up: x.up, down: x.down }, [...today, 1 + v]);
        }
        if (last) { if (c.seen === every) end(0, c.seen); return; }
        const slept = new Set(c.days.map(d => d[d.length - 1]));
        for (let j = 1; j < points.length; j++) {
          if (!isBed(j) || slept.has(j) || points[j] < 0 || (nVia && j < bedFrom && c.seen & (1 << (j - 1)))) continue;
          if (homeDays[j] > (nDays - day) * 1.3) continue; // da lì non si torna in tempo
          end(j, j < bedFrom ? c.seen | (1 << (j - 1)) : c.seen);
        }
      };
      for (const c of level) go(c, []);
      next.sort((a, b) => a.cost - b.cost);
      const per = new Map<string, number>();
      level = next.filter(c => { const k = `${c.at}/${c.seen}`, n = per.get(k) ?? 0; per.set(k, n + 1); return n < SAME_BED; }).slice(0, BEAM * (nVia ? 3 : 1));
    }
    return done.sort((a, b) => a.cost - b.cost);
  }

  /** Quante volte il giro ripassa da un posto dove è già stato: un «8» una volta. Un tratto rifatto conta una volta sola; le code
   *  avanti e indietro (il sentierino del rifugio, il primo tratto rifatto al ritorno) non sono incroci. `open`: giro non ancora chiuso */
  private crossings(list: number[], open = false): number {
    const { C, visits, count } = this, arcs: number[] = [];
    for (const x of list) if (arcs.length && arcs[arcs.length - 1] === (x ^ 1)) arcs.pop(); else arcs.push(x);
    let a = 0, b = arcs.length;
    if (!open) while (b - a > 2 && arcs[a] === (arcs[b - 1] ^ 1)) { a++; b--; }
    if (b <= a) return 0;
    let n = 0, pos = 0, last = -Infinity;
    visits[this.head(arcs[a] ^ 1)] = 1;
    for (let i = a; i < b; i++) {
      const c = arcs[i] >> 1, v = this.head(arcs[i]), again = count[c] > 0;
      if (again) { if (pos - last > JOIN_M) n++; last = pos + C.len[c]; }
      pos += C.len[c]; count[c] = 1;
      if (!again && visits[v] && (open || i < b - 1)) { if (pos - last > JOIN_M) n++; last = pos; }
      visits[v] = 1;
    }
    visits[this.head(arcs[a] ^ 1)] = 0;
    for (let i = a; i < b; i++) { count[arcs[i] >> 1] = 0; visits[this.head(arcs[i])] = 0; }
    return n;
  }
  /** Quanto pesano nel voto: un «8» poco, di più quasi mai */
  private knots(meets: number) { return meets ? 0.08 + Math.max(0, meets - MAX_MEETS) * 0.8 : 0; }

  /** Traccia la fila giorno per giorno; `variants`: per ogni giorno, quale dei punti in più prendere, dal migliore */
  private build(c: Chain, variants: number[]) {
    this.used.fill(0); this.seen.fill(0); this.seen[this.S] = 1;
    const days: number[][] = []; let from = this.S;
    for (const [i, d] of c.days.entries()) {
      const arcs = this.day([from, ...d.map(j => this.points[j])], variants[i] ?? 0, days.flat());
      if (!arcs?.length) return;
      for (const x of arcs) { this.used[x >> 1] = 1; this.seen[this.head(x)] = 1; }
      days.push(arcs); from = this.points[d[d.length - 1]];
    }
    this.keepTrip(c, days);
  }

  /** Rifà una giornata sola: gli altri giorni restano, e si contano gli incroci del giro intero */
  private redo({ c, days }: { c: Chain; days: number[][] }, i: number, variant: number) {
    const before = days.slice(0, i).flat(), after = days.slice(i + 1).flat(), prev = i ? c.days[i - 1] : null;
    this.used.fill(0); this.seen.fill(0); this.seen[this.S] = 1; this.mark([before, after]);
    const arcs = this.day([prev ? this.points[prev[prev.length - 1]] : this.S, ...c.days[i].map(j => this.points[j])], variant, before, after);
    if (arcs?.length) this.keepTrip(c, days.map((d, k) => (k === i ? arcs : d)));
  }

  /** Segna come già fatti i tratti e i posti di queste vie; `undo` li rimette com'erano */
  private mark(legs: number[][]) {
    const now: number[] = [], at: number[] = [];
    for (const x of legs.flat()) {
      const v = this.head(x);
      if (!this.used[x >> 1]) { this.used[x >> 1] = 1; now.push(x >> 1); }
      if (!this.seen[v]) { this.seen[v] = 1; at.push(v); }
    }
    return () => { for (const x of now) this.used[x] = 0; for (const v of at) this.seen[v] = 0; };
  }

  private day(pts: number[], variant: number, before: number[], after: number[] = []): number[] | null {
    const { fwd, bwd, used, seen, C } = this, legs: number[][] = [], undo: (() => void)[] = [], last = pts[pts.length - 1] === this.S;
    const knots = (x: number[][]) => this.knots(this.crossings([...before, ...x.flat(), ...after], !last && !after.length));
    for (let i = 1; i < pts.length; i++) {
      if (!fwd.run(pts[i - 1], false, used, 4, this.maxCost * 4, this.stopAt, pts[i], C.cost, seen, TOLL_S) || !fwd.done[pts[i]]) { undo.forEach(f => f()); return null; }
      const leg = fwd.path(pts[i], false); legs.push(leg); undo.push(this.mark([leg]));
    }
    undo.forEach(f => f());
    const s0 = this.sum(legs.flat()), rep = (list: number[]) => list.reduce((m, x) => m + (used[x >> 1] ? C.len[x >> 1] : 0), 0);
    let options: { score: number; legs: number[][] }[] = [{ score: this.rate(this.deviation(s0.len, s0.up, s0.down), 2 * rep(legs.flat()), s0.road, s0.len) + knots(legs), legs }];
    if (this.fill(s0.len, s0.up, s0.down).least < SHORT_DAY) for (let k = 0; k < legs.length; k++) {
      const rest = legs.filter((_, i) => i !== k), f0 = this.sum(rest.flat()), r0 = rep(rest.flat()), back = this.mark(rest);
      const go = fwd.run(pts[k], false, used, 4, this.maxCost, this.stopAt, -1, C.cost, seen, TOLL_S) && bwd.run(pts[k + 1], true, used, 4, this.maxCost, this.stopAt, -1, C.cost, seen, TOLL_S);
      back();
      if (!go) break;
      const GOAL = 16, bestQ = new Int32Array(17), bestS = new Float64Array(17).fill(Infinity);
      for (let q = 0; q < C.n; q++) {
        if (!fwd.done[q] || !bwd.done[q] || q === pts[k] || q === pts[k + 1]) continue;
        if (!this.keep[q] && fwd.P[q] >> 1 === bwd.P[q] >> 1) continue; // una coda
        const len = f0.len + fwd.L[q] + bwd.L[q], up = f0.up + fwd.U[q] + bwd.U[q], down = f0.down + fwd.W[q] + bwd.W[q];
        const s = this.rate(this.deviation(len, up, down), 2 * (r0 + fwd.R[q] + bwd.R[q]), f0.road + fwd.O[q] + bwd.O[q], len);
        const i = this.isGoal[q] ? GOAL : this.sector[q], v = this.isGoal[q] ? s - 0.25 : s;
        if (v < bestS[i]) { bestS[i] = v; bestQ[i] = q; }
      }
      bestS.forEach((score, i) => {
        if (score === Infinity) return;
        const way = [...legs.slice(0, k), fwd.path(bestQ[i], false), bwd.path(bestQ[i], true), ...legs.slice(k + 1)];
        options.push({ score: score + knots(way), legs: way });
      });
    }
    options = options.sort((a, b) => a.score - b.score);
    return tidy(options[Math.min(variant, options.length - 1)].legs.flat(), C, this.keep);
  }

  /** Voto del giro intero: conta di più la giornata peggiore */
  private keepTrip(c: Chain, days: number[][]) {
    const { A, C, count, visits } = this, arcs = days.flat(), all = this.sum(arcs);
    const devs = days.map(d => { const s = this.sum(d); return this.deviation(s.len, s.up, s.down); });
    const dev = (Math.max(...devs) + devs.reduce((a, b) => a + b, 0) / devs.length) / 2;
    let rep = 0, touched = 0, la = 0, lo = 0, mix = 0;
    for (const x of arcs) {
      const k = ++count[x >> 1], l = C.len[x >> 1], v = this.head(x); rep += k === 2 ? l * 2 : k > 2 ? l : 0;
      if (this.isGoal[v] && !visits[v]) { visits[v] = 1; touched++; }
      la += A.lat[C.v[v]] * l; lo += A.lon[C.v[v]] * l; mix = (mix + Math.imul((x >> 1) + 1, 0x9e3779b1)) >>> 0;
    }
    for (const x of arcs) { count[x >> 1] = 0; visits[this.head(x)] = 0; }
    const way = this.astray(this.azimuth(la / all.len, lo / all.len)), meets = this.crossings(arcs);
    const score = this.rate(dev, rep, all.road, all.len) + this.knots(meets) - (touched ? 0.15 + Math.min(touched, 3) * 0.05 : 0) + way;
    let arc = 0;
    const nights = days.slice(0, -1).map((d, i) => { const j = c.days[i][c.days[i].length - 1]; return { arc: (arc += d.length), bed: j >= this.bedFrom ? j - this.bedFrom : -j }; });
    const f: Found = { pts: [], legs: [], arcs, ...all, rep, dev, score, way, touched, beside: 0, plain: false, nights, meets };
    this.made.set(this.keyOf(f), { c, days });
    const key = `${Math.round(all.len)}/${mix}`, old = this.pool.get(key);
    if (!old || score < old.score) this.pool.set(key, f);
  }
}

/** Posti dove dormire a portata, sul sentiero e distanti fra loro; se sono troppi, sparsi per distanza */
function bedsNear(req: LoopRequest, reachM: number, place: (p: [number, number], max: number, moved: number) => { snap: NamedPlace['snap']; at: [number, number] } | null): NamedPlace[] {
  const co = Math.cos((req.start[0] * Math.PI) / 180), m = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * co) * 111195;
  const s = { lat: req.start[0], lon: req.start[1] }, out: Bed[] = [];
  const near = (req.beds ?? []).map(b => ({ b, d: m(b, s) })).filter(x => x.d < reachM && x.d > NEAR_START_M)
    .sort((x, y) => Number(x.b.kind !== 'hut') - Number(y.b.kind !== 'hut') || x.d - y.d || (x.b.name < y.b.name ? -1 : 1));
  for (const { b } of near) if (!out.some(o => m(o, b) < 150)) out.push(b);
  out.sort((x, y) => m(x, s) - m(y, s));
  const placed = out.flatMap(b => { const p = place([b.lat, b.lon], BED_M, 0); return p ? [{ name: b.name, snap: p.snap, at: p.at }] : []; });
  return placed.length <= MAX_BEDS ? placed : Array.from({ length: MAX_BEDS }, (_, i) => placed[Math.floor((i * placed.length) / MAX_BEDS)]);
}

export function generateTrips(g: TrailGraph, req: LoopRequest): LoopAnswer {
  const t0 = performance.now(), budget = req.budgetMs ?? TRIP_BUDGET_MS, nDays = Math.min(MAX_DAYS, Math.max(2, Math.round(req.days ?? 2)));
  const answer = (a: Omit<LoopAnswer, 'ms'>): LoopAnswer => ({ ...a, ms: performance.now() - t0 });
  const wide = Math.max(1.15, nDays / 2.2), read = readRequest(g, req, wide);
  if ('why' in read) return answer({ loops: [], ...read });
  const { ok, start, vias, ask, goals, ceiling, place } = read;
  const sleepVia = (req.sleepVia ?? []).filter(i => i < vias.length), all = bedsNear(req, (ask.time / 3600) * 2600 * wide, place);
  // Un rifugio che è già una tappa obbligata conta una volta sola, come tappa: altrimenti ci si dormirebbe due notti
  const same = (b: NamedPlace, i: number, m: number) => getDistance(b.at![0], b.at![1], req.via[i][0], req.via[i][1]) * 1000 < m;
  const bedVia = vias.flatMap((_, i) => (!sleepVia.includes(i) && all.some(b => same(b, i, SAME_PLACE_M)) ? [i] : []));
  const beds = all.filter(b => !sleepVia.some(i => same(b, i, BED_M)) && !bedVia.some(i => same(b, i, SAME_PLACE_M)));
  if (beds.length + sleepVia.length + bedVia.length < nDays - 1) return answer({ loops: [], why: 'no-beds' });
  const A = buildArea(g, ok, [start.snap, ...vias.map(v => v.snap), ...goals.map(x => x.snap), ...beds.map(b => b.snap)], vias.length, ask.time * wide, t0 + budget * 0.3, ceiling);
  if (A.lost.length) return answer({ loops: [], why: 'via-too-far', unreachableVia: A.lost });
  if (A.spot[0] < 0) return answer({ loops: [], why: 'nothing' });
  const C = buildCore(A, [...new Set(A.spot)].filter(v => v >= 0), ROADS[ask.roads]);
  if (!C.len.length) return answer({ loops: [], why: 'isolated' });
  const search = new TripSearch(g, A, C, ask, vias.length, beds.length, nDays, sleepVia, bedVia, t0 + budget * 0.7);
  if (!search.run()) return answer({ loops: [], why: search.none });
  return answer(choose(search, { g, A, C, ok, req, ask, start, vias, goals, beds, maker: new StopMaker(g, A) }, t0, budget));
}

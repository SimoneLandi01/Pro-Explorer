type Point = readonly [number, number];
const JOIN_M = 200, CELL_M = 100;
/** Il ritorno di una coda può scostarsi dall'andata di qualche metro, dove la tappa non è su un incrocio */
const TAIL_M = 150;
/** Tratti dritti spezzati: uno lungo da solo varrebbe più incroci */
const STEP_M = 50;
const dist = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Una tappa a metà di un sentiero mette un punto all'andata e non al ritorno: così le due passate hanno gli stessi punti */
function samePoints(xy: Point[]): Point[] {
  const cells = new Map<string, Point[]>(), key = (x: number, y: number) => `${x},${y}`, cell = (v: number) => Math.floor(v / CELL_M);
  for (const p of xy) { const k = key(cell(p[0]), cell(p[1])), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
  return xy.flatMap((b, i) => {
    if (!i) return [b];
    const a = xy[i - 1], len = dist(a, b), on: { t: number; p: Point }[] = [];
    for (let x = cell(Math.min(a[0], b[0]) - 1); x <= cell(Math.max(a[0], b[0]) + 1); x++) for (let y = cell(Math.min(a[1], b[1]) - 1); y <= cell(Math.max(a[1], b[1]) + 1); y++) for (const p of cells.get(key(x, y)) ?? []) {
      const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
      if (t > 0.5 && t < len - 0.5 && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len < 0.5) on.push({ t, p });
    }
    const row = [a, ...on.sort((p, q) => p.t - q.t).filter((o, k, l) => !k || o.t - l[k - 1].t > 0.5).map(o => o.p), b];
    return row.slice(1).flatMap((q, k) => {
      const p = row[k], n = Math.ceil(dist(p, q) / STEP_M);
      return Array.from({ length: n }, (_, j): Point => (j === n - 1 ? q : [p[0] + ((q[0] - p[0]) * (j + 1)) / n, p[1] + ((q[1] - p[1]) * (j + 1)) / n]));
    });
  });
}

/** Quante volte una linea chiusa ([lat, lon]) ripassa da un posto dove è già stata: un «8» una volta. Un tratto rifatto conta una volta
 *  sola, due incontri a meno di 200 m lungo la linea sono lo stesso. Le code avanti e indietro (il sentierino del rifugio, il primo tratto
 *  rifatto al ritorno) non sono incroci. Guarda la linea disegnata: vede anche ponti e sentieri che si incrociano senza un bivio. */
export function crossingsOf(coords: readonly Point[]): number {
  if (coords.length < 4) return 0;
  const kx = Math.cos((coords[0][0] * Math.PI) / 180) * 111195, flat: Point[] = [];
  for (const [la, lo] of coords) { const p: Point = [lo * kx, la * 111195]; if (!flat.length || dist(flat[flat.length - 1], p) >= 0.5) flat.push(p); }
  let xy: Point[] = [];
  for (const p of samePoints(flat)) {
    const n = xy.length;
    if (n && dist(xy[n - 1], p) < 0.5) continue;
    if (n > 1 && dist(xy[n - 2], p) < 0.5) xy.pop(); else xy.push(p);
  }
  let cut = 0;
  while (xy.length - 2 * cut > 3 && dist(xy[cut + 1], xy[xy.length - 2 - cut]) < 0.5) cut++;
  xy = xy.slice(cut, xy.length - cut);
  if (xy.length < 4) return 0;

  const pos = [0]; for (let i = 1; i < xy.length; i++) pos.push(pos[i - 1] + dist(xy[i], xy[i - 1]));
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const meet = (a: Point, b: Point, c: Point, d: Point) => [[a, c], [a, d], [b, c], [b, d]].some(([p, q]) => dist(p, q) < 0.5)
    || (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0);
  const cells = new Map<string, number[]>(), end = pos[pos.length - 1];
  let count = 0, last = -Infinity, tail: { from: number; at: number } | null = null;
  for (let i = 1; i < xy.length; i++) {
    const a = xy[i - 1], b = xy[i], keys = new Set<string>(), n = Math.max(1, Math.ceil(dist(a, b) / (CELL_M / 2)));
    for (let k = 0; k <= n; k++) for (const s of [-1, 1]) for (const t of [-1, 1]) keys.add(`${Math.floor((a[0] + ((b[0] - a[0]) * k) / n + s) / CELL_M)},${Math.floor((a[1] + ((b[1] - a[1]) * k) / n + t) / CELL_M)}`);
    const hits = new Set<number>();
    for (const k of keys) for (const j of cells.get(k) ?? []) if (j < i - 1 && !hits.has(j) && meet(xy[j - 1], xy[j], a, b)) hits.add(j);
    let real = false;
    for (const j of [...hits].sort((x, y) => y - x)) {
      const from = pos[j - 1], at = pos[i];
      // Appena girati, o ancora sulla strada dell'andata
      if (at - from < TAIL_M || (tail && at - tail.at < TAIL_M && Math.abs(tail.from - from) < TAIL_M)) tail = { from, at };
      else if (!(from < 1 && at > end - 1)) real = true; // l'ultimo incontro è il rientro alla partenza
    }
    if (real) { if (pos[i] - last > JOIN_M) count++; last = pos[i]; }
    for (const k of keys) { const l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  }
  return count;
}

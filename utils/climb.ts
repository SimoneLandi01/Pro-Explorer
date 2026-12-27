// Salita e discesa di un percorso: un solo calcolo per tracce GPX e pianificatore.
// Le quote dei file hanno un rumore di 1-3 m a punto: sommando ogni piccola salita uno stesso giro passava da 700 a
// oltre 1100 m. Quindi prima si fa la media delle quote su circa 100 m di percorso (come per le pendenze del
// profilo), poi un cambio di direzione conta solo da 5 m in su.
// Verificato il 27/12/2026 su 21 tracce vere: quote del file e quote del rilievo, fonti diverse, danno così quasi lo
// stesso valore. Dettagli in `docs/dislivello.md`.

const HALF_WINDOW_KM = 0.05;

/** Quote con la media su ±50 m di percorso. Partenza e arrivo restano esatti; i punti radi non si toccano.
 *  dists: km dalla partenza, crescenti. */
export function smoothAlong(eles: number[], dists: number[]): number[] {
  const n = eles.length;
  if (n < 3) return [...eles];
  // Area sotto il profilo fino a ogni punto: la media di un tratto è una differenza, senza dipendere da quanti punti ha
  const area = [0];
  for (let i = 1; i < n; i++) area.push(area[i - 1] + ((eles[i] + eles[i - 1]) / 2) * (dists[i] - dists[i - 1]));
  const areaAt = (d: number, k: number) => { // k: ultimo punto con distanza <= d
    if (k >= n - 1) return area[n - 1];
    const span = dists[k + 1] - dists[k], x = d - dists[k];
    return span > 0 ? area[k] + x * (eles[k] + ((eles[k + 1] - eles[k]) * x) / (2 * span)) : area[k];
  };
  const start = dists[0], end = dists[n - 1];
  let a = 0, b = 0;
  return eles.map((e, i) => {
    const d = dists[i], r = Math.min(HALF_WINDOW_KM, d - start, end - d);
    if (r <= 0 || (d - dists[i - 1] > r && dists[i + 1] - d > r)) return e;
    while (a < n - 1 && dists[a + 1] <= d - r) a++;
    while (b < n - 1 && dists[b + 1] <= d + r) b++;
    return (areaAt(d + r, b) - areaAt(d - r, a)) / (2 * r);
  });
}

/** Salita e discesa da una serie di quote: si sale o si scende solo se il cambio supera la soglia, e ogni cima o
 *  conca conta alla sua quota vera. Salita - discesa = arrivo - partenza. */
export function climbWithThreshold(eles: number[], threshold = 5): { up: number; down: number } {
  let up = 0, down = 0;
  if (eles.length < 2) return { up, down };
  let last = eles[0], lo = last, hi = last, dir = 0;
  const goTo = (v: number) => { if (v > last) up += v - last; else down += last - v; last = v; };
  for (const v of eles) {
    if (v > hi) hi = v;
    if (v < lo) lo = v;
    if (dir <= 0 && v - lo >= threshold) { goTo(lo); dir = 1; hi = v; }
    else if (dir >= 0 && hi - v >= threshold) { goTo(hi); dir = -1; lo = v; }
  }
  if (dir > 0) goTo(hi);
  else if (dir < 0) goTo(lo);
  goTo(eles[eles.length - 1]);
  return { up, down };
}

/** Salita e discesa lungo un percorso (quote in m, distanze in km dalla partenza). */
export const climbAlong = (eles: number[], dists: number[]) => climbWithThreshold(smoothAlong(eles, dists));

/** Salita e discesa tra due punti dello stesso percorso (km dalla partenza). La media delle quote si fa una volta sola,
 *  su tutto il percorso: così dall'inizio alla fine viene lo stesso valore di climbAlong. */
export function climbBetween(eles: number[], dists: number[]): (fromKm: number, toKm: number) => { up: number; down: number } {
  const smooth = smoothAlong(eles, dists), EPS = 1e-6; // un millimetro
  return (fromKm, toKm) => {
    const from = dists.findIndex(d => d >= fromKm - EPS);
    let to = from;
    while (to >= 0 && to < dists.length && dists[to] <= toKm + EPS) to++;
    return climbWithThreshold(from < 0 ? [] : smooth.slice(from, to));
  };
}

/** Secondi passati a salire (per la VAM), sulle quote mediate. Le soste oltre 2 minuti non contano. */
export function ascentSeconds(eles: number[], dists: number[], times: (number | undefined)[]): number {
  const s = smoothAlong(eles, dists);
  let sec = 0;
  for (let i = 1; i < s.length; i++) {
    const a = times[i - 1], b = times[i];
    if (s[i] <= s[i - 1] || !a || !b) continue;
    const dt = (b - a) / 1000;
    if (dt > 0 && dt < 120) sec += dt;
  }
  return sec;
}

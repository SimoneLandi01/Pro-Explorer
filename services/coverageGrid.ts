// Griglia della copertura stimata (public/data/copertura.dat), allineata alla proiezione della mappa:
// una cella = un pixel dello zoom 10 (circa 106 m). Usata dal calcolo (scripts/antenne) e dalla mappa.
const WORLD = 256 * 2 ** 10;
const X0 = 138615, Y0 = 92085; // angolo in alto a sinistra: 10,36° est, 47,11° nord; in basso fino a 45,35°
export const COVERAGE = { cols: 2016, rows: 1856 };

const lngAt = (x: number) => (x / WORLD) * 360 - 180;
const latAt = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;

export const cellCenter = (c: number, r: number) => ({ lat: latAt(Y0 + r + 0.5), lng: lngAt(X0 + c + 0.5) });

/** Angoli per la mappa: alto sinistra, alto destra, basso destra, basso sinistra */
export const COVERAGE_CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]]
  .map(([x, y]) => [lngAt(X0 + x * COVERAGE.cols), latAt(Y0 + y * COVERAGE.rows)]) as [[number, number], [number, number], [number, number], [number, number]];

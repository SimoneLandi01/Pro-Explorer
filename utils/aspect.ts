// Verso dove guarda il versante di un punto, dalle quote del rilievo. Una regola sola per la scheda del punto, il filtro
// «Esposizione del versante» e l'archivio dei punti (scripts/build-poi-data.mjs): niente enum, così la legge anche Node.

/** Lato più basso: nord, sud, est, ovest; '' = quasi piano, nessun versante */
export type AspectCode = 'N' | 'S' | 'E' | 'O' | '';

/** Il punto e i quattro vicini a circa 110 m: centro, nord, sud, est, ovest */
export const aspectCross = (lat: number, lng: number): { lat: number; lng: number }[] => {
  const o = 0.001, e = o / Math.cos((lat * Math.PI) / 180); // verso i poli un grado di longitudine è più corto
  return [[0, 0], [o, 0], [-o, 0], [0, e], [0, -e]].map(([a, b]) => ({ lat: lat + a, lng: lng + b }));
};

/** `drop`: metri di dislivello verso il lato più basso */
export const aspectOf = ([c, n, s, e, w]: number[]): { code: AspectCode; drop: number } => {
  const sides: [AspectCode, number][] = [['N', c - n], ['S', c - s], ['E', c - e], ['O', c - w]];
  const [code, drop] = sides.reduce((best, x) => (x[1] > best[1] ? x : best));
  return { code: Math.abs(n - s) < 5 && Math.abs(e - w) < 5 ? '' : code, drop };
};

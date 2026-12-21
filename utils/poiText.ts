// Testi dei punti (problemi 27 e 28, 21/12/2026)

/**
 * Descrizione da mostrare: toglie le note tecniche della fonte (link, note OSM, avvisi sulle
 * coordinate in tedesco) che non dicono nulla all'escursionista. Vuota se non resta niente di utile.
 */
export function cleanDescription(desc?: string | null): string {
  if (!desc) return '';
  const d = desc.trim();
  if (/https?:\/\//i.test(d)) return '';
  if (/koordinaten|zur verfügung|laut note|position laut|fixme|todo/i.test(d)) return '';
  return d;
}

/** Numero all'italiana: virgola per i decimali (es. 5,5). */
export function fmtNum(n: number, decimals = 1): string {
  return n.toLocaleString('it-IT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Punti cardinali in italiano (W → O). */
export function itCardinal(c: string): string {
  return c.replace(/W/g, 'O');
}

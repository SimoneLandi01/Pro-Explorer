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
  // Frasi scritte dall'app quando la fonte non dice niente
  if (d === 'Punto di interesse.' || d === 'Struttura in quota.') return '';
  return d;
}

/** Numero all'italiana: virgola per i decimali (es. 5,5). Un dato che manca si vede come «–», mai come 0. */
/** «-0» non si scrive: -0,3 arrotondato è 0 */
const noMinusZero = (text: string) => text.replace(/^-(?=[0,]+$)/, '');

export function fmtNum(n: number | null | undefined, decimals = 1): string {
  if (n == null || !Number.isFinite(n)) return '–';
  return noMinusZero(n.toLocaleString('it-IT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false }));
}

/** Come fmtNum, ma i decimali si vedono solo se servono (2 km, 1,5 km). */
export function fmtMax(n: number, maxDecimals = 1): string {
  return noMinusZero(n.toLocaleString('it-IT', { maximumFractionDigits: maxDecimals, useGrouping: false }));
}

/** Distanza, uguale in tutta l'app: «350 m», «4,2 km», «128 km». */
export function fmtKm(km: number): string {
  return km < 0.9995 ? `${Math.round(km * 1000)} m` : `${fmtNum(km, km < 99.95 ? 1 : 0)} km`;
}

/** Durata, uguale in tutta l'app: «27 min», «3 h», «3 h 14 min». Il «circa» (~) lo mette chi la mostra. */
export function fmtDuration(minutes: number): string {
  const t = Math.max(0, Math.round(minutes));
  const h = Math.floor(t / 60), m = t % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Punti cardinali in italiano (W → O). */
export function itCardinal(c: string): string {
  return c.replace(/W/g, 'O');
}

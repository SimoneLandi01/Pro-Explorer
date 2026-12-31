// Ricerca per nome senza rete: cime, passi, laghi, valli, paesi, torrenti, impianti, ferrate, locali...
// Il file public/data/nomi-nordest.json è creato da scripts/build-names.mjs dalla mappa Montagna.
// Si carica solo alla prima ricerca o per i punti sul percorso.

export const NAMES_URL = '/data/nomi-nordest.json';

export interface NameHit {
  name: string;
  kind: string;
  lat: number;
  lng: number;
  ele: number;        // 0 = sconosciuta
  locality: string;   // paese più vicino (vuoto se lontano)
}

interface NameIndex {
  kinds: string[];
  rows: [string, number, number, number, number?][];
  norm?: string[];    // nomi già normalizzati, stesso ordine di rows: servono solo alla ricerca, si calcolano lì
  settlements: { name: string; lat: number; lng: number }[];
}

let loaded: NameIndex | null = null;
let loading: Promise<NameIndex | null> | null = null;

/** Minuscole, senza accenti né apostrofi; «Sasso», «Sass» e «Sas» sono la stessa parola. */
export const normalizeName = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}/-]+/gu, ' ')
    .replace(/\b(sasso|sass)\b/g, 'sas')
    .trim();

/** Le parti di un nome in più lingue: «Bolzano - Bozen» → «bolzano», «bozen». */
export const nameParts = (normalized: string): string[] =>
  normalized.split(/\s+[-/]\s+|\//).map(p => p.trim()).filter(Boolean);

/** Di un nome in più lingue la parte che si stava cercando («passo pordoi» → «Passo Pordoi»); se non è una sola, il nome intero. */
export const searchedPart = (name: string, term: string): string => {
  const query = normalizeName(term), parts = nameParts(name);
  return parts.find(p => normalizeName(p) === query) ?? parts.find(p => normalizeName(p).startsWith(query)) ?? parts.find(p => normalizeName(p).includes(query)) ?? name;
};

const STOP_WORDS = new Set(['di', 'de', 'del', 'della', 'dei', 'delle', 'd', 'da']);

export const loadNameIndex = (): Promise<NameIndex | null> => {
  if (loaded) return Promise.resolve(loaded);
  if (!loading) {
    loading = fetch(NAMES_URL)
      .then(res => (res.ok ? res.json() : null))
      .then(raw => {
        if (!raw || !Array.isArray(raw.names) || !Array.isArray(raw.kinds)) return null;
        const kinds: string[] = raw.kinds;
        const rows: NameIndex['rows'] = raw.names;
        const settlements = rows
          .filter(r => ['city', 'town', 'village'].includes(kinds[r[1]]))
          .map(r => ({ name: r[0].split(/\s+[-/]\s+|\//)[0].trim(), lat: r[2] / 1e5, lng: r[3] / 1e5 }));
        loaded = { kinds, rows, settlements };
        return loaded;
      })
      .catch(err => {
        console.warn('Elenco dei nomi non disponibile:', err);
        return null;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
};

const kmBetween = (lat1: number, lng1: number, lat2: number, lng2: number): number =>
  Math.hypot((lat1 - lat2) * 111.32, (lng1 - lng2) * 111.32 * Math.cos((lat1 * Math.PI) / 180));

// Quanto conta un tipo a parità di nome: prima montagna e paesi, in fondo locali e parcheggi
const KIND_WEIGHT: Record<string, number> = {
  peak: 30, saddle: 30, city: 34, town: 32, village: 30, lake: 28, valley: 24, hamlet: 20, ferrata: 24,
  river: 20, station: 16, stream: 14, aerialway: 12, ridge: 12, locality: 12, cliff: 8, camp: 8, spring: 8,
  shelter: 8, viewpoint: 8, cave: 6, climbing: 6, isolated_dwelling: 6, path: 6,
};

/** Cerca nell'elenco: tutte le parole devono comparire nel nome. I più pertinenti per primi. */
const localityOf = (index: { settlements: { name: string; lat: number; lng: number }[] }, lat: number, lng: number): string => {
  let name = '', best = 10;
  for (const s of index.settlements) { const km = kmBetween(lat, lng, s.lat, s.lng); if (km < best) { best = km; name = s.name; } }
  return name;
};
/** Paese più vicino (entro 10 km), dall'elenco dentro l'app. Vuoto se non c'è. */
export const nearestSettlement = async (lat: number, lng: number): Promise<string> => {
  const index = await loadNameIndex();
  return index ? localityOf(index, lat, lng) : '';
};

export const searchNames = async (
  term: string,
  center: { lat: number; lng: number },
  limit = 40
): Promise<NameHit[]> => {
  const query = normalizeName(term);
  if (query.length < 2) return [];
  const index = await loadNameIndex();
  if (!index) return [];
  const norms = (index.norm ??= index.rows.map(r => normalizeName(r[0])));

  const words = query.split(/\s+/);
  const useful = words.filter(w => !STOP_WORDS.has(w));
  const tokens = useful.length > 0 ? useful : words;

  const scored: { i: number; score: number }[] = [];
  for (let i = 0; i < norms.length; i++) {
    const norm = norms[i];
    if (!tokens.every(t => norm.includes(t))) continue;
    const parts = nameParts(norm);
    let score = 0;
    if (norm === query || parts.includes(query)) score = 120;
    else if (parts.some(p => p.startsWith(query))) score = 70;
    else if (tokens.every(t => norm.startsWith(t) || norm.includes(` ${t}`))) score = 50;
    const row = index.rows[i];
    score += KIND_WEIGHT[index.kinds[row[1]]] ?? 0;
    // La distanza conta fino a 40 punti (100 km), così un posto vicino vince a parità di nome
    score += Math.max(0, 40 - kmBetween(center.lat, center.lng, row[2] / 1e5, row[3] / 1e5) * 0.4);
    scored.push({ i, score });
  }
  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map(({ i }) => {
    const [name, kindIdx, latE5, lngE5, ele] = index.rows[i];
    const lat = latE5 / 1e5;
    const lng = lngE5 / 1e5;
    return { name, kind: index.kinds[kindIdx], lat, lng, ele: ele || 0, locality: localityOf(index, lat, lng) };
  });
};

/**
 * I luoghi più vicini per ogni grado (0, 1, 2…; da `ranks` in su non c'entrano): per le parole generiche, «passo» o «malga».
 * Il limite vale per ogni grado: i tanti di uno non tolgono posto agli altri.
 */
export const nearestNames = async (
  rankOf: (kind: string, norm: string) => number,
  ranks: number,
  center: { lat: number; lng: number },
  limit = 60 // più dei risultati mostrati: poi si tolgono i doppioni
): Promise<NameHit[]> => {
  const index = await loadNameIndex();
  if (!index) return [];
  const norms = (index.norm ??= index.rows.map(r => normalizeName(r[0])));
  const near: { i: number; km: number }[][] = Array.from({ length: ranks }, () => []);
  index.rows.forEach((row, i) => near[rankOf(index.kinds[row[1]], norms[i])]?.push({ i, km: kmBetween(center.lat, center.lng, row[2] / 1e5, row[3] / 1e5) }));
  return near.flatMap(group => group.sort((a, b) => a.km - b.km).slice(0, limit)).map(({ i }) => {
    const [name, kindIdx, latE5, lngE5, ele] = index.rows[i];
    const lat = latE5 / 1e5, lng = lngE5 / 1e5;
    return { name, kind: index.kinds[kindIdx], lat, lng, ele: ele || 0, locality: localityOf(index, lat, lng) };
  });
};

/** Righe dell'elenco dentro un riquadro scelte per tipo e nome normalizzato. Il resto (il comune costa) si legge solo con `hit` */
export const namesWhere = async (
  wanted: (kind: string, norm: string) => boolean,
  box: { south: number; north: number; west: number; east: number }
): Promise<{ lat: number; lng: number; norm: string; hit: () => NameHit }[]> => {
  const index = await loadNameIndex();
  if (!index) return [];
  const norms = (index.norm ??= index.rows.map(r => normalizeName(r[0])));
  return index.rows.flatMap(([name, kindIdx, latE5, lngE5, ele], i) => {
    const lat = latE5 / 1e5, lng = lngE5 / 1e5;
    if (lat < box.south || lat > box.north || lng < box.west || lng > box.east || !wanted(index.kinds[kindIdx], norms[i])) return [];
    return [{ lat, lng, norm: norms[i], hit: () => ({ name, kind: index.kinds[kindIdx], lat, lng, ele: ele || 0, locality: localityOf(index, lat, lng) }) }];
  });
};

/** Luoghi di certi tipi dentro un riquadro (es. cime e passi attorno a una traccia). */
export const namesInBox = async (
  kinds: string[],
  box: { south: number; north: number; west: number; east: number }
): Promise<NameHit[]> => {
  const index = await loadNameIndex();
  if (!index) return [];
  const wanted = new Set(kinds.map(k => index.kinds.indexOf(k)));
  const out: NameHit[] = [];
  for (const [name, kindIdx, latE5, lngE5, ele] of index.rows) {
    if (!wanted.has(kindIdx)) continue;
    const lat = latE5 / 1e5, lng = lngE5 / 1e5;
    if (lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east) out.push({ name, kind: index.kinds[kindIdx], lat, lng, ele: ele || 0, locality: localityOf(index, lat, lng) });
  }
  return out;
};

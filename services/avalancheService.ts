// Bollettini valanghe ufficiali (formato EAWS / CAAML v6, in italiano) per la zona dell'app.
//
// Fonte: static.avalanche.report/eaws_bulletins, il punto di raccolta dei bollettini di tutti i
// servizi valanghe EAWS: Euregio (Trentino, Alto Adige, Tirolo), AINEVA Veneto (ARPAV), Lombardia,
// Friuli Venezia Giulia. Un file per regione e per giorno di validità. Accesso libero, CORS aperto.
//
// L'ultimo bollettino scaricato resta salvato sul telefono: senza rete si vede quello, con la sua data.
// I confini delle microzone sono in public/data/avalanche-regions.json (scripts/build-avalanche-regions.mjs).

export const AVALANCHE_REGIONS = ['IT-32-TN', 'IT-32-BZ', 'IT-34', 'IT-25', 'IT-36'] as const;
const BASE_URL = 'https://static.avalanche.report/eaws_bulletins';
const REGIONS_URL = '/data/avalanche-regions.json';
const CACHE_KEY = 'mountpro_avalanche_bulletins_v1';

export type DangerLevel = 0 | 1 | 2 | 3 | 4 | 5;

export const DANGER_LABELS: Record<DangerLevel, string> = {
  0: 'Non previsto',
  1: '1 - Debole',
  2: '2 - Moderato',
  3: '3 - Marcato',
  4: '4 - Forte',
  5: '5 - Molto forte',
};

// Colori ufficiali della scala europea del pericolo valanghe
/** Zona con il bollettino scaduto */
export const DANGER_EXPIRED = '#71717a';
export const DANGER_COLORS: Record<DangerLevel, string> = {
  0: '#9ca3af',
  1: '#ccff66',
  2: '#ffff00',
  3: '#ff9900',
  4: '#ff0000',
  5: '#9b0000',
};

const DANGER_BY_NAME: Record<string, DangerLevel> = {
  no_rating: 0,
  no_snow: 0,
  low: 1,
  moderate: 2,
  considerable: 3,
  high: 4,
  very_high: 5,
};

export const PROBLEM_LABELS: Record<string, string> = {
  new_snow: 'Neve fresca',
  wind_slab: 'Neve ventata',
  persistent_weak_layers: 'Strati deboli persistenti',
  wet_snow: 'Neve bagnata',
  gliding_snow: 'Valanghe di slittamento',
  cornices: 'Cornici',
  no_distinct_avalanche_problem: 'Nessun problema evidente',
  favourable_situation: 'Situazione favorevole',
};

export const ASPECT_LABELS: Record<string, string> = {
  N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SW: 'SO', W: 'O', NW: 'NO',
};

const PERIOD_LABELS: Record<string, string> = {
  all_day: '',
  earlier: 'Mattino',
  later: 'Pomeriggio',
};

const FREQUENCY_LABELS: Record<string, string> = {
  none: 'nessuno',
  few: 'pochi punti',
  some: 'alcuni punti',
  many: 'molti punti',
};

export const frequencyLabel = (f?: string) => (f ? FREQUENCY_LABELS[f] || f : '');
export const periodLabel = (p?: string) => (p ? PERIOD_LABELS[p] ?? p : '');

export interface ElevationBand {
  /** Quota minima (m): il valore vale sopra questa quota. */
  lower?: number;
  /** Quota massima (m): il valore vale sotto questa quota. */
  upper?: number;
  /** Limite "treeline" (bosco) usato da alcuni servizi al posto dei metri. */
  lowerTreeline?: boolean;
  upperTreeline?: boolean;
}

export interface DangerRating extends ElevationBand {
  level: DangerLevel;
  period: string;
}

export interface AvalancheProblem extends ElevationBand {
  type: string;
  aspects: string[];
  size?: number;
  frequency?: string;
  period: string;
}

export interface MicroRegionBulletin {
  regionId: string;
  regionName: string;
  provider: string;
  providerUrl: string;
  validFrom: string;
  validTo: string;
  publishedAt: string;
  maxDanger: DangerLevel;
  ratings: DangerRating[];
  problems: AvalancheProblem[];
  highlights: string;
  activity: string;
  snowpack: string;
  tendency: string;
}

export interface BulletinSet {
  fetchedAt: string;
  /** Qualche regione non ha risposto: per quella restano i bollettini scaricati prima. */
  partial?: boolean;
  /** Bollettini per microzona: il primo valido ora, poi l'eventuale di domani. */
  byRegion: Record<string, MicroRegionBulletin[]>;
}

const stripHtml = (s?: string) =>
  (s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const parseElevation = (e: any): ElevationBand => {
  const out: ElevationBand = {};
  if (!e) return out;
  if (e.lowerBound === 'treeline') out.lowerTreeline = true;
  else if (e.lowerBound != null && !isNaN(Number(e.lowerBound))) out.lower = Number(e.lowerBound);
  if (e.upperBound === 'treeline') out.upperTreeline = true;
  else if (e.upperBound != null && !isNaN(Number(e.upperBound))) out.upper = Number(e.upperBound);
  return out;
};

export const elevationLabel = (b: ElevationBand): string => {
  if (b.lower != null) return `sopra ${b.lower} m`;
  if (b.lowerTreeline) return 'sopra il limite del bosco';
  if (b.upper != null) return `sotto ${b.upper} m`;
  if (b.upperTreeline) return 'sotto il limite del bosco';
  return 'a tutte le quote';
};

/** Vero se la quota rientra nella fascia (le fasce "limite del bosco" si considerano sempre valide). */
export const elevationInBand = (elevation: number, b: ElevationBand): boolean => {
  if (b.lower != null && elevation < b.lower) return false;
  if (b.upper != null && elevation >= b.upper) return false;
  return true;
};

const parseBulletin = (b: any): MicroRegionBulletin[] => {
  const ratings: DangerRating[] = (b.dangerRatings || []).map((r: any) => ({
    level: DANGER_BY_NAME[r.mainValue] ?? 0,
    period: r.validTimePeriod || 'all_day',
    ...parseElevation(r.elevation),
  }));
  const problems: AvalancheProblem[] = (b.avalancheProblems || []).map((p: any) => ({
    type: p.problemType,
    aspects: Array.isArray(p.aspects) ? p.aspects : [],
    size: p.avalancheSize,
    frequency: p.frequency,
    period: p.validTimePeriod || 'all_day',
    ...parseElevation(p.elevation),
  }));
  const maxDanger = ratings.reduce((m, r) => (r.level > m ? r.level : m), 0 as DangerLevel);
  const tendency = Array.isArray(b.tendency) ? b.tendency.map((t: any) => t.highlights || t.comment).filter(Boolean).join(' ') : '';
  const common = {
    provider: b.source?.provider?.name || b.source?.person?.name || '',
    providerUrl: b.source?.provider?.website || '',
    validFrom: b.validTime?.startTime || '',
    validTo: b.validTime?.endTime || '',
    publishedAt: b.publicationTime || '',
    maxDanger,
    ratings,
    problems,
    highlights: stripHtml(b.avalancheActivity?.highlights),
    activity: stripHtml(b.avalancheActivity?.comment),
    snowpack: stripHtml(b.snowpackStructure?.comment),
    tendency: stripHtml(tendency),
  };
  return (b.regions || []).map((r: any) => ({ regionId: r.regionID, regionName: r.name, ...common }));
};

export const dayString = (d: Date) => {
  // Giorno di calendario in Italia, quello usato nei nomi dei file
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return parts; // YYYY-MM-DD
};

export const fetchRegionDay = async (region: string, day: string, signal?: AbortSignal): Promise<MicroRegionBulletin[]> => {
  const res = await fetch(`${BASE_URL}/${day}/${day}-${region}.it.json`, { signal, cache: 'no-cache' });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Bollettino ${region}: HTTP ${res.status}`);
  const json = await res.json();
  return (json.bulletins || []).flatMap(parseBulletin);
};

/** Scarica i bollettini di oggi e (se già pubblicati) di domani per tutta la zona e li salva. */
export const fetchAvalancheBulletins = async (signal?: AbortSignal): Promise<BulletinSet> => {
  const now = new Date();
  const days = [dayString(new Date(now.getTime() - 86400000)), dayString(now), dayString(new Date(now.getTime() + 86400000))];
  let partial = false;
  const jobs = AVALANCHE_REGIONS.flatMap(r =>
    days.map(d =>
      fetchRegionDay(r, d, signal).catch(() => {
        partial = true;
        return [] as MicroRegionBulletin[];
      }),
    ),
  );
  const all = (await Promise.all(jobs)).flat();
  if (all.length === 0) throw new Error('Nessun bollettino disponibile (fuori stagione o rete assente).');
  const byRegion: Record<string, MicroRegionBulletin[]> = {};
  for (const b of all) (byRegion[b.regionId] ||= []).push(b);
  // Rete debole: le zone senza risposta tengono il bollettino già salvato (con le sue date), non lo perdono
  if (partial) {
    for (const [id, old] of Object.entries(loadCachedBulletins()?.byRegion ?? {})) {
      const fresh = byRegion[id] ?? [];
      byRegion[id] = [...fresh, ...old.filter(o => !fresh.some(f => f.validFrom === o.validFrom))];
    }
  }
  for (const id of Object.keys(byRegion)) {
    // Tiene solo quelli non ancora scaduti, il più vicino per primo
    const list = byRegion[id].sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    const current = list.filter(b => new Date(b.validTo).getTime() > now.getTime());
    byRegion[id] = current.length ? current : list.slice(-1);
  }
  const set: BulletinSet = { fetchedAt: now.toISOString(), partial, byRegion };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(set));
  } catch {
    /* memoria piena: si usa solo in questa sessione */
  }
  return set;
};

export const loadCachedBulletins = (): BulletinSet | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as BulletinSet) : null;
  } catch {
    return null;
  }
};

/** Il bollettino da mostrare adesso per una microzona (anche se scaduto, va segnalato come tale). */
export const currentBulletinFor = (set: BulletinSet | null, regionId: string): MicroRegionBulletin | null => {
  const list = set?.byRegion[regionId];
  if (!list || !list.length) return null;
  const now = Date.now();
  return (
    list.find(b => new Date(b.validFrom).getTime() <= now && new Date(b.validTo).getTime() > now) ||
    // nessuno in vigore: il prossimo, altrimenti l'ultimo scaduto
    list.find(b => new Date(b.validFrom).getTime() > now) ||
    list[list.length - 1]
  );
};

/** Vero se conviene riscaricare: mancano, hanno più di 3 ore o l'ultima volta qualche regione non ha risposto. */
export const bulletinsNeedRefresh = (set: BulletinSet | null): boolean =>
  !set || !!set.partial || Date.now() - new Date(set.fetchedAt).getTime() > 3 * 3600_000;

/** Vero se nessun bollettino salvato è ancora valido. */
export const allBulletinsExpired = (set: BulletinSet | null): boolean =>
  !!set && Object.values(set.byRegion).every(list => list.every(isBulletinExpired));

export const nextBulletinFor = (set: BulletinSet | null, regionId: string): MicroRegionBulletin | null => {
  const list = set?.byRegion[regionId];
  const cur = currentBulletinFor(set, regionId);
  if (!list || !cur) return null;
  return list.find(b => b.validFrom > cur.validFrom) || null;
};

/** Non ancora in vigore: currentBulletinFor dà il prossimo quando di validi adesso non ce n'è */
export const isBulletinLater = (b: MicroRegionBulletin) => new Date(b.validFrom).getTime() > Date.now();
export const isBulletinExpired = (b: MicroRegionBulletin) => new Date(b.validTo).getTime() <= Date.now();

/** Pagina ufficiale da aprire per il testo completo. */
export const officialBulletinUrl = (regionId: string): string => {
  if (regionId.startsWith('IT-32')) return 'https://avalanche.report/bulletin/latest';
  if (regionId.startsWith('IT-34')) return 'https://www.arpa.veneto.it/dati-ambientali/bollettini/meteo/valanghe';
  if (regionId.startsWith('IT-25')) return 'https://www.arpalombardia.it/temi-ambientali/meteo-e-clima/bollettini/bollettino-neve-e-valanghe/';
  if (regionId.startsWith('IT-36')) return 'https://www.meteo.fvg.it/neve.php';
  return 'https://www.avalanches.org';
};

// --- Microzone: confini e ricerca del punto ---

export interface MicroRegionFeature {
  type: 'Feature';
  properties: { id: string };
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] };
}

/** Quello che serve a righe e pagina del bollettino; lo prepara App.tsx */
export interface AvalancheData {
  set: BulletinSet | null;
  regions: MicroRegionFeature[] | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  open: (spot: { lat: number; lng: number; point?: boolean }) => void;
}

/** Centro del riquadro della zona: basta per dire quale è più vicina */
export const zoneCenter = (f: MicroRegionFeature): { lat: number; lng: number } => {
  let w = 180, s = 90, e = -180, n = -90;
  for (const poly of f.geometry.coordinates) for (const [x, y] of poly[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return { lat: (s + n) / 2, lng: (w + e) / 2 };
};

let regionsPromise: Promise<MicroRegionFeature[]> | null = null;

export const loadMicroRegions = (): Promise<MicroRegionFeature[]> => {
  if (!regionsPromise) {
    regionsPromise = fetch(REGIONS_URL)
      .then(r => {
        if (!r.ok) throw new Error(`Confini microzone: HTTP ${r.status}`);
        return r.json();
      })
      .then(j => j.features as MicroRegionFeature[])
      .catch(err => {
        regionsPromise = null;
        throw err;
      });
  }
  return regionsPromise;
};

const pointInRing = (x: number, y: number, ring: number[][]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

export const findMicroRegionId = (features: MicroRegionFeature[], lat: number, lng: number): string | null => {
  for (const f of features) {
    for (const poly of f.geometry.coordinates) {
      if (!pointInRing(lng, lat, poly[0])) continue;
      if (poly.slice(1).some(hole => pointInRing(lng, lat, hole))) continue;
      return f.properties.id;
    }
  }
  return null;
};

// --- Controllo del pendio rispetto al bollettino ---

export interface SlopeCheck {
  /** Livello di pericolo alla quota del punto. */
  danger: DangerLevel;
  /** Problemi valanghivi che riguardano esposizione e quota del punto. */
  matchingProblems: AvalancheProblem[];
  verdict: 'ok' | 'attenzione' | 'pericolo';
  message: string;
}

export const checkSlopeAgainstBulletin = (
  b: MicroRegionBulletin,
  terrain: { elevation: number; slopeDeg: number; aspect: string | null },
): SlopeCheck => {
  const ratingsHere = b.ratings.filter(r => elevationInBand(terrain.elevation, r));
  const danger = (ratingsHere.length ? ratingsHere : b.ratings).reduce((m, r) => (r.level > m ? r.level : m), 0 as DangerLevel);
  const matchingProblems = b.problems.filter(
    p =>
      p.type !== 'no_distinct_avalanche_problem' &&
      p.type !== 'favourable_situation' &&
      elevationInBand(terrain.elevation, p) &&
      (p.aspects.length === 0 || (terrain.aspect != null && p.aspects.includes(terrain.aspect))),
  );
  const steep = terrain.slopeDeg >= 30;
  const verySteep = terrain.slopeDeg >= 35;
  let verdict: SlopeCheck['verdict'] = 'ok';
  let message: string;
  if (!steep) {
    message =
      terrain.slopeDeg >= 25
        ? 'Pendio sotto i 30°: da solo raramente si stacca, ma attenzione ai pendii più ripidi sopra di te.'
        : 'Pendio poco ripido: qui il distacco è improbabile. Controlla i pendii sopra di te.';
    if (danger >= 4) verdict = 'attenzione';
  } else if (matchingProblems.length) {
    verdict = danger >= 3 || verySteep ? 'pericolo' : 'attenzione';
    message = `Pendio ripido (${terrain.slopeDeg}°) con esposizione e quota indicate dal bollettino per: ${matchingProblems
      .map(p => PROBLEM_LABELS[p.type] || p.type)
      .join(', ')}.`;
  } else {
    verdict = danger >= 3 ? 'attenzione' : 'ok';
    message = `Pendio ripido (${terrain.slopeDeg}°), ma esposizione e quota non sono tra quelle critiche del bollettino. Resta il pericolo generale ${DANGER_LABELS[danger].toLowerCase()}.`;
  }
  return { danger, matchingProblems, verdict, message };
};

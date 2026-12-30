// Preset sport (richiesta 14 del 27/12/2026): ogni sport ha la sua mappa, i suoi livelli, filtri e passo.
// «Explorer» sono le scelte di sempre. Gli altri compaiono se nel profilo sono segnati come sport praticati;
// in più c'è sempre un preset personale, con il nome scelto dal proprietario (28/12/2026).
// Cambiando sport si mettono da parte le scelte di quello lasciato e si rimettono quelle dell'altro.
import { POIType } from '../types.ts';
import { DEFAULT_USER_SETTINGS, PACE_PRESET_CONFIGS, type SavedStartupFiltersState, type UserAppSettings } from './settingsService.ts';
import { MAPS_DEFAULT, SATELLITE_DEFAULT, WINTER_DEFAULT, type MapContent, type MapId, type MapsPrefs, type WinterContent } from './mapContent.ts';

export type PracticedId = 'trekking' | 'trail' | 'skitour' | 'snowshoe' | 'ski';
export type SportId = 'explorer' | PracticedId | 'custom';
/** Sport che si possono segnare nel profilo, nell'ordine del menu. */
export const PRACTICED: { id: PracticedId; name: string; note: string }[] = [
  { id: 'trekking', name: 'Trekking', note: 'Di partenza: Montagna, rifugi, bivacchi e fontane' },
  { id: 'trail', name: 'Corsa in montagna', note: 'Di partenza: Montagna, fontane e passo di corsa' },
  { id: 'skitour', name: 'Scialpinismo', note: 'Di partenza: Neve, pendenze, rifugi e passo con le pelli' },
  { id: 'snowshoe', name: 'Ciaspole', note: 'Di partenza: Neve, pendenze, rifugi e passo con le ciaspole' },
  { id: 'ski', name: 'Sci e snowboard', note: 'Di partenza: Neve con piste, impianti e rifugi' },
];
export const CUSTOM_NAME = 'Personalizzato';
export const CUSTOM_NAME_MAX = 24;

export type SportPace = Pick<UserAppSettings, 'pacePreset' | 'horizSpeedKmh' | 'ascentSpeedMh' | 'descentSpeedMh'>;
export interface SportState {
  mapStyle: NonNullable<UserAppSettings['defaultMapStyle']>;
  /** Scelte del menu Mappe */
  maps: MapsPrefs;
  satellite: MapContent;
  winter: WinterContent;
  contours: boolean;
  slopes: boolean;
  aspect: boolean;
  avalanche: boolean;
  filters: SavedStartupFiltersState;
  pace: SportPace;
}
/** Lo sport acceso e le scelte messe da parte. Quelle dello sport acceso valgono quando l'app non ricorda mappa o filtri. */
export interface SportStore {
  current: SportId;
  saved: Partial<Record<SportId, SportState>>;
  /** Sport praticati, dal profilo */
  practiced: PracticedId[];
  /** Nome del preset personale; vuoto = CUSTOM_NAME */
  customName: string;
}

export const sportName = (store: SportStore, id: SportId): string =>
  id === 'explorer' ? 'Explorer' : id === 'custom' ? store.customName.trim() || CUSTOM_NAME : PRACTICED.find(s => s.id === id)!.name;
/** I preset da mostrare: Explorer, gli sport praticati, quello personale. */
export const visibleSports = (store: SportStore): { id: SportId; name: string; note: string }[] => [
  { id: 'explorer', name: sportName(store, 'explorer'), note: 'Le tue scelte di sempre' },
  ...PRACTICED.filter(s => store.practiced.includes(s.id)),
  { id: 'custom', name: sportName(store, 'custom'), note: 'Il tuo preset: nome e scelte le decidi tu' },
];

export const NO_FILTERS: SavedStartupFiltersState = {
  selectedTypes: [], minAltitude: 0, maxAltitude: 4810, selectedExposures: [], filterWater: false, filterDrinkable: false, filterRoof: false,
  minCapacity: 0, filterFireplace: false, filterFee: false, filterOpen: false, showFavoritesOnly: false, homeMaxKm: 0,
};

/** Valori di partenza di uno sport. Quello personale parte da Explorer: vedi sportStart. */
export function sportDefault(id: SportId): SportState {
  const { pacePreset, horizSpeedKmh, ascentSpeedMh, descentSpeedMh } = DEFAULT_USER_SETTINGS;
  const explorer: SportState = {
    mapStyle: 'outdoor', maps: MAPS_DEFAULT, satellite: SATELLITE_DEFAULT, winter: WINTER_DEFAULT,
    contours: true, slopes: false, aspect: false, avalanche: false, filters: NO_FILTERS,
    pace: { pacePreset, horizSpeedKmh, ascentSpeedMh, descentSpeedMh },
  };
  const show = (...selectedTypes: POIType[]) => ({ ...NO_FILTERS, selectedTypes });
  /** Mappa Neve, con le stesse voci accese anche su Neve satellite */
  const snow = (v: Pick<WinterContent, 'pistes' | 'lifts' | 'skitour' | 'hike'>) =>
    ({ mapStyle: 'winter' as const, winter: { ...WINTER_DEFAULT, ...v }, maps: { ...MAPS_DEFAULT, sat: { ...MAPS_DEFAULT.sat, ...v } } });
  switch (id) {
    case 'trekking':
      return { ...explorer, filters: show(POIType.REFUGE, POIType.BIVOUAC, POIType.FOUNTAIN) };
    case 'trail': {
      const { horizSpeedKmh, ascentSpeedMh, descentSpeedMh } = PACE_PRESET_CONFIGS.trail_running;
      return { ...explorer, filters: show(POIType.FOUNTAIN), pace: { pacePreset: 'trail_running', horizSpeedKmh, ascentSpeedMh, descentSpeedMh } };
    }
    case 'skitour':
      return {
        ...explorer,
        mapStyle: 'winter',
        winter: { ...WINTER_DEFAULT, hike: false },
        slopes: true,
        filters: show(POIType.REFUGE, POIType.BIVOUAC),
        // Metodo Munter con gli sci: 4 unità l'ora in salita, 10 in discesa (1 unità = 1 km o 100 m di dislivello)
        pace: { pacePreset: 'custom', horizSpeedKmh: 4, ascentSpeedMh: 400, descentSpeedMh: 1000 },
      };
    case 'snowshoe':
      return {
        ...explorer,
        ...snow({ pistes: true, lifts: true, skitour: false, hike: true }),
        slopes: true,
        filters: show(POIType.REFUGE, POIType.BIVOUAC),
        // Più piano che a piedi: 3 km/h e 300 m/h in salita; in discesa come a piedi
        pace: { pacePreset: 'custom', horizSpeedKmh: 3, ascentSpeedMh: 300, descentSpeedMh: 500 },
      };
    case 'ski':
      return { ...explorer, ...snow({ pistes: true, lifts: true, skitour: false, hike: false }), filters: show(POIType.REFUGE) };
    default:
      return explorer;
  }
}

/** Tiene solo i campi conosciuti e del tipo giusto: un salvataggio vecchio o rovinato non ferma l'app. */
function merge<T extends object>(base: T, saved: any): T {
  const out: any = { ...base };
  if (!saved || typeof saved !== 'object') return out;
  for (const [k, b] of Object.entries(base) as [string, any][]) {
    const v = saved[k];
    if (Array.isArray(b)) { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string'); }
    else if (b && typeof b === 'object') out[k] = merge(b, v);
    else if (typeof v === typeof b && (typeof v !== 'number' || Number.isFinite(v))) out[k] = v;
  }
  return out;
}
const STYLES = ['standard', 'outdoor', 'winter', 'topo', 'satellite', 'hybrid'];
const PACES = ['relaxed', 'standard', 'fast', 'trail_running', 'custom'];
const cleanState = (id: SportId, saved: any): SportState => {
  const base = sportDefault(id), s = merge(base, saved);
  if (!STYLES.includes(s.mapStyle)) s.mapStyle = base.mapStyle;
  if (!PACES.includes(s.pace.pacePreset)) s.pace.pacePreset = 'custom';
  return s;
};

const KEY = 'mountpro_sport_v1';
/** Anche per il file di backup: da qualsiasi cosa torna uno stato valido. */
export function cleanSportStore(raw: any): SportStore {
  const saved: SportStore['saved'] = {};
  const ids: SportId[] = ['explorer', ...PRACTICED.map(s => s.id), 'custom'];
  for (const id of ids) if (raw?.saved?.[id] && typeof raw.saved[id] === 'object') saved[id] = cleanState(id, raw.saved[id]);
  const current: SportId = ids.includes(raw?.current) ? raw.current : 'explorer';
  // La 1.9.16 non aveva gli sport praticati: chi ha usato Scialpinismo lo ritrova
  const listed = Array.isArray(raw?.practiced) ? raw.practiced : saved.skitour ? ['skitour'] : [];
  return {
    current, saved,
    practiced: PRACTICED.map(s => s.id).filter(id => id === current || listed.includes(id)),
    customName: typeof raw?.customName === 'string' ? raw.customName.slice(0, CUSTOM_NAME_MAX) : '',
  };
}
/** Sport da un file di backup. Quelli della 1.9.16 non hanno sport praticati né preset personale: lì restano quelli di adesso (now). */
export function sportFromBackup(raw: any, now: SportStore): SportStore {
  const file = cleanSportStore(raw);
  if (Array.isArray(raw?.practiced)) return file;
  return { ...file, saved: { ...now.saved, ...file.saved }, practiced: PRACTICED.map(s => s.id).filter(id => now.practiced.includes(id) || file.practiced.includes(id)), customName: now.customName };
}
export function loadSport(): SportStore {
  try { return cleanSportStore(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return cleanSportStore(null); }
}
export function saveSport(store: SportStore) {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {}
}

/** Da dove parte uno sport: quello personale dalle scelte di Explorer, gli altri dai loro valori. */
export const sportStart = (store: SportStore, id: SportId): SportState => (id === 'custom' && store.saved.explorer) || sportDefault(id);
export const sportState = (store: SportStore, id: SportId): SportState => store.saved[id] ?? sportStart(store, id);
/** Scelte con cui aprire l'app quando non ricorda mappa o filtri: con Explorer decide lei, come sempre. */
export const startState = (store: SportStore): SportState | null => (store.current === 'explorer' ? null : sportState(store, store.current));
/** Passa a un altro sport mettendo da parte le scelte di adesso (live). */
export const switchSport = (store: SportStore, to: SportId, live: SportState): SportStore => {
  const left = { ...store, saved: { ...store.saved, [store.current]: live } };
  return { ...left, current: to, saved: { ...left.saved, [to]: sportState(left, to) } };
};

/** Voce del menu Mappe ↔ stile e neve sul satellite */
export const mapOf = (s: SportState): MapId =>
  s.mapStyle === 'winter' ? 'neve' : s.mapStyle === 'satellite' || s.mapStyle === 'hybrid' ? (s.maps.snowSat ? 'nevesat' : 'satellite') : 'montagna';
export const withMap = (s: SportState, id: MapId): SportState => ({
  ...s,
  mapStyle: id === 'montagna' ? 'outdoor' : id === 'neve' ? 'winter' : 'satellite',
  maps: id === 'satellite' || id === 'nevesat' ? { ...s.maps, snowSat: id === 'nevesat' } : s.maps,
});

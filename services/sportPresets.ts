// Preset sport (richiesta 14 del 27/12/2026): ogni sport ha la sua mappa, i suoi livelli, filtri e passo.
// «Explorer» sono le scelte di sempre. Cambiando sport si mettono da parte quelle dello sport lasciato
// e si rimettono quelle dell'altro: niente si perde passando da uno all'altro.
import { POIType } from '../types.ts';
import { DEFAULT_USER_SETTINGS, type SavedStartupFiltersState, type UserAppSettings } from './settingsService.ts';
import { MAPS_DEFAULT, SATELLITE_DEFAULT, WINTER_DEFAULT, type MapContent, type MapId, type MapsPrefs, type WinterContent } from './mapContent.ts';

export type SportId = 'explorer' | 'skitour';
export const SPORTS: { id: SportId; name: string; note: string }[] = [
  { id: 'explorer', name: 'Explorer', note: 'Le tue scelte di sempre' },
  { id: 'skitour', name: 'Scialpinismo', note: 'Neve, pendenze, rifugi e passo con le pelli' },
];
export const sportName = (id: SportId) => SPORTS.find(s => s.id === id)!.name;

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
export interface SportStore { current: SportId; saved: Partial<Record<SportId, SportState>> }

const NO_FILTERS: SavedStartupFiltersState = {
  selectedTypes: [], minAltitude: 0, maxAltitude: 4810, selectedExposures: [], filterWater: false, filterRoof: false,
  minCapacity: 0, filterFireplace: false, filterFee: false, filterOpen: false, showFavoritesOnly: false, homeMaxKm: 0,
};

/** Valori di partenza di uno sport. */
export function sportDefault(id: SportId): SportState {
  const { pacePreset, horizSpeedKmh, ascentSpeedMh, descentSpeedMh } = DEFAULT_USER_SETTINGS;
  const explorer: SportState = {
    mapStyle: 'outdoor', maps: MAPS_DEFAULT, satellite: SATELLITE_DEFAULT, winter: WINTER_DEFAULT,
    contours: true, slopes: false, aspect: false, avalanche: false, filters: NO_FILTERS,
    pace: { pacePreset, horizSpeedKmh, ascentSpeedMh, descentSpeedMh },
  };
  if (id === 'explorer') return explorer;
  return {
    ...explorer,
    mapStyle: 'winter',
    winter: { ...WINTER_DEFAULT, hike: false },
    slopes: true,
    filters: { ...NO_FILTERS, selectedTypes: [POIType.REFUGE, POIType.BIVOUAC] },
    // Metodo Munter con gli sci: 4 unità l'ora in salita, 10 in discesa (1 unità = 1 km o 100 m di dislivello)
    pace: { pacePreset: 'custom', horizSpeedKmh: 4, ascentSpeedMh: 400, descentSpeedMh: 1000 },
  };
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
  for (const { id } of SPORTS) if (raw?.saved?.[id] && typeof raw.saved[id] === 'object') saved[id] = cleanState(id, raw.saved[id]);
  return { current: SPORTS.some(s => s.id === raw?.current) ? raw.current : 'explorer', saved };
}
export function loadSport(): SportStore {
  try { return cleanSportStore(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return cleanSportStore(null); }
}
export function saveSport(store: SportStore) {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {}
}

export const sportState = (store: SportStore, id: SportId): SportState => store.saved[id] ?? sportDefault(id);
/** Scelte con cui aprire l'app quando non ricorda mappa o filtri: con Explorer decide lei, come sempre. */
export const startState = (store: SportStore): SportState | null => (store.current === 'explorer' ? null : sportState(store, store.current));
/** Passa a un altro sport mettendo da parte le scelte di adesso (live). */
export const switchSport = (store: SportStore, to: SportId, live: SportState): SportStore =>
  ({ current: to, saved: { ...store.saved, [store.current]: live, [to]: sportState(store, to) } });

/** Voce del menu Mappe ↔ stile e neve sul satellite */
export const mapOf = (s: SportState): MapId =>
  s.mapStyle === 'winter' ? 'neve' : s.mapStyle === 'satellite' || s.mapStyle === 'hybrid' ? (s.maps.snowSat ? 'nevesat' : 'satellite') : 'montagna';
export const withMap = (s: SportState, id: MapId): SportState => ({
  ...s,
  mapStyle: id === 'montagna' ? 'outdoor' : id === 'neve' ? 'winter' : 'satellite',
  maps: id === 'satellite' || id === 'nevesat' ? { ...s.maps, snowSat: id === 'nevesat' } : s.maps,
});

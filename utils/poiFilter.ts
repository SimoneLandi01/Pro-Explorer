// Filtri dei punti (menu Filtri): regole senza interfaccia, così si possono provare con i test automatici.
import { POIType, type POI, type Exposure } from '../types.ts';
import type { SavedStartupFiltersState } from '../services/settingsService';
import { placeKind } from './placeKind';

export interface PoiFilter {
  types: POIType[];
  minAltitude: number;
  maxAltitude: number;
  exposures: Exposure[];
  /** Versanti calcolati nel telefono, per i punti che non ce l'hanno (services/aspectService.ts) */
  aspects?: ReadonlyMap<string, Exposure>;
  /** Acqua potabile lì o vicino (utils/nearWater.ts); null = filtro spento */
  water: ((p: POI) => boolean) | null;
  /** Fontane e sorgenti solo se potabili; gli altri tipi non cambiano */
  drinkable: boolean;
  roof: boolean;
  /** 0 = qualsiasi */
  minCapacity: number;
  fireplace: boolean;
  /** nasconde quelli a pagamento; senza dato restano */
  fee: boolean;
  /** nasconde quelli ad accesso chiuso; senza dato restano */
  open: boolean;
  /** «Solo i miei preferiti»: senza tipi scelti valgono tutti; cime, passi e paesi, che non hanno un tipo da scegliere, si vedono sempre */
  onlyFavorites?: boolean;
}

/** `favorite`: un luogo della ricerca messo tra i preferiti resta visibile, come uno con una nota */
export const matchesPoiFilter = (p: POI, f: PoiFilter, favorite = false): boolean => {
  if (f.onlyFavorites && !favorite) return false;
  // Se nessun tipo è selezionato, nessun punto corrisponde ("come nessuno"); con i soli preferiti invece tutti (difetto 217)
  if (!f.types.includes(p.type) && !(f.onlyFavorites && (!f.types.length || placeKind(p)))) return false;
  // Cime, paesi, alberghi cercati: in memoria hanno il tipo «Punto Panoramico», ma non lo sono (difetto 112)
  if (!favorite && !p.userNote && placeKind(p)) return false;
  // Da 0 vuol dire «senza limite»: in laguna e nel Polesine ci sono punti sotto il livello del mare
  if (!(p.altitude >= (f.minAltitude > 0 ? f.minAltitude : -Infinity) && p.altitude <= f.maxAltitude)) return false;
  const aspect = p.aspect ?? f.aspects?.get(p.id);
  if (f.exposures.length > 0 && !(aspect && f.exposures.includes(aspect))) return false;
  if (f.water && !f.water(p)) return false;
  if (f.drinkable && p.type === POIType.FOUNTAIN && !p.drinkable) return false;
  if (f.roof && !p.hasRoof) return false;
  if (f.minCapacity !== 0 && !(p.capacity !== undefined && p.capacity >= f.minCapacity)) return false;
  if (f.fireplace && !p.hasFireplace) return false;
  if (f.fee && p.fee) return false;
  if (f.open && !(p.access === 'yes' || p.access === 'public' || p.access === 'permissive' || p.access === 'unknown' || !p.access)) return false;
  return true;
};

/** Quota scelta, in parole; null = tutte */
export const altitudeText = (min: number, max: number): string | null =>
  min > 0 && max < 4810 ? `${min}–${max} m` : min > 0 ? `da ${min} m` : max < 4810 ? `fino a ${max} m` : null;

/** Quante dotazioni sono chieste, posti letto compresi */
export const equipmentCount = (f: SavedStartupFiltersState): number =>
  [f.filterWater, f.filterDrinkable, f.filterRoof, f.filterFireplace, f.filterOpen, f.filterFee, f.minCapacity > 0].filter(Boolean).length;

/** Filtri accesi oltre ai tipi. Senza casa la distanza non conta. */
export const otherFilterCount = (f: SavedStartupFiltersState, hasHome: boolean, nearTrack: boolean): number =>
  equipmentCount(f) + [altitudeText(f.minAltitude, f.maxAltitude), f.showFavoritesOnly, hasHome && f.homeMaxKm, f.selectedExposures.length, nearTrack].filter(Boolean).length;

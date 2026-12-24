// Filtri dei punti (menu Filtri): regole senza interfaccia, così si possono provare con i test automatici.
import type { POI, POIType, Exposure } from '../types';
import { placeKind } from './placeKind';

export interface PoiFilter {
  types: POIType[];
  minAltitude: number;
  maxAltitude: number;
  exposures: Exposure[];
  water: boolean;
  roof: boolean;
  /** 0 = qualsiasi */
  minCapacity: number;
  fireplace: boolean;
  /** solo gratuiti */
  fee: boolean;
  /** solo ad accesso libero */
  open: boolean;
}

/** `favorite`: un luogo della ricerca messo tra i preferiti resta visibile, come uno con una nota */
export const matchesPoiFilter = (p: POI, f: PoiFilter, favorite = false): boolean => {
  // Se nessun tipo è selezionato, nessun punto corrisponde ("come nessuno")
  if (!f.types.includes(p.type)) return false;
  // Cime, paesi, alberghi cercati: in memoria hanno il tipo «Punto Panoramico», ma non lo sono (difetto 112)
  if (!favorite && !p.userNote && placeKind(p)) return false;
  if (!(p.altitude >= f.minAltitude && p.altitude <= f.maxAltitude)) return false;
  if (f.exposures.length > 0 && !f.exposures.includes(p.exposure)) return false;
  if (f.water && !p.hasWater) return false;
  if (f.roof && !p.hasRoof) return false;
  if (f.minCapacity !== 0 && !(p.capacity !== undefined && p.capacity >= f.minCapacity)) return false;
  if (f.fireplace && !p.hasFireplace) return false;
  if (f.fee && p.fee) return false;
  if (f.open && !(p.access === 'yes' || p.access === 'public' || p.access === 'permissive' || !p.access)) return false;
  return true;
};

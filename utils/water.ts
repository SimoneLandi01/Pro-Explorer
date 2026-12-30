// Acqua: stesso tipo, simbolo e nome su ogni mappa, nei Filtri, nella Lista e nella scheda (proprietario, 30/12/2026).
import { MAP_POI_LABELS } from '../services/mapPoiLabels.ts';
import type { POI } from '../types.ts';

export type WaterKind = 'drinking' | 'fountain' | 'spring';

/** Tipo di acqua dai dati di OpenStreetMap, con le regole della mappa Montagna (maps-build/montagna.yml).
 *  Un rubinetto con scritto «non potabile» vale come una fontana non garantita. */
export const waterKindOf = (tags: Record<string, string> = {}): WaterKind | undefined => {
  if (tags.amenity === 'drinking_water') return tags.drinking_water === 'no' ? 'fountain' : 'drinking';
  if (tags.amenity === 'fountain') return tags.drinking_water === 'yes' ? 'drinking' : 'fountain';
  return tags.natural === 'spring' ? 'spring' : undefined;
};

/** true: si beve; false: OpenStreetMap dice di no; undefined: non si sa. */
export const drinkableOf = (tags: Record<string, string> = {}): boolean | undefined =>
  tags.drinking_water === 'no' ? false : tags.amenity === 'drinking_water' || tags.drinking_water === 'yes' ? true : undefined;

export const drinkableText = ({ drinkable }: Pick<POI, 'drinkable'>): string =>
  drinkable ? 'Potabile' : drinkable === false ? 'Non potabile' : 'Non si sa se è potabile';

/** Tipo del punto in parole: per l'acqua quello della mappa, per gli altri la sua etichetta. */
export const kindText = (poi: Pick<POI, 'type' | 'categoryLabel' | 'waterKind'>): string =>
  poi.waterKind ? MAP_POI_LABELS[poi.waterKind] : poi.categoryLabel || poi.type;

/** Nome da mostrare: di «Sorgente Senza Nome» resta il tipo. */
export const nameText = (poi: Pick<POI, 'name'>): string => poi.name.replace(/ senza nome$/i, '');

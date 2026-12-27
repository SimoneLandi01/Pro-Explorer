import type { POI } from '../types.ts';

/** Elenco dei punti con dentro questo. Una cima aperta dal percorso non c'è ancora: senza aggiungerla, un preferito o una
 *  nota mancherebbero da elenco, mappa ed esportazione fino al riavvio. replace: sostituisce la copia che c'è già. */
export const withPoi = (list: POI[], poi: POI, replace = false): POI[] => {
  if (!list.some(p => p.id === poi.id)) return [...list, poi];
  return replace ? list.map(p => (p.id === poi.id ? poi : p)) : list;
};

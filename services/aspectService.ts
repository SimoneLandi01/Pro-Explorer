// Versante dei punti calcolato nel telefono, dal rilievo (difetto 152). Quelli dell'archivio della zona ce l'hanno già.
import { Exposure, type POI } from '../types.ts';
import { aspectCross, aspectOf, type AspectCode } from '../utils/aspect.ts';
import { elevationsFromDem } from './demSample';

export const ASPECT_NAMES: Record<AspectCode, Exposure> = {
  N: Exposure.NORTH, S: Exposure.SOUTH, E: Exposure.EAST, O: Exposure.WEST, '': Exposure.VARIOUS,
};

/** Versante per id. I punti dove il rilievo manca non ci sono. */
export async function aspectsFromDem(pois: POI[]): Promise<Map<string, Exposure>> {
  const found = new Map<string, Exposure>();
  // Punti vicini insieme, pochi per volta: leggono gli stessi quadretti del rilievo
  const sorted = [...pois].sort((a, b) => a.coordinates.lat - b.coordinates.lat);
  for (let i = 0; i < sorted.length; i += 50) {
    const part = sorted.slice(i, i + 50);
    const eles = await elevationsFromDem(part.flatMap(p => aspectCross(p.coordinates.lat, p.coordinates.lng)));
    part.forEach((p, k) => {
      const five = eles.slice(k * 5, k * 5 + 5);
      if (five.every(e => e !== null)) found.set(p.id, ASPECT_NAMES[aspectOf(five as number[]).code]);
    });
  }
  return found;
}

// Tenuti qui e non dentro i punti: chi riscrive un punto (nota, quota) non li cancella
let known: ReadonlyMap<string, Exposure> = new Map();
const busy = new Set<string>();

/** Cerca i versanti che mancano; risponde con tutti quelli noti, o null se non c'è niente di nuovo.
 *  Chi resta senza risposta (rilievo non pronto, niente rete) si può richiedere. */
export async function findAspects(pois: POI[]): Promise<ReadonlyMap<string, Exposure> | null> {
  const missing = pois.filter(p => !p.aspect && !known.has(p.id) && !busy.has(p.id));
  if (!missing.length) return null;
  missing.forEach(p => busy.add(p.id));
  try {
    const found = await aspectsFromDem(missing);
    if (!found.size) return null;
    return (known = new Map([...known, ...found]));
  } finally { missing.forEach(p => busy.delete(p.id)); }
}

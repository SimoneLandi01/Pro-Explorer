// Filtro «Acqua potabile entro 300 m» (difetto 153): cerca le fonti attorno al punto, non solo il dato del punto stesso.
import type { POI } from '../types';
import { getDistance } from './geo.ts';

export const WATER_METERS = 300;
const CELL = 0.005; // più di 300 m anche in longitudine, alle nostre latitudini: bastano le nove celle attorno

/** Prepara la ricerca: risponde se c'è acqua potabile nel punto o entro 300 m in linea d'aria. */
export function drinkableWaterNear(pois: POI[]): (p: POI) => boolean {
  const grid = new Map<string, POI['coordinates'][]>();
  for (const { drinkable, coordinates: c } of pois) {
    if (!drinkable) continue;
    const key = `${Math.floor(c.lat / CELL)},${Math.floor(c.lng / CELL)}`;
    const cell = grid.get(key);
    if (cell) cell.push(c); else grid.set(key, [c]);
  }
  return ({ drinkable, coordinates: { lat, lng } }) => {
    if (drinkable) return true;
    const y = Math.floor(lat / CELL), x = Math.floor(lng / CELL);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (grid.get(`${y + dy},${x + dx}`)?.some(c => getDistance(lat, lng, c.lat, c.lng) * 1000 <= WATER_METERS)) return true;
    }
    return false;
  };
}

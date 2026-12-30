// Posti del meteo: elenco a parte dai preferiti (deciso dal proprietario il 29/12/2026), perché più avanti
// per ogni posto si sceglie se ricevere gli avvisi di pericolo. Resta sul telefono e nel backup completo.
import { getDistance } from '../utils/geo.ts';

export interface WeatherPlace {
  name: string; lat: number; lng: number;
  /** Avvisi di pericolo per questo posto (dalla 1.9.37, services/weatherAlerts.ts) */
  alerts?: boolean;
}

const KEY = 'mountpro_weather_places_v1';
export const MAX_PLACES = 20;
/** Sotto i 150 metri è lo stesso posto: la previsione è identica e un tocco sulla mappa non cade mai due volte uguale. */
const SAME_KM = 0.15;

export const samePlace = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): boolean =>
  getDistance(a.lat, a.lng, b.lat, b.lng) <= SAME_KM;

/** Di quale punto è il meteo aperto. onMap: il centro della mappa. unnamed: il nome è solo il tipo («Cima»). */
export interface WeatherTarget { lat: number; lng: number; name?: string; onMap?: boolean; unnamed?: boolean }

/** Nome con cui entra nell'elenco: un punto senza nome prende il paese vicino, o due «Cima» non si distinguono. */
export const placeName = ({ name, unnamed }: Pick<WeatherTarget, 'name' | 'unnamed'>, town: string): string => {
  if (name && (!unnamed || !town || name.includes(town))) return name;
  return town ? `${name ? `${name} vicino` : 'Vicino'} a ${town}` : 'Punto sulla mappa';
};

/** Solo voci intere e senza doppioni: l'elenco può arrivare da un backup modificato o rovinato. */
export const parsePlaces = (raw: unknown): WeatherPlace[] => {
  const places: WeatherPlace[] = [];
  for (const p of Array.isArray(raw) ? raw : []) {
    if (typeof p?.name !== 'string' || !p.name.trim()) continue;
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) continue;
    if (places.length < MAX_PLACES && !places.some(q => samePlace(p, q))) places.push({ name: p.name.trim(), lat: p.lat, lng: p.lng, ...(p.alerts === true && { alerts: true }) });
  }
  return places;
};

export const loadPlaces = (): WeatherPlace[] => {
  try { return parsePlaces(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; }
};

/** Chi manda gli avvisi deve sapere quando l'elenco cambia */
export const PLACES_CHANGED = 'mountpro-weather-places';

/** false: memoria piena, l'elenco nuovo non è stato salvato */
export const savePlaces = (places: WeatherPlace[]): boolean => {
  try { localStorage.setItem(KEY, JSON.stringify(places)); } catch { return false; }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PLACES_CHANGED));
  return true;
};

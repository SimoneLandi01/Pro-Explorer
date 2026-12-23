// Dati della scheda in basso, uguale per tutti i punti (docs/regole-interazione.md): un punto dell'elenco
// (rifugio, bivacco, fontana...) prende la stessa forma di un punto toccato sulla mappa.
import type { GeoAnalysis } from '../services/analysisService.ts';
import type { InspectFact } from '../services/mapInspect.ts';
import { POIType, type POI } from '../types.ts';
import { equipmentText } from './pointInfo.ts';

export interface CardPoint {
  lat: number;
  lng: number;
  /** Nome e tipo del punto, se c'è */
  title?: string;
  kindLabel?: string;
  /** Tipo del punto disegnato nella mappa (bench, water, peak...): la goccia ne mostra il simbolo */
  pinKind?: string;
  /** Suo numero nella mappa, per nasconderne l'icona piccola */
  mapId?: number;
  /** Righe della scheda: grado, numero, posti letto, orari... */
  facts?: InspectFact[];
  altitude: number | null;
  isLoadingAltitude: boolean;
  weather: {
    temp: number;
    code: number;
    humidity: number;
    windSpeed?: number;
    description?: string;
    savedAt?: number; // meteo salvato (senza rete): quando è stato scaricato
  } | null;
  isLoadingWeather: boolean;
}

/** Numeri che un punto dell'elenco (id «osm-123») può avere nella mappa Montagna: Planetiler scrive
 *  numero OSM × 10 + 1 per i nodi, + 2 per le vie, + 3 per le relazioni («osm-r123»). */
export const mapIdsOf = (poiId: string): number[] => {
  const m = /^osm-(r?)(\d+)$/.exec(poiId);
  return !m ? [] : m[1] ? [+m[2] * 10 + 3] : [+m[2] * 10 + 1, +m[2] * 10 + 2];
};

/** Meteo della scheda: numeri interi, più il cielo a parole. */
export const cardWeather = (analysis?: GeoAnalysis | null): CardPoint['weather'] => {
  const w = analysis?.weather;
  return w ? {
    temp: Math.round(w.temp), code: w.conditionCode, humidity: Math.round(w.humidity),
    windSpeed: Math.round(w.windSpeed || 0), description: w.description, savedAt: w.savedAt,
  } : null;
};

export function poiToPoint(poi: POI, analysis: GeoAnalysis | null, loading: boolean): CardPoint {
  const facts: InspectFact[] = [];
  if (poi.capacity) facts.push({ label: 'Posti letto', value: `${poi.capacity}` });
  // Solo se si sa: «Non indicata» sta nella scheda completa
  if (poi.type === POIType.REFUGE || poi.type === POIType.BIVOUAC) {
    if (poi.hasWater !== undefined) facts.push({ label: 'Acqua', value: equipmentText(poi.hasWater) });
    if (poi.hasFireplace !== undefined) facts.push({ label: 'Stufa', value: equipmentText(poi.hasFireplace) });
  }
  if (poi.operator) facts.push({ label: 'Gestione', value: poi.operator });
  if (poi.userNote) facts.push({ label: 'Nota', value: poi.userNote });
  return {
    lat: poi.coordinates.lat, lng: poi.coordinates.lng,
    title: poi.name, kindLabel: poi.categoryLabel || poi.type, facts,
    altitude: poi.altitude > 0 ? Math.round(poi.altitude) : null, isLoadingAltitude: !(poi.altitude > 0) && loading,
    weather: cardWeather(analysis), isLoadingWeather: loading,
  };
}

// Dati della scheda in basso, uguale per tutti i punti (docs/regole-interazione.md): un punto dell'elenco
// (rifugio, bivacco, fontana...) prende la stessa forma di un punto toccato sulla mappa.
import type { GeoAnalysis } from '../services/analysisService.ts';
import type { InspectFact, TrailSummary } from '../services/mapInspect.ts';
import { Exposure, POIType, type POI } from '../types.ts';
import { contactFacts } from './contacts.ts';
import { equipmentText } from './pointInfo.ts';
import { cleanDescription } from './poiText.ts';
import { drinkableText, kindText, nameText } from './water.ts';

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
  /** Sentiero intero: segnavia, salita, discesa, profilo */
  trail?: TrailSummary;
  altitude: number | null;
  isLoadingAltitude: boolean;
  weather: {
    temp: number;
    code: number;
    humidity: number | null;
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

/** Al contrario: id nell'elenco di un punto della mappa Montagna. */
export const poiIdOf = (mapId: number): string => `osm-${mapId % 10 === 3 ? 'r' : ''}${Math.floor(mapId / 10)}`;

/** Meteo della scheda: numeri interi, più il cielo a parole. */
export const cardWeather = (analysis?: GeoAnalysis | null): CardPoint['weather'] => {
  const w = analysis?.weather;
  return w ? {
    temp: Math.round(w.temp), code: w.conditionCode, humidity: w.humidity == null ? null : Math.round(w.humidity),
    windSpeed: Math.round(w.windSpeed || 0), description: w.description, savedAt: w.savedAt,
  } : null;
};

/** Dati di rifugi e bivacchi: campo, riga, valori di OpenStreetMap in italiano. Un valore sconosciuto non si mostra. */
const HUT_FACTS: [keyof POI, string, Record<string, string>][] = [
  ['winterRoom', 'Locale invernale', { yes: 'Presente', no: 'Assente' }],
  ['reservation', 'Prenotazione', { required: 'Obbligatoria', recommended: 'Consigliata', yes: 'Possibile', no: 'Non prevista', members_only: 'Solo soci' }],
  ['cost', 'Costo', { yes: 'A pagamento', no: 'Gratuito', donation: 'Offerta libera' }],
  ['access', 'Accesso', { private: 'Privato', no: 'Chiuso al pubblico', permit: 'Su permesso', members: 'Solo soci', emergency: 'Solo emergenza' }],
  ['mattress', 'Materassi', { yes: 'Presenti', no: 'Assenti' }],
  ['shower', 'Doccia', { yes: 'Presente', no: 'Assente', hot: 'Calda', cold: 'Fredda' }],
];
const sleeps = (poi: POI) => poi.type === POIType.REFUGE || poi.type === POIType.BIVOUAC;
const hutFacts = (poi: POI): InspectFact[] => !sleeps(poi) ? [] : HUT_FACTS.flatMap(([key, label, words]) => {
  const value = words[String(poi[key])];
  return value ? [{ label, value }] : [];
});

/** Posti letto, contatti, acqua, stufa e gestione. full (scheda completa): per rifugi e bivacchi dice anche «Non indicata», per gli
 *  altri punti solo quello che si sa (il focolare di un'area picnic). I «posti» (capacity) sono letti solo dove si dorme. */
const equipmentFacts = (poi: POI, full: boolean): InspectFact[] => {
  const facts: InspectFact[] = [], sleep = sleeps(poi);
  if (sleep && poi.capacity) facts.push({ label: 'Posti letto', value: `${poi.capacity}` });
  if (sleep) facts.push(...contactFacts({ hours: poi.hours, phone: poi.phone, email: poi.email }));
  if (poi.type === POIType.FOUNTAIN) {
    // Nella scheda piccola «Acqua potabile» lo dice già il tipo
    if (full || (poi.waterKind && poi.waterKind !== 'drinking')) facts.push({ label: 'Acqua', value: drinkableText(poi) });
  } else if (sleep || full) {
    if ((sleep && full) || poi.hasWater !== undefined) facts.push({ label: 'Acqua', value: equipmentText(poi.hasWater) });
    if ((sleep && full) || poi.hasFireplace !== undefined) facts.push({ label: sleep ? 'Stufa' : 'Focolare', value: equipmentText(poi.hasFireplace) });
  }
  facts.push(...hutFacts(poi));
  if (poi.operator) facts.push({ label: 'Gestione', value: poi.operator });
  return facts;
};

// Valori di OpenStreetMap, in italiano; uno sconosciuto resta com'è
const MATERIALS: Record<string, string> = { wood: 'Legno', stone: 'Pietra', granite: 'Granito', concrete: 'Cemento', brick: 'Mattoni', metal: 'Metallo', steel: 'Acciaio', iron: 'Ferro' };
const SAC_GRADES: Record<string, string> = { hiking: 'T1', mountain_hiking: 'T2', demanding_mountain_hiking: 'T3', alpine_hiking: 'T4', demanding_alpine_hiking: 'T5', difficult_alpine_hiking: 'T6' };

/** Righe della scheda completa. aspect: il versante mostrato in tutta l'app (difetto 152). */
export function detailFacts(poi: POI, analysis: GeoAnalysis | null, aspect?: string): InspectFact[] {
  const facts = equipmentFacts(poi, true);
  if (poi.hikingDifficulty) facts.push({ label: 'Difficoltà', value: SAC_GRADES[poi.hikingDifficulty] ?? poi.hikingDifficulty });
  if (poi.material) facts.push({ label: 'Materiale', value: MATERIALS[poi.material] ?? poi.material });
  if (aspect && aspect !== Exposure.VARIOUS) facts.push({ label: 'Esposizione', value: aspect });
  if (analysis) facts.push({ label: 'Terreno', value: analysis.terrainType });
  return facts;
}

/** Descrizione della scheda completa, senza le frasi che l'app compone dai dati già scritti nelle righe. */
export function detailText(poi: POI): string {
  const repeated = [`Gestito da: ${poi.operator}.`, `Posti letto: ${poi.capacity}.`, ...(hutFacts(poi).some(f => f.label === 'Accesso') ? ['Accesso privato/chiavi.'] : []), 'Dotato di stufa/camino.', `Difficoltà: ${poi.hikingDifficulty?.toUpperCase()}.`];
  const text = repeated.reduce((t, r) => t.replace(r, ''), cleanDescription(poi.description)).replace(/\s+/g, ' ').trim();
  return text === (poi.categoryLabel || poi.type) ? '' : text;
}

/** Quota sopra lo zero termico e aria vicina a zero: ghiaccio possibile. */
export const iceRisk = (altitude: number, w: { temp: number; freezingLevel: number | null }): boolean => w.freezingLevel !== null && altitude > w.freezingLevel && w.temp < 2;

export function poiToPoint(poi: POI, analysis: GeoAnalysis | null, loading: boolean): CardPoint {
  // Solo quello che si sa: «Non indicata» sta nella scheda completa
  const facts = equipmentFacts(poi, false);
  if (poi.userNote) facts.push({ label: 'Nota', value: poi.userNote });
  return {
    lat: poi.coordinates.lat, lng: poi.coordinates.lng,
    title: nameText(poi), kindLabel: kindText(poi), facts,
    altitude: poi.altitude > 0 ? Math.round(poi.altitude) : null, isLoadingAltitude: !(poi.altitude > 0) && loading,
    weather: cardWeather(analysis), isLoadingWeather: loading,
  };
}

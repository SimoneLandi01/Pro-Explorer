// Che cos'è davvero un luogo trovato con la ricerca (difetto 112). POIType ha solo i cinque tipi dei Filtri: cime,
// paesi, alberghi e tutto il resto erano salvati come «Punto Panoramico», quindi goccia viola con la bussola.
import { POIType, type POI } from '../types.ts';

/** Etichetta della ricerca → simbolo (services/mapImages.ts, poiGlyph) */
export const KIND_OF_LABEL: Record<string, string> = {
  'Picco montuoso': 'peak', 'Passo montano': 'saddle',
  'Città': 'city', 'Paese': 'town', 'Comune': 'municipality', 'Quartiere': 'district', 'Frazione': 'hamlet',
  'Località': 'place', 'Località alpina': 'place', 'Luogo': 'place', 'Luogo alpino': 'place', // l'ultima era in uso fino alla 1.2.17
  'Lago alpino': 'lake', 'Ruscello': 'stream', 'Cascata': 'waterfall',
  'Valle': 'valley', 'Cresta montuosa': 'ridge', 'Parete rocciosa': 'cliff', 'Gola': 'gorge',
  'Stazione impianto': 'lift', 'Impianto di risalita': 'aerialway', 'Stazione': 'train', 'Fermata': 'bus',
  'Via ferrata': 'ferrata', 'Arrampicata': 'climbing', 'Sentiero': 'path', 'Strada': 'road',
  'Grotta': 'cave', 'Campeggio': 'camp', 'Parcheggio': 'parking', 'Pensilina o ricovero': 'shelter',
  'Croce': 'cross', 'Chiesa': 'church', 'Albergo': 'hotel', 'Ristorante': 'restaurant', 'Caffè': 'cafe', 'Bar': 'bar',
  'Ufficio turistico': 'info', 'Decollo parapendio': 'takeoff', 'Riserva naturale': 'reserve',
};
/** Questi sono proprio i tipi dei Filtri: tengono la loro icona */
export const FILTER_LABELS = ['Rifugio', 'Bivacco', 'Ricovero', 'Fontana / Sorgente', 'Area picnic', 'Punto panoramico'];

/** Simbolo di un luogo che non è uno dei cinque tipi dei Filtri; null se lo è (o se non si sa).
 *  Solo per i risultati della ricerca: i punti dell'app e dell'utente possono avere in memoria un'etichetta vecchia sbagliata. */
export const placeKind = (poi: Pick<POI, 'id' | 'categoryLabel' | 'mapKind'>): string | null => {
  if (poi.mapKind) return poi.mapKind;
  const label = poi.categoryLabel;
  if (!label || !/^(nam|pho|nom|coord)-/.test(poi.id)) return null;
  return KIND_OF_LABEL[label] ?? (label.startsWith('Coordinate GPS') ? 'coords' : null);
};

/** I cinque tipi dei Filtri */
export const KIND_OF_TYPE: Record<POIType, string> = {
  [POIType.REFUGE]: 'rifugio', [POIType.BIVOUAC]: 'bivacco', [POIType.FOUNTAIN]: 'app-fountain', [POIType.PICNIC]: 'app-picnic', [POIType.VIEWPOINT]: 'app-viewpoint',
};
/** Simbolo nei risultati della ricerca: lo stesso che avrà il punto sulla mappa. */
export const listKind = (poi: Pick<POI, 'id' | 'type' | 'categoryLabel' | 'mapKind'>): string => placeKind(poi) ?? KIND_OF_TYPE[poi.type] ?? 'place';

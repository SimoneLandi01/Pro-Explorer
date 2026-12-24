// Che cos'è davvero un luogo trovato con la ricerca (difetto 112). POIType ha solo i cinque tipi dei Filtri: cime,
// paesi, alberghi e tutto il resto erano salvati come «Punto Panoramico», quindi goccia viola con la bussola.
import type { POI } from '../types.ts';

/** Etichetta della ricerca → simbolo (services/mapImages.ts, poiGlyph) */
const KIND_OF_LABEL: Record<string, string> = {
  'Picco montuoso': 'peak', 'Passo montano': 'saddle',
  'Città': 'town', 'Paese': 'town', 'Comune': 'town', 'Quartiere': 'town', 'Frazione': 'town',
  'Località': 'place', 'Località alpina': 'place', 'Luogo': 'place', 'Luogo alpino': 'place', // l'ultima era in uso fino alla 1.2.17
  'Lago alpino': 'lake', 'Ruscello': 'stream', 'Cascata': 'stream',
  'Valle': 'valley', 'Cresta montuosa': 'valley', 'Parete rocciosa': 'valley', 'Gola': 'valley',
  'Stazione impianto': 'lift', 'Impianto di risalita': 'lift', 'Stazione': 'train', 'Fermata': 'bus',
  'Via ferrata': 'climbing', 'Arrampicata': 'climbing', 'Sentiero': 'path', 'Strada': 'path',
  'Grotta': 'cave', 'Campeggio': 'camp', 'Parcheggio': 'parking', 'Pensilina o ricovero': 'shelter',
  'Croce': 'cross', 'Chiesa': 'church', 'Albergo': 'hotel', 'Ristorante': 'restaurant', 'Caffè': 'cafe', 'Bar': 'bar',
  'Ufficio turistico': 'info', 'Decollo parapendio': 'takeoff', 'Riserva naturale': 'reserve',
};
/** Questi sono proprio i tipi dei Filtri: tengono la loro icona */
export const FILTER_LABELS = ['Rifugio', 'Bivacco', 'Ricovero', 'Fontana / Sorgente', 'Area picnic', 'Punto panoramico'];

/** Simbolo di un luogo che non è uno dei cinque tipi dei Filtri; null se lo è (o se non si sa).
 *  Solo per i risultati della ricerca: i punti dell'app e dell'utente possono avere in memoria un'etichetta vecchia sbagliata. */
export const placeKind = (poi: Pick<POI, 'id' | 'categoryLabel'>): string | null => {
  const label = poi.categoryLabel;
  if (!label || !/^(nam|pho|nom|coord)-/.test(poi.id)) return null;
  return KIND_OF_LABEL[label] ?? (label.startsWith('Coordinate GPS') ? 'place' : null);
};

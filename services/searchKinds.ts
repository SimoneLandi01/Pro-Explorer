// Parole generiche nella ricerca (richiesta 44): «rifugio» non è un nome ma un tipo, e si vogliono i più vicini.
// Prima vinceva chi si chiamava proprio così: da Canazei «rifugio» dava posti a 55 km, «passo» uno a 52 (difetto 182).
import type { POI } from '../types';
import { normalizeName } from './nameIndex';

interface KindWords {
  /** Tutte le forme della parola, senza accenti */
  words: string[];
  /** Etichette dei punti di quel tipo (services/osmService.ts, NAME_KIND_INFO) */
  labels: string[];
  /** Senza un'etichetta propria decide come comincia il nome («Malga Contrin»), tranne che per queste etichette */
  byNameExcept?: string[];
  /** Parole nel nome che smentiscono l'etichetta: nell'elenco qualche fontana è segnata come lago */
  notNamed?: string[];
  /** Quelli senza nome, che nell'elenco dei nomi non ci sono: tipi di services/publicServices.ts */
  more?: string[];
}

// «Malga Ciapela» è anche una funivia, un parcheggio e una parete
const NEVER_BY_NAME = ['Impianto di risalita', 'Stazione impianto', 'Parcheggio', 'Sentiero', 'Croce', 'Chiesa', 'Arrampicata'];
const NOT_A_HUT = [...NEVER_BY_NAME, 'Parete rocciosa', 'Ruscello', 'Cascata', 'Fontana / Sorgente', 'Lago alpino', 'Grotta', 'Valle', 'Gola', 'Cresta montuosa', 'Picco montuoso', 'Passo montano', 'Punto panoramico', 'Riserva naturale'];

const KINDS: KindWords[] = [
  { words: ['rifugio', 'rifugi'], labels: ['Rifugio'] },
  { words: ['bivacco', 'bivacchi'], labels: ['Bivacco', 'Ricovero'] },
  { words: ['ricovero', 'ricoveri'], labels: ['Bivacco', 'Ricovero', 'Pensilina o ricovero'], more: ['shelter'] },
  { words: ['fontana', 'fontane', 'sorgente', 'sorgenti', 'acqua'], labels: ['Fontana / Sorgente'] },
  { words: ['picnic', 'area picnic', 'aree picnic'], labels: ['Area picnic'], more: ['picnic'] },
  { words: ['panorama', 'punto panoramico', 'punti panoramici', 'belvedere'], labels: ['Punto panoramico'] },
  { words: ['cima', 'cime', 'vetta', 'vette', 'picco', 'monte', 'monti'], labels: ['Picco montuoso'] },
  { words: ['passo', 'passi', 'forcella', 'forcelle', 'bocchetta', 'bocchette', 'valico'], labels: ['Passo montano'] },
  { words: ['lago', 'laghi'], labels: ['Lago alpino'], notNamed: ['fontana', 'brunnen', 'canale', 'roggia', 'acquedotto', 'condotta', 'speicher'] },
  { words: ['cascata', 'cascate'], labels: ['Cascata'], byNameExcept: NEVER_BY_NAME },
  { words: ['malga', 'malghe', 'casera', 'casere'], labels: [], byNameExcept: NOT_A_HUT },
  { words: ['baita', 'baite'], labels: [], byNameExcept: NOT_A_HUT },
  { words: ['capanna', 'capanne'], labels: [], byNameExcept: NOT_A_HUT },
  { words: ['valle', 'valli'], labels: ['Valle'] },
  { words: ['ferrata', 'ferrate', 'via ferrata', 'vie ferrate'], labels: ['Via ferrata'] },
  { words: ['grotta', 'grotte'], labels: ['Grotta'], more: ['cave'] },
  { words: ['campeggio', 'campeggi'], labels: ['Campeggio'], more: ['camp'] },
  { words: ['albergo', 'alberghi', 'hotel'], labels: ['Albergo'], more: ['hotel'] },
  { words: ['ristorante', 'ristoranti'], labels: ['Ristorante'], more: ['restaurant'] },
  { words: ['bar'], labels: ['Bar'], more: ['bar'] },
  { words: ['funivia', 'funivie', 'seggiovia', 'seggiovie', 'impianto', 'impianti'], labels: ['Stazione impianto', 'Impianto di risalita'], more: ['lift'] },
  { words: ['ufficio turistico', 'uffici turistici', 'informazioni'], labels: ['Ufficio turistico'] },
  { words: ['chiesa', 'chiese'], labels: ['Chiesa'], more: ['church'] },
];

export interface SearchKind extends KindWords {
  /** Una delle parole, ovunque nel nome */
  word: RegExp;
  /** Il nome, o la sua parte in un'altra lingua («Leiteralm - Malga Leiter»), comincia con una delle parole */
  starts: RegExp;
  /** Il nome, o una sua parte, è proprio la parola scritta: «laghi» è Laghi, non Lago */
  exact: RegExp;
  /** Il nome smentisce l'etichetta */
  denied: RegExp | null;
}

/** Il tipo cercato, se tutta la ricerca è una parola generica: «rifugio» sì, «rifugio contrin» no. */
export const searchKindOf = (term: string): SearchKind | null => {
  const query = normalizeName(term);
  const kind = KINDS.find(k => k.words.includes(query));
  if (!kind) return null;
  const words = `(?:${kind.words.join('|')})`, start = '(?:^| [-/] |/)';
  return {
    ...kind,
    word: new RegExp(`(?:^|[ /])${words}(?:[ /]|$)`),
    starts: new RegExp(`${start}${words}(?:[ /]|$)`),
    exact: new RegExp(`${start}${query}(?: [-/] |/|$)`),
    denied: kind.notNamed ? new RegExp(`(?:^| )(?:${kind.notNamed.join('|')})(?: |$)`) : null,
  };
};

/** Quanti per grado: del tipo giusto; paesi chiamati proprio così («Laghi»); frazioni e località; solo la parola nel nome */
export const RANK_LIMITS = [30, 3, 3, 10];
/** Non c'entra */
export const NO_RANK = RANK_LIMITS.length;

const TOWNS = ['Città', 'Paese', 'Comune'], HAMLETS = ['Frazione', 'Località', 'Quartiere'];

/** Grado di un luogo, dall'etichetta e dal nome normalizzato */
export const rankOf = (k: SearchKind, label: string, name: string): number => {
  if (k.labels.includes(label) && !k.denied?.test(name)) return 0;
  if (!k.word.test(name)) return NO_RANK;
  if (k.exact.test(name)) {
    if (TOWNS.includes(label)) return 1;
    if (HAMLETS.includes(label)) return 2;
  }
  return k.byNameExcept && !k.byNameExcept.includes(label) && k.starts.test(name) ? 0 : NO_RANK - 1;
};

/** Grado di un punto. La nota personale conta come il nome: chi ha scritto «cascata dietro» deve ritrovarla. */
export const kindRank = (k: SearchKind, poi: Pick<POI, 'name' | 'categoryLabel' | 'type' | 'userNote'>, name = normalizeName(poi.name)): number => {
  const rank = rankOf(k, poi.categoryLabel || poi.type, name);
  return rank === NO_RANK && poi.userNote && k.word.test(normalizeName(poi.userNote)) ? NO_RANK - 1 : rank;
};

/** I più vicini di quel tipo, poi pochi altri che c'entrano solo per il nome. */
export const nearestOfKind = <T extends POI>(k: SearchKind, pois: T[], distanceKm: (p: T) => number): T[] => {
  const ranked = pois.map(p => ({ p, rank: kindRank(k, p), km: distanceKm(p) })).sort((a, b) => a.km - b.km);
  return RANK_LIMITS.flatMap((limit, rank) => ranked.filter(x => x.rank === rank).slice(0, limit)).map(x => x.p);
};

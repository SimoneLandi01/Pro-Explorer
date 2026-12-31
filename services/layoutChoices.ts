// Come uno si sistema l'app (richieste 62 e 66): pulsanti della mappa, numeri delle schede, schermata di partenza.
// Solo regole, senza grafica: le usano App, le schede, la pagina Aspetto e tests/disposizione.test.ts.

/** Elenco ordinato con le voci spente: una voce spenta tiene il suo posto, così riaccendendola torna dov'era. */
export interface Arrange<T extends string> { order: T[]; off: T[] }

export const TOP_BUTTONS = ['search', 'sport', 'view3d', 'filters', 'trails'] as const;
export const SIDE_BUTTONS = ['layers', 'locate', 'zoom'] as const;
export const CORNER_BUTTONS = ['avalanche', 'weather', 'scale'] as const;
/** Posti della scala: in basso sotto SOS e meteo, accanto al meteo, sotto la colonna di Mappe */
export const SCALE_PLACES = ['under', 'beside', 'across'] as const;
export type ScalePlace = (typeof SCALE_PLACES)[number];
export const TRACK_NUMBERS = ['distance', 'up', 'time', 'max', 'min', 'slope', 'vam', 'down', 'speed'] as const;
export const RECORD_NUMBERS = ['up', 'down', 'altitude', 'moving', 'vertical', 'slope', 'maxSpeed', 'steps', 'pressure', 'sunset'] as const;
export type TopButton = (typeof TOP_BUTTONS)[number];
export type SideButton = (typeof SIDE_BUTTONS)[number];
export type CornerButton = (typeof CORNER_BUTTONS)[number];
export type TrackNumber = (typeof TRACK_NUMBERS)[number];
export type RecordNumber = (typeof RECORD_NUMBERS)[number];

/** Nomi dei numeri, uguali nelle schede e in Impostazioni › Aspetto */
export const TRACK_LABELS: Record<TrackNumber, string> = { distance: 'Distanza', up: 'Salita', time: 'Tempo', max: 'Quota max', min: 'Quota min', slope: 'Pend. max', vam: 'VAM', down: 'Discesa', speed: 'Velocità' };
export const RECORD_LABELS: Record<RecordNumber, string> = { up: 'Salita', down: 'Discesa', altitude: 'Quota', moving: 'In movimento', vertical: 'Sali o scendi a', slope: 'Pendenza', maxSpeed: 'Velocità max', steps: 'Passi', pressure: 'Pressione', sunset: 'Tramonto' };

export interface LayoutChoices {
  /** Pulsanti in alto, nell'ordine dei posti: vedi placeTop */
  top: Arrange<TopButton>;
  /** Colonna in basso con Mappe e Posizione. Lì la bussola compare da sola, sempre in cima */
  side: Arrange<SideButton>;
  /** Accanto a SOS */
  corner: Arrange<CornerButton>;
  scale: ScalePlace;
  /** Lato della colonna con Mappe e Posizione; SOS, bollettino e meteo stanno dall'altra parte */
  hand: 'right' | 'left';
  track: Arrange<TrackNumber>;
  record: Arrange<RecordNumber>;
  start: 'map' | 'list';
}

const all = <T extends string>(ids: readonly T[]): Arrange<T> => ({ order: [...ids], off: [] });
export const DEFAULT_LAYOUT: LayoutChoices = {
  top: all(TOP_BUTTONS), side: all(SIDE_BUTTONS), corner: all(CORNER_BUTTONS), scale: 'under', hand: 'right',
  track: all(TRACK_NUMBERS), record: all(RECORD_NUMBERS), start: 'map',
};

/** Pulsanti che non si possono togliere: senza, il loro menu non si aprirebbe più */
const FIXED: string[] = ['layers', 'locate'];

/** Elenco salvato riportato alle voci vere: via le sconosciute e le doppie, in fondo quelle nate dopo */
const cleanArrange = <T extends string>(raw: unknown, ids: readonly T[]): Arrange<T> => {
  const list = (v: unknown) => [...new Set(Array.isArray(v) ? v : [])].filter((x): x is T => ids.includes(x as T));
  const saved = raw as Partial<Arrange<T>> | null | undefined, order = list(saved?.order);
  return { order: [...order, ...ids.filter(x => !order.includes(x))], off: list(saved?.off).filter(x => !FIXED.includes(x)) };
};
/** Unico controllo delle scelte lette dal telefono o da un backup: qualunque cosa ci sia scritta, l'app resta usabile */
export const cleanLayout = (raw: unknown): LayoutChoices => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    top: cleanArrange(r.top, TOP_BUTTONS), side: cleanArrange(r.side, SIDE_BUTTONS), corner: cleanArrange(r.corner, CORNER_BUTTONS),
    scale: SCALE_PLACES.find(x => x === r.scale) ?? 'under',
    hand: r.hand === 'left' ? 'left' : 'right',
    track: cleanArrange(r.track, TRACK_NUMBERS), record: cleanArrange(r.record, RECORD_NUMBERS),
    start: r.start === 'list' ? 'list' : 'map',
  };
};

export const shown = <T extends string>(a: Arrange<T>): T[] => a.order.filter(x => !a.off.includes(x));
export const isDefault = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const toggled = <T extends string>(a: Arrange<T>, id: T): Arrange<T> => ({ ...a, off: a.off.includes(id) ? a.off.filter(x => x !== id) : [...a.off, id] });

/** Posti in alto: accanto alla Lista, sotto la Lista; a destra quello interno, l'angolo e sotto l'angolo */
export const TOP_PLACES = ['next', 'under', 'inner', 'corner', 'below'] as const;
export type TopPlace = (typeof TOP_PLACES)[number];
/** Chi sta dove. Togliendo un pulsante gli altri si muovono il meno possibile: si riempie solo l'angolo rimasto vuoto. */
export const placeTop = (order: readonly TopButton[], visible: (b: TopButton) => boolean): Partial<Record<TopPlace, TopButton>> => {
  const [next, under, ...right] = order, on = right.filter(visible), out: Partial<Record<TopPlace, TopButton>> = {};
  if (visible(next)) out.next = next;
  if (visible(under)) out.under = under;
  if (on.length > 1 && on[0] === right[0]) out.inner = on.shift();
  if (on[0]) out.corner = on[0];
  if (on[1]) out.below = on[1];
  return out;
};

export const swapped = <T,>(order: readonly T[], a: T, b: T): T[] => order.map(x => (x === a ? b : x === b ? a : x));
const permutations = <T,>(xs: readonly T[]): T[][] => (xs.length ? xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(o => [x, ...o])) : [[]]);
/** Pulsante trascinato in un posto: l'ordine che ce lo mette davvero, muovendo gli altri il meno possibile (di solito uno
 *  scambio). null se è già lì o se quel posto, con questi pulsanti, resta sempre vuoto. */
export const dropTop = (a: Arrange<TopButton>, id: TopButton, place: TopPlace): Arrange<TopButton> | null => {
  const visible = (x: TopButton) => !a.off.includes(x), now = placeTop(a.order, visible), from = TOP_PLACES.find(p => now[p] === id);
  if (from === place) return null;
  let best: TopButton[] | null = null, least = Infinity;
  for (const order of permutations(a.order)) {
    const next = placeTop(order, visible);
    if (next[place] !== id) continue;
    // Prima conta chi si muove sulla mappa, poi che l'altro prenda il posto lasciato, poi quanto cambia l'ordine
    const others = TOP_PLACES.filter(p => now[p] && now[p] !== id && next[p] !== now[p]).length, swap = !now[place] || next[from!] === now[place];
    const cost = others * 100 + (swap ? 0 : 50) + order.filter((x, i) => x !== a.order[i]).length;
    if (cost < least) { least = cost; best = order; }
  }
  return best && { ...a, order: best };
};

/** Come dropTop, anche per un pulsante tolto: prima torna, poi prende quel posto */
export const putTop = (a: Arrange<TopButton>, id: TopButton, place: TopPlace): Arrange<TopButton> | null => {
  if (!a.off.includes(id)) return dropTop(a, id, place);
  const on = toggled(a, id);
  return placeTop(on.order, x => !on.off.includes(x))[place] === id ? on : dropTop(on, id, place);
};
/** Voce lasciata su un'altra: si scambiano; se era tolta torna e si mette prima di quella */
export const arrangeTo = <T extends string>(a: Arrange<T>, id: T, on: T): Arrange<T> => {
  if (!a.off.includes(id)) return { ...a, order: swapped(a.order, id, on) };
  const order = a.order.filter(x => x !== id);
  order.splice(order.indexOf(on), 0, id);
  return { order, off: a.off.filter(x => x !== id) };
};

/** Numeri della scheda ridotta: i primi cinque scelti */
export const smallNumbers = (a: Arrange<TrackNumber>) => shown(a).slice(0, 5);
/** Numeri della scheda aperta. Chi non ha scelto niente la vede com'era: la quota minima sta solo in quella ridotta. */
export const openNumbers = (a: Arrange<TrackNumber>) => shown(a).filter(x => x !== 'min' || !isDefault(a, DEFAULT_LAYOUT.track));

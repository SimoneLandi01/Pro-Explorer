// Regole sulle tappe del pianificatore, separate dalla pagina così si provano da sole (tests/tappe.test.ts).
// Tipo (`straight`) e forma (`via`) stanno sulla tappa di arrivo di ogni tratto; nell'anello il tratto di rientro sta sulla prima.

import { legVia } from './legShape.ts';

export interface Stop {
  id: string; name: string; lat: number; lng: number;
  straight?: boolean;
  via?: [number, number][];
  night?: string;
}

export const MAX_STOPS = 30;

/** Nomi dati dall'app, non dal luogo: dipendono dalla posizione, quindi si riscrivono a ogni cambio */
const AUTO = /^(Partenza|Arrivo|Punto \d+|Tappa in mezzo)$/;
const RETURN = / \(ritorno\)$/;

/** Nomi giusti per l'ordine di adesso: prima «Punto 2» restava tale anche da quarta tappa, e invertendo sembravano mescolate */
export function nameStops<T extends Stop>(stops: T[], loop = false): T[] {
  const first = new Map<string, string>();
  return stops.map((s, i) => {
    const at = `${s.lat},${s.lng}`, again = first.get(at);
    let name = s.name;
    while (RETURN.test(name)) name = name.replace(RETURN, '');
    if (again !== undefined) name = `${again} (ritorno)`;
    else {
      if (AUTO.test(name)) name = i === 0 ? 'Partenza' : i === stops.length - 1 && !loop ? 'Arrivo' : `Punto ${i + 1}`;
      first.set(at, name);
    }
    return name === s.name ? s : { ...s, name };
  });
}

/** Ordine invertito: ogni tratto tiene tipo e forma. Un anello si gira dalla stessa partenza, nell'altro verso */
export function reverseStops<T extends Stop>(stops: T[], loop = false): T[] {
  if (stops.length < 2) return stops;
  const r = (loop ? [...stops, stops[0]] : [...stops]).reverse();
  const turned = r.map((s, i) => {
    const from = r[i - 1]; // il tratto che ora arriva a s era salvato sulla tappa che adesso lo precede
    return { ...s, straight: from?.straight ? true : undefined, via: from?.via ? [...from.via].reverse() : undefined };
  });
  return loop ? [turned[turned.length - 1], ...turned.slice(1, -1)] : turned;
}

/** Dopo un cambio di ordine un tratto tiene tipo e forma solo se unisce le stesse due tappe di prima. I tratti nuovi seguono
 *  i sentieri: prima «linea retta» restava attaccata alla tappa e spostandola comparivano linee dritte mai chieste. */
function relink<T extends Stop>(before: T[], after: T[]): T[] {
  const leg = (s: T[], i: number) => `${s[(i || s.length) - 1].id}>${s[i].id}`;
  const old = new Map(before.map((s, i) => [leg(before, i), s]));
  return after.map((s, i) => { const o = old.get(leg(after, i)); return { ...s, straight: o?.straight, via: o?.via }; });
}

/** Sposta una tappa in un'altra posizione; le altre restano nel loro ordine */
export function moveStop<T extends Stop>(stops: T[], from: number, to: number): T[] {
  if (from === to || !stops[from] || !stops[to]) return stops;
  const out = [...stops];
  out.splice(to, 0, ...out.splice(from, 1));
  return relink(stops, out);
}

/** Tappa trascinata in un altro posto: nome e notte del luogo di prima non valgono più (restava «Rifugio …» in mezzo al bosco) */
export function placeStop<T extends Stop & { altitude: number | null }>(stops: T[], index: number, lat: number, lng: number, id: string): T[] {
  return stops.map((s, i) => (i === index ? { ...s, id, name: AUTO.test(s.name) ? s.name : `Punto ${i + 1}`, lat, lng, altitude: null, night: undefined } : s));
}

/** Toglie una tappa. Le due vicine si uniscono in linea retta solo se erano già così tutti e due i tratti */
export function removeStop<T extends Stop>(stops: T[], index: number): T[] {
  const gone = stops[index], next = (index + 1) % stops.length;
  if (!gone) return stops;
  const chosen = (s: T) => !!s.straight && !s.via;
  const straight = chosen(gone) && chosen(stops[next]) ? true : undefined;
  return stops.flatMap((s, i) => (i === index ? [] : [i === next ? { ...s, straight, via: undefined } : s]));
}

/** Un tratto nato da una traccia GPX segue la traccia finché le due tappe restano lì; spostandone una segue i sentieri,
 *  non più una linea dritta (richiesta del proprietario, 30/12/2026). Chi la vuole la sceglie per quel tratto. */
export function followTrails<T extends Stop>(stops: T[]): T[] {
  let changed = false;
  const out = stops.map((s, i) => {
    if (!s.via?.length || stops.length < 2 || legVia(stops[(i || stops.length) - 1], s).length) return s;
    changed = true;
    return { ...s, straight: undefined, via: undefined };
  });
  return changed ? out : stops;
}

/** Andata e ritorno per la stessa via; null se le tappe sarebbero troppe (prima il ritorno restava a metà senza dirlo) */
export function outAndBack<T extends Stop>(stops: T[]): T[] | null {
  const n = stops.length;
  if (2 * n - 1 > MAX_STOPS) return null;
  const stamp = Date.now();
  // Il ritorno verso la tappa j ripete il tratto j→j+1 dell'andata
  const back = stops.slice(0, -1).reverse().map((s, k) => {
    const leg = stops[n - 1 - k];
    return { ...s, id: `${s.id}-rit-${stamp}-${k}`, straight: !!leg.straight, night: undefined, via: leg.via ? [...leg.via].reverse() : undefined };
  });
  return [...stops, ...back];
}

/** Dove finisce una riga trascinata: `centers` sono i centri di tutte le righe, `y` quello della riga sotto il dito */
export function dropIndex(centers: number[], from: number, y: number): number {
  let to = from;
  while (to < centers.length - 1 && y > centers[to + 1]) to++;
  while (to > 0 && y < centers[to - 1]) to--;
  return to;
}

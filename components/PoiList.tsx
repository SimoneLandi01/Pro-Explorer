// Lista dei punti (richiesta 44, 1.9.29): prima quelli inquadrati nella mappa, poi gli altri, sempre dal più vicino, con la stessa riga e la stessa partenza della ricerca.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown, Heart } from 'lucide-react';
import { enrichPoiWithOsmAndMeta } from '../services/localSearch.ts';
import type { POI } from '../types.ts';
import { getDistance } from '../utils/geo.ts';
import { poiToPoint } from '../utils/mapPoint.ts';
import { inView, type MapView } from '../utils/mapView.ts';
import { SECTION_TITLE } from './PanelUi.tsx';
import PoiRow, { ROW_BUTTON } from './PoiRow.tsx';

type LatLng = { lat: number; lng: number };
type Order = 'map' | 'near';
const ORDERS: Record<Order, string> = { map: 'Prima in mappa', near: 'Dal più vicino' };
const CHOSEN = 'Punto scelto';
const ORDER_KEY = 'mountpro_list_order_v1';
/** Righe disegnate alla volta: con migliaia di punti disegnarle tutte bloccava il passaggio alla Lista */
export const LIST_PAGE = 60;
/** Camminando la Lista si riordina solo dopo questi km: non deve saltare sotto il dito */
const REORDER_KM = 0.2;

/** «26.144» */
const count = (n: number) => n.toLocaleString('it-IT');

export const byDistance = (pois: POI[], from: LatLng): POI[] =>
  pois.map(poi => ({ poi, km: getDistance(from.lat, from.lng, poi.coordinates.lat, poi.coordinates.lng) })).sort((a, b) => a.km - b.km).map(x => x.poi);

/** Gruppi della Lista: il punto chiesto, poi quelli nella zona inquadrata, poi gli altri; `before` = righe già scritte sopra. */
export function groupPois(sorted: POI[], first: POI | null, view: MapView | null) {
  const rest = first ? sorted.filter(p => p.id !== first.id) : sorted;
  const groups = view
    ? [{ title: 'Nella vista della mappa', pois: rest.filter(p => inView(view, p.coordinates)) }, { title: 'Fuori dalla vista della mappa', pois: rest.filter(p => !inView(view, p.coordinates)) }]
    : [{ title: '', pois: rest }];
  if (first) groups.unshift({ title: CHOSEN, pois: [first] });
  let before = 0;
  return groups.filter(g => g.pois.length).map(g => { const at = before; before += g.pois.length; return { ...g, before: at }; });
}

export default function PoiList({ top, pois, position, center, mapShape, first, firstAt, orderOpen, setOrderOpen, anyType, favorites, highlightedId, onOpen, toggleFavorite, openFilters }: {
  key?: React.Key;
  /** Sopra l'elenco: i pulsanti tolti dalla mappa */
  top?: React.ReactNode;
  pois: POI[];
  /** Dove si trova il telefono, se si sa; altrimenti si parte dal centro della mappa */
  position: LatLng | null;
  center: LatLng;
  /** Zona inquadrata dalla mappa */
  mapShape: () => MapView | null;
  /** Punto chiesto con «Vedi nella lista» o con la ricerca: sta in cima, anche se è lontano o fuori dai filtri */
  first: POI | null;
  /** Quando è stato chiesto: ogni richiesta riporta in cima, anche per lo stesso punto */
  firstAt?: number;
  /** Menu dell'ordine: aperto o chiuso lo sa App, che lo chiude con Indietro */
  orderOpen: boolean;
  setOrderOpen: (open: boolean) => void;
  /** Nessun tipo scelto nei Filtri: ci sono tutti */
  anyType: boolean;
  favorites: Set<string>;
  highlightedId: string | null;
  onOpen: (poi: POI) => void;
  toggleFavorite: (e: React.MouseEvent, poi: POI) => void;
  openFilters: () => void;
}) {
  const now = position ?? center, kept = useRef({ at: now, mine: !!position });
  if (kept.current.mine !== !!position || getDistance(kept.current.at.lat, kept.current.at.lng, now.lat, now.lng) > REORDER_KM) kept.current = { at: now, mine: !!position };
  const from = kept.current.at;

  const sorted = useMemo(() => byDistance(pois, from), [pois, from]);
  // La mappa resta com'era all'apertura: nascosta cambia misura, quindi si legge una volta sola
  const [view] = useState(mapShape);
  const [order, setOrder] = useState<Order>(() => (localStorage.getItem(ORDER_KEY) === 'near' ? 'near' : 'map'));
  const pickOrder = (next: Order) => { setOrder(next); setOrderOpen(false); localStorage.setItem(ORDER_KEY, next); setLimit(LIST_PAGE); };
  const groups = useMemo(() => groupPois(sorted, first, order === 'map' ? view : null), [sorted, first, order, view]);
  const drawable = groups.reduce((n, g) => n + g.pois.length, 0);
  // Quanti passano i filtri: lo stesso numero dei Filtri, senza il punto chiesto se ne resta fuori
  const total = pois.length;

  const [limit, setLimit] = useState(LIST_PAGE);
  const observer = useRef<IntersectionObserver | null>(null);
  const more = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    observer.current = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setLimit(n => n + LIST_PAGE); }, { rootMargin: '600px' });
    observer.current.observe(el);
  }, []);

  const page = useRef<HTMLDivElement>(null);
  // Comincia subito sotto i pulsanti in alto, e più giù se sotto c'è l'uscita in corso o un percorso da riprendere
  const [below, setBelow] = useState(64); // poi si misura
  useLayoutEffect(() => {
    const header = page.current?.closest('main')?.querySelector<HTMLElement>(':scope > header');
    if (!header) return;
    const set = () => setBelow(header.offsetTop + header.offsetHeight + 6), watch = new ResizeObserver(set);
    set(); watch.observe(header);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { if (firstAt) page.current?.scrollTo(0, 0); }, [firstAt]);

  // La bussola ridisegna l'app più volte al secondo: le righe si rifanno solo se cambia quello che mostrano
  const act = useRef({ onOpen, toggleFavorite });
  act.current = { onOpen, toggleFavorite };
  const row = (raw: POI) => {
    const poi = enrichPoiWithOsmAndMeta(raw), liked = favorites.has(raw.id);
    return (
      <PoiRow
        key={raw.id}
        id={`poi-card-${raw.id}`}
        poi={poi}
        from={from}
        onOpen={() => act.current.onOpen(raw)}
        look={highlightedId === raw.id ? 'bg-orange-500/15' : ''}
        facts={poiToPoint(raw, null, false).facts?.map(f => `${f.label}: ${f.value}`).join(' · ')}
      >
        <button type="button" aria-pressed={liked} aria-label="Preferito" title={liked ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'} onClick={e => act.current.toggleFavorite(e, raw)} className={`${ROW_BUTTON} ${liked ? 'border-orange-500 bg-orange-500/15' : 'border-zinc-700 bg-zinc-800'} text-zinc-300`}>
          <Heart size={17} className={liked ? 'fill-red-400 text-red-400' : ''} />
        </button>
      </PoiRow>
    );
  };

  const rows = useMemo(() => groups.map(({ title, pois: group, before }) => before < limit && (
    <section key={title} data-list-group={title}>
      {title && <h3 className={`${SECTION_TITLE} px-4 pb-1.5 pt-3`}>{title}{title !== CHOSEN && `: ${count(group.length)}`}</h3>}
      <div className="divide-y divide-zinc-800/70 border-y border-zinc-800/70">{group.slice(0, limit - before).map(row)}</div>
    </section>
  )), [groups, limit, from, favorites, highlightedId]);

  return (
    <div ref={page} data-poi-list className="h-full w-full touch-scroll overflow-y-auto bg-zinc-950">
      <div style={{ paddingTop: below }} className="mx-auto min-h-full max-w-3xl pb-32">
        {top}
        {total > 0 ? (
          <div className="px-4 pb-3">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 className="text-base font-bold text-zinc-100">{count(total)} {total === 1 ? 'punto' : 'punti'}</h2>
              {view && (
                <div className="relative shrink-0">
                  <button type="button" data-tour="list-order" aria-haspopup="menu" aria-expanded={orderOpen} aria-label={`Ordine: ${ORDERS[order]}`} onClick={() => setOrderOpen(!orderOpen)} className="flex min-h-11 cursor-pointer items-center">
                    <span className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200">
                      <ArrowUpDown size={13} className="text-orange-400" />{ORDERS[order]}<ChevronDown size={14} className="text-zinc-400" />
                    </span>
                  </button>
                  {orderOpen && (
                    <>
                      {/* Il tocco fuori chiude il menu e basta (docs/regole-interazione.md) */}
                      <div data-order-backdrop className="fixed inset-0 z-[4000]" onClick={() => setOrderOpen(false)} />
                      <div role="menu" aria-label="Ordine della lista" className="absolute right-0 top-full z-[4001] w-48 rounded-xl border border-zinc-700 bg-zinc-900 py-1 shadow-2xl">
                        {(Object.keys(ORDERS) as Order[]).map(o => (
                          <button key={o} type="button" role="menuitemradio" data-order={o} aria-checked={o === order} onClick={() => pickOrder(o)} className={`flex min-h-11 w-full cursor-pointer items-center justify-between px-3 text-left text-sm active:bg-zinc-800 ${o === order ? 'font-bold text-white' : 'text-zinc-300'}`}>
                            {ORDERS[o]}{o === order && <Check size={16} className="text-orange-400" />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <p className="text-xs leading-snug text-zinc-400">{position ? 'Distanze da dove sei.' : 'Distanze dal centro della mappa.'}{anyType && ' Ci sono tutti i tipi: per averne solo alcuni, sceglili nei Filtri.'}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center px-6 pb-8 pt-16 text-center">
            <h2 className="text-base font-bold text-zinc-100">Nessun punto con questi filtri</h2>
            <p className="mb-4 mt-1 max-w-xs text-sm text-zinc-400">Togline qualcuno, per esempio la quota o la distanza da casa.</p>
            <button type="button" onClick={openFilters} className="touch min-h-9 cursor-pointer rounded-xl bg-orange-600 px-5 text-sm font-bold text-white active:bg-orange-700">Apri i Filtri</button>
          </div>
        )}
        {rows}
        {drawable > limit && <div ref={more} className="py-6 text-center text-xs text-zinc-400">Carico altri punti…</div>}
      </div>
    </div>
  );
}

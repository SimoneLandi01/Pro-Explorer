// «Sistema» una schermata come le icone della home del telefono (proprietario, 31/12/2026): si trascina per spostare, si
// tocca per togliere, si tocca tra i tolti per rimettere. Lavora sugli elementi veri della schermata: quello che si vede
// mentre si sistema è quello che si avrà. Che cosa si può spostare e dove lo dice chi la usa (components/ArrangeScreens.tsx).
import React, { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Press } from 'react';
import { PANEL_TITLE } from './PanelUi.tsx';

/** Riquadro sullo schermo, in pixel */
export interface Box { x: number; y: number; w: number; h: number }
export interface ArrangeItem {
  id: string;
  label: string;
  /** Dove sta sulla schermata; senza, è tra i tolti */
  sel?: string;
  icon?: React.ReactNode;
  /** Si sposta ma non si toglie */
  fixed?: boolean;
  /** Si toglie ma non si sposta */
  still?: boolean;
}
/** Posto dove si può lasciare: un'altra voce (il suo riquadro) o un posto vuoto (`box`) */
export interface ArrangeTarget { key: string; /** Dov'è adesso: non si offre, serve alle frecce per il posto prima e quello dopo */ here?: boolean; /** Non è un posto della fila ma l'altro lato dello schermo: ci si va con la freccia da quella parte */ way?: 1 | -1; box?: (of: (id: string) => Box | undefined) => Box | undefined }

export interface ArrangerProps {
  title: string;
  hint: string;
  items: ArrangeItem[];
  /** Tutti i posti nel loro ordine, compreso quello di adesso (`here`) */
  targets: (id: string) => ArrangeTarget[];
  onDrop: (id: string, target: string) => void;
  onToggle: (id: string) => void;
  /** Solo se c'è qualcosa da rimettere */
  onReset?: () => void;
  onDone: () => void;
  /** Schermata d'esempio, quando quella vera non c'è sempre; `before`: sopra il riquadro dei comandi */
  children?: React.ReactNode;
  before?: boolean;
}

const HELD = 'sistema-preso', SHAKE = 'sistema-trema';
interface Held { id: string; x: number; y: number; moved: boolean; over: string | null; /** Riquadro di partenza di un tolto */ from?: Box }

/** Riquadro da fermo: il tremolio ruota l'elemento attorno al centro, che non si muove */
/** Posto prima o dopo quello di adesso; chi è tra i tolti entra dal primo o dall'ultimo. `flat`: freccia a destra o a sinistra */
export const nextPlace = (targets: ArrangeTarget[], step: 1 | -1, flat = true): string | undefined => {
  const across = targets.find(t => t.way), places = targets.filter(t => !t.way), at = places.findIndex(t => t.here);
  if (flat && across && (at >= 0 || !places.length)) return across.way === step ? across.key : undefined;
  return (at < 0 ? places[step > 0 ? 0 : places.length - 1] : places[at + step])?.key;
};

const boxOf = (e: Element | null): Box | undefined => {
  if (!e?.checkVisibility()) return undefined;
  const r = e.getBoundingClientRect(), w = (e as HTMLElement).offsetWidth, h = (e as HTMLElement).offsetHeight;
  return w ? { x: Math.round(r.x + r.width / 2 - w / 2), y: Math.round(r.y + r.height / 2 - h / 2), w, h } : undefined;
};

const CHIP = 'flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200';
const Chip = ({ item }: { item: ArrangeItem }) => <>{item.icon}{item.label !== '3D' && item.label}</>;

export default function Arranger({ title, hint, items, targets, onDrop, onToggle, onReset, onDone, children, before }: ArrangerProps) {
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  // La pagina comincia sotto la barra di stato: i riquadri misurati sullo schermo vanno riportati da lì
  const root = useRef<HTMLDivElement>(null);
  const place = (b: Box): CSSProperties => { const o = root.current?.getBoundingClientRect(); return { left: b.x - (o?.x ?? 0), top: b.y - (o?.y ?? 0), width: b.w, height: b.h }; };
  const [held, setHeld] = useState<Held | null>(null);
  const dragged = useRef(false), heldRef = useRef<Held | null>(null), moving = useRef<HTMLElement | null>(null);
  heldRef.current = held;
  const here = items.filter(i => i.sel), away = items.filter(i => !i.sel);

  const measure = useCallback(() => {
    if (heldRef.current) return; // l'elemento preso segue il dito: la sua misura non vale
    const next: Record<string, Box> = {};
    for (const i of items) {
      const e = i.sel ? document.querySelector<HTMLElement>(i.sel) : null, b = boxOf(e);
      if (b) { next[i.id] = b; e!.classList.add(SHAKE); }
    }
    setBoxes(old => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  }, [items]);
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    // La mappa dietro vive: telefono girato, meteo che arriva
    const t = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(t); window.removeEventListener('resize', measure); };
  }, [measure]);
  useLayoutEffect(() => () => document.querySelectorAll(`.${SHAKE}, .${HELD}`).forEach(e => { e.classList.remove(SHAKE, HELD); (e as HTMLElement).style.transform = ''; }), []);

  // Un tolto che si trascina esce dal riquadro, che lo taglierebbe: sotto il dito va una copia
  const ghost = held?.moved && held.from ? away.find(i => i.id === held.id) : undefined, shift = useRef('');
  const spots = held?.moved ? targets(held.id).filter(t => !t.here).flatMap(t => { const b = t.box ? t.box(id => boxes[id]) : boxes[t.key]; return b ? [{ key: t.key, b }] : []; }) : [];
  /** Posto sotto il dito, con un po' di margine: il dito copre quello che indica */
  const under = (x: number, y: number) => {
    let best: string | null = null, near = 16;
    for (const { key, b } of spots) {
      const far = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
      if (far < near) { near = far; best = key; }
    }
    return best;
  };
  useLayoutEffect(() => root.current?.focus(), []);
  // Cambiando posto o gruppo il pulsante può rinascere: la tastiera resta su di lui
  const refocus = (id: string) => window.setTimeout(() => root.current?.querySelector<HTMLElement>(`[data-arrange="${id}"]`)?.focus(), 60);
  const drop = () => { const e = moving.current; if (e) { e.classList.remove(HELD); e.style.transform = ''; } moving.current = null; setHeld(null); };
  const grip = (item: ArrangeItem) => ({
    onPointerDown: (e: Press<HTMLElement>) => {
      if (!e.isPrimary || held) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragged.current = false;
      moving.current = item.sel ? document.querySelector<HTMLElement>(item.sel) : null;
      setHeld({ id: item.id, x: e.clientX, y: e.clientY, moved: false, over: null, from: item.sel ? undefined : boxOf(e.currentTarget) });
    },
    onPointerMove: (e: Press<HTMLElement>) => {
      if (held?.id !== item.id || !e.isPrimary || item.still) return;
      const dx = e.clientX - held.x, dy = e.clientY - held.y, moved = held.moved || Math.hypot(dx, dy) > 8;
      if (!moved) return;
      dragged.current = true;
      if (item.sel) moving.current?.classList.add(HELD);
      shift.current = `translate(${dx}px, ${dy}px)`;
      if (moving.current) moving.current.style.transform = shift.current;
      const over = under(e.clientX, e.clientY);
      if (!held.moved || over !== held.over) setHeld({ ...held, moved, over });
    },
    onPointerUp: (e: Press<HTMLElement>) => {
      if (held?.id !== item.id || !e.isPrimary) return;
      const key = under(e.clientX, e.clientY);
      drop();
      if (held.moved && key) onDrop(item.id, key);
    },
    // Solo col «click», l'ultimo evento del tocco: prima, il riquadro che si accorcia porterebbe «Fatto» sotto il dito.
    // Vale anche per Invio e spazio
    onClick: () => { if (!dragged.current && !item.fixed) { onToggle(item.id); refocus(item.id); } dragged.current = false; },
    onPointerCancel: drop,
    // Senza dito: le frecce passano da un posto all'altro
    onKeyDown: (e: KeyboardEvent) => {
      dragged.current = false;
      const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, 1 | -1>)[e.key];
      if (!step || item.still) return;
      e.preventDefault();
      const hit = nextPlace(targets(item.id), step, e.key === 'ArrowRight' || e.key === 'ArrowLeft');
      if (!hit) return;
      onDrop(item.id, hit);
      refocus(item.id);
    },
  });

  return (
    <div ref={root} data-arranger role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`fixed inset-0 z-[5700] flex touch-none select-none items-center justify-center gap-4 outline-none px-14 py-4 ${children ? 'bg-zinc-950/80 !px-3 [@media(max-height:500px)]:flex-row' : ''} ${before ? 'flex-col' : 'flex-col-reverse'}`}>
      {children}
      <div data-arranger-panel className={`z-20 max-h-full w-full max-w-xs space-y-2.5 overflow-y-auto scroll-tondo rounded-2xl border border-zinc-700 bg-zinc-900/95 p-4 shadow-2xl transition-opacity ${held?.moved ? 'opacity-30' : ''}`}>
        <div>
          <h2 className={PANEL_TITLE}>{title}</h2>
          <p className="text-xs leading-snug text-zinc-400">{hint}</p>
        </div>
        {away.length > 0 && (
          <div data-arranger-away>
            <h3 className="pb-1.5 text-xs text-zinc-400">Tolti: tocca per rimettere</h3>
            <div className="flex flex-wrap gap-2">
              {away.map(i => (
                <button key={i.id} type="button" data-arrange={i.id} aria-label={`Rimetti ${i.label}`} {...grip(i)} className={`touch min-h-9 cursor-pointer touch-none ${CHIP} ${ghost?.id === i.id ? 'opacity-0' : ''}`}>
                  <Chip item={i} />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex gap-2 pt-0.5">
          {onReset && <button type="button" data-arranger-reset onClick={onReset} className="touch min-h-9 flex-1 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-2 text-xs font-semibold text-zinc-200 active:bg-zinc-700">Rimetti come prima</button>}
          <button type="button" data-arranger-done onClick={onDone} className="touch min-h-9 flex-1 cursor-pointer rounded-xl border border-orange-500 bg-orange-600 px-2 text-xs font-semibold text-white active:bg-orange-700">Fatto</button>
        </div>
      </div>
      {ghost && <span ref={e => { moving.current = e; }} data-arrange-ghost aria-hidden="true" style={{ ...place(held!.from!), transform: shift.current }} className={`pointer-events-none fixed z-30 whitespace-nowrap shadow-2xl ${CHIP}`}><Chip item={ghost} /></span>}
      {spots.map(({ key, b }) => <span key={key} data-arrange-spot={key} aria-hidden="true" style={place(b)} className={`pointer-events-none fixed z-10 rounded-xl border-2 border-dashed ${held?.over === key ? 'border-orange-500 bg-orange-500/15' : 'border-zinc-500'}`} />)}
      {here.map(i => boxes[i.id] && (
        <button key={i.id} type="button" data-arrange={i.id} aria-label={`${i.label}: ${i.fixed ? 'si sposta, non si toglie' : i.still ? 'tocca per togliere' : 'trascina per spostare, tocca per togliere'}`} {...grip(i)} style={place(boxes[i.id])} className={`fixed z-10 cursor-grab touch-none rounded-xl ${boxes[i.id].h < 36 ? "after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']" : ''}`}>
          {!i.fixed && !(held?.id === i.id && held.moved) && <span aria-hidden="true" className={`absolute -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-zinc-100 text-sm font-black leading-none text-zinc-900 shadow ${children ? '-left-3.5' : '-left-1.5'}`}>−</span>}
        </button>
      ))}
    </div>
  );
}

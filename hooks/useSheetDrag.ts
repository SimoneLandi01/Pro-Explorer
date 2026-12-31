// Pannello a più altezze (richiesta 55): ridotto, due terzi, tutto schermo; la scheda della traccia ha anche un terzo. Segue il dito e si ferma all'altezza
// più vicina; chi lo usa dice solo a che altezza sta e cosa cambia.
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

export type SheetSize = 'low' | 'third' | 'mid' | 'full';
const ORDER: SheetSize[] = ['low', 'third', 'mid', 'full'];
type Heights = { low: number; third?: number; mid: number; full: number };
/** Sotto è un tocco, non un trascinamento */
const TAP = 12;
/** Mappa che resta visibile sopra il pannello a tutto schermo */
const TOP_GAP = 8;

/** Altezza su cui fermarsi: la più vicina, ma chi ha tirato arriva almeno a quella dopo */
export function snapSize(from: SheetSize, height: number, heights: Heights, moved: number): SheetSize {
  const order = ORDER.filter(s => heights[s] !== undefined);
  const near = order.reduce((a, b) => (Math.abs(heights[b]! - height) < Math.abs(heights[a]! - height) ? b : a));
  if (near !== from) return near;
  return order[Math.max(0, Math.min(order.length - 1, order.indexOf(from) + (moved > 0 ? 1 : -1)))];
}

/** mid: altezza a metà, in vh, della parte che cambia (`area`). third: altezza in punti di tutto il pannello a un terzo, se c'è */
export function useSheetDrag(size: SheetSize, onSize: (s: SheetSize) => void, mid = 44, third?: () => number) {
  const area = useRef<HTMLDivElement | null>(null);
  const start = useRef<{ y: number; h: number; dy: number } | null>(null);
  const swiped = useRef(false);
  const [height, setHeight] = useState<number | null>(null);
  const [full, setFull] = useState(0);
  const [small, setSmall] = useState(0);
  /** Quanto può essere alta la parte che cambia, tolte testata e pulsanti del pannello */
  const room = () => {
    const el = area.current, box = el?.closest<HTMLElement>('[data-sheet-box]');
    return el && box ? Math.max(120, (document.getElementById('root')?.clientHeight ?? window.innerHeight) - (box.offsetHeight - el.offsetHeight) - TOP_GAP) : window.innerHeight * 0.8;
  };
  const thirdArea = () => {
    const el = area.current, box = el?.closest<HTMLElement>('[data-sheet-box]');
    return third && el && box ? Math.max(0, third() - (box.offsetHeight - el.offsetHeight)) : undefined;
  };
  useLayoutEffect(() => {
    if (size !== 'full' && size !== 'third') return;
    const set = () => { if (size === 'full') setFull(room()); else setSmall(thirdArea() ?? 0); };
    set();
    // Anche la testata cambia altezza (traccia aperta dopo, più tracce)
    const watch = new ResizeObserver(set), box = area.current?.closest('[data-sheet-box]');
    if (box) watch.observe(box);
    window.addEventListener('resize', set);
    return () => { watch.disconnect(); window.removeEventListener('resize', set); };
  }, [size]);

  const end = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const s = start.current;
    start.current = null;
    setHeight(null);
    if (!s || cancelled || Math.abs(s.dy) < TAP) return;
    swiped.current = true;
    const max = room(), next = snapSize(size, s.h + s.dy, { low: 0, third: thirdArea(), mid: Math.min(max, (window.innerHeight * mid) / 100), full: max }, s.dy);
    if (next === 'full') setFull(max);
    if (next !== size) onSize(next);
  };
  return {
    area,
    dragging: height !== null,
    style: {
      height: height !== null ? height : size === 'low' ? 0 : size === 'full' && full ? full : size === 'third' ? small : `min(var(--sheet-mid, 100vh), ${mid}vh)`,
      transition: height !== null ? 'none' : 'height 200ms ease-out',
    } as CSSProperties,
    /** Sulla maniglia. Il tocco semplice resta un click: `tapped` dice se lo è davvero */
    handle: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => { swiped.current = false; start.current = { y: e.clientY, h: area.current?.offsetHeight ?? 0, dy: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId); },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const s = start.current;
        if (!s) return;
        s.dy = s.y - e.clientY;
        if (Math.abs(s.dy) >= TAP) setHeight(Math.max(0, Math.min(room(), s.h + s.dy)));
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, false),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, true),
    },
    tapped: () => !swiped.current,
  };
}

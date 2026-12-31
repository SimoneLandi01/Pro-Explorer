// Pulsanti della mappa in colonna: quando si apre o si chiude una scheda, o ne compare uno sotto (meteo, scala, + e −), scivolano
// al posto nuovo invece di saltare (difetto 241). Un movimento solo per pulsante, da dove si vede a dove deve stare: con due
// movimenti sommati (colonna e pulsante) bastava un telefono lento per vederlo andare avanti e indietro.
import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Come `transition-all`. fill «backwards»: a telefono lento l'inizio può cadere dopo il primo fotogramma, che mostrerebbe il
 *  pulsante già arrivato */
const SLIDE: KeyframeAnimationOptions = { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'backwards' };

/** on: la colonna c'è. Le sue classi non devono avere una transizione su `bottom` */
export function useColumnSlide(ref: RefObject<HTMLElement | null>, on: boolean) {
  const moving = useRef(new Map<Element, Animation>());
  useLayoutEffect(() => {
    const box = ref.current, still = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!box) return;
    let places = new Map<Element, number>();
    const settle = () => {
      const bottom = ((box.offsetParent as HTMLElement | null)?.clientHeight ?? 0) - box.offsetTop, next = new Map<Element, number>();
      for (const el of box.children as HTMLCollectionOf<HTMLElement>) {
        if (!el.offsetHeight) continue;
        // Dal fondo dello schermo: girando il telefono non cambia. offsetTop non sente il movimento in corso
        const y = bottom - el.offsetTop - el.offsetHeight, old = places.get(el);
        next.set(el, y);
        if (still.matches || !places.size) continue;
        if (old === undefined) { el.animate([{ opacity: 0 }, { opacity: 1 }], SLIDE); continue; }
        if (Math.abs(y - old) <= 1) continue;
        const last = moving.current.get(el), now = last?.playState === 'running' ? new DOMMatrix(getComputedStyle(el).transform).m42 : 0;
        last?.cancel();
        moving.current.set(el, el.animate([{ transform: `translateY(${y - old + now}px)` }, { transform: 'none' }], SLIDE));
      }
      places = next;
    };
    settle();
    // Cambiano posto per una classe, un pulsante in più, o l'altezza delle schede scritta su <html>
    const changes = new MutationObserver(settle), size = new ResizeObserver(settle);
    changes.observe(box, { attributes: true, childList: true });
    changes.observe(document.documentElement, { attributes: true });
    size.observe(box);
    return () => { changes.disconnect(); size.disconnect(); moving.current.clear(); };
  }, [on]);
}

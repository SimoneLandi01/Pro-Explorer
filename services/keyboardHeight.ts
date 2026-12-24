/**
 * Tiene l'altezza della mappa mentre la tastiera è aperta (difetto 111).
 * Android accorcia la pagina quando appare la tastiera. La mappa si accorciava con lei e, alla chiusura,
 * restava bassa per circa 0,2 s: sotto si vedeva mezzo schermo nero. Tenendola alta non c'è nulla da ridisegnare.
 */
const isEditable = (el: Element | null) => !!el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

/** La pagina è più bassa di prima per colpa della tastiera? Stessa larghezza e una casella di testo attiva */
export const isKeyboardOpen = (
  full: { w: number; h: number }, now: { w: number; h: number }, wasOpen: boolean, editing: boolean,
) => now.w === full.w && now.h < full.h && (wasOpen || editing);

let open = false;
/** La tastiera sta accorciando la pagina adesso */
export const isKeyboardUp = () => open;

/** `map` riempie `outer`; ritorna la funzione che smette di seguirli */
export function holdHeightUnderKeyboard(outer: HTMLElement, map: HTMLElement): () => void {
  const size = () => ({ w: window.innerWidth, h: window.innerHeight });
  let full = size();
  let timer = 0;
  const follow = () => {
    // Altezza 0: la mappa è nascosta (vista a lista)
    if (!open && outer.clientHeight) map.style.minHeight = `${outer.clientHeight}px`;
  };
  // «resize» arriva prima di ResizeObserver nello stesso fotogramma: lì si sa già se è la tastiera
  const onResize = () => {
    open = isKeyboardOpen(full, size(), open, isEditable(document.activeElement));
    if (!open) full = size();
    follow();
  };
  // Pagina ancora bassa molto dopo aver lasciato la casella: non era la tastiera (per esempio schermo diviso)
  const onBlur = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!open || isEditable(document.activeElement)) return;
      open = false; full = size(); follow();
    }, 1000);
  };
  const observer = new ResizeObserver(follow);
  observer.observe(outer);
  window.addEventListener('resize', onResize);
  document.addEventListener('focusout', onBlur);
  return () => {
    open = false;
    window.clearTimeout(timer);
    observer.disconnect();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('focusout', onBlur);
    map.style.minHeight = '';
  };
}

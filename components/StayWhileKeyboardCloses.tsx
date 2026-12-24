import React, { cloneElement, useEffect, useRef, useState } from 'react';
import { isKeyboardUp } from '../services/keyboardHeight.ts';

/**
 * Tiene ferma l'ultima schermata finché la tastiera non si è chiusa davvero (difetto 111).
 * Android toglie la tastiera subito ma ridà l'altezza alla pagina circa 0,2 s dopo: in quel momento sotto la pagina
 * si vede la finestra vuota, nera. Accanto alla mappa sembrava mezzo schermo nero, accanto alla ricerca non si nota.
 */
export default function StayWhileKeyboardCloses({ children }: { children: React.ReactElement | false }) {
  const shown = !!children;
  const [wasShown, setWasShown] = useState(shown);
  const [closing, setClosing] = useState(false);
  const last = useRef<React.ReactElement | null>(null);
  if (wasShown !== shown) {
    setWasShown(shown);
    setClosing(!shown && isKeyboardUp());
  }
  useEffect(() => { if (children) last.current = children; });
  useEffect(() => {
    if (!closing) return;
    const low = window.innerHeight;
    const done = () => { last.current = null; setClosing(false); };
    const onResize = () => { if (window.innerHeight > low) done(); };
    (document.activeElement as HTMLElement | null)?.blur(); // chiude la tastiera
    window.addEventListener('resize', onResize);
    const timer = window.setTimeout(done, 600); // se la pagina non torna alta la schermata non deve restare
    return () => { window.removeEventListener('resize', onResize); window.clearTimeout(timer); };
  }, [closing]);
  if (children) return children;
  // inert: ferma e senza tocchi, i dati nuovi non la cambiano
  return closing && last.current ? cloneElement(last.current as React.ReactElement<{ inert?: boolean }>, { inert: true }) : null;
}

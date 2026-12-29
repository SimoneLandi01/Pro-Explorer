// Chiude un menu o un pannello quando si tocca fuori.
import React, { useEffect } from 'react';
export function useOnClickOutside(ref: React.RefObject<HTMLElement>, handler: (event: MouseEvent | TouchEvent) => void) {
  useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      if (!ref.current || ref.current.contains(event.target as Node)) return;
      // I tocchi sulla guida dell'app (Avanti, Salta...) non devono chiudere il menu che la guida sta spiegando
      // e nemmeno quelli sulla scheda dei pulsanti «i», che si apre sopra al menu
      if ((event.target as Element | null)?.closest?.('[data-app-tour], [data-info-sheet]')) return;
      handler(event);
    };
    document.addEventListener("mousedown", listener);
    document.addEventListener("touchstart", listener);
    return () => {
      document.removeEventListener("mousedown", listener);
      document.removeEventListener("touchstart", listener);
    };
  }, [ref, handler]);
}

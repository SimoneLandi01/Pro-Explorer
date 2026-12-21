// Barra dello zoom in stile Mapy (richiesta del proprietario, 21/12/2026): una sola barra con ▲ e ▼.
// - Trascinare sulla barra cambia lo zoom in modo continuo, come Mapy: verso il basso ingrandisce,
//   verso l'alto rimpicciolisce.
// - Un tocco sulla metà alta ingrandisce di un livello, sulla metà bassa rimpicciolisce (comodo con i guanti).
// Sta in fondo alla colonna dei pulsanti a destra, allineata in basso con la scala a sinistra.
import React, { useRef } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import type { Map as MlMap } from 'maplibre-gl';

/** Pixel di trascinamento per un livello di zoom. */
const PX_PER_LEVEL = 70;
/** Sotto questa distanza è un tocco, non un trascinamento. */
const TAP_SLOP_PX = 8;

export default function ZoomBar({ mapRef }: { mapRef: React.MutableRefObject<MlMap | null> }) {
  const drag = useRef<{ id: number; y0: number; z0: number; moved: boolean } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const map = mapRef.current;
    if (!map) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    map.stop();
    drag.current = { id: e.pointerId, y0: e.clientY, z0: map.getZoom(), moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const map = mapRef.current;
    if (!d || !map || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.abs(dy) < TAP_SLOP_PX) return;
    d.moved = true;
    const z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), d.z0 + dy / PX_PER_LEVEL));
    map.jumpTo({ zoom: z });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const map = mapRef.current;
    drag.current = null;
    if (!d || !map || d.id !== e.pointerId || d.moved) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) map.zoomIn();
    else map.zoomOut();
  };

  return (
    <div
      role="group"
      aria-label="Zoom: tocca ▲ per ingrandire, ▼ per ridurre, oppure trascina"
      title="Zoom: tocca ▲ / ▼ o trascina"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { drag.current = null; }}
      className="w-11 h-[88px] sm:w-12 sm:h-24 flex flex-col items-center justify-between py-2 rounded-2xl bg-zinc-900 border border-zinc-700 shadow-lg text-zinc-200 touch-none select-none cursor-ns-resize active:bg-zinc-800"
    >
      <ChevronUp size={22} strokeWidth={2.5} className="pointer-events-none" />
      <span className="w-5 h-[3px] rounded-full bg-zinc-600 pointer-events-none" />
      <ChevronDown size={22} strokeWidth={2.5} className="pointer-events-none" />
    </div>
  );
}

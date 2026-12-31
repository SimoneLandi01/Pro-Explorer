// Scala delle distanze in stile Mapy (richiesta del proprietario, 21/12/2026): righello a due tratti,
// bianco e scuro, con «0», la metà e il totale scritti sopra (es. «0  50  100 m»), senza riquadro.
// Sostituisce lo ScaleControl di MapLibre. Si aggiorna mentre la mappa si muove.
import React, { useEffect, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';

/** Larghezza massima del righello, in px. */
const MAX_WIDTH = 96;

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : String(v).replace('.', ','));

/** Distanza «tonda» (1, 2, 5 × 10^n metri) che sta nella larghezza massima. */
const niceMeters = (maxM: number) => {
  const p = Math.pow(10, Math.floor(Math.log10(maxM)));
  const m = maxM / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
};

type ScaleState = { widthPx: number; full: string; half: string; unit: string };

const measure = (map: MlMap): ScaleState | null => {
  const c = map.getContainer();
  const y = c.clientHeight / 2;
  const x = c.clientWidth / 2;
  // Metri in 100 px al centro della mappa (vale anche con mappa inclinata)
  const a = map.unproject([x - 50, y]);
  const b = map.unproject([x + 50, y]);
  const mpp = a.distanceTo(b) / 100;
  if (!isFinite(mpp) || mpp <= 0) return null;
  const meters = niceMeters(mpp * MAX_WIDTH);
  const km = meters >= 1000;
  const total = km ? meters / 1000 : meters;
  return { widthPx: Math.round(meters / mpp), full: fmt(total), half: fmt(total / 2), unit: km ? 'km' : 'm' };
};

export default function ScaleBar({ mapRef }: { mapRef: React.MutableRefObject<MlMap | null> }) {
  // Subito della sua misura, se la mappa c'è già: comparendo un attimo dopo sposterebbe i pulsanti sopra (difetto 241)
  const [s, setS] = useState<ScaleState | null>(() => mapRef.current && measure(mapRef.current));

  useEffect(() => {
    let map: MlMap | null = null;
    let frame: number | null = null;
    const update = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (map) setS(measure(map));
      });
    };
    // La mappa nasce dopo questo componente (e rinasce quando cambia): la si aggancia appena c'è
    const attach = () => {
      const m = mapRef.current;
      if (m === map) return;
      map?.off('move', update);
      map = m;
      if (map) { map.on('move', update); update(); }
    };
    attach();
    const poll = window.setInterval(attach, 500);
    return () => {
      window.clearInterval(poll);
      map?.off('move', update);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [mapRef]);

  return s && <ScaleRuler {...s} />;
}

/** L'unità sta attaccata al suo numero, dietro il suo alone bianco: a distanza fissa copriva l'ultima cifra (difetto 239) */
export function ScaleRuler(s: ScaleState) {
  const halo = { textShadow: '0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff' };
  return (
    <div className="pointer-events-none select-none" aria-label={`Scala: ${s.full} ${s.unit}`}>
      <div className="relative h-3.5 text-2xs font-bold leading-none text-zinc-800" style={{ width: s.widthPx + 34, ...halo }}>
        <span className="absolute left-0 -translate-x-1/2 bottom-0.5">0</span>
        {s.widthPx >= 56 && <span className="absolute -translate-x-1/2 bottom-0.5" style={{ left: s.widthPx / 2 }}>{s.half}</span>}
        <span className="absolute -translate-x-1/2 bottom-0.5" style={{ left: s.widthPx }}>
          <span className="absolute left-full pl-[3px]">{s.unit}</span>
          <span className="relative">{s.full}</span>
        </span>
      </div>
      <div className="flex h-[5px] border border-zinc-800 bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.9)]" style={{ width: s.widthPx }}>
        <div className="h-full w-1/2 bg-white" />
        <div className="h-full w-1/2 bg-zinc-800" />
      </div>
    </div>
  );
}

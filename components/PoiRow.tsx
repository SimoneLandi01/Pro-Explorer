// Riga di un punto, uguale nella Lista e nella ricerca (stile Mapy, difetto 57): a sinistra simbolo e distanza,
// al centro nome e quota, poi tipo e comune; a destra un pulsante scelto da chi la usa.
import React from 'react';
import type { POI } from '../types.ts';
import { computeBearing, getDistance } from '../utils/geo.ts';
import { listKind } from '../utils/placeKind.ts';
import { kindText, nameText } from '../utils/water.ts';
import { fmtKm } from '../utils/poiText.ts';
import { KindIcon } from './KindIcon.tsx';

/** Pulsante a destra della riga */
export const ROW_BUTTON = 'flex touch-all h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border';

export default function PoiRow({ poi, from, onOpen, look = '', id, facts, badge, children }: {
  key?: React.Key;
  poi: POI;
  /** Da dove si misura la distanza */
  from: { lat: number; lng: number };
  onOpen: () => void;
  look?: string;
  id?: string;
  /** Terza riga: posti letto, acqua, nota… */
  facts?: string;
  /** Accanto al nome */
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { lat, lng } = poi.coordinates;
  // «Fontana Senza Nome» e sotto «Fontana / Sorgente»: il tipo si scrive una volta sola, come nella scheda in basso
  const title = nameText(poi), kind = kindText(poi);
  const detail = [!kind.toLowerCase().startsWith(title.toLowerCase()) && kind, poi.locality].filter(Boolean).join(' · ');
  return (
    <div id={id} data-poi-row onClick={onOpen} className={`flex min-h-14 cursor-pointer items-center gap-2.5 py-1.5 pl-2 pr-3 transition-colors active:bg-zinc-800/70 ${look}`}>
      <div className="flex w-14 shrink-0 flex-col items-center gap-1 text-orange-500">
        <KindIcon kind={listKind(poi)} size={19} />
        <span data-row-km className="flex items-center gap-0.5 whitespace-nowrap text-xs font-medium leading-none">
          <svg aria-hidden="true" width="8" height="8" viewBox="0 0 24 24" style={{ transform: `rotate(${computeBearing(from.lat, from.lng, lat, lng).deg}deg)` }} className="shrink-0 fill-current">
            <polygon points="12 2 21 21 12 17 3 21" />
          </svg>
          {fmtKm(getDistance(from.lat, from.lng, lat, lng))}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-[15.5px] leading-tight text-zinc-100">{title}</span>
          {poi.altitude > 0 && <span className="shrink-0 text-[13px] text-zinc-400">{Math.round(poi.altitude)} m</span>}
          {badge}
        </div>
        {detail && <div className="mt-0.5 truncate text-[12.5px] leading-tight text-zinc-400">{detail}</div>}
        {facts && <div className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-zinc-300">{facts}</div>}
      </div>
      {children}
    </div>
  );
}

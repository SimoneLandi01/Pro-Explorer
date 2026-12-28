// Pezzi uguali per tutti i pannelli, menu e schede (docs/regole-interazione.md, «Aspetto uguale»).
// Modello: il menu Mappe. Chi serve una X, una maniglia, un titolo o una scelta li prende da qui.
import React from 'react';
import { Check, X } from 'lucide-react';

/** Titolo di pannelli, menu e schede: come «Mappe». */
export const PANEL_TITLE = 'text-base font-bold text-zinc-100';
/** Titoletto dentro un pannello: come «Per tutte le mappe». */
export const SECTION_TITLE = 'text-xs font-normal text-zinc-400';
/** Due colonne; dense: la voce dopo un riquadro largo riempie il posto vuoto. */
export const GRID = 'grid grid-flow-row-dense grid-cols-2 gap-2';

/** Pulsante solo icona da 44 punti, usabile con i guanti. */
export const ICON_BUTTON = 'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-zinc-400 active:bg-zinc-800';

/** X unica dell'app. Nelle testate basse si usano margini negativi in className: il tocco resta da 44. */
export function CloseButton({ onClick, label, title, className = '' }: { onClick: (e: React.MouseEvent) => void; label: string; title?: string; className?: string }) {
  return (
    <button type="button" aria-label={label} title={title} onClick={onClick} className={`${ICON_BUTTON} ${className}`}>
      <X className="h-5 w-5" />
    </button>
  );
}

/** Maniglia: solo dove il pannello si trascina davvero. */
export function SheetHandle({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`mx-auto block h-1 w-10 rounded-full bg-zinc-600 ${className}`} />;
}

/** Voce da toccare per intero: accesa = riquadro arancione con la spunta. wide: tutta la larghezza, per le note lunghe. */
export function Tile({ label, note, icon, on, onToggle, wide }: { key?: React.Key; label: string; note?: string; icon?: React.ReactNode; on: boolean; onToggle: () => void; wide?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle} className={`flex min-h-12 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${wide ? 'col-span-2' : ''} ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800/60 text-zinc-300'}`}>
      <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-orange-500 bg-orange-600 text-white' : 'border-zinc-500'}`}>
        {on && <Check className="h-4 w-4" strokeWidth={3} />}
      </span>
      {icon}
      <span className="min-w-0">
        <span className="block text-[13px] leading-tight">{label}</span>
        {note && <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{note}</span>}
      </span>
    </button>
  );
}

/** Colori con il loro nome: nel menu Mappe sotto la voce accesa, e nella Legenda. */
export function ColorLegend({ items }: { items: [label: string, color: string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-1 text-[11px] text-zinc-300 col-span-2">
      {items.map(([label, color]) => <span key={label} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: color }} />{label}</span>)}
    </div>
  );
}

/** Scelta corta in riga (km, posti letto, esposizione, rete). radio: una sola; switch: anche più d'una. */
export function Choice({ label, on, onPick, role = 'radio' }: { key?: React.Key; label: string; on: boolean; onPick: () => void; role?: 'radio' | 'switch' }) {
  return (
    <button type="button" role={role} aria-checked={on} onClick={onPick} className={`min-h-11 rounded-xl border text-xs font-bold ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 text-zinc-300'}`}>{label}</button>
  );
}

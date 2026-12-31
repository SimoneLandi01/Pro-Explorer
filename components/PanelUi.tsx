// Pezzi uguali per tutti i pannelli, menu e schede (docs/regole-interazione.md, «Aspetto uguale»).
// Modello: il menu Mappe. Chi serve una X, una maniglia, un titolo o una scelta li prende da qui.
import React from 'react';
import { Check, Info, X } from 'lucide-react';
import { INFO_TEXTS, openInfo, type InfoId } from '../services/infoTexts.ts';

/** Titolo di pannelli, menu e schede: come «Mappe». */
export const PANEL_TITLE = 'text-base font-bold text-zinc-100';
/** Titoletto dentro un pannello: come «Per tutte le mappe». */
export const SECTION_TITLE = 'text-xs font-normal text-zinc-400';
/** Due colonne; dense: la voce dopo un riquadro largo riempie il posto vuoto. */
export const GRID = 'grid grid-flow-row-dense grid-cols-2 gap-2';

/** Motivo e aspetto unici di ciò che senza rete non funziona: resta al suo posto, grigio (richiesta 24). */
export const NEEDS_NET = 'Serve la rete';
export const OFF_LOOK = '!cursor-default !border-zinc-800 !bg-transparent !text-zinc-500 !no-underline [&_svg]:!text-zinc-500';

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

/** Pulsante «i» accanto al nome di una funzione: apre la sua spiegazione (InfoSheet) e non fa altro.
 *  Il tocco resta da 44: nelle righe basse si usano margini negativi, dentro un riquadro INFO_CORNER. */
export function InfoButton({ id, className = '' }: { id: InfoId; className?: string }) {
  return (
    <button type="button" data-info={id} aria-label={`Spiegazione: ${INFO_TEXTS[id].title}`} aria-haspopup="dialog" onClick={e => { e.stopPropagation(); openInfo(id); }} className={`${ICON_BUTTON} ${className}`}>
      <Info size={17} />
    </button>
  );
}
/** «i» sul lato destro di un riquadro che è già un pulsante: gli sta sopra, perché un pulsante non può contenerne un altro. */
export const INFO_CORNER = 'absolute right-0 top-1/2 -translate-y-1/2';

/** Testata unica delle schede che si trascinano (stile scelto il 31/12/2026): titolo a sinistra, pulsanti e X a destra,
 *  barretta sopra. La barretta è agganciata alla scheda, non al titolo: resta al centro qualunque cosa ci sia di lato.
 *  grip: eventi del trascinamento, che partono da tutta la testata tranne i pulsanti a destra.
 *  as="div" se nel titolo ci sono altri pulsanti: un pulsante non può contenerne un altro. bar={false}: niente da trascinare. */
export function SheetHeader({ as = 'button', grip, bar = true, actions, onClose, closeLabel, className = '', children }: { as?: 'button' | 'div'; grip: Record<string, unknown>; bar?: boolean; actions?: React.ReactNode; onClose: (e: React.MouseEvent) => void; closeLabel: string; className?: string; children: React.ReactNode }) {
  const Grip = as as 'div';
  return (
    <div data-sheet-header className={`relative flex min-h-14 shrink-0 items-center ${className}`}>
      <Grip {...(as === 'button' && { type: 'button' })} {...grip} className="sheet-grip flex min-h-14 min-w-0 flex-1 flex-col justify-center pb-1 pl-4 pt-4 text-left">{children}</Grip>
      {bar && <span aria-hidden="true" data-sheet-handle className="pointer-events-none absolute left-1/2 top-2 -ml-5 h-1 w-10 rounded-full bg-zinc-600" />}
      <div className="flex shrink-0 items-center pr-1 pt-3">{actions}<CloseButton label={closeLabel} onClick={onClose} /></div>
    </div>
  );
}

/** Voce da toccare per intero: accesa = riquadro arancione con la spunta. wide: tutta la larghezza, per le note lunghe.
 *  info: pulsante «i» a destra, che non accende né spegne la voce.
 *  off: senza rete non mostrerebbe niente. Grigia con il motivo; se era accesa si può ancora spegnere. */
export function Tile({ label, note, icon, on, onToggle, wide, info, off }: { key?: React.Key; label: string; note?: string; icon?: React.ReactNode; on: boolean; onToggle: () => void; wide?: boolean; info?: InfoId; off?: boolean }) {
  const look = off ? 'border-zinc-800 text-zinc-500' : on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800/60 text-zinc-300';
  const box = off ? 'border-zinc-700' : on ? 'border-orange-500 bg-orange-600 text-white' : 'border-zinc-500';
  const text = off ? NEEDS_NET : note;
  const tile = (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={off && !on} onClick={onToggle} className={`touch flex min-h-10 items-center gap-2 rounded-xl border px-2.5 py-1 text-left transition-colors ${info ? 'h-full w-full pr-10' : wide ? 'col-span-2' : ''} ${look}`}>
      <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${box}`}>
        {on && <Check className="h-4 w-4" strokeWidth={3} />}
      </span>
      {icon}
      <span className="min-w-0">
        <span className="block text-sm leading-tight">{label}</span>
        {text && <span className="mt-0.5 block text-xs leading-snug text-zinc-400">{text}</span>}
      </span>
    </button>
  );
  return info ? <div className={`relative ${wide ? 'col-span-2' : ''}`}>{tile}<InfoButton id={info} className={INFO_CORNER} /></div> : tile;
}

/** Pulsanti di un punto, uguali nella scheda in basso e in quella completa: icona sopra, testo sotto. */
export const ACTION = 'flex touch min-h-9 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 text-xs font-semibold';
export const ACTION_LOOK = {
  plain: 'border-zinc-700 bg-zinc-800 text-zinc-200 active:bg-zinc-700',
  main: 'border-orange-500 bg-orange-600 text-white active:bg-orange-700',
  route: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-400 active:bg-emerald-700',
  on: 'border-orange-500 bg-orange-500/15 text-white',
};
export function Action({ icon, label, look, onClick, pressed, title }: { icon: React.ReactNode; label: string; look: keyof typeof ACTION_LOOK; onClick: (e: React.MouseEvent) => void; pressed?: boolean; title: string }) {
  return (
    <button type="button" data-card-action onClick={onClick} aria-pressed={pressed} title={title} className={`${ACTION} ${ACTION_LOOK[look]}`}>
      {icon}<span className="max-w-full truncate">{label}</span>
    </button>
  );
}

/** Riquadro con titolo di una scheda a tutta pagina (scheda completa, Meteo). Dentro non se ne mettono altri. */
export function Box({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section data-box className="rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-3">
      <div className="mb-2 flex flex-wrap justify-between gap-x-3 text-xs text-zinc-400">
        <h3 className="font-bold">{title}</h3>{aside && <span>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** Dato con il nome sopra, più d'uno per riga: va dentro un <dl>. */
/** id: numero che si può togliere o spostare (ArrangeScreens) */
export const Value = ({ id, label, children }: { key?: React.Key; id?: string; label: string; children: React.ReactNode }) => (
  <div data-number={id} className="min-w-0">
    <dt className="text-xs text-zinc-400">{label}</dt>
    <dd className="text-sm font-bold text-zinc-100">{children}</dd>
  </div>
);

/** Pulsante o sito in fondo a una scheda. flex-wrap: senza rete «Serve la rete» (SiteLink) va a capo sotto il nome */
export const LINK = 'flex touch min-h-9 min-w-0 cursor-pointer flex-wrap content-center items-center gap-x-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-left text-xs font-semibold text-zinc-200 active:bg-zinc-700 [&>span]:text-xs';

/** Colori con il loro nome: nel menu Mappe sotto la voce accesa, e nella Legenda. */
export function ColorLegend({ items }: { items: [label: string, color: string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-1 text-2xs text-zinc-300 col-span-2">
      {items.map(([label, color]) => <span key={label} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-none" style={{ background: color }} />{label}</span>)}
    </div>
  );
}

/** Scelta corta in riga (km, posti letto, esposizione, rete). radio: una sola; switch: anche più d'una. */
/** Interruttore disegnato in fondo a una riga: il pulsante è tutta la riga. */
export const SwitchMark = ({ on }: { on: boolean }) => (
  <div aria-hidden="true" className={`relative h-5 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-600' : 'bg-zinc-700'}`}>
    <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-5' : 'left-0.5'}`} />
  </div>
);

/** Quante scelte sono accese in un gruppo chiuso */
export const BADGE = 'text-xs font-bold text-orange-400';

/** Regola dell'app (proprietario, 31/12/2026): niente pulsanti per «tutti», «nessuno» o «entrambi». Più scelte si accendono insieme (`switch`);
 *  dove ne vale una sola, ritoccarla la spegne. `radio` resta solo per le alternative vere (Oggi o Domani) */
export function Choice({ label, on, onPick, role = 'radio' }: { key?: React.Key; label: string; on: boolean; onPick: () => void; role?: 'radio' | 'switch' }) {
  return (
    <button type="button" role={role} aria-checked={on} onClick={onPick} className={`touch min-h-9 rounded-xl border text-xs font-bold ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 text-zinc-300'}`}>{label}</button>
  );
}

// «Novità»: finestra che si apre una volta dopo un aggiornamento, ed elenco delle versioni in Informazioni.
import React, { useState } from 'react';
import { CHANGELOG, type ChangeKind, type Release } from '../services/whatsNew.ts';
import { CloseButton, PANEL_TITLE, SECTION_TITLE } from './PanelUi.tsx';

const KINDS: Record<ChangeKind, { label: string; color: string }> = {
  nuovo: { label: 'Nuovo', color: 'text-emerald-400' },
  migliorato: { label: 'Migliorato', color: 'text-sky-400' },
  corretto: { label: 'Corretto', color: 'text-amber-400' },
};
const longDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

function Releases({ list }: { list: Release[] }) {
  return (
    <ul className="space-y-5">
      {list.map(r => (
        <li key={r.version} data-release={r.version}>
          <p className="text-sm font-bold text-zinc-100">Versione {r.version} <span className="text-xs font-normal text-zinc-400">· {longDate(r.date)}</span></p>
          <ul className="mt-1.5 space-y-2">
            {r.changes.map(([kind, text]) => (
              <li key={text} className="text-[13px] leading-snug text-zinc-300">
                <span className={`font-bold ${KINDS[kind].color}`}>{KINDS[kind].label}:</span> {text}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** In Impostazioni, Informazioni: le versioni più recenti, le altre a richiesta. */
export function VersionHistory() {
  const [all, setAll] = useState(false);
  const RECENT = 6;
  return (
    <div className="space-y-4 border-t border-zinc-800 pt-4">
      <h3 className={SECTION_TITLE}>Cosa è cambiato</h3>
      <Releases list={all ? CHANGELOG : CHANGELOG.slice(0, RECENT)} />
      {!all && (
        <button type="button" onClick={() => setAll(true)} className="touch min-h-9 w-full cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-bold text-zinc-100 active:bg-zinc-700">
          Mostra le versioni precedenti ({CHANGELOG.length - RECENT})
        </button>
      )}
    </div>
  );
}

export default function WhatsNew({ releases, onClose, onShowAll, onShowGuide }: { releases: Release[]; onClose: () => void; onShowAll: () => void; onShowGuide?: () => void }) {
  return (
    <div className="fixed inset-0 z-[8900] flex items-end bg-black/60 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label="Novità">
      <div className="flex max-h-[80dvh] w-full flex-col rounded-t-2xl border border-zinc-800 bg-zinc-900 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className={PANEL_TITLE}>Novità dell'aggiornamento</h2>
          <CloseButton label="Chiudi novità" onClick={onClose} className="-mr-2" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"><Releases list={releases} /></div>
        <div className="grid grid-cols-2 gap-2 pt-3">
          {onShowGuide && <button type="button" onClick={onShowGuide} className="col-span-2 touch min-h-9 cursor-pointer rounded-xl bg-orange-600 text-xs font-bold text-white active:bg-orange-700">Fammi vedere come funziona</button>}
          <button type="button" onClick={onShowAll} className="touch min-h-9 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-bold text-zinc-100 active:bg-zinc-700">Tutte le versioni</button>
          <button type="button" onClick={onClose} className={`touch min-h-9 cursor-pointer rounded-xl text-xs font-bold ${onShowGuide ? 'border border-zinc-700 bg-zinc-800 text-zinc-100 active:bg-zinc-700' : 'bg-orange-600 text-white active:bg-orange-700'}`}>Ho capito</button>
        </div>
      </div>
    </div>
  );
}

// Scheda dei pulsanti «i»: una sola per tutta l'app, sopra a tutto, con l'aspetto di «Novità». Si chiude con la X, un tocco
// fuori o Indietro, e quello che c'era sotto resta com'era.
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { closeInfo, currentInfo, INFO_TEXTS, subscribeInfo, type InfoText } from '../services/infoTexts.ts';
import { CloseButton, PANEL_TITLE, SECTION_TITLE } from './PanelUi.tsx';

const PARTS: [keyof InfoText, string][] = [['use', 'A cosa serve'], ['source', 'Da dove viene'], ['limits', 'Cosa non dice']];

export function InfoCard({ info }: { info: InfoText }) {
  return (
    <div className="flex max-h-[80dvh] w-full flex-col rounded-t-2xl border border-zinc-800 bg-zinc-900 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl sm:max-w-md sm:rounded-2xl">
      <div className="flex items-center justify-between">
        <h2 className={PANEL_TITLE}>{info.title}</h2>
        <CloseButton label="Chiudi spiegazione" onClick={closeInfo} className="-mr-2" />
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain py-2">
        {PARTS.map(([key, heading]) => (
          <div key={key}>
            <h3 className={SECTION_TITLE}>{heading}</h3>
            <p className="mt-0.5 text-[13px] leading-snug text-zinc-200">{info[key]}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function InfoSheet() {
  const id = useSyncExternalStore(subscribeInfo, currentInfo, currentInfo);
  if (!id) return null;
  return createPortal(
    <div data-info-sheet={id} role="dialog" aria-modal="true" aria-label={INFO_TEXTS[id].title} onClick={e => { if (e.target === e.currentTarget) closeInfo(); }}
      className="fixed inset-0 z-[8900] flex items-end bg-black/60 sm:items-center sm:justify-center">
      <InfoCard info={INFO_TEXTS[id]} />
    </div>,
    document.body,
  );
}

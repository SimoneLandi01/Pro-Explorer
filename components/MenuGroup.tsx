// Gruppo di un menu che si apre e si chiude con un tocco sul titolo (A4.3, approvato il 21/12/2026).
// Chiuso di base; lo stato aperto/chiuso resta ricordato finché l'app è aperta.
import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { InfoId } from '../services/infoTexts.ts';
import { InfoButton } from './PanelUi.tsx';

const openGroups = new Set<string>();

interface MenuGroupProps {
  /** Chiave unica, per ricordare se era aperto */
  id: string;
  title: string;
  icon?: React.ReactNode;
  /** Testo piccolo a destra del titolo (es. quanti strati accesi) */
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  /** Pulsante «i» accanto al titolo */
  info?: InfoId;
  children: React.ReactNode;
}

export default function MenuGroup({ id, title, icon, badge, defaultOpen = false, info, children }: MenuGroupProps) {
  const [open, setOpen] = useState(() => openGroups.has(id) || defaultOpen);
  const toggle = () => {
    setOpen(o => {
      if (o) openGroups.delete(id); else openGroups.add(id);
      return !o;
    });
  };
  const end = <>{badge}<ChevronRight size={18} className={`text-zinc-400 transition-transform ${open ? 'rotate-90' : ''}`} /></>;
  return (
    <section className="border-t border-zinc-800/80 pt-1.5 mt-1.5">
      <div className="flex items-center">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={`${info ? '' : 'flex-1'} min-h-11 flex items-center gap-1.5 text-left cursor-pointer`}
        >
          {icon}
          <span className="flex-1 text-sm font-semibold text-zinc-200">{title}</span>
          {!info && end}
          {info && badge && <span className="sr-only">{badge}</span>}
        </button>
        {info && <InfoButton id={info} />}
        {/* Con la «i» in mezzo il resto della riga apre e chiude come il titolo */}
        {info && <button type="button" tabIndex={-1} aria-hidden="true" onClick={toggle} className="flex min-h-11 flex-1 cursor-pointer items-center justify-end gap-1.5">{end}</button>}
      </div>
      {open && <div className="pt-1 pb-1 space-y-2">{children}</div>}
    </section>
  );
}

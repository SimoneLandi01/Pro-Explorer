// Gruppo di un menu che si apre e si chiude con un tocco sul titolo (A4.3, approvato il 21/12/2026).
// Chiuso di base; lo stato aperto/chiuso resta ricordato finché l'app è aperta.
import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';

const openGroups = new Set<string>();

interface MenuGroupProps {
  /** Chiave unica, per ricordare se era aperto */
  id: string;
  title: string;
  icon?: React.ReactNode;
  /** Testo piccolo a destra del titolo (es. quanti strati accesi) */
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export default function MenuGroup({ id, title, icon, badge, defaultOpen = false, children }: MenuGroupProps) {
  const [open, setOpen] = useState(() => openGroups.has(id) || defaultOpen);
  const toggle = () => {
    setOpen(o => {
      if (o) openGroups.delete(id); else openGroups.add(id);
      return !o;
    });
  };
  return (
    <section className="border-t border-zinc-800/80 pt-1.5 mt-1.5">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center gap-1.5 py-1.5 text-left cursor-pointer"
      >
        {icon}
        <span className="flex-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400">{title}</span>
        {badge}
        <ChevronRight size={14} className={`text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="pt-1 pb-1 space-y-2">{children}</div>}
    </section>
  );
}

// Sopra la mappa: che cosa si sta mostrando dopo una ricerca per categoria, e la X per toglierlo.
import { X } from 'lucide-react';
import { KindIcon } from './KindIcon.tsx';

export default function FoundChip({ label, kind, onClose }: { label: string; kind: string; onClose: () => void }) {
  return (
    <div data-found-chip className="pointer-events-auto flex h-9 w-fit max-w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/95 pl-3 text-[13px] font-bold text-zinc-100 shadow-xl">
      <KindIcon kind={kind} size={16} className="shrink-0 text-orange-500" /> <span className="truncate">{label}</span>
      <button type="button" aria-label={`Togli dalla mappa: ${label}`} onClick={onClose} className="touch-all flex h-9 w-9 shrink-0 items-center justify-center text-zinc-400"><X size={16} /></button>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { searchNames, type NameHit } from '../services/nameIndex';
import { NAME_KIND_INFO } from '../services/osmService';
import { foodKind } from '../utils/placeKind';

/** «Passo montano · 2214 m · Canazei»: tanti luoghi hanno lo stesso nome */
export const hitDetail = (h: NameHit): string =>
  [NAME_KIND_INFO[foodKind(h.kind, h.name)]?.[1], h.ele > 0 && `${h.ele} m`, h.locality !== h.name && h.locality].filter(Boolean).join(' · ');

/** Cerca un luogo solo nell'elenco dentro l'app: funziona senza rete e quello che si scrive non va su internet. */
export default function PlaceSearch({ label, empty, center, onPick, autoFocus }: {
  label: string;
  /** Cosa dire quando non c'è nessun risultato */
  empty: string;
  /** A parità di nome vince il luogo più vicino a questo punto */
  center: () => { lat: number; lng: number };
  onPick: (hit: NameHit, term: string) => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState('');
  const [hits, setHits] = useState<NameHit[] | null>(null);

  useEffect(() => {
    if (text.trim().length < 2) { setHits(null); return; }
    let alive = true;
    const t = setTimeout(() => {
      searchNames(text, center(), 5).then(r => alive && setHits(r)).catch(() => alive && setHits([]));
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [text]);

  return (
    <>
      <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3">
        <Search size={16} className="shrink-0 text-zinc-400" aria-hidden />
        <input value={text} onChange={e => setText(e.target.value)} placeholder={label} aria-label={label} autoFocus={autoFocus} className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500" />
      </label>
      {hits?.map(h => (
        <button key={`${h.name}-${h.lat}-${h.lng}`} type="button" data-place-hit onClick={() => onPick(h, text)} className="mt-1 block min-h-[44px] w-full rounded-xl border border-zinc-800 px-3 py-1.5 text-left text-sm text-white">
          {h.name}<span className="block text-xs text-zinc-400">{hitDetail(h)}</span>
        </button>
      ))}
      {hits?.length === 0 && <p className="mt-1 px-1 text-xs text-zinc-400">{empty}</p>}
    </>
  );
}

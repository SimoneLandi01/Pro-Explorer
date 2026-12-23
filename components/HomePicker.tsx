import { useEffect, useState } from 'react';
import { Home, Search } from 'lucide-react';
import { searchNames, type NameHit } from '../services/nameIndex';
import type { HomePlace } from '../services/homePlace';

/** «Casa» nel profilo: si cerca un paese (anche senza rete) o si prende il centro della mappa. */
export default function HomePicker({ home, setHome, mapCenter }: { home: HomePlace | null; setHome: (h: HomePlace | null) => void; mapCenter: () => { lat: number; lng: number } }) {
  const [text, setText] = useState('');
  const [hits, setHits] = useState<NameHit[] | null>(null);

  useEffect(() => {
    if (text.trim().length < 2) { setHits(null); return; }
    let alive = true;
    const t = setTimeout(() => {
      searchNames(text, mapCenter(), 5).then(r => alive && setHits(r)).catch(() => alive && setHits([]));
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [text]);

  const choose = (h: HomePlace) => { setHome(h); setText(''); setHits(null); };

  return (
    <div data-home>
      <div className="mb-1 flex items-center gap-2 text-sm font-bold text-white"><Home size={16} className="text-orange-400" /> Casa</div>
      <p className="mb-2 text-xs leading-snug text-zinc-400">Serve per il filtro «Distanza da casa». Resta solo su questo telefono: non entra nel backup.</p>
      {home ? (
        <div className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-zinc-700 bg-zinc-900 pl-3">
          <span className="min-w-0 truncate text-sm text-white">{home.name}</span>
          <button type="button" onClick={() => setHome(null)} className="min-h-[44px] shrink-0 px-3 text-xs font-bold text-orange-400">Togli</button>
        </div>
      ) : (
        <>
          <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3">
            <Search size={16} className="shrink-0 text-zinc-400" aria-hidden />
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Cerca il tuo paese" aria-label="Cerca il tuo paese" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500" />
          </label>
          {hits?.map(h => (
            <button key={`${h.name}-${h.lat}-${h.lng}`} type="button" data-home-hit onClick={() => choose({ name: h.name, lat: h.lat, lng: h.lng })} className="mt-1 block min-h-[44px] w-full rounded-xl border border-zinc-800 px-3 text-left text-sm text-white">
              {h.name}{h.locality && h.locality !== h.name && <span className="text-xs text-zinc-400"> · {h.locality}</span>}
            </button>
          ))}
          {hits?.length === 0 && <p className="mt-1 px-1 text-xs text-zinc-400">Nessun paese trovato in Trentino, Alto Adige e Veneto.</p>}
          <button type="button" onClick={() => choose({ name: 'Punto scelto sulla mappa', ...mapCenter() })} className="mt-2 min-h-[44px] w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Usa il centro della mappa</button>
        </>
      )}
    </div>
  );
}

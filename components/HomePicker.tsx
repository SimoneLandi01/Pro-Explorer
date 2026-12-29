import { Home, MapPin } from 'lucide-react';
import type { HomePlace } from '../services/homePlace';
import PlaceSearch from './PlaceSearch.tsx';

/**
 * «Casa» nel profilo. Il paese si cerca solo nell'elenco dentro l'app: niente di quello che si scrive qui va in rete.
 * Il punto preciso si sceglie poi sulla mappa (HomeBar).
 */
export default function HomePicker({ home, setHome, mapCenter, pickOnMap }: {
  home: HomePlace | null;
  setHome: (h: HomePlace | null) => void;
  mapCenter: () => { lat: number; lng: number };
  /** Apre la mappa per mettere la casa nel punto preciso, partendo dal paese scelto */
  pickOnMap: (start: { lat: number; lng: number } | null) => void;
}) {
  const button = 'flex touch min-h-9 flex-1 items-center justify-center gap-2 px-2 py-1.5 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-200';
  return (
    <div data-home>
      <div className="mb-1 flex items-center gap-2 text-sm font-bold text-white"><Home size={16} className="text-orange-400" /> Casa</div>
      <p className="mb-2 text-xs leading-snug text-zinc-400">Appare sulla mappa e serve per il filtro «Distanza da casa». Resta solo su questo telefono: non entra nel backup.</p>
      {home ? (
        <>
          <div className="truncate rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-3 text-sm text-white">{home.name}</div>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => pickOnMap(home)} className={button}><MapPin size={15} /> Sposta sulla mappa</button>
            <button type="button" onClick={() => setHome(null)} className={button}>Togli</button>
          </div>
        </>
      ) : (
        <>
          <PlaceSearch label="Parti dal tuo paese" empty="Nessun paese trovato in Trentino, Alto Adige e Veneto." center={mapCenter} onPick={pickOnMap} />
          <button type="button" onClick={() => pickOnMap(null)} className={`${button} mt-2 w-full`}><MapPin size={15} /> Scegli sulla mappa</button>
        </>
      )}
    </div>
  );
}

/** Barra in basso mentre si sceglie la casa: si porta il mirino sull'edificio, poi si conferma. */
export function HomeBar({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div data-cross-bar data-home-bar className="fixed bottom-2 left-2 right-2 z-[3600] mx-auto max-w-xl rounded-2xl border border-zinc-700 bg-zinc-900/95 p-3 shadow-2xl" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}>
      <p className="text-base font-bold text-zinc-100">Porta il mirino su casa tua</p>
      <p className="mt-0.5 text-xs leading-snug text-zinc-400">Avvicina la mappa e tocca l'edificio. Sei a casa adesso? Premi il pulsante della posizione. Col satellite si vede meglio.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="min-h-[44px] rounded-xl border border-zinc-700 text-sm font-bold text-zinc-200">Annulla</button>
        <button type="button" onClick={onConfirm} className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-bold text-white"><Home size={16} /> Casa è qui</button>
      </div>
    </div>
  );
}

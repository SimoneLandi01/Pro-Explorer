// Senza rete: un solo segnale in alto, al posto di tre (casella di ricerca, meteo, mappa). Toccandolo dice che cosa
// funziona qui (richiesta del proprietario, 30/12/2026; docs/studio-pianificatore.md).
import type { ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { CloseButton, PANEL_TITLE } from './PanelUi.tsx';
import { savedAtLabel } from './SavedWeatherNote.tsx';

interface Props {
  /** Solo il simbolo, tondo come i filtri attivi che gli stanno accanto */
  small: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Spenta dall'utente: bassi consumi o modalità offline */
  forced: 'lowPower' | 'offline' | null;
  /** La mappa di questo punto non è nel telefono */
  mapMissing: boolean;
  /** La rete dei sentieri è nel telefono: il pianificatore può seguirli */
  hasTrails: boolean;
  /** Quando è stata scaricata la previsione più vicina; null se non ce n'è */
  weatherAt: number | null;
  onMaps: () => void;
}

const Row = ({ name, ok, children }: { name: string; ok: boolean; children: ReactNode }) => (
  <div className="py-1.5">
    <dt className="text-xs text-zinc-400">{name}</dt>
    <dd className={`text-sm font-semibold ${ok ? 'text-zinc-100' : 'text-orange-400'}`}>{children}</dd>
  </div>
);

export default function OfflineTag({ small, open, setOpen, forced, mapMissing, hasTrails, weatherAt, onMaps }: Props) {
  return (
    <div className="flex min-w-0 justify-center *:pointer-events-auto">
      <button type="button" data-offline-tag data-map-missing={mapMissing || undefined} aria-label={forced ? 'Modalità offline' : 'Senza rete'} aria-expanded={open} onClick={() => setOpen(!open)}
        className={`touch flex h-10 min-w-0 items-center text-xs font-bold ${mapMissing ? 'text-orange-400' : 'text-zinc-300'}`}>
        {/* Da piccolo si vede tondo come i filtri, ma si tocca alto quanto i pulsanti */}
        <span className={`flex min-w-0 items-center gap-1.5 border bg-zinc-900/95 ${mapMissing ? 'border-orange-500' : 'border-zinc-800'} ${small ? 'h-7 w-7 justify-center rounded-full shadow-md' : 'h-full rounded-xl px-2.5 shadow-xl'}`}>
          <WifiOff size={small ? 13 : 15} className="shrink-0" /> {!small && <span className="truncate">{forced ? 'Modalità offline' : 'Senza rete'}</span>}
        </span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[1]" onClick={() => setOpen(false)} />
          <div data-offline-sheet className="absolute left-1/2 top-full z-[2] mt-2 -translate-x-1/2 w-[min(285px,calc(100vw-40px))] rounded-2xl border border-zinc-700 bg-zinc-900 p-3.5 shadow-2xl">
            <div className="mb-1 flex items-center justify-between">
              <h2 className={PANEL_TITLE}>Che cosa funziona qui</h2>
              <CloseButton label="Chiudi" onClick={() => setOpen(false)} className="-my-2 -mr-2" />
            </div>
            <dl className="divide-y divide-zinc-800">
              <Row name="Mappa" ok={!mapMissing}>{mapMissing ? 'Qui non è salvata' : 'Salvata'}</Row>
              <Row name="Percorsi sui sentieri" ok={hasTrails}>{hasTrails ? 'Si calcolano nel telefono' : 'Serve la mappa Montagna'}</Row>
              <Row name="Meteo" ok={weatherAt !== null}>{weatherAt === null ? 'Nessuna previsione salvata qui vicino' : `Salvato ${savedAtLabel(weatherAt)}`}</Row>
              <Row name="Ricerca" ok>Nei luoghi già nel telefono</Row>
            </dl>
            {forced && <p className="mt-1 text-xs leading-snug text-zinc-400">La rete è spenta da te. Si riaccende da Impostazioni › {forced === 'lowPower' ? 'Bassi consumi' : 'Dati e backup'}.</p>}
            {(mapMissing || !hasTrails) && <button type="button" onClick={onMaps} className="mt-2 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-800 text-sm font-semibold text-zinc-100">Mappe offline</button>}
          </div>
        </>
      )}
    </div>
  );
}

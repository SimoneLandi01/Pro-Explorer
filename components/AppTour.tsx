// Guida dell'app (tour): alla prima apertura mostra le funzioni principali una alla volta,
// evidenziando il pulsante giusto. Ogni passo ha un id e la versione in cui è stato aggiunto:
// chi ha già visto la guida, dopo un aggiornamento, vede solo i passi nuovi («Novità»).
//
// QUANDO AGGIUNGI UNA FUNZIONE VISIBILE: aggiungi qui un passo con un id nuovo e `since` uguale
// alla versione che la pubblica, e metti data-tour="..." sull'elemento da evidenziare.
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TourStep {
  id: string;
  /** Versione dell'app che ha introdotto il passo */
  since: string;
  /** Valore di data-tour dell'elemento da evidenziare; senza, la scheda sta al centro */
  target?: string;
  title: string;
  text: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome', since: '1.2.5',
    title: 'Benvenuto in Pro Explorer',
    text: 'In un minuto ti mostro le cose principali. Puoi saltare quando vuoi e riaprire la guida dalle Impostazioni.',
  },
  {
    id: 'search', since: '1.2.5', target: 'search',
    title: 'Cerca',
    text: 'Scrivi un luogo, una cima, un rifugio o delle coordinate GPS.',
  },
  {
    id: 'list', since: '1.2.5', target: 'list',
    title: 'Mappa o lista',
    text: 'Passa dalla mappa alla lista dei punti, e ritorno.',
  },
  {
    id: 'offline', since: '1.2.5', target: 'offline',
    title: 'Mappe offline',
    text: 'Scarica una volta la mappa Montagna: sentieri, ferrate, rilievo e percorsi funzionano anche senza rete.',
  },
  {
    id: 'filters', since: '1.2.5', target: 'filters',
    title: 'Filtri',
    text: 'Scegli quali punti mettere in evidenza (rifugi, bivacchi, fontane...), la quota e i servizi. Da qui si aprono anche le Impostazioni.',
  },
  {
    id: 'map-tap', since: '1.2.5',
    title: 'Tocca la mappa',
    text: 'Tocca un\'icona, una cima, un sentiero, una ferrata o un impianto: si evidenzia e si apre la scheda con i dati. Trascina la scheda in su per vedere tutto. Tieni premuto su un punto vuoto per quota, meteo e valanghe.',
  },
  {
    id: 'trails', since: '1.2.5', target: 'trails',
    title: 'Percorsi e tracce',
    text: 'Carica le tue tracce GPX e gestisci i percorsi.',
  },
  {
    id: 'layers', since: '1.2.5', target: 'layers',
    title: 'Livelli',
    text: 'Cambia il tipo di mappa e aggiungi curve di livello, pendenze, piste da sci e radar della pioggia.',
  },
  {
    id: 'sos', since: '1.2.5', target: 'sos',
    title: 'SOS',
    text: 'In emergenza chiama il 112 e prepara il messaggio con la tua posizione.',
  },
  {
    id: 'locate', since: '1.2.5', target: 'locate',
    title: 'La tua posizione',
    text: 'Centra la mappa su di te.',
  },
  {
    id: 'end', since: '1.2.5',
    title: 'Pronto!',
    text: 'Quando arrivano funzioni nuove te le mostro qui, la prima volta che apri l\'app. La guida completa è nelle Impostazioni.',
  },
];

const SEEN_KEY = 'proexplorer_tour_seen_v1';

export const loadSeenTourSteps = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const saveSeen = (ids: string[]) => {
  const all = new Set([...loadSeenTourSteps(), ...ids]);
  localStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
};

/** Passi da mostrare all'avvio: tutti la prima volta, poi solo quelli nuovi (senza benvenuto e saluto). */
export const pendingTourSteps = (): { steps: TourStep[]; isNews: boolean } => {
  const seen = new Set(loadSeenTourSteps());
  if (seen.size === 0) return { steps: TOUR_STEPS, isNews: false };
  const fresh = TOUR_STEPS.filter(s => !seen.has(s.id) && s.id !== 'welcome' && s.id !== 'end');
  return { steps: fresh, isNews: true };
};

interface Props {
  steps: TourStep[];
  /** true se sono solo le novità di un aggiornamento */
  isNews: boolean;
  onClose: () => void;
}

/** Rettangolo dell'elemento da evidenziare, se c'è ed è visibile. */
const findRect = (target?: string) => {
  if (!target) return null;
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
};

export default function AppTour({ steps, isNews, onClose }: Props) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];

  const measure = useCallback(() => setRect(findRect(step?.target)), [step?.target]);
  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    const t = window.setInterval(measure, 500); // i pulsanti possono spostarsi (pannelli che si aprono)
    return () => { window.removeEventListener('resize', measure); window.clearInterval(t); };
  }, [measure]);

  const finish = () => {
    saveSeen(steps.map(s => s.id));
    onClose();
  };
  if (!step) return null;

  const last = i === steps.length - 1;
  const pad = 6;
  const vh = window.innerHeight;
  // Scheda sotto l'elemento se sta in alto, sopra se sta in basso
  const below = rect ? rect.top + rect.height / 2 < vh / 2 : false;
  const cardStyle: React.CSSProperties = rect
    ? below
      ? { top: Math.min(rect.bottom + pad + 12, vh - 220) }
      : { bottom: Math.max(vh - rect.top + pad + 12, 16) }
    : { top: '50%', transform: 'translateY(-50%)' };

  // Direttamente nel body: dentro l'app un contenitore spostato (margini di sicurezza) sfaserebbe il riquadro
  return createPortal(
    <div className="fixed inset-0 z-[9000]" role="dialog" aria-label="Guida dell'app">
      {/* Velo scuro con il buco sull'elemento (ombra enorme attorno al riquadro) */}
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-orange-400 transition-all duration-300"
          style={{
            left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/60" />
      )}
      {/* Il velo intercetta i tocchi: la guida non fa premere i pulsanti per sbaglio */}
      <div className="absolute inset-0" />
      <div className="absolute left-4 right-4 mx-auto max-w-sm rounded-2xl border border-orange-500/60 bg-zinc-900 p-4 shadow-2xl" style={cardStyle}>
        <div className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
          {isNews ? 'Novità' : 'Guida'} · {i + 1} di {steps.length}
        </div>
        <div className="mt-1 text-base font-bold text-zinc-100">{step.title}</div>
        <p className="mt-1 text-[13px] leading-snug text-zinc-300">{step.text}</p>
        <div className="mt-3 flex items-center gap-2">
          {!last && (
            <button type="button" onClick={finish} className="mr-auto px-2 py-1.5 text-xs font-semibold text-zinc-400 active:text-zinc-200">
              Salta
            </button>
          )}
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className={`${last ? 'mr-auto ' : ''}rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 active:bg-zinc-700`}>
              Indietro
            </button>
          )}
          <button
            type="button"
            onClick={() => (last ? finish() : setI(i + 1))}
            className="rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-bold text-white active:bg-orange-500"
          >
            {last ? 'Fine' : 'Avanti'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

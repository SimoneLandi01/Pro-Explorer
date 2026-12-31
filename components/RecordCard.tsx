// Uscita che si sta registrando (richieste 17 e 26): barra piccola sotto la ricerca, da toccare per tutti i dati.
import { useEffect, useState } from 'react';
import { ChevronDown, Pause, Play, Save, Square, Trash2, TriangleAlert } from 'lucide-react';
import { fetchAltitudeForCoordinate } from '../services/osmService.ts';
import { secondsLeft, type RecorderStatus } from '../services/recorder.ts';
import { computeSolarTimes } from '../utils/geo.ts';
import { fmtNum } from '../utils/poiText.ts';
import type { RecordNumber } from '../services/layoutChoices.ts';
import { Value } from './PanelUi.tsx';

export interface RecordCardProps {
  /** Numeri scelti in Impostazioni › Aspetto, nel loro ordine */
  numbers: RecordNumber[];
  status: RecorderStatus;
  /** Dati d'esempio, mentre si sistema la schermata */
  sample?: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  pace: { horizKmh: number; ascentMh: number };
  saving: boolean;
  onCommand: (action: 'pausa' | 'riprendi' | 'ferma') => void;
  onSave: () => void;
  onDiscard: () => void;
}

const clock = (ms: number) => { const s = Math.floor(ms / 1000), two = (n: number) => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const hour = (t: number) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const km = (m: number) => `${fmtNum(m / 1000)} km`;
const away = (m: number) => (m < 1000 ? `${Math.round(m)} m` : km(m));
const BTN = 'flex touch min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-60';
const PLAIN = 'border-zinc-700 bg-zinc-800 text-zinc-200 active:bg-zinc-700';

export default function RecordCard({ numbers, status: s, sample, open, setOpen, pace, saving, onCommand, onSave, onDiscard }: RecordCardProps) {
  const on = s.state === 'recording', finished = s.state === 'stopped';
  // Il tempo scorre anche tra un punto e l'altro: si conta da quando è arrivato l'ultimo stato
  const [now, setNow] = useState(() => Date.now());
  const [gotAt, setGotAt] = useState(now);
  useEffect(() => { const t = Date.now(); setGotAt(t); setNow(t); }, [s]);
  useEffect(() => { if (!on) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [on]);
  const elapsed = (s.elapsedMs ?? 0) + (on ? Math.max(0, now - gotAt) : 0);

  // Quota: solo dal rilievo, come in tutta l'app
  const [altitude, setAltitude] = useState<number | null>(sample ? 2150 : null);
  const spot = s.lat !== undefined && s.lng !== undefined ? `${s.lat.toFixed(4)},${s.lng.toFixed(4)}` : '';
  useEffect(() => {
    if (!open || !spot || sample) return;
    let live = true;
    fetchAltitudeForCoordinate(s.lat!, s.lng!).then(a => { if (live) setAltitude(a); }).catch(() => {});
    return () => { live = false; };
  }, [open, spot]);

  const [confirming, setConfirming] = useState(false);
  useEffect(() => { if (!finished || !open) setConfirming(false); }, [finished, open]);

  const r = s.route, out = !!r?.out && !finished;
  const waiting = on && !s.fixAt;
  // Oltre 2 minuti senza punti nuovi il GPS non prende: meglio dirlo che lasciare numeri fermi
  const lost = on && !!s.fixAt && now - s.fixAt > 120000;
  const title = sample ? "Uscita d'esempio" : finished ? 'Uscita finita, da salvare' : on && s.gpsOn === false ? 'Posizione spenta: accendila nel telefono' : waiting ? 'In attesa del GPS' : lost ? 'GPS assente' : s.state === 'paused' ? 'In pausa' : r ? `Segui ${r.name}` : 'Uscita in corso';
  const vertical = s.verticalRate;
  // Un numero c'è solo se il dato c'è (docs/info-disponibili.md): gli altri non lasciano buchi
  const values: Record<RecordNumber, [label: string, value: string] | null> = {
    up: ['Salita', `${Math.round(s.up ?? 0)} m`],
    down: ['Discesa', `${Math.round(s.down ?? 0)} m`],
    altitude: altitude !== null ? ['Quota', `${Math.round(altitude)} m`] : null,
    moving: ['In movimento', clock(s.movingMs ?? 0)],
    vertical: vertical !== undefined && Math.abs(vertical) >= 30 ? [vertical > 0 ? 'Sali a' : 'Scendi a', `${Math.round(Math.abs(vertical) / 10) * 10} m/h`] : null,
    slope: s.slope !== undefined ? ['Pendenza', `${Math.round(s.slope)}%`] : null,
    maxSpeed: s.maxSpeed ? ['Velocità max', `${fmtNum(s.maxSpeed * 3.6)} km/h`] : null,
    steps: s.steps !== undefined ? ['Passi', s.steps.toLocaleString('it-IT')] : null,
    pressure: s.pressure !== undefined ? ['Pressione', `${Math.round(s.pressure)} hPa`] : null,
    sunset: s.lat !== undefined && !finished ? ['Tramonto', computeSolarTimes(s.lat, s.lng!, new Date(now)).sunset] : null,
  };
  const cells = numbers.flatMap(id => { const v = values[id]; return v ? [{ id, label: v[0], text: v[1] }] : []; });

  return (
    <section data-record-card aria-label="Uscita" className={`relative z-[2900] pointer-events-auto mx-auto w-full max-w-md rounded-2xl border bg-zinc-950/95 shadow-2xl backdrop-blur-md ${out ? 'border-red-500' : 'border-zinc-700'}`}>
      <button type="button" data-record-toggle aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left">
        {out ? <TriangleAlert size={18} className="shrink-0 text-red-400" /> : <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-red-500' : 'bg-zinc-500'}`} />}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-xs ${out ? 'font-bold text-red-300' : 'text-zinc-400'}`}>{out ? `Fuori percorso: traccia a ${away(r!.away ?? 0)}` : title}</span>
          <span className="block truncate text-sm font-bold text-zinc-100">{clock(elapsed)} · {km(s.meters ?? 0)}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className={`scroll-tondo space-y-3 border-t border-zinc-800 px-3 py-3 ${sample ? '' : 'max-h-[50dvh] overflow-y-auto'}`}>
          {cells.length > 0 && (
            <dl data-record-numbers className="grid grid-cols-3 gap-x-3 gap-y-2.5">
              {cells.map(c => <Value key={c.id} id={c.id} label={c.label}>{c.text}</Value>)}
            </dl>
          )}
          {r && !finished && (
            <dl data-record-route className={`grid grid-cols-3 gap-x-3 gap-y-2.5 ${cells.length ? 'border-t border-zinc-800 pt-3' : ''}`}>
              <Value label="Mancano">{km(r.left)}</Value>
              <Value label="Salita che manca">{Math.round(r.climbLeft)} m</Value>
              <Value label="Arrivo stimato">{hour(now + secondsLeft(r.left, r.climbLeft, pace) * 1000)}</Value>
              {r.away !== undefined && <Value label="Dalla traccia">{away(r.away)}</Value>}
            </dl>
          )}
          {finished ? (
            <div className="space-y-2">
              <button type="button" data-record-save disabled={saving} onClick={onSave} className={`${BTN} w-full border-orange-500 bg-orange-600 text-white active:bg-orange-700`}><Save size={15} />{saving ? 'Salvo…' : 'Salva nei miei percorsi'}</button>
              <div className="flex gap-2">
                <button type="button" disabled={saving} onClick={() => onCommand('riprendi')} className={`${BTN} ${PLAIN}`}><Play size={15} />Continua</button>
                <button type="button" data-record-discard disabled={saving} onClick={() => (confirming ? onDiscard() : setConfirming(true))} className={`${BTN} ${confirming ? 'border-red-500 bg-red-600 text-white' : PLAIN}`}><Trash2 size={15} />{confirming ? 'Elimina davvero' : 'Elimina'}</button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" data-record-pause onClick={() => onCommand(on ? 'pausa' : 'riprendi')} className={`${BTN} ${PLAIN}`}>{on ? <Pause size={15} /> : <Play size={15} />}{on ? 'Pausa' : 'Riprendi'}</button>
              <button type="button" data-record-stop onClick={() => onCommand('ferma')} className={`${BTN} ${PLAIN}`}><Square size={14} />Ferma</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

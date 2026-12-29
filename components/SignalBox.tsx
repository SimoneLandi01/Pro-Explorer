// Segnale del telefono in un punto, per ogni rete: quanto dovrebbe prendere, da quale distanza e cosa c'è in mezzo.
// Il calcolo è in services/signalModel.ts. È sempre una stima e lo dice (docs/stima-segnale.md).
import { useEffect, useState } from 'react';
import { signalAt, type SignalResult } from '../services/signalData';
import { NETWORKS, type NetworkId, type SignalLevel } from '../services/signalModel';
import { signalReason, signalSummary } from '../utils/signalText';
import { InfoButton } from './PanelUi.tsx';

const BARS: Record<SignalLevel, { n: number; color: string; label: string }> = {
  buono: { n: 3, color: 'bg-emerald-400', label: 'Buono' },
  debole: { n: 2, color: 'bg-amber-400', label: 'Debole' },
  scarso: { n: 1, color: 'bg-orange-500', label: 'Molto debole' },
  assente: { n: 0, color: 'bg-zinc-600', label: 'Assente' },
};

interface Props { lat: number; lng: number; operator?: NetworkId | '' }

const useSignal = (lat: number, lng: number, on = true) => {
  const [result, setResult] = useState<SignalResult | 'errore' | null>(null);
  useEffect(() => {
    let live = true;
    setResult(null);
    if (!on) return;
    signalAt({ lat, lng }).then(r => live && setResult(r)).catch(() => live && setResult('errore'));
    return () => { live = false; };
  }, [lat, lng, on]);
  return result;
};

const Bars = ({ level }: { level: SignalLevel }) => (
  <span className="flex h-3 shrink-0 items-end gap-0.5" aria-hidden>
    {[1, 2, 3].map(i => <i key={i} style={{ height: `${i * 4}px` }} className={`w-1 rounded-sm ${i <= BARS[level].n ? BARS[level].color : 'bg-zinc-700'}`} />)}
  </span>
);

/** Solo la rete scelta nel profilo, per la riga della scheda chiusa. */
export function OperatorSignal({ lat, lng, operator }: Props) {
  const result = useSignal(lat, lng, !!operator);
  const mine = result && result !== 'errore' && result.status === 'ok' ? result.networks.find(n => n.id === operator) : null;
  if (!mine) return null;
  return (
    <span data-operator-signal className="flex items-center gap-1 text-zinc-300" aria-label={`Segnale ${operator}, stima: ${BARS[mine.level].label}`}>
      <span>·</span><Bars level={mine.level} />{NETWORKS.find(n => n.id === mine.id)!.name}
    </span>
  );
}

export default function SignalBox({ lat, lng, operator }: Props) {
  const result = useSignal(lat, lng);

  const ok = result && result !== 'errore' && result.status === 'ok' ? result : null;
  const rows = ok ? [...ok.networks].sort((a, b) => Number(b.id === operator) - Number(a.id === operator)) : [];
  return (
    <div data-signal className="rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-2.5 text-zinc-300">
      <div className="mb-1.5 flex justify-between text-[11px] font-bold text-zinc-400">
        <span className="flex items-center">Segnale del telefono<InfoButton id="signal" className="-my-3.5" /></span><span className="font-normal">stima</span>
      </div>
      {!result && <div className="text-xs text-zinc-400">Calcolo montagne e bosco in mezzo…</div>}
      {result === 'errore' && <div className="text-xs">Calcolo non riuscito. Riapri il punto per riprovare.</div>}
      {result && result !== 'errore' && result.status === 'fuori-zona' && (
        <div className="text-xs">Non stimabile qui: le antenne note sono solo in Trentino, Alto Adige e Veneto.</div>
      )}
      {result && result !== 'errore' && result.status === 'senza-rilievo' && (
        <div className="text-xs">Senza rete serve il rilievo: scaricalo in «Mappe offline».</div>
      )}
      {ok && (
        <>
          <div className="space-y-1">
            {rows.map(s => {
              const b = BARS[s.level];
              const mine = s.id === operator;
              return (
                <div key={s.id} className={`flex items-center gap-2 ${mine ? 'rounded-lg bg-zinc-900/80 px-1.5 py-1' : operator ? 'px-1.5' : ''}`}>
                  <Bars level={s.level} />
                  <span className={`w-[62px] shrink-0 text-xs ${mine ? 'font-bold text-white' : 'text-zinc-200'}`}>{NETWORKS.find(n => n.id === s.id)!.name}</span>
                  <span className="min-w-0 text-xs leading-tight">
                    <b className="text-zinc-100">{b.label}</b>
                    <span className="text-zinc-400"> · {signalReason(s)}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 text-[11px] leading-snug text-zinc-400">{signalSummary(ok.networks, ok.edge)}</div>
        </>
      )}
    </div>
  );
}

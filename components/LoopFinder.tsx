// «Proponi un giro»: richiesta e tre giri a confronto, dentro il pannello del pianificatore (docs/gruppo-6-pianificatore.md, passo 2).
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { LoopAnswer, LoopProposal } from '../services/loopGenerator.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { loadLoopForm, LOOP_GOALS, saveLoopForm, toggleGoal, type LoopForm } from '../utils/loopForm.ts';
import { Choice, SECTION_TITLE } from './PanelUi.tsx';
import SafeRange from './SafeRange.tsx';

export interface LoopFinderProps {
  /** Da dove parte: prima tappa, oppure il punto sotto il mirino */
  from: string;
  /** Altre tappe già messe: il giro ci passa per forza */
  through: string[];
  onSearch: (form: LoopForm, skip: string[]) => Promise<LoopAnswer | null>;
  /** Disegna i giri sulla mappa, quello scelto in evidenza; lista vuota: li toglie */
  onPreview: (loops: LoopProposal[], selected: number) => void;
  onUse: (loop: LoopProposal) => void;
}

const GRADES = [[1, 'T1'], [2, 'T2'], [3, 'T3'], [4, 'T4'], [6, 'T5–T6']] as const;
const ROADS = [['few', 'Poche'], ['some', 'Qualcuna'], ['any', 'Indifferente']] as const;
const SIDES = [[null, 'Tutte'], [0, 'Nord'], [90, 'Est'], [180, 'Sud'], [270, 'Ovest']] as const;

/** Perché non è uscito nessun giro, detto con quello che si può fare */
export function whyText(a: LoopAnswer | null, through: string[]): string {
  if (!a) return 'Per cercare giri serve la mappa Montagna: scaricala da Impostazioni › Mappe offline.';
  if (a.loops.length) return '';
  if (a.why === 'no-trail') return 'Qui vicino non ci sono sentieri: sposta la partenza.';
  if (a.why === 'isolated') return 'Dalla partenza i sentieri non portano lontano con questa difficoltà: spostala o alza la difficoltà massima.';
  if (a.why === 'via-too-far') {
    const names = (a.unreachableVia ?? []).map(i => through[i]).filter(Boolean);
    return `${names.length ? names.join(', ') : 'Una tappa'}: da qui non ci si arriva con questa difficoltà.`;
  }
  if (a.minimum) return `Passando da tutte le tappe il giro più corto è di ${fmtNum(a.minimum.km, 1)} km, ${fmtDuration(a.minimum.hours * 60)}.`;
  return 'Nessun giro così da qui: prova a cambiare misura, difficoltà o partenza.';
}

/** Quello che distingue un giro dagli altri; quello che non torna con la richiesta si dice */
export function loopNotes(l: LoopProposal): string[] {
  const pct = (x: number) => `${Math.round((x / l.lengthM) * 100)}%`, wide = (x?: number) => x !== undefined && Math.abs(x) > 0.15;
  const off = (['km', 'up', 'hours'] as const).filter(k => wide(l.off[k])).map(k => `${l.off[k]! > 0 ? 'più' : 'meno'} ${k === 'km' ? 'distanza' : k === 'up' ? 'salita' : 'tempo'} di quanto chiesto`);
  return [
    ...off,
    l.ferrata ? 'via ferrata' : '',
    l.repeatedM > 0.1 * l.lengthM ? `${pct(l.repeatedM)} sulla stessa strada` : '',
    l.roadM > 0.05 * l.lengthM ? `${pct(l.roadM)} su strada` : '',
    l.unknownSacM > 0.3 * l.lengthM ? `difficoltà non indicata per il ${pct(l.unknownSacM)}` : '',
  ].filter(Boolean);
}

export default function LoopFinder({ from, through, onSearch, onPreview, onUse }: LoopFinderProps) {
  const [form, setForm] = useState<LoopForm>(loadLoopForm);
  const [answer, setAnswer] = useState<LoopAnswer | null | undefined>(undefined);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const seen = useRef<string[]>([]);
  const turn = useRef(0);
  const change = (p: Partial<LoopForm>) => setForm(f => { const next = { ...f, ...p }; saveLoopForm(next); return next; });

  const preview = useRef(onPreview);
  preview.current = onPreview;
  const loops = answer?.loops ?? [];
  useEffect(() => { preview.current(loops, selected); }, [answer, selected]);
  useEffect(() => () => { turn.current++; preview.current([], 0); }, []);

  const search = async (more: boolean) => {
    const mine = ++turn.current;
    if (!more) seen.current = [];
    setBusy(true);
    const a = await onSearch(form, seen.current).catch(() => ({ loops: [], why: 'nothing', ms: 0 }) as LoopAnswer);
    if (mine !== turn.current) return;
    seen.current = [...seen.current, ...(a?.loops ?? []).map(l => l.key)];
    setAnswer(a); setSelected(0); setBusy(false);
  };

  if (loops.length) {
    const picked = loops[Math.min(selected, loops.length - 1)];
    return (
      <div data-loop-results>
        <div role="radiogroup" aria-label="Giri proposti" className="space-y-2">
          {loops.map((l, i) => {
            const notes = loopNotes(l);
            return (
              <button key={l.key} type="button" role="radio" aria-checked={i === selected} data-loop={i + 1} onClick={() => setSelected(i)}
                className={`block min-h-11 w-full rounded-xl border px-3 py-1.5 text-left ${i === selected ? 'border-emerald-500 bg-emerald-950/60' : 'border-zinc-700 bg-zinc-800'}`}>
                <span className="flex items-center justify-between gap-2 whitespace-nowrap text-[13px] font-bold text-zinc-100">
                  <span>{fmtNum(l.lengthM / 1000, 1)} km</span><span>{fmtDuration(l.seconds / 60)}</span>
                  <span className="text-orange-400">↑ {Math.round(l.upM)} m</span><span>{l.maxSac ? `T${l.maxSac}` : 'T?'}</span>
                </span>
                {(l.goals.length > 0 || notes.length > 0) && <span className="mt-0.5 block text-xs leading-snug text-zinc-400">{[l.goals.length ? `Passa da ${l.goals.join(', ')}` : '', ...notes].filter(Boolean).join(' · ')}</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 pb-1">
          <Choice role="switch" label="Cambia" on={false} onPick={() => { turn.current++; setBusy(false); setAnswer(undefined); }} />
          <button type="button" disabled={busy} onClick={() => void search(true)} className="touch min-h-9 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">{busy ? 'Cerco…' : 'Altri giri'}</button>
          <button type="button" data-loop-use onClick={() => onUse(picked)} className="touch min-h-9 rounded-xl border border-emerald-500 bg-emerald-700 text-xs font-bold text-white">Usa questo</button>
        </div>
      </div>
    );
  }

  const why = answer === undefined ? '' : whyText(answer, through);
  return (
    <div data-loop-form className="space-y-3 pb-1">
      <p className="text-sm leading-snug text-zinc-300">Da <b className="text-zinc-100">{from}</b>{through.length > 0 && <>, passando da <b className="text-zinc-100">{through.join(', ')}</b></>}. Si torna alla partenza.</p>
      <div>
        <p className={`${SECTION_TITLE} mb-1.5`}>Quanto lungo: una misura, o due insieme</p>
        <div className="grid grid-cols-3 gap-2">{LOOP_GOALS.map(g => <Choice key={g.id} role="switch" label={g.label} on={form.goals.includes(g.id)} onPick={() => change({ goals: toggleGoal(form.goals, g.id) })} />)}</div>
        {LOOP_GOALS.filter(g => form.goals.includes(g.id)).map(g => (
          <label key={g.id} className="mt-2 flex items-center gap-3 text-sm font-bold text-zinc-100">
            <SafeRange aria-label={g.label} min={g.min} max={g.max} step={g.step} value={form[g.id]} onValueChange={v => change({ [g.id]: v })} className="h-6 min-w-0 flex-1 accent-orange-500" />
            <span className="w-20 shrink-0 text-right">{g.id === 'hours' ? fmtDuration(form.hours * 60) : `${form[g.id]} ${g.unit}`}</span>
          </label>
        ))}
      </div>
      <div>
        <p className={`${SECTION_TITLE} mb-1.5`}>Difficoltà massima</p>
        <div role="radiogroup" aria-label="Difficoltà massima" className="grid grid-cols-5 gap-1.5">{GRADES.map(([v, label]) => <Choice key={v} label={label} on={form.maxSac === v} onPick={() => change({ maxSac: v })} />)}</div>
      </div>
      <div>
        <p className={`${SECTION_TITLE} mb-1.5`}>Da che parte</p>
        <div role="radiogroup" aria-label="Da che parte" className="grid grid-cols-5 gap-1.5">{SIDES.map(([v, label]) => <Choice key={label} label={label} on={form.direction === v} onPick={() => change({ direction: v })} />)}</div>
      </div>
      <div>
        <p className={`${SECTION_TITLE} mb-1.5`}>Strade</p>
        <div role="radiogroup" aria-label="Strade" className="grid grid-cols-3 gap-2">{ROADS.map(([v, label]) => <Choice key={v} label={label} on={form.roads === v} onPick={() => change({ roads: v })} />)}</div>
      </div>
      <div>
        <p className={`${SECTION_TITLE} mb-1.5`}>Se possibile</p>
        <div className="grid grid-cols-3 gap-2">
          <Choice role="switch" label="Una cima" on={form.peaks} onPick={() => change({ peaks: !form.peaks })} />
          <Choice role="switch" label="Un rifugio" on={form.huts} onPick={() => change({ huts: !form.huts })} />
          <Choice role="switch" label="Ferrate" on={form.ferrata} onPick={() => change({ ferrata: !form.ferrata })} />
        </div>
      </div>
      {why && <p data-loop-why className="text-xs leading-snug text-amber-300">{why}</p>}
      <button type="button" data-loop-search disabled={busy} onClick={() => void search(false)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-bold text-white active:bg-emerald-800 disabled:bg-zinc-800 disabled:text-zinc-400">
        {busy ? <><Loader2 size={17} className="animate-spin" /> Cerco sui sentieri…</> : 'Cerca tre giri'}
      </button>
    </div>
  );
}

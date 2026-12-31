// Permessi: finestra del primo avvio, pagina in Impostazioni e avviso nei download (richiesta del proprietario, 30/12/2026)
import { BatteryWarning, Check } from 'lucide-react';
import { usePermissions } from '../hooks/usePermissions.ts';
import { AppPermissions, canAskPermissions, mayStopInBackground, missing, PERMISSIONS } from '../services/appPermissions.ts';
import { canRecord, Recorder } from '../services/recorder.ts';
import { PANEL_TITLE } from './PanelUi.tsx';

const SMALL = 'touch min-h-9 shrink-0 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-bold text-zinc-100 active:bg-zinc-700';

function Rows({ status, busy, ask }: Pick<ReturnType<typeof usePermissions>, 'status' | 'busy' | 'ask'>) {
  return (
    <ul className="divide-y divide-zinc-800">
      {PERMISSIONS.filter(p => status[p.id] !== undefined).map(p => (
        <li key={p.id} data-permission={p.id} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">{p.label}</span>
            <span className="block text-xs leading-snug text-zinc-400">{p.why}</span>
          </span>
          {status[p.id]
            ? <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-400"><Check size={16} /> Concesso</span>
            : <button type="button" disabled={busy} aria-label={`Consenti: ${p.label}`} onClick={() => void ask(p.id)} className={SMALL}>Consenti</button>}
        </li>
      ))}
    </ul>
  );
}

/** Primo avvio: si può dire di no a tutto e usare l'app lo stesso */
export function PermissionWelcome({ onClose }: { onClose: () => void }) {
  const { status, busy, ask, askAll } = usePermissions();
  const done = Object.keys(status).length > 0 && !missing(status).length;
  return (
    <div className="fixed inset-0 z-[8900] flex items-end bg-black/60 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label="Permessi">
      <div className="flex max-h-[85dvh] w-full flex-col rounded-t-2xl border border-zinc-800 bg-zinc-900 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl sm:max-w-md sm:rounded-2xl">
        <h2 className={PANEL_TITLE}>Permessi di Pro Explorer</h2>
        <p className="mt-1 text-xs leading-snug text-zinc-400">Servono per queste funzioni. Puoi cambiarli quando vuoi in Impostazioni › Permessi.</p>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"><Rows {...{ status, busy, ask }} /></div>
        <div className="grid grid-cols-2 gap-2 pt-3">
          {done
            ? <button type="button" onClick={onClose} className="col-span-2 touch min-h-10 cursor-pointer rounded-xl bg-orange-600 text-xs font-bold text-white active:bg-orange-700">Continua</button>
            : <>
              <button type="button" onClick={onClose} className="touch min-h-10 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-bold text-zinc-100 active:bg-zinc-700">Più tardi</button>
              <button type="button" disabled={busy} onClick={() => { void askAll().then(all => { if (all) onClose(); }); }} className="touch min-h-10 cursor-pointer rounded-xl bg-orange-600 text-xs font-bold text-white active:bg-orange-700">Consenti tutto</button>
            </>}
        </div>
      </div>
    </div>
  );
}

/** Impostazioni › Permessi */
export function PermissionSettings() {
  const { status, busy, ask } = usePermissions();
  return (
    <section data-permission-settings className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <h3 className="text-sm font-bold text-white">Permessi</h3>
      {!canAskPermissions() ? <p className="text-xs text-amber-300">Serve la versione nuova dell'app: si installa da Informazioni.</p> : <>
        <Rows {...{ status, busy, ask }} />
        <button type="button" onClick={() => { AppPermissions.openSettings().catch(() => {}); }} className={`${SMALL} w-full`}>Apri i permessi di Android</button>
      </>}
    </section>
  );
}

/** Dove il lavoro continua a schermo spento (download, avvisi, widget): compare solo se Android può fermarlo */
export function BackgroundNote({ children, className = '' }: { children: string; className?: string }) {
  const { status, busy, ask } = usePermissions();
  if (!mayStopInBackground(status)) return null;
  return (
    <div role="alert" data-background-note className={`rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 ${className}`}>
      <p className="flex gap-2 text-xs leading-snug text-amber-200"><BatteryWarning size={18} className="shrink-0" /> <span>Il risparmio energetico del telefono è acceso. {children}</span></p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void ask('battery')} className={SMALL}>Togli le restrizioni</button>
        {canRecord() && <button type="button" onClick={() => { Recorder.openBatterySaver().catch(() => {}); }} className={SMALL}>Spegni il risparmio</button>}
      </div>
    </div>
  );
}

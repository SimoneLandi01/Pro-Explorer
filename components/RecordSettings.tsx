// Impostazioni › Registrazione (scelte del proprietario, 30/12/2026: docs/gruppo-5-apk-nuovo.md)
import { canRecord, OFF_ROUTE_CHOICES, RECORD_MODES } from '../services/recorder.ts';
import type { UserAppSettings } from '../services/settingsService.ts';
import { Choice, InfoButton, SECTION_TITLE, Tile } from './PanelUi.tsx';

export default function RecordSettings({ settings, update }: { settings: UserAppSettings; update: (patch: Partial<UserAppSettings>) => void }) {
  return (
    <section data-record-settings className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <h3 className="flex items-center text-sm font-bold text-white">Registrazione dell'uscita <InfoButton id="record" className="-my-3" /></h3>
      {!canRecord() && <p className="text-xs text-amber-300">Serve la versione nuova dell'app: si installa da Informazioni.</p>}
      <div className="space-y-2">
        <h4 className={SECTION_TITLE}>Batteria e precisione</h4>
        <div role="radiogroup" aria-label="Batteria e precisione" className="grid grid-cols-3 gap-2">
          {RECORD_MODES.map(m => <Choice key={m.id} label={m.label} on={settings.recordMode === m.id} onPick={() => update({ recordMode: m.id })} />)}
        </div>
        <p className="text-xs text-zinc-400">{RECORD_MODES.find(m => m.id === settings.recordMode)?.note}</p>
      </div>
      <div className="space-y-2">
        <h4 className={SECTION_TITLE}>Avviso fuori percorso</h4>
        <div role="group" aria-label="Avviso fuori percorso" className="grid grid-cols-3 gap-2">
          {OFF_ROUTE_CHOICES.filter(m => m > 0).map(m => <Choice key={m} role="switch" label={`${m} m`} on={settings.offRouteMeters === m} onPick={() => update({ offRouteMeters: settings.offRouteMeters === m ? 0 : m })} />)}
        </div>
        <p className="text-xs text-zinc-400">{settings.offRouteMeters ? 'Suona e vibra se resti oltre questa distanza per circa 20 secondi, e di nuovo quando torni sul percorso.' : 'Nessun avviso quando ti allontani dal percorso.'}</p>
      </div>
      <Tile wide label="Rete assente o tornata" note="Ti avvisa se dura almeno un minuto, solo mentre registri" on={settings.recordNetworkAlert} onToggle={() => update({ recordNetworkAlert: !settings.recordNetworkAlert })} />
      <Tile wide label="Dati sullo schermo bloccato" note="Tempo, distanza e salita, con Pausa e Ferma" on={settings.recordLockScreen} onToggle={() => update({ recordLockScreen: !settings.recordLockScreen })} />
    </section>
  );
}

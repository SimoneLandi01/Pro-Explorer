// Impostazioni › Bassi consumi (richiesta 6): si spegne solo quello che fa l'app. Per il resto del telefono c'è Android.
import { Battery } from 'lucide-react';
import { canRecord, Recorder } from '../services/recorder.ts';
import type { UserAppSettings } from '../services/settingsService.ts';
import { InfoButton, Tile } from './PanelUi.tsx';

const OFF = ['Rete dell\'app: restano le mappe scaricate e i dati salvati', 'Bussola e rilievo 3D', 'Avvisi meteo e meteo del widget'];

export default function PowerSettings({ settings, update }: { settings: UserAppSettings; update: (patch: Partial<UserAppSettings>) => void }) {
  return (
    <section data-power-settings className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <h3 className="flex items-center text-sm font-bold text-white">Bassi consumi <InfoButton id="lowPower" className="-my-3" /></h3>
      <Tile wide label="Tieni accesa solo la posizione" note="Per far durare la batteria" on={settings.lowPower} onToggle={() => update({ lowPower: !settings.lowPower })} />
      <div className="space-y-1 text-xs text-zinc-400">
        <p className="font-semibold text-zinc-300">{settings.lowPower ? 'Adesso è spento:' : 'Che cosa spegne:'}</p>
        <ul className="list-disc space-y-1 pl-4">{OFF.map(t => <li key={t}>{t}</li>)}</ul>
        <p>La registrazione segna un punto ogni 20 secondi. Quando lo spegni torna tutto come avevi scelto.</p>
      </div>
      {canRecord() && (
        <div className="space-y-2">
          <button type="button" onClick={() => { Recorder.openBatterySaver().catch(() => {}); }} className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-zinc-200 active:bg-zinc-800">
            <Battery size={18} /> Risparmio energetico del telefono
          </button>
          <p className="text-xs text-zinc-400">Apre la pagina di Android, che agisce anche sulle altre app. Lo schermo è quello che consuma di più: abbassa la luminosità.</p>
        </div>
      )}
    </section>
  );
}

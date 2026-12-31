// Impostazioni › Aspetto: grandezza dei testi e contrasto (richieste 65 e 66). Misure e colori stanno in index.css:
// App mette la classe sull'elemento html e cambia tutta l'app insieme, questa pagina compresa.
import { Choice, SECTION_TITLE } from './PanelUi.tsx';
import type { TextSize, UserAppSettings } from '../services/settingsService.ts';

const SIZES: [TextSize, string][] = [['small', 'Piccoli'], ['medium', 'Medi'], ['large', 'Grandi']];

export default function LookSettings({ settings, update }: { settings: UserAppSettings; update: (s: Partial<UserAppSettings>) => void }) {
  return (
    <section data-look-settings className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <div>
        <h3 className="text-sm font-bold text-white">Grandezza dei testi</h3>
        <p className={SECTION_TITLE}>Vale per schede, menu e pagine. I nomi disegnati sulla mappa restano uguali.</p>
        <div role="radiogroup" aria-label="Grandezza dei testi" className="mt-3 grid grid-cols-3 gap-2">
          {SIZES.map(([id, label]) => <Choice key={id} label={label} on={settings.textSize === id} onPick={() => update({ textSize: id })} />)}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={settings.highContrast}
        aria-label="Contrasto alto"
        onClick={() => update({ highContrast: !settings.highContrast })}
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-left"
      >
        <div>
          <div className="text-xs font-bold text-white">Contrasto alto</div>
          <div className="text-2xs text-zinc-400">Testi più chiari e bordi più netti, per leggere al sole</div>
        </div>
        <div className={`relative h-5 w-10 shrink-0 rounded-full transition-colors ${settings.highContrast ? 'bg-emerald-600' : 'bg-zinc-700'}`}>
          <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${settings.highContrast ? 'left-5' : 'left-0.5'}`} />
        </div>
      </button>
    </section>
  );
}

// Impostazioni › Aspetto: grandezza dei testi e contrasto (richieste 65 e 66), schermate da sistemare e schermata di
// partenza (62 e 66). Misure e colori stanno in index.css; le schermate si sistemano sul posto, in ArrangeScreens.tsx.
import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { Arrange, LayoutChoices } from '../services/layoutChoices.ts';
import type { TextSize, UserAppSettings } from '../services/settingsService.ts';
import type { ArrangeScreen } from './ArrangeScreens.tsx';
import { BADGE, Choice, SECTION_TITLE, SwitchMark } from './PanelUi.tsx';

const SIZES: [TextSize, string][] = [['small', 'Piccoli'], ['medium', 'Medi'], ['large', 'Grandi']];
const SCREENS: [ArrangeScreen, string, string, (l: LayoutChoices) => Arrange<string>[]][] = [
  ['map', 'Mappa', 'Quali pulsanti, dove e da che lato', l => [l.top, l.side, l.corner]],
  ['track', 'Scheda della traccia', 'Quali numeri e in che ordine', l => [l.track]],
  ['record', 'Uscita registrata', 'Quali numeri e in che ordine', l => [l.record]],
];
/** Quante voci sono tolte da una schermata */
const offBadge = (lists: Arrange<string>[]) => { const n = lists.reduce((sum, a) => sum + a.off.length, 0); return n > 0 && <span className={BADGE}>{n === 1 ? '1 tolto' : `${n} tolti`}</span>; };

export default function LookSettings({ settings, update, onArrange }: { settings: UserAppSettings; update: (s: Partial<UserAppSettings>) => void; onArrange: (screen: ArrangeScreen) => void }) {
  const { layout } = settings;
  return (
    <>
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
          <SwitchMark on={settings.highContrast} />
        </button>
      </section>

      <section data-layout-settings className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
        <h3 className="text-sm font-bold text-white">Sistema le schermate</h3>
        <p className={SECTION_TITLE}>Si apre la schermata e la sistemi lì, come le icone sulla home del telefono: trascini per spostare, tocchi per togliere.</p>
        <div className="mt-2 divide-y divide-zinc-800">
          {SCREENS.map(([id, label, note, lists]) => (
            <button key={id} type="button" data-arrange-open={id} onClick={() => onArrange(id)} className="flex min-h-12 w-full cursor-pointer items-center gap-2 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-tight text-white">{label}</span>
                <span className="block text-2xs leading-snug text-zinc-400">{note}</span>
              </span>
              {offBadge(lists(layout))}
              <ChevronRight size={18} className="shrink-0 text-zinc-500" />
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
        <h3 id="partenza" className="text-sm font-bold text-white">L'app si apre su</h3>
        <div role="radiogroup" aria-labelledby="partenza" className="mt-3 grid grid-cols-2 gap-2">
          <Choice label="Mappa" on={layout.start === 'map'} onPick={() => update({ layout: { ...layout, start: 'map' } })} />
          <Choice label="Lista" on={layout.start === 'list'} onPick={() => update({ layout: { ...layout, start: 'list' } })} />
        </div>
      </section>
    </>
  );
}

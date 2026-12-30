// Impostazioni › Widget (richiesta 30): posto del meteo e aggiunta alla schermata principale
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { canWidget, HomeWidget, placeKey, widgetPlace } from '../services/homeWidget.ts';
import { withLowPower, type UserAppSettings } from '../services/settingsService.ts';
import { HERE_UNKNOWN, hereSpot } from '../services/weatherAlerts.ts';
import { loadPlaces } from '../services/weatherPlaces.ts';
import { BackgroundNote } from './PermissionList.tsx';
import { InfoButton, SECTION_TITLE, Tile } from './PanelUi.tsx';

export default function WidgetSettings({ settings, update }: { settings: UserAppSettings; update: (patch: Partial<UserAppSettings>) => void }) {
  const [places] = useState(loadPlaces);
  const [status, setStatus] = useState({ count: 0, canPin: false });
  const able = canWidget(), here = settings.widgetPlace === 'qui', chosen = here ? null : widgetPlace(places, settings.widgetPlace);
  useEffect(() => {
    if (!able) return;
    const read = () => { HomeWidget.status().then(setStatus).catch(() => {}); };
    read();
    document.addEventListener('visibilitychange', read); // si torna qui dopo averlo aggiunto
    window.addEventListener('focus', read);
    return () => { document.removeEventListener('visibilitychange', read); window.removeEventListener('focus', read); };
  }, [able]);

  return (
    <section data-widget-settings className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <h3 className="flex items-center text-sm font-bold text-white">Widget meteo e uscita <InfoButton id="widget" className="-my-3" /></h3>
      {!able && <p className="text-xs text-amber-300">Serve la versione nuova dell'app: si installa da Informazioni.</p>}
      {status.count > 0 && <BackgroundNote>Il meteo del widget può restare vecchio finché non apri l'app: togli le restrizioni.</BackgroundNote>}
      <div className="space-y-2">
        <h4 className={SECTION_TITLE}>Meteo di</h4>
        <div role="radiogroup" aria-label="Posto del widget" className="grid gap-2">
          <Tile wide label="Vicino a te" note="Ultima posizione vista dall'app" on={here} onToggle={() => update({ widgetPlace: 'qui' })} />
          {places.map(p => <Tile key={placeKey(p)} wide label={p.name} on={!!chosen && placeKey(chosen) === placeKey(p)} onToggle={() => update({ widgetPlace: placeKey(p) })} />)}
        </div>
        {here && !hereSpot() && <p role="alert" className="text-xs text-amber-300">{HERE_UNKNOWN}</p>}
        <p className="text-xs text-zinc-400">{places.length ? 'I posti sono quelli del tuo elenco nel meteo.' : 'Aggiungi i tuoi posti dal meteo: poi li trovi anche qui.'}</p>
      </div>
      {able && (
        <div className="space-y-2">
          {status.canPin && (
            <button type="button" onClick={() => { HomeWidget.pin().catch(() => {}); }} className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-zinc-200 active:bg-zinc-800">
              <Plus size={18} /> Metti sulla schermata principale
            </button>
          )}
          <p data-widget-count className="text-xs text-zinc-400">
            {withLowPower(settings).forceOfflineMode ? 'La rete dell\'app è spenta: il meteo del widget è in pausa.'
              : status.count ? 'È sulla schermata principale e si aggiorna circa ogni ora.' : 'Puoi anche tenere premuto lo sfondo del telefono e scegliere Widget.'}
          </p>
        </div>
      )}
    </section>
  );
}

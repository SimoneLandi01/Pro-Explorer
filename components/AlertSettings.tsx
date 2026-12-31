// Impostazioni › Avvisi meteo (richiesta 18; scelta del proprietario, 30/12/2026: «tutto, ma lo vorrei configurare»)
import { useEffect, useState } from 'react';
import { ALERT_KINDS, canAlert, HERE_UNKNOWN, hereSpot, WeatherAlerts, type AlertStatus } from '../services/weatherAlerts.ts';
import { withLowPower, type UserAppSettings } from '../services/settingsService.ts';
import { loadPlaces, savePlaces } from '../services/weatherPlaces.ts';
import { GRID, InfoButton, SECTION_TITLE, Tile } from './PanelUi.tsx';
import { BackgroundNote } from './PermissionList.tsx';
import { agoText } from './SavedWeatherNote.tsx';

export default function AlertSettings({ settings, update }: { settings: UserAppSettings; update: (patch: Partial<UserAppSettings>) => void }) {
  const [places, setPlaces] = useState(loadPlaces);
  const [status, setStatus] = useState<AlertStatus>({});
  const able = canAlert(), kinds = settings.weatherAlertKinds;
  const checkedAt = status.at ?? status.avalanche?.at, dangers = !!status.dangers?.length || (settings.weatherAlertAvalanche && !!status.avalanche?.zones?.length);
  const active = settings.weatherAlertHere || places.some(p => p.alerts);
  useEffect(() => {
    if (!able) return;
    const read = () => { WeatherAlerts.status().then(setStatus).catch(() => {}); };
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [able]);
  const allow = () => { WeatherAlerts.allow().then(r => setStatus(s => ({ ...s, allowed: r.allowed }))).catch(() => {}); };

  const togglePlace = (i: number) => {
    const next = places.map(({ alerts, ...p }, k) => ({ ...p, ...((k === i ? !alerts : alerts) && { alerts: true }) }));
    if (!savePlaces(next)) return;
    setPlaces(next);
    if (next[i].alerts) allow();
  };
  const toggleHere = () => {
    if (!settings.weatherAlertHere) allow();
    update({ weatherAlertHere: !settings.weatherAlertHere });
  };

  return (
    <section data-alert-settings className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl">
      <h3 className="flex items-center text-sm font-bold text-white">Avvisi di pericolo meteo <InfoButton id="weatherAlerts" className="-my-3" /></h3>
      {!able && <p className="text-xs text-amber-300">Serve la versione nuova dell'app: si installa da Informazioni.</p>}
      {able && active && status.allowed === false && <p role="alert" className="text-xs text-amber-300">Le notifiche di Pro Explorer sono spente: accendile nelle impostazioni del telefono.</p>}
      {active && <BackgroundNote>Gli avvisi possono non arrivare finché non apri l'app: togli le restrizioni.</BackgroundNote>}
      <div className="space-y-2">
        <h4 className={SECTION_TITLE}>Dove</h4>
        <div className="grid gap-2">
        <Tile wide label="Vicino a te" note="Ultima posizione vista dall'app" on={settings.weatherAlertHere} onToggle={toggleHere} />
        {places.map((p, i) => <Tile key={`${p.lat},${p.lng}`} wide label={p.name} on={!!p.alerts} onToggle={() => togglePlace(i)} />)}
        </div>
        {settings.weatherAlertHere && !hereSpot() && <p role="alert" className="text-xs text-amber-300">{HERE_UNKNOWN}</p>}
        <p className="text-xs text-zinc-400">{places.length ? 'I posti sono quelli del tuo elenco nel meteo.' : 'Aggiungi i tuoi posti dal meteo: poi li trovi anche qui.'}</p>
      </div>
      <div className="space-y-2">
        <h4 className={SECTION_TITLE}>Quali pericoli</h4>
        <div className={GRID}>
          {ALERT_KINDS.map(k => (
            <Tile key={k.id} label={k.label} note={k.note} on={kinds.includes(k.id)} onToggle={() => update({ weatherAlertKinds: kinds.includes(k.id) ? kinds.filter(x => x !== k.id) : [...kinds, k.id] })} />
          ))}
          <Tile wide label="Pericolo valanghe" note={able && status.allowed !== undefined && !status.avalanche ? "Serve la versione nuova dell'app" : 'Al mattino, se il grado cambia'} on={settings.weatherAlertAvalanche} onToggle={() => update({ weatherAlertAvalanche: !settings.weatherAlertAvalanche })} />
        </div>
      </div>
      {able && active && (kinds.length > 0 || settings.weatherAlertAvalanche) && (
        <div data-alert-status className="space-y-1 text-xs text-zinc-400">
          <p>{withLowPower(settings).forceOfflineMode ? `${settings.lowPower ? 'Bassi consumi' : 'Offline forzato'}: gli avvisi sono in pausa.` : checkedAt ? `Ultimo controllo ${Date.now() - checkedAt < 60000 ? 'adesso' : agoText(checkedAt)}${dangers ? ':' : ': nessun pericolo.'}` : 'Primo controllo appena c\'è rete.'}</p>
          {settings.weatherAlertAvalanche && status.avalanche?.zones?.map(z => <p key={z.place} className="text-zinc-200"><b>{z.place}:</b> {z.text}</p>)}
          {status.dangers?.map(d => <p key={d.place + d.kind} className="text-zinc-200"><b>{d.place}:</b> {d.text}</p>)}
        </div>
      )}
    </section>
  );
}

// Pulsante «Cerca aggiornamenti» (richiesta del proprietario, 21/12/2026):
// forza il controllo, scarica la parte web nuova e permette di attivarla subito.
import { isOnline } from '../services/network.ts';
import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { RefreshCw } from 'lucide-react';
import { canQueueDownloads } from '../services/downloads.ts';
import { BackgroundNote } from './PermissionList.tsx';
import { applyWebUpdateNow, checkForUpdates, downloadAndInstallApk, isTestApp } from '../services/appUpdater.ts';

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; text: string }
  | { kind: 'msg'; text: string }
  | { kind: 'web'; version: string; id: string }
  | { kind: 'wifi'; version: string }
  | { kind: 'apk'; versionName: string; url: string; onData?: boolean };

/** Aggiornamento già trovato che l'utente ha rimandato con la X */
export type PendingUpdate = { kind: 'web'; version: string; id: string } | { kind: 'apk'; version: string; url: string };

const pendingState = (p: PendingUpdate | null): State =>
  !p ? { kind: 'idle' } : p.kind === 'web' ? p : { kind: 'apk', versionName: p.version, url: p.url };

/** Pallino «aggiornamento pronto», sull'angolo di un pulsante della barra in alto */
export function UpdateDot() {
  return <span data-update-dot className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-orange-500 border-2 border-zinc-900"><span className="sr-only">Aggiornamento pronto</span></span>;
}

export default function UpdateChecker({ pending }: { pending: PendingUpdate | null }) {
  const [st, setSt] = useState<State>(() => pendingState(pending));
  // Trovato mentre la pagina è già aperta: si mostra, senza coprire un controllo in corso
  useEffect(() => {
    if (pending) setSt(prev => (prev.kind === 'idle' ? pendingState(pending) : prev));
  }, [pending?.kind, pending?.version]);

  const check = async (anyNetwork = false) => {
    if (!Capacitor.isNativePlatform()) {
      setSt({ kind: 'msg', text: 'Gli aggiornamenti si controllano solo nell\'app sul telefono.' });
      return;
    }
    if (await isTestApp()) {
      setSt({ kind: 'msg', text: 'App di prova: gli aggiornamenti sono spenti.' });
      return;
    }
    if (!isOnline()) {
      setSt({ kind: 'msg', text: 'Serve la connessione a internet.' });
      return;
    }
    setSt({ kind: 'busy', text: anyNetwork ? 'Scarico l\'aggiornamento…' : 'Cerco aggiornamenti…' });
    try {
      const r = await checkForUpdates({ force: true, anyNetwork });
      if (r.apk) setSt({ kind: 'apk', versionName: r.apk.versionName, url: r.apk.url, onData: r.waitsWifi });
      else if (r.webReady && r.webBundleId) setSt({ kind: 'web', version: r.webReady, id: r.webBundleId });
      else if (r.webWaiting) setSt({ kind: 'wifi', version: r.webWaiting });
      else if (!r.checked) setSt({ kind: 'msg', text: 'Controllo non riuscito: riprova tra poco.' });
      else setSt({ kind: 'msg', text: `Hai già l'ultima versione (${__WEB_VERSION__}).` });
    } catch (err) {
      console.warn('Cerca aggiornamenti:', err);
      setSt({ kind: 'msg', text: 'Controllo non riuscito: riprova tra poco.' });
    }
  };

  const btn = 'touch min-h-9 px-3 rounded-xl text-xs font-bold cursor-pointer';
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => check()}
        disabled={st.kind === 'busy'}
        className={`${btn} w-full flex items-center justify-center gap-2 bg-zinc-800 border border-zinc-700 text-zinc-100 active:bg-zinc-700 disabled:opacity-60`}
      >
        <RefreshCw size={14} className={st.kind === 'busy' ? 'animate-spin' : ''} />
        Cerca aggiornamenti
      </button>
      {(st.kind === 'busy' || st.kind === 'msg') && <p className="text-xs text-zinc-400">{st.text}</p>}
      {st.kind === 'wifi' && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs text-zinc-300">C'è la versione {st.version}: si scarica da sola con il Wi-Fi.</p>
          <button type="button" className={`${btn} bg-zinc-800 border border-zinc-700 text-zinc-100 active:bg-zinc-700`} onClick={() => check(true)}>
            Scarica ora
          </button>
        </div>
      )}
      {st.kind === 'web' && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs text-zinc-300">Versione {st.version} scaricata.</p>
          <button
            type="button"
            className={`${btn} bg-emerald-600 active:bg-emerald-800 text-white`}
            onClick={() => applyWebUpdateNow(st.id).catch(() => setSt({ kind: 'msg', text: 'Non riesco ad attivarlo ora: riprova tra poco.' }))}
          >
            Riavvia ora
          </button>
        </div>
      )}
      {st.kind === 'apk' && !canQueueDownloads() && <BackgroundNote>A schermo spento il download può fermarsi: tieni lo schermo acceso, oppure togli le restrizioni.</BackgroundNote>}
      {st.kind === 'apk' && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs text-zinc-300">Nuova app {st.versionName}: si installa sopra, mappa e dati restano.{st.onData ? ' Ora useresti i dati del telefono.' : ''}</p>
          <button
            type="button"
            className={`${btn} bg-emerald-600 active:bg-emerald-800 text-white`}
            onClick={() => {
              const text = 'Scarico la nuova app…', out = canQueueDownloads() ? ' Puoi uscire: la segui dalle notifiche.' : '';
              setSt({ kind: 'busy', text: text + out });
              downloadAndInstallApk(st.url, part => { if (part !== null) setSt({ kind: 'busy', text: `${text} ${Math.round(part * 100)}%.${out}` }); })
                .then(() => setSt(st))
                .catch(e => setSt(e?.name === 'AbortError' ? st : { kind: 'msg', text: 'Download non riuscito: riprova con una connessione migliore.' }));
            }}
          >
            Installa
          </button>
        </div>
      )}
    </div>
  );
}

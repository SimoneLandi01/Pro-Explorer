// «Forza modalità offline» (difetto 156): un posto solo dove si decide se la rete si può usare.
// Tre passaggi: chi sceglie tra rete e dati salvati chiede isOnline(); le richieste fatte da Android passano da nativeGet
// e assertNetworkAllowed; tutto il resto (fetch, immagini, tessere, worker) lo ferma il service worker (public/sw.js).
import { CapacitorHttp } from '@capacitor/core';
import { loadUserSettings, withLowPower } from './settingsService.ts';

let forced = withLowPower(loadUserSettings()).forceOfflineMode === true;

/** Il telefono ha rete e l'utente non l'ha bloccata */
export const isOnline = (): boolean => (typeof navigator === 'undefined' || Boolean(navigator.onLine)) && !forced;

/** Collegato con il Wi-Fi (o il cavo)? Se il telefono non sa dire il tipo di rete vale sì, come prima della richiesta 21 */
export const isOnWifi = (): boolean => {
  const connection = typeof navigator === 'undefined' ? undefined : (navigator as { connection?: { type?: string } }).connection;
  return connection?.type === undefined || connection.type === 'wifi' || connection.type === 'ethernet';
};

/** Da chiamare prima dei download fatti da Android, che non passano dal service worker */
export const assertNetworkAllowed = () => {
  if (!forced) return;
  throw new Error(loadUserSettings().lowPower ? 'Bassi consumi: la rete è spenta. Si riaccende da Impostazioni › Bassi consumi.' : 'Modalità offline forzata: spegnila da Impostazioni › Dati e backup.');
};

export const nativeGet: typeof CapacitorHttp.get = async options => {
  assertNetworkAllowed();
  return CapacitorHttp.get(options);
};

let wanted = forced;

/** Dice la scelta al service worker e aspetta la conferma; dopo un secondo si va avanti lo stesso (nessuno in ascolto) */
const tellServiceWorker = () => new Promise<void>(done => {
  setTimeout(done, 1000);
  navigator.serviceWorker.ready.then(({ active }) => {
    if (!active) return done();
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); done(); };
    active.postMessage({ type: 'offline-forzato', on: wanted }, [port2]);
  }).catch(() => done());
});
const hasServiceWorker = () => typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker);
if (hasServiceWorker()) navigator.serviceWorker.addEventListener('controllerchange', () => void tellServiceWorker());

/** All'avvio e a ogni cambio della scelta. Il resto dell'app se ne accorge come se la rete fosse andata via o tornata.
 *  Accesa vale subito; spenta solo quando il service worker ha tolto il blocco, se no le prime richieste fallirebbero. */
export function setForcedOffline(on: boolean) {
  wanted = on;
  const apply = () => {
    if (wanted !== on || forced === on) return;
    forced = on;
    window.dispatchEvent(new Event(isOnline() ? 'online' : 'offline'));
  };
  if (!hasServiceWorker()) return apply();
  const told = tellServiceWorker();
  if (on) apply(); else void told.then(apply);
}

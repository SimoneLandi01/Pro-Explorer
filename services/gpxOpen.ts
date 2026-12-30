import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

// GPX aperti da un'altra app, per esempio Esplora file (richiesta 33): android/.../GpxOpenPlugin.java, dall'APK 1.1.8.
interface GpxOpened { path?: string; name?: string; error?: 'notGpx' | 'unreadable' }
const GpxOpen = registerPlugin<{ addListener: (event: 'gpxOpened', cb: (e: GpxOpened) => void) => Promise<PluginListenerHandle> }>('GpxOpen');

export const GPX_OPEN_ERRORS = {
  notGpx: 'Questo file non è un GPX: Pro Explorer apre solo i percorsi GPX.',
  unreadable: 'Non riesco a leggere questo file. Prova a copiarlo sul telefono e riaprilo.',
};

/** Ascolta i file aperti da fuori, anche quello che ha avviato l'app. Restituisce la funzione per smettere. */
export function listenOpenedGpx(onFile: (file: File) => void, onError: (message: string) => void): () => void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('GpxOpen')) return () => {};
  const sub = GpxOpen.addListener('gpxOpened', async ({ path, name, error }) => {
    if (error || !path) return onError(GPX_OPEN_ERRORS[error ?? 'unreadable']);
    try {
      const res = await fetch(Capacitor.convertFileSrc(path));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onFile(new File([await res.blob()], name || 'Percorso.gpx'));
    } catch (err) {
      console.warn('GPX aperto da fuori:', err);
      onError(GPX_OPEN_ERRORS.unreadable);
    }
  });
  return () => { void sub.then(h => h.remove()); };
}

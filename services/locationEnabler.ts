import { Capacitor, registerPlugin } from '@capacitor/core';

// Plugin nativo dell'APK (android/.../LocationEnablerPlugin.java, dal 21/12/2026): se la posizione del
// telefono è spenta mostra la finestra di sistema «Attivare la posizione?».
const LocationEnabler = registerPlugin<{ ensureEnabled: () => Promise<{ enabled: boolean }> }>('LocationEnabler');

/**
 * true = posizione accesa (o accesa adesso dall'utente), false = l'utente ha detto no.
 * Sul web o con un APK vecchio senza il plugin risponde true: si prova il GPS come prima.
 */
export async function ensureLocationEnabled(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('LocationEnabler')) return true;
  try {
    const r = await LocationEnabler.ensureEnabled();
    return r.enabled;
  } catch {
    return true;
  }
}

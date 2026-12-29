import { useSyncExternalStore } from 'react';
import { isOnline } from '../services/network.ts';

// «Forza modalità offline» manda gli stessi due eventi (services/network.ts)
const subscribe = (fn: () => void) => {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => { window.removeEventListener('online', fn); window.removeEventListener('offline', fn); };
};

/** Il telefono ha rete e l'utente non l'ha bloccata. Chi lo usa si ridisegna quando cambia. */
export const useOnline = (): boolean => useSyncExternalStore(subscribe, isOnline, isOnline);

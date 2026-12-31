// «Punti sul percorso»: una scelta sola per tutti i profili (traccia, pianificatore, giri proposti).
import { useSyncExternalStore } from 'react';

const KEY = 'proexplorer_profile_places_v2';
const listeners = new Set<() => void>();
const read = () => typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== '0';
const toggle = () => { localStorage.setItem(KEY, read() ? '0' : '1'); listeners.forEach(l => l()); };

export function useProfilePlaces(): [boolean, () => void] {
  return [useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, read, read), toggle];
}

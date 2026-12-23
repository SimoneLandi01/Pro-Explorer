// Casa dell'utente, per filtrare i punti in base alla distanza. È un dato personale: resta solo sul telefono,
// in una voce sua, separata dalle impostazioni, così non finisce nel backup né in quello che si condivide.
import { getDistance } from '../utils/geo';

export interface HomePlace { name: string; lat: number; lng: number }

const KEY = 'mountpro_home_v1';
/** Distanze proposte nei Filtri, in km in linea d'aria */
export const HOME_DISTANCES = [10, 25, 50, 100] as const;

export const loadHome = (): HomePlace | null => {
  try {
    const h = JSON.parse(localStorage.getItem(KEY) || 'null');
    return h && typeof h.name === 'string' && Number.isFinite(h.lat) && Number.isFinite(h.lng) ? { name: h.name, lat: h.lat, lng: h.lng } : null;
  } catch { return null; }
};

export const saveHome = (home: HomePlace | null) => {
  try { if (home) localStorage.setItem(KEY, JSON.stringify(home)); else localStorage.removeItem(KEY); } catch { /* memoria piena: resta fino alla chiusura */ }
};

/** Senza casa o senza distanza scelta passa tutto. */
export const withinHome = (p: { lat: number; lng: number }, home: HomePlace | null, km: number): boolean =>
  !home || !km || getDistance(home.lat, home.lng, p.lat, p.lng) <= km;

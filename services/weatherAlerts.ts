// Avvisi di pericolo meteo (richiesta 18): posti scelti e pericoli accesi. Il controllo ogni 3 ore lo fa Android, anche ad
// app chiusa: WeatherWatchJob.java, dall'APK 1.1.8. Nomi e soglie sono gli stessi di WeatherRisk.java.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getDistance } from '../utils/geo.ts';
import { regionOf } from './avalancheHistory.ts';
import { findMicroRegionId, loadMicroRegions, type MicroRegionFeature } from './avalancheService.ts';
import type { WeatherPlace } from './weatherPlaces.ts';

/** «Tutto, ma configurabile» (proprietario, 30/12/2026): soglie misurate su un anno in docs/info-disponibili.md */
export const ALERT_KINDS = [
  { id: 'temporali', label: 'Temporali', note: 'Anche solo possibili' },
  { id: 'pioggia', label: 'Pioggia forte', note: 'Da 10 mm in 3 ore' },
  { id: 'neve', label: 'Neve', note: 'Da 10 cm in 24 ore' },
  { id: 'vento', label: 'Vento forte', note: 'Raffiche da 60 km/h' },
  { id: 'gelo', label: 'Primo gelo', note: 'Dopo 3 giorni senza' },
  { id: 'gelicidio', label: 'Pioggia che gela', note: 'Ghiaccio a terra' },
  { id: 'nebbia', label: 'Nebbia fitta', note: 'Almeno 3 ore' },
  { id: 'freddo', label: 'Freddo intenso', note: 'Percepiti −15° o meno' },
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number]['id'];
export const ALL_ALERTS: AlertKind[] = ALERT_KINDS.map(k => k.id);

/** zone e region: microzona e regione del bollettino valanghe, dall'APK 1.1.12 */
export interface AlertPlace { name: string; lat: number; lng: number; here?: boolean; zone?: string; region?: string }
export interface AlertStatus { at?: number; dangers?: { place: string; kind: AlertKind; text: string }[]; allowed?: boolean; avalanche?: { at?: number; zones?: { place: string; level: number; text: string }[] } }

interface WeatherAlertsPlugin {
  configure(o: { places: AlertPlace[]; kinds: AlertKind[]; avalanche: boolean; checkNow?: boolean }): Promise<void>;
  allow(): Promise<{ allowed: boolean }>;
  status(): Promise<AlertStatus>;
}
export const WeatherAlerts = registerPlugin<WeatherAlertsPlugin>('WeatherAlerts');
/** Sul web e con un APK vecchio gli avvisi non ci sono */
export const canAlert = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('WeatherAlerts');

const HERE_KEY = 'mountpro_alert_here_v1';
type Spot = { lat: number; lng: number };
export const hereSpot = (): Spot | null => {
  try { const p = JSON.parse(localStorage.getItem(HERE_KEY) || 'null'); return Number.isFinite(p?.lat) && Number.isFinite(p?.lng) ? { lat: p.lat, lng: p.lng } : null; } catch { return null; }
};

/** Posizione vista dall'app, arrotondata a circa un chilometro. true se è cambiata abbastanza da rifare il controllo. */
export function noteHere(spot: Spot): boolean {
  const p = { lat: Math.round(spot.lat * 100) / 100, lng: Math.round(spot.lng * 100) / 100 }, old = hereSpot();
  if (old && getDistance(old.lat, old.lng, p.lat, p.lng) < 3) return false;
  try { localStorage.setItem(HERE_KEY, JSON.stringify(p)); } catch { return false; }
  return true;
}
/** «Vicino a te» scelto, ma l'app non ha ancora visto la posizione */
export const HERE_UNKNOWN = 'Per «Vicino a te» manca la posizione: apri la mappa e tocca il pulsante della posizione.';
export const forgetHere = () => localStorage.removeItem(HERE_KEY);

export const alertPlaces = (places: WeatherPlace[], here: boolean, spot = hereSpot()): AlertPlace[] => [
  ...(here && spot ? [{ name: 'Vicino a te', ...spot, here: true }] : []),
  ...places.filter(p => p.alerts).map(p => ({ name: p.name, lat: p.lat, lng: p.lng })),
];

export const withZones = (places: AlertPlace[], regions: MicroRegionFeature[]): AlertPlace[] => places.map(p => {
  const zone = findMicroRegionId(regions, p.lat, p.lng);
  return zone ? { ...p, zone, region: regionOf(zone)! } : p;
});

/** Con «Offline forzato» l'app non usa la rete: nemmeno gli avvisi, che riprendono quando si spegne */
/** I confini delle zone possono arrivare dopo un'altra scelta: vale sempre l'ultima */
let lastSync = 0;
export async function syncAlerts(places: WeatherPlace[], s: { weatherAlertKinds: AlertKind[]; weatherAlertHere: boolean; weatherAlertAvalanche: boolean; forceOfflineMode: boolean }): Promise<void> {
  if (!canAlert()) return;
  const mine = ++lastSync;
  const chosen = s.forceOfflineMode ? [] : alertPlaces(places, s.weatherAlertHere);
  // Senza i confini delle zone restano gli avvisi meteo
  const regions = s.weatherAlertAvalanche && chosen.length ? await loadMicroRegions().catch(() => []) : [];
  if (mine !== lastSync) return;
  return WeatherAlerts.configure({ places: withZones(chosen, regions), kinds: s.weatherAlertKinds, avalanche: s.weatherAlertAvalanche });
}

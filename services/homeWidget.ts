// Widget della schermata principale (richiesta 30): qui il posto e i tocchi; lo disegna Android (HomeWidget.java, dall'APK 1.1.8).
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { hereSpot, type AlertKind } from './weatherAlerts.ts';
import type { WeatherPlace } from './weatherPlaces.ts';

export type WidgetTap = 'mappa' | 'registra' | 'uscita' | 'meteo' | 'posto';
interface WidgetPlace { name: string; lat: number; lng: number }
interface HomeWidgetPlugin {
  configure(o: { place?: WidgetPlace; kinds: AlertKind[]; paused: boolean }): Promise<void>;
  status(): Promise<{ count: number; canPin: boolean }>;
  pin(): Promise<void>;
  addListener(event: 'widgetTap', cb: (e: { what?: WidgetTap }) => void): Promise<PluginListenerHandle>;
}
export const HomeWidget = registerPlugin<HomeWidgetPlugin>('HomeWidget');
/** Sul web e con un APK vecchio il widget non c'è */
export const canWidget = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('HomeWidget');

/** Scelta salvata: '' = il primo posto dell'elenco, 'qui' = l'ultima posizione vista, altrimenti la chiave di un posto */
export const placeKey = (p: { lat: number; lng: number }) => `${p.lat},${p.lng}`;

/** Un posto tolto dall'elenco lascia il suo posto al primo rimasto */
export function widgetPlace(places: WeatherPlace[], choice: string, spot = hereSpot()): WidgetPlace | null {
  if (choice === 'qui' && spot) return { name: 'Vicino a te', ...spot };
  const p = places.find(x => placeKey(x) === choice) ?? places[0];
  return p ? { name: p.name, lat: p.lat, lng: p.lng } : null;
}

export const syncWidget = (places: WeatherPlace[], s: { widgetPlace: string; weatherAlertKinds: AlertKind[]; forceOfflineMode: boolean }): Promise<void> => {
  if (!canWidget()) return Promise.resolve();
  const place = widgetPlace(places, s.widgetPlace);
  return HomeWidget.configure({ ...(place && { place }), kinds: s.weatherAlertKinds, paused: s.forceOfflineMode });
};

/** I tocchi fatti ad app chiusa aspettano che la pagina ascolti */
export const onWidgetTap = (cb: (what: WidgetTap) => void): (() => void) => {
  if (!canWidget()) return () => {};
  const sub = HomeWidget.addListener('widgetTap', e => { if (e.what) cb(e.what); });
  return () => { void sub.then(s => s.remove()); };
};

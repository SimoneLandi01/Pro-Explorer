// Registrazione dell'uscita (richieste 17, 25 e 26). Il lavoro lo fa Android, anche a schermo spento: RecorderService.java,
// dall'APK 1.1.8. Qui si comanda, si leggono i numeri e a fine uscita si prepara la traccia da salvare.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { climbBetween } from '../utils/climb.ts';
import { getDistance } from '../utils/geo.ts';
import { buildGpx } from './gpxFile.ts';

export type RecordMode = 'giornata' | 'precisa' | 'due-giorni';
export const RECORD_MODES: { id: RecordMode; label: string; note: string }[] = [
  { id: 'giornata', label: 'Giornata', note: 'Un punto ogni 5 secondi: adatto a quasi tutte le uscite.' },
  { id: 'precisa', label: 'Precisa', note: 'Un punto al secondo: traccia più fine, più batteria.' },
  { id: 'due-giorni', label: 'Due giorni', note: 'Un punto ogni 20 secondi: meno batteria, tornanti meno precisi e avviso fuori percorso più lento.' },
];
/** Metri dalla traccia prima dell'avviso; 0 = spento */
export const OFF_ROUTE_CHOICES = [0, 30, 50, 100];

export interface RecorderStatus {
  state: 'none' | 'recording' | 'paused' | 'stopped';
  /** false = Android ha chiuso il servizio: i dati ci sono, va fatto ripartire */
  alive?: boolean;
  /** false = posizione spenta nel telefono */
  gpsOn?: boolean;
  startedAt?: number; elapsedMs?: number; movingMs?: number;
  meters?: number; up?: number; down?: number; maxSpeed?: number;
  verticalRate?: number; slope?: number; pressure?: number; steps?: number;
  count?: number; fixAt?: number; lat?: number; lng?: number; accuracy?: number;
  route?: { id: string; name: string; away?: number; left: number; climbLeft: number; out: boolean };
}
/** tempo, latitudine, longitudine, quota misurata, tratto (cambia dopo ogni pausa) */
export type RecordedPoint = [t: number, lat: number, lng: number, alt: number | null, segment: number];
export interface RouteToFollow { id: string; name: string; lat: number[]; lng: number[]; m: number[]; upLeft: number[] }
export interface RecorderOptions { mode: RecordMode; limit: number; lockScreen: boolean; network: boolean }

interface RecorderPlugin {
  start(o: RecorderOptions): Promise<RecorderStatus>;
  follow(o: { route: RouteToFollow | null }): Promise<void>;
  command(o: { action: 'pausa' | 'riprendi' | 'ferma' | 'aggiorna' }): Promise<void>;
  configure(o: RecorderOptions): Promise<void>;
  status(): Promise<RecorderStatus>;
  points(o: { from: number }): Promise<{ points: RecordedPoint[] }>;
  discard(): Promise<void>;
  openBatterySaver(): Promise<void>;
  addListener(event: 'recorderChange', cb: (s: RecorderStatus) => void): Promise<PluginListenerHandle>;
}
export const Recorder = registerPlugin<RecorderPlugin>('Recorder');
/** Sul web e con un APK vecchio la registrazione non c'è */
export const canRecord = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Recorder');

/** «Spento» per Android è una distanza irraggiungibile */
export const recorderOptions = (s: { recordMode: RecordMode; recordLockScreen: boolean; offRouteMeters: number; recordNetworkAlert: boolean }): RecorderOptions =>
  ({ mode: s.recordMode, lockScreen: s.recordLockScreen, network: s.recordNetworkAlert, limit: s.offRouteMeters || 1e9 });

/** La traccia come serve per seguirla: metri dalla partenza e salita che manca da ogni punto */
export function routeToFollow(t: { id: string; name: string; latlngs: [number, number][]; eles?: (number | null)[] }): RouteToFollow {
  const lat = t.latlngs.map(p => p[0]), lng = t.latlngs.map(p => p[1]), km = [0];
  for (let i = 1; i < lat.length; i++) km.push(km[i - 1] + getDistance(lat[i - 1], lng[i - 1], lat[i], lng[i]));
  const eles = t.eles?.length === lat.length && t.eles.every(e => Number.isFinite(e)) ? (t.eles as number[]) : null;
  const upLeft = lat.map(() => 0);
  if (eles) {
    // Salita esatta in 200 punti e in mezzo in proporzione: farla per ognuno, con tracce lunghe, bloccherebbe la pagina
    const between = climbBetween(eles, km), end = km.length - 1, step = Math.max(1, Math.ceil(end / 200));
    for (let i = 0; i < end; i += step) {
      const j = Math.min(end, i + step), a = between(km[i], km[end]).up, b = j === end ? 0 : between(km[j], km[end]).up;
      for (let k = i; k <= j; k++) upLeft[k] = a + ((b - a) * (k - i)) / (j - i);
    }
  }
  return { id: t.id, name: t.name, lat, lng, m: km.map(k => Math.round(k * 10000) / 10), upLeft: upLeft.map(u => Math.round(u * 10) / 10) };
}

/** Secondi che mancano, con il passo dell'utente: stesso conto delle tracce caricate */
export const secondsLeft = (meters: number, climb: number, pace: { horizKmh: number; ascentMh: number }) =>
  (meters / 1000 / pace.horizKmh) * 3600 + (climb / pace.ascentMh) * 3600;

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };

/** Quote vere: le differenze le dà il barometro, l'altezza il rilievo. Il tempo che cambia sposta il barometro di qualche metro:
 *  lo scarto si misura nelle due metà dell'uscita e si corregge in proporzione. null = nessuna quota nota. */
export function trueAltitudes(points: RecordedPoint[], ground: (number | null)[]): number[] | null {
  const gaps = points.map((p, i) => (p[3] !== null && ground[i] !== null ? (ground[i] as number) - p[3] : null));
  const known = gaps.filter((g): g is number => g !== null);
  const missing = points.some(p => p[3] === null);
  if (missing || !known.length) return ground.length && ground.every(g => g !== null) ? (ground as number[]) : null;
  const n = points.length, half = n >> 1;
  const first = gaps.slice(0, half).filter((g): g is number => g !== null), second = gaps.slice(half).filter((g): g is number => g !== null);
  if (n < 40 || first.length < 10 || second.length < 10) { const g = median(known); return points.map(p => (p[3] as number) + g); }
  const a = median(first), b = median(second);
  return points.map((p, i) => (p[3] as number) + a + (b - a) * Math.min(1, Math.max(0, (i / (n - 1) - 0.25) * 2)));
}

/** «Uscita 30-12-2026 09.15»: si legge bene ed è anche un nome di file valido */
export function outingName(startedAt: number): string {
  const d = new Date(startedAt), two = (n: number) => String(n).padStart(2, '0');
  return `Uscita ${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()} ${two(d.getHours())}.${two(d.getMinutes())}`;
}

export function outingGpx(name: string, points: RecordedPoint[], ground: (number | null)[]): string {
  const eles = trueAltitudes(points, ground);
  return buildGpx({ name, line: points.map((p, i) => ({ lat: p[1], lng: p[2], ele: eles?.[i], time: p[0] })) });
}

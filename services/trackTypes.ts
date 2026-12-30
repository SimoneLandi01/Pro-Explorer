// Tipi delle tracce GPX caricate e dei loro dati.
import type { POI } from '../types.ts';
import type { ComputedTourRoute, TourWaypoint } from './osmService.ts';
import type { Marks } from '../utils/tripPlan.ts';

export interface TrackPoint {
  lat: number;
  lng: number;
  ele: number;
  dist: number;
  time?: number; 
  hr?: number;
  temp?: number;
  cadence?: number;
}

export interface TrackStats {
  totalDistance: number;
  elevationGain: number;
  elevationLoss: number;
  minElevation: number;
  maxElevation: number;
  totalTimeSeconds?: number;
  avgSpeedKmh?: number;
  maxGrade?: number;
  avgGrade?: number;
  isEstimatedTime?: boolean;
  /** Salita e discesa non note: si mostra «–» */
  elevationUnknown?: boolean;
  /** Percorso pianificato senza rilievo: salita totale nota dai sentieri, ma quote dei singoli punti no */
  profileUnknown?: boolean;
  vam?: number;
  avgHr?: number;
  maxHr?: number;
  avgTemp?: number;
}

export interface RadarFrame {
  time: number;
  path: string;
  isForecast: boolean;
  /** numero del livello sulla mappa, se diverso dalla posizione */
  layer?: number;
  /** solo previsto: ora del calcolo, chi lo fa, e se l'immagine è la media di un'ora invece di 15 minuti */
  model?: { run: number; source: string; hourly: boolean };
}

export interface LoadedTrack {
  id: string;
  name: string;
  latlngs: [number, number][];
  points: TrackPoint[];
  stats: TrackStats;
  color: string;
  hidden?: boolean; // Supporto mostra/nascondi traccia GPX senza rimuoverla
  /** Quota di ogni punto di `latlngs` (tracce caricate dal 20/12/2026): le modifiche partono da qui */
  eles?: number[];
  /** Ora (ms) di ogni punto di `latlngs`, se il GPX le ha */
  times?: (number | undefined)[];
  /** Com'era prima di «Ripara»: «Annulla» la rimette anche dopo aver chiuso l'app */
  beforeRepair?: LoadedTrack;
  /** Quote già controllate con rilievo e cime (`services/trackElevation.ts`): non si rifà */
  elesChecked?: boolean;
  /** Punti dentro il GPX: letti dal file o aggiunti dalla scheda di un punto. Si salvano e si esportano con la traccia */
  waypoints?: POI[];
  /** Quello che il file dice del percorso */
  info?: GpxInfo;
  /** Tappe del pianificatore da cui è nata: valgono finché la linea è quella (`key`, utils/routeMarks.ts).
   *  marks: km e secondi a ogni tappa, per le ore di passaggio e la notte. segments: fondo e difficoltà, per i colori del profilo */
  plan?: { stops: TourWaypoint[]; loop: boolean; key: string; marks?: Marks; segments?: ComputedTourRoute['segments'] };
}

/** desc: testo semplice; type: attività com'è scritta nel file; link: pagina del percorso */
export interface GpxInfo { desc?: string; type?: string; link?: string }

// --- [MODULAR FEATURE 1 & 4] GPX WEATHER WATCH & TARGET LOCK INTERFACES ---
export interface GpxWeatherCheckpoint {
  label: 'Partenza' | 'Quota Max' | 'Arrivo';
  /** Solo con una notte in mezzo: primo o secondo giorno */
  day?: number;
  pointIndex: number;
  lat: number;
  lng: number;
  ele: number;
  temp: number;
  windSpeed: number;
  windGusts: number;
  weatherCode: number;
  night?: boolean;
  precipProb: number;
  passageTime?: string;
}

export interface GpxWeatherWatchData {
  trackId: string;
  freezingLevel: number;
  departureDate: string;
  departureTime: string;
  /** Durata usata per gli orari di passaggio: se la traccia o l'andatura cambia si rifà */
  tripSeconds?: number;
  /** Notte usata per gli orari: tolta o spostata, si rifà */
  night?: string;
  /** Quando è stata scaricata (ms) */
  savedAt?: number;
  checkpoints: GpxWeatherCheckpoint[];
  alerts: { level: 'danger' | 'warn' | 'ok'; message: string }[];
}

export interface TargetLockPoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  altitude: number | null;
  originLat?: number;
  originLng?: number;
  originAltitude?: number | null;
  originName?: string;
}

// Tavolozza multi-traccia ad alto contrasto outdoor (supporta tracce GPX multiple senza limite di 2)
export const TRACK_COLORS = ['#ea580c', '#d946ef', '#06b6d4', '#10b981', '#eab308', '#3b82f6', '#f43f5e', '#a855f7'];

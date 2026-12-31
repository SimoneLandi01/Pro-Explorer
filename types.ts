
export enum POIType {
  BIVOUAC = 'Bivacco',
  FOUNTAIN = 'Fontana',
  REFUGE = 'Rifugio',
  PICNIC = 'Area Picnic',
  VIEWPOINT = 'Punto Panoramico'
}

export enum Exposure {
  NORTH = 'Nord',
  SOUTH = 'Sud',
  EAST = 'Est',
  WEST = 'Ovest',
  VARIOUS = 'Vario'
}

export enum SignalStrength {
  NONE = '/',
  LOW = 'H+',
  MEDIUM = '3G',
  HIGH = '4G',
  EXCELLENT = '5G'
}

export interface POI {
  id: string;
  name: string;
  type: POIType;
  altitude: number;
  coordinates: { lat: number; lng: number };
  /** Verso dove guarda il versante, dal rilievo. undefined: non ancora calcolato (non «quasi piano», che è VARIOUS).
   *  Il campo `exposure` dei punti salvati fino alla 1.9.20 non conta: era sempre «Vario» o «Sud» */
  aspect?: Exposure;
  signal: SignalStrength;
  hasWater?: boolean;      // undefined: OSM non lo indica (non vuol dire che manca)
  drinkable?: boolean;     // acqua potabile qui, detto da OSM: una sorgente senza indicazione non basta
  hasRoof: boolean;
  hasElectricity: boolean;
  hasFireplace?: boolean;  // come hasWater
  /** Che acqua è, come sulla mappa (utils/water.ts). Manca nei punti salvati prima della 1.9.36 */
  waterKind?: 'drinking' | 'fountain' | 'spring';
  description: string;
  imageUrl: string;
  
  // Extended OSM Data
  capacity?: number;       // Number of beds/seats
  operator?: string;       // e.g. "CAI Torino"
  website?: string;        // URL
  access?: string;         // e.g. "yes", "private", "permit"
  fee?: boolean;           // true if paid
  /** Rifugi e bivacchi, come scritti in OpenStreetMap (docs/info-disponibili.md) */
  cost?: string;           // fee: «yes», «no», «donation»
  phone?: string;          // più numeri separati da «;»
  email?: string;
  hours?: string;          // opening_hours
  winterRoom?: string;
  reservation?: string;
  mattress?: string;
  shower?: string;
  material?: string;       // e.g. "stone", "wood"
  
  // New enrichments
  wikipediaLink?: string;  // Link to wikipedia article
  hikingDifficulty?: string; // T1, T2, etc. (sac_scale)
  surfaceType?: string;    // grass, rock, etc.

  // User Data
  userNote?: string;       // Personal user comment/note
  isFree?: boolean;
  isOpen?: boolean;
  source?: string;
  dataDate?: string;       // data dei dati della fonte (ISO), mostrata nel dettaglio del punto

  // OsmAnd-style Search Metadata (opzionali, non alterano la logica POI pre-esistente)
  categoryLabel?: string;  // es. "Picco montuoso", "Ruscello", "Riserva naturale", "Valle", "Pensilina o ricovero", "Strada"
  locality?: string;       // es. "Castello Tesino"
  mapKind?: string;        // punti dentro un GPX: simbolo della goccia (peak, bench...), se non è uno dei cinque tipi
  osmSubkind?: 'peak' | 'saddle' | 'valley' | 'stream' | 'water' | 'reserve' | 'shelter' | 'bivouac' | 'refuge' | 'road' | 'fountain' | 'place';
}

export interface HourlyForecast {
  time: string;
  temp: number;
  conditionCode: number;
  precipProb: number | null; // null: il servizio non l'ha dato
  windSpeed: number;
  /** Ora di buio: icona con la luna. */
  night: boolean;
  /** null: il servizio non l'ha dato */
  windGusts?: number | null;
  freezingLevel?: number | null;
  /** Neve fresca dell'ora, cm */
  snowfall?: number | null;
}

/** Un giorno di previsione; oggi comincia dall'ora attuale */
export interface DayForecast {
  /** AAAA-MM-GG */
  date: string;
  min: number;
  max: number;
  /** Il tempo più brutto tra le 6 e le 21 */
  conditionCode: number;
  precipProb: number | null;
  snowfall: number | null;
  hours: HourlyForecast[];
}

export interface HourlyForecastData {
  time: string;
  temp: string;
  condition: string;
}

export interface LiveConditions {
  temperature: string;
  feels_like: string; 
  condition: string;
  wind: string;
  humidity: string;   
  pressure: string;   
  uv_index: string;   
  visibility: string; 
  sunrise: string;
  sunset: string;
  hourly_forecast: HourlyForecastData[]; 
  connectivity_info: {
    type: string; 
    strength: number; 
    description: string;
  };
  snow_ice_alert: boolean;
  summary: string;
}

export interface Trail {
  id: string;
  name: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  lengthKm: number;
  gainM: number;
  duration: string;
}

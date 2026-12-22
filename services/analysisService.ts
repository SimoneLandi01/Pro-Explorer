
import { POI, Exposure, SignalStrength, HourlyForecast } from '../types.ts';
import { computeSolarTimes, isNightAt } from '../utils/geo.ts';

// Config
const ELEVATION_API = 'https://api.open-meteo.com/v1/elevation';
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';
const AIR_QUALITY_API = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export interface GeoAnalysis {
  exposure: string;
  terrainType: string; // Cresta, Valle, Versante
  signalEstimate: {
    level: SignalStrength;
    reason: string;
  };
  aqi: number; // European AQI (0-100+)
  weather: {
    temp: number;
    apparentTemp: number;
    conditionCode: number;
    windSpeed: number;
    windGusts: number; // Raffiche
    windDirection: number;
    windDirText: string;
    humidity: number;
    pressure: number;
    visibility: number; // metri
    precipProb: number;
    uvIndex: number;
    cloudCover: number; // % nuvole
    snowDepth: number; // metri
    isSnowing: boolean;
    dewPoint: number; // Punto di rugiada
    freezingLevel: number; // Zero termico
    sunrise: string;
    sunset: string;
    description: string;
    night: boolean; // ora di buio: icona con la luna
    hourly: HourlyForecast[]; // New Hourly Data
    /** Solo per la previsione salvata (senza rete): quando è stata scaricata e, se è di un punto vicino, a che distanza. */
    savedAt?: number;
    savedKm?: number;
  } | null;
  /** C'era una previsione salvata, ma non copre più l'ora attuale: quando era stata scaricata. */
  expiredWeatherAt?: number;
}

// --- METEO SALVATO ---
// Si salva la previsione oraria intera (3 giorni): senza rete si mostra il valore previsto per l'ora
// attuale, non quello di quando è stata scaricata, e sempre con la data (savedAt).
const CACHE_KEY = 'mountpro_geo_analysis_cache_v2';
const OLD_CACHE_KEY = 'mountpro_geo_analysis_cache_v1'; // senza data né ore complete: si butta
const MAX_SAVED_POINTS = 40;
const MAX_SAVED_KM = 5;        // oltre, il meteo di un altro punto non si usa
const SAME_PLACE_KM = 0.15;    // forma del terreno e segnale valgono solo per lo stesso punto

type Physics = Pick<GeoAnalysis, 'exposure' | 'terrainType' | 'signalEstimate'>;
interface SavedPoint {
  ts: number;
  aqi: number;
  physics: Physics | null;
  forecast: { hourly: any; daily: any };
}

const readSaved = (): Record<string, SavedPoint> => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
  } catch {
    return {};
  }
};

const savePoint = (lat: number, lng: number, point: SavedPoint) => {
  try {
    localStorage.removeItem(OLD_CACHE_KEY);
    const map = readSaved();
    map[`${lat.toFixed(3)},${lng.toFixed(3)}`] = point;
    Object.keys(map)
      .sort((a, b) => map[b].ts - map[a].ts)
      .slice(MAX_SAVED_POINTS)
      .forEach(k => delete map[k]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    /* memoria piena: il meteo resta solo in questa sessione */
  }
};

/** I punti salvati entro MAX_SAVED_KM, dal più vicino. */
const savedNear = (lat: number, lng: number): { km: number; point: SavedPoint }[] =>
  Object.entries(readSaved())
    .map(([key, point]) => {
      const [kLat, kLng] = key.split(',').map(Number);
      const km = Math.hypot((lat - kLat) * 111.32, (lng - kLng) * 111.32 * Math.cos((lat * Math.PI) / 180));
      return { km, point };
    })
    .filter(x => x.km <= MAX_SAVED_KM)
    .sort((a, b) => a.km - b.km);

const pad = (n: number) => String(n).padStart(2, '0');

/** Il meteo dell'ora indicata, preso dalla previsione oraria. null se la previsione non copre quell'ora. */
export const weatherFromForecast = (forecast: { hourly: any; daily: any }, now: Date, lat: number, lng: number): GeoAnalysis['weather'] => {
  const { hourly: h, daily } = forecast;
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const i = h?.time?.indexOf(`${day}T${pad(now.getHours())}:00`) ?? -1;
  if (i < 0 || h.temperature_2m?.[i] == null) return null;
  const d = Math.max(0, daily?.time?.indexOf(day) ?? 0);
  const at = (key: string): number => h[key]?.[i] ?? 0;

  const hourly: HourlyForecast[] = [];
  for (let k = i; k < Math.min(i + 24, h.time.length); k++) {
    hourly.push({
      time: h.time[k].split('T')[1].substring(0, 5),
      temp: h.temperature_2m[k],
      conditionCode: h.weather_code[k],
      precipProb: h.precipitation_probability[k],
      windSpeed: h.wind_speed_10m[k],
      night: isNightAt(lat, lng, new Date(h.time[k])),
    });
  }
  const sun = computeSolarTimes(lat, lng, now);
  return {
    temp: at('temperature_2m'),
    apparentTemp: at('apparent_temperature'),
    conditionCode: at('weather_code'),
    windSpeed: at('wind_speed_10m'),
    windGusts: at('wind_gusts_10m'),
    windDirection: at('wind_direction_10m'),
    windDirText: getWindDirection(at('wind_direction_10m')),
    humidity: at('relative_humidity_2m'),
    pressure: at('surface_pressure'),
    visibility: at('visibility'),
    precipProb: at('precipitation_probability'),
    uvIndex: daily?.uv_index_max?.[d] || 0,
    snowDepth: at('snow_depth'),
    isSnowing: at('snowfall') > 0,
    cloudCover: at('cloud_cover'),
    dewPoint: at('dew_point_2m'),
    freezingLevel: at('freezing_level_height'),
    sunrise: sun.sunrise,
    sunset: sun.sunset,
    night: isNightAt(lat, lng, now),
    description: getWeatherDescription(at('weather_code')),
    hourly,
  };
};

const getWeatherDescription = (code: number): string => {
  if (code === 0) return "Cielo sereno";
  if (code <= 3) return "Nuvolosità variabile";
  if (code <= 48) return "Nebbia o nubi basse";
  if (code <= 67) return "Pioggia";
  if (code <= 77) return "Neve o nevischio";
  if (code >= 95) return "Temporali";
  return "Variabile";
};

const getWindDirection = (degrees: number): string => {
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const index = Math.round(degrees / 45) % 8;
    return directions[index];
};

const HOURLY_FIELDS = [
  'temperature_2m', 'apparent_temperature', 'weather_code', 'precipitation_probability', 'wind_speed_10m',
  'wind_direction_10m', 'wind_gusts_10m', 'relative_humidity_2m', 'surface_pressure', 'visibility',
  'cloud_cover', 'dew_point_2m', 'snow_depth', 'snowfall', 'freezing_level_height',
].join(',');

// Al massimo 8 secondi: con poco segnale si passa ai dati salvati invece di restare in attesa
const getJson = async (url: string): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

// Esposizione e forma del terreno da 5 quote: centro, nord, sud, est, ovest (a circa 110 m)
const physicsFromElevations = (eles: number[]): Physics => {
  const [c, n, s, e, w] = eles;
  let exposure = Exposure.VARIOUS;
  let maxDrop = -Infinity;
  // Il versante guarda verso il lato più basso
  if (c - n > maxDrop) { maxDrop = c - n; exposure = Exposure.NORTH; }
  if (c - s > maxDrop) { maxDrop = c - s; exposure = Exposure.SOUTH; }
  if (c - e > maxDrop) { maxDrop = c - e; exposure = Exposure.EAST; }
  if (c - w > maxDrop) { maxDrop = c - w; exposure = Exposure.WEST; }
  if (Math.abs(n - s) < 5 && Math.abs(e - w) < 5) exposure = Exposure.VARIOUS;

  let terrainType = 'Versante';
  let level = SignalStrength.MEDIUM;
  let reason = 'Versante aperto, senza ostacoli vicini.';
  const diff = c - (n + s + e + w) / 4;
  if (diff > 10) {
    terrainType = 'Cresta / Vetta';
    level = SignalStrength.HIGH;
    reason = 'Punto alto, senza ostacoli intorno.';
  } else if (diff < -10) {
    terrainType = 'Conca / Valle Stretta';
    level = SignalStrength.NONE;
    reason = 'Conca o valle stretta: i monti coprono il segnale.';
  } else if (maxDrop > 15) {
    terrainType = 'Versante Aperto';
    reason = `Esposto a ${exposure}, segnale dipendente dalla valle.`;
  }
  return { exposure, terrainType, signalEstimate: { level, reason } };
};

const UNKNOWN_PHYSICS: Physics = {
  exposure: Exposure.VARIOUS,
  terrainType: 'Non disponibile senza rete',
  signalEstimate: {
    level: SignalStrength.LOW,
    reason: 'Senza rete non si può stimare.',
  },
};

/** Meteo, qualità dell'aria e forma del terreno di un punto. Quello che non arriva dalla rete viene dai dati salvati. */
export const analyzeLocationPhysics = async (lat: number, lng: number): Promise<GeoAnalysis> => {
  const o = 0.001;
  const lats = [lat, lat + o, lat - o, lat, lat].join(',');
  const lngs = [lng, lng, lng, lng + o, lng - o].join(',');
  const online = typeof navigator === 'undefined' || navigator.onLine;
  const ask = (url: string): Promise<any> => (online ? getJson(url).catch(() => null) : Promise.resolve(null));

  // Ogni servizio per conto suo: se manca la qualità dell'aria, il meteo si vede lo stesso
  const [ele, forecast, air] = await Promise.all([
    ask(`${ELEVATION_API}?latitude=${lats}&longitude=${lngs}`),
    ask(`${WEATHER_API}?latitude=${lat}&longitude=${lng}&hourly=${HOURLY_FIELDS}&daily=uv_index_max&forecast_days=3&timezone=auto`),
    ask(`${AIR_QUALITY_API}?latitude=${lat}&longitude=${lng}&current=european_aqi`),
  ]);

  const now = new Date();
  const near = savedNear(lat, lng);
  const physics: Physics | null =
    Array.isArray(ele?.elevation) && ele.elevation.length === 5
      ? physicsFromElevations(ele.elevation)
      : near.find(x => x.km <= SAME_PLACE_KM && x.point.physics)?.point.physics ?? null;

  const live = forecast?.hourly ? weatherFromForecast(forecast, now, lat, lng) : null;
  if (live) {
    const aqi = air?.current?.european_aqi || 0;
    savePoint(lat, lng, { ts: now.getTime(), aqi, physics, forecast: { hourly: forecast.hourly, daily: forecast.daily } });
    return { ...(physics ?? UNKNOWN_PHYSICS), aqi, weather: live };
  }

  // Senza rete: la previsione salvata più vicina che copre ancora l'ora attuale
  for (const { km, point } of near) {
    const saved = weatherFromForecast(point.forecast, now, lat, lng);
    if (!saved) continue;
    return {
      ...(physics ?? UNKNOWN_PHYSICS),
      aqi: point.aqi,
      weather: { ...saved, savedAt: point.ts, savedKm: km > 1 ? Math.round(km) : undefined },
    };
  }
  return { ...(physics ?? UNKNOWN_PHYSICS), aqi: 0, weather: null, expiredWeatherAt: near[0]?.point.ts };
};

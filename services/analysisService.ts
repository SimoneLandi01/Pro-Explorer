
import { POI, Exposure, DayForecast, HourlyForecast } from '../types.ts';
import { computeSolarTimes, isNightAt } from '../utils/geo.ts';
import { aspectCross, aspectOf } from '../utils/aspect.ts';
import { hourSky, weatherDescription } from '../utils/weatherText.ts';
import { ASPECT_NAMES } from './aspectService.ts';
import { isOnline } from './network.ts';
import { fetchAltitudes } from './osmService.ts';
import { loadPlaces } from './weatherPlaces.ts';

// Config
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';
const AIR_QUALITY_API = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export interface GeoAnalysis {
  exposure: string;
  terrainType: string; // Cresta, Valle, Versante
  aqi: number | null; // European AQI (0-100+); null: non disponibile, da non confondere con aria perfetta
  weather: {
    temp: number;
    // null: il servizio non ha dato il valore, si mostra «–»
    apparentTemp: number | null;
    conditionCode: number;
    windSpeed: number;
    windGusts: number | null; // Raffiche
    windDirection: number | null;
    windDirText: string;
    humidity: number | null;
    pressure: number | null;
    visibility: number | null; // metri
    precipProb: number | null;
    uvIndex: number | null; // massimo del giorno
    cloudCover: number | null; // % nuvole
    snowDepth: number | null; // metri
    isSnowing: boolean;
    dewPoint: number | null; // Punto di rugiada
    freezingLevel: number | null; // Zero termico
    sunrise: string;
    sunset: string;
    description: string;
    night: boolean; // ora di buio: icona con la luna
    hourly: HourlyForecast[]; // New Hourly Data
    /** I giorni della previsione, da oggi: con dati salvati sono quelli che restano */
    days: DayForecast[];
    /** Solo per la previsione salvata (senza rete): quando è stata scaricata e, se è di un punto vicino, a che distanza. */
    savedAt?: number;
    savedKm?: number;
  } | null;
  /** C'era una previsione salvata, ma non copre più l'ora attuale: quando era stata scaricata. */
  expiredWeatherAt?: number;
}

// --- METEO SALVATO ---
// Si salva la previsione oraria intera (FORECAST_DAYS giorni): senza rete si mostra il valore previsto per l'ora
// attuale, non quello di quando è stata scaricata, e sempre con la data (savedAt).
const CACHE_KEY = 'mountpro_geo_analysis_cache_v2';
const OLD_CACHE_KEY = 'mountpro_geo_analysis_cache_v1'; // senza data né ore complete: si butta
/** Scelta del proprietario, 31/12/2026 (docs/info-disponibili.md) */
const FORECAST_DAYS = 7;
const MAX_SAVED_POINTS = 40;
const MAX_SAVED_KM = 5;        // oltre, il meteo di un altro punto non si usa
const SAME_PLACE_KM = 0.15;    // forma del terreno e segnale valgono solo per lo stesso punto

type Physics = Pick<GeoAnalysis, 'exposure' | 'terrainType'>;
interface SavedPoint {
  ts: number;
  aqi: number | null;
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

const pointKey = (p: { lat: number; lng: number }) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

/** false: memoria piena, valgono ancora i punti di prima */
const savePoints = (points: Record<string, SavedPoint>): boolean => {
  try {
    localStorage.removeItem(OLD_CACHE_KEY);
    const map = { ...readSaved(), ...points };
    // I posti scelti per il meteo non si buttano mai per far spazio ai punti toccati sulla mappa
    const keep = new Set(loadPlaces().map(pointKey));
    Object.keys(map)
      .filter(k => !keep.has(k))
      .sort((a, b) => map[b].ts - map[a].ts)
      .slice(MAX_SAVED_POINTS)
      .forEach(k => delete map[k]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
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

/** Quando è stata scaricata la previsione salvata più vicina a questo punto; null se non ce n'è */
export const savedForecastAt = (lat: number, lng: number): number | null => savedNear(lat, lng)[0]?.point.ts ?? null;

const pad = (n: number) => String(n).padStart(2, '0');

/** Il meteo dell'ora indicata, preso dalla previsione oraria. null se la previsione non copre quell'ora. */
export const weatherFromForecast = (forecast: { hourly: any; daily: any }, now: Date, lat: number, lng: number): GeoAnalysis['weather'] => {
  const { hourly: h, daily } = forecast;
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const i = h?.time?.indexOf(`${day}T${pad(now.getHours())}:00`) ?? -1;
  if (i < 0 || h.temperature_2m?.[i] == null) return null;
  // Risposta incompleta del servizio: meglio nessuna previsione che una rotta
  if (![h.weather_code, h.precipitation_probability, h.wind_speed_10m].every(Array.isArray)) return null;
  const d = Math.max(0, daily?.time?.indexOf(day) ?? 0);
  // Raffiche, probabilità e codice di pioggia sono dell'ora PRIMA di quella scritta: per l'ora che comincia si legge la riga dopo
  const skyAt = (k: number) => hourSky(h.weather_code[k] ?? null, h.weather_code[k + 1]);
  const sky = skyAt(i);
  if (sky === null) return null;
  const during = (key: string): number | null => h[key]?.[i + 1] ?? null;
  const at = (key: string): number | null => h[key]?.[i] ?? null; // mai 0: sembrerebbe un valore vero

  const hour = (k: number, code: number): HourlyForecast => ({
    time: h.time[k].split('T')[1].substring(0, 5),
    temp: h.temperature_2m[k],
    conditionCode: code,
    precipProb: h.precipitation_probability[k + 1] ?? null,
    windSpeed: h.wind_speed_10m[k],
    night: isNightAt(lat, lng, new Date(h.time[k])),
    windGusts: h.wind_gusts_10m?.[k + 1] ?? null,
    freezingLevel: h.freezing_level_height?.[k] ?? null,
    snowfall: h.snowfall?.[k + 1] ?? null,
  });
  const hourly: HourlyForecast[] = [];
  for (let k = i; k < Math.min(i + 24, h.time.length); k++) hourly.push(hour(k, skyAt(k) ?? sky));
  // Giorni: solo ore con dati veri, le ultime della previsione possono mancare
  const byDay = new Map<string, HourlyForecast[]>();
  for (let k = i; k < h.time.length; k++) {
    const code = skyAt(k), date = h.time[k].split('T')[0];
    if (code !== null && h.temperature_2m[k] != null) byDay.set(date, [...(byDay.get(date) ?? []), hour(k, code)]);
  }
  const most = (values: (number | null | undefined)[]) => { const v = values.filter((x): x is number => x != null); return v.length ? v : null; };
  const days: DayForecast[] = [...byDay].map(([date, hours]) => {
    const temps = hours.map(x => x.temp), light = hours.filter(x => x.time >= '06:00' && x.time <= '21:00');
    const prob = most(hours.map(x => x.precipProb)), snow = most(hours.map(x => x.snowfall));
    return {
      date, hours, min: Math.min(...temps), max: Math.max(...temps),
      conditionCode: Math.max(...(light.length ? light : hours).map(x => x.conditionCode)),
      precipProb: prob && Math.max(...prob), snowfall: snow && snow.reduce((a, b) => a + b, 0),
    };
  });
  const sun = computeSolarTimes(lat, lng, now);
  return {
    temp: at('temperature_2m'),
    apparentTemp: at('apparent_temperature'),
    conditionCode: sky,
    windSpeed: at('wind_speed_10m'),
    windGusts: during('wind_gusts_10m'),
    windDirection: at('wind_direction_10m'),
    windDirText: getWindDirection(at('wind_direction_10m')),
    humidity: at('relative_humidity_2m'),
    pressure: at('surface_pressure'),
    visibility: at('visibility'),
    precipProb: during('precipitation_probability'),
    uvIndex: daily?.uv_index_max?.[d] ?? null,
    snowDepth: at('snow_depth'),
    isSnowing: during('snowfall') > 0,
    cloudCover: at('cloud_cover'),
    dewPoint: at('dew_point_2m'),
    freezingLevel: at('freezing_level_height'),
    sunrise: sun.sunrise,
    sunset: sun.sunset,
    night: isNightAt(lat, lng, now),
    description: weatherDescription(sky),
    hourly,
    days,
  };
};

const getWindDirection = (degrees: number | null): string => {
    if (degrees === null) return '';
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const index = Math.round(degrees / 45) % 8;
    return directions[index];
};

const HOURLY_FIELDS = [
  'temperature_2m', 'apparent_temperature', 'weather_code', 'precipitation_probability', 'wind_speed_10m',
  'wind_direction_10m', 'wind_gusts_10m', 'relative_humidity_2m', 'surface_pressure', 'visibility',
  'cloud_cover', 'dew_point_2m', 'snow_depth', 'snowfall', 'freezing_level_height',
].join(',');

// Un punto, oppure più punti separati da virgole: in quel caso la risposta è un elenco nello stesso ordine
const forecastUrl = (lat: number | string, lng: number | string) =>
  `${WEATHER_API}?latitude=${lat}&longitude=${lng}&hourly=${HOURLY_FIELDS}&daily=uv_index_max&forecast_days=${FORECAST_DAYS}&timezone=auto`;
const airUrl = (lat: number | string, lng: number | string) => `${AIR_QUALITY_API}?latitude=${lat}&longitude=${lng}&current=european_aqi`;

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

// Esposizione e forma del terreno dalle 5 quote di aspectCross
const physicsFromElevations = (eles: number[]): Physics => {
  const [c, n, s, e, w] = eles;
  const { code, drop: maxDrop } = aspectOf(eles);

  let terrainType = 'Versante';
  const diff = c - (n + s + e + w) / 4;
  if (diff > 10) {
    terrainType = 'Cresta / Vetta';
  } else if (diff < -10) {
    terrainType = 'Conca / Valle Stretta';
  } else if (maxDrop > 15) {
    terrainType = 'Versante Aperto';
  }
  return { exposure: ASPECT_NAMES[code], terrainType };
};

const UNKNOWN_PHYSICS: Physics = {
  exposure: Exposure.VARIOUS,
  terrainType: 'Non disponibile senza rete',
};

/** Meteo, qualità dell'aria e forma del terreno di un punto. Quello che non arriva dalla rete viene dai dati salvati. */
export const analyzeLocationPhysics = async (lat: number, lng: number): Promise<GeoAnalysis> => {
  const cross = aspectCross(lat, lng);
  const online = isOnline();
  const ask = (url: string): Promise<any> => (online ? getJson(url).catch(() => null) : Promise.resolve(null));

  // Ogni servizio per conto suo: se manca la qualità dell'aria, il meteo si vede lo stesso
  const [ele, forecast, air] = await Promise.all([
    // Al massimo 8 secondi: un rilievo lento non deve nascondere il meteo già arrivato
    Promise.race([fetchAltitudes(cross), new Promise<null[]>(done => setTimeout(() => done(cross.map(() => null)), 8000))]),
    ask(forecastUrl(lat, lng)),
    ask(airUrl(lat, lng)),
  ]);

  const now = new Date();
  const near = savedNear(lat, lng);
  const physics: Physics | null =
    ele.every(e => e !== null)
      ? physicsFromElevations(ele as number[])
      : near.find(x => x.km <= SAME_PLACE_KM && x.point.physics)?.point.physics ?? null;

  const live = forecast?.hourly ? weatherFromForecast(forecast, now, lat, lng) : null;
  if (live) {
    const aqi = air?.current?.european_aqi ?? near.find(x => x.km <= SAME_PLACE_KM)?.point.aqi ?? null;
    savePoints({ [pointKey({ lat, lng })]: { ts: now.getTime(), aqi, physics, forecast: { hourly: forecast.hourly, daily: forecast.daily } } });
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
  return { ...(physics ?? UNKNOWN_PHYSICS), aqi: null, weather: null, expiredWeatherAt: near[0]?.point.ts };
};

// --- POSTI DEL METEO (services/weatherPlaces.ts) ---
type LatLng = { lat: number; lng: number };
/** Una previsione scaricata da meno di mezz'ora è ancora buona: riaprire il pannello non la riscarica */
const FRESH_MS = 30 * 60_000;

/** Il meteo di adesso di ogni posto, dalla sua previsione salvata. null se non c'è o non copre più quest'ora. */
export const savedWeatherFor = (places: LatLng[]): (NonNullable<GeoAnalysis['weather']> & { savedAt: number } | null)[] => {
  const saved = places.length ? readSaved() : {}, now = new Date();
  return places.map(p => {
    const point = saved[pointKey(p)];
    const weather = point && weatherFromForecast(point.forecast, now, p.lat, p.lng);
    return weather ? { ...weather, savedAt: point.ts } : null;
  });
};

/** full: arrivate, ma il telefono non ha spazio per tenerle senza rete */
export type PlacesRefresh = 'saved' | 'full' | 'none';
let refreshing: { places: string; done: Promise<PlacesRefresh> } | null = null;

/** Riscarica in una richiesta sola le previsioni vecchie. Chi la chiede mentre è già in corso aspetta quella. */
export const refreshPlacesWeather = async (places: LatLng[]): Promise<PlacesRefresh> => {
  if (!places.length || !isOnline()) return 'none';
  const saved = readSaved();
  const stale = places.filter(p => !(Math.abs(Date.now() - saved[pointKey(p)]?.ts) < FRESH_MS));
  if (!stale.length) return 'none';
  const key = stale.map(pointKey).join(' ');
  if (refreshing?.places !== key) {
    const mine = { places: key, done: downloadPlaces(stale).finally(() => { if (refreshing === mine) refreshing = null; }) };
    refreshing = mine;
  }
  return refreshing!.done;
};

const downloadPlaces = async (places: LatLng[]): Promise<PlacesRefresh> => {
  const lats = places.map(p => p.lat).join(','), lngs = places.map(p => p.lng).join(',');
  const [forecasts, airs] = (await Promise.all([forecastUrl(lats, lngs), airUrl(lats, lngs)].map(url => getJson(url).catch(() => null))))
    .map(answer => (Array.isArray(answer) ? answer : [answer]));
  // Riletti ora: durante l'attesa il meteo aperto può aver salvato lo stesso punto
  const saved = readSaved(), now = new Date();
  const fresh: Record<string, SavedPoint> = {};
  places.forEach((p, i) => {
    const forecast = { hourly: forecasts[i]?.hourly, daily: forecasts[i]?.daily };
    if (!weatherFromForecast(forecast, now, p.lat, p.lng)) return; // incompleta: resta la previsione di prima
    const old = saved[pointKey(p)];
    fresh[pointKey(p)] = { ts: now.getTime(), aqi: airs[i]?.current?.european_aqi ?? old?.aqi ?? null, physics: old?.physics ?? null, forecast };
  });
  if (!Object.keys(fresh).length) return 'none';
  return savePoints(fresh) ? 'saved' : 'full';
};

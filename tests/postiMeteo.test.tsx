// Richiesta 13: posti del meteo, elenco a parte dai preferiti. Una richiesta sola per tutti, previsione tenuta per quando manca la rete.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { hitDetail } from '../components/PlaceSearch';
import WeatherPanel from '../components/WeatherPanel';
import { refreshPlacesWeather, savedWeatherFor } from '../services/analysisService';
import { searchedPart } from '../services/nameIndex';
import { agoText } from '../components/SavedWeatherNote';
import { loadPlaces, MAX_PLACES, parsePlaces, placeName, savePlaces } from '../services/weatherPlaces';

const CANAZEI = { name: 'Canazei', lat: 46.477, lng: 11.771 }, PORDOI = { name: 'Passo Pordoi', lat: 46.487, lng: 11.813 };
const NOW = new Date(2026, 11, 29, 10, 20);
const store = new Map<string, string>();
const CACHE = 'mountpro_geo_analysis_cache_v2';

/** Previsione di oggi con la stessa temperatura a tutte le ore */
const forecast = (temp: number) => ({
  hourly: {
    time: Array.from({ length: 24 }, (_, i) => `2026-12-29T${String(i).padStart(2, '0')}:00`),
    temperature_2m: Array(24).fill(temp), weather_code: Array(24).fill(0), precipitation_probability: Array(24).fill(0), wind_speed_10m: Array(24).fill(5),
  },
  daily: { time: ['2026-12-29'], uv_index_max: [1] },
});
const answer = (body: unknown) => ({ ok: true, json: async () => body });
const panel = (target: object | null) => renderToStaticMarkup(
  <WeatherPanel avalanche={{ set: null, regions: null, loading: false, error: null, refresh() {}, open() {} }} isWeatherPanelOpen areaWeatherInfo={null} isLoadingAreaWeather={false} setIsWeatherPanelOpen={() => {}} handleOpenWeatherPanel={() => {}} weatherSearching={false} setWeatherSearching={() => {}}
    mapRef={{ current: { getCenter: () => ({ lat: 45, lng: 10 }) } }} weatherTarget={target as any} />);

beforeEach(() => {
  store.clear();
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('elenco', () => {
  it('si salva e si rilegge; un elenco rovinato non blocca niente', () => {
    savePlaces([CANAZEI, PORDOI]); expect(loadPlaces()).toEqual([CANAZEI, PORDOI]);
    store.set('mountpro_weather_places_v1', '{rotto'); expect(loadPlaces()).toEqual([]);
  });
  it('dal backup passano solo le voci intere, senza doppioni e fino al massimo', () => {
    const near = { name: 'Canazei bis', lat: CANAZEI.lat + 0.0005, lng: CANAZEI.lng };
    expect(parsePlaces([CANAZEI, near, null, { name: '', lat: 46, lng: 11 }, { name: 'x', lat: '46', lng: 11 }, { name: 'y', lat: 460, lng: 11 }, PORDOI])).toEqual([CANAZEI, PORDOI]);
    expect(parsePlaces(Array.from({ length: 30 }, (_, i) => ({ name: `p${i}`, lat: 45 + i / 10, lng: 11 })))).toHaveLength(MAX_PLACES);
    expect(parsePlaces('niente')).toEqual([]);
  });
  it('memoria piena: lo dice invece di far credere che sia salvato', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} });
    expect(savePlaces([CANAZEI])).toBe(false);
  });
});

it('di un nome in tre lingue resta quella cercata', () => {
  const name = 'Jouf de Pordoi - Passo Pordoi - Pordoijoch';
  expect(searchedPart(name, 'passo pordoi')).toBe('Passo Pordoi'); expect(searchedPart(name, 'pordoij')).toBe('Pordoijoch');
  expect(searchedPart(name, 'pordoi passo')).toBe(name); expect(searchedPart('Canazei', 'cana')).toBe('Canazei');
});

it('nella ricerca due luoghi con lo stesso nome si distinguono per tipo, quota e paese', () => {
  expect(hitDetail({ name: 'Sella', kind: 'saddle', lat: 46, lng: 11, ele: 2214, locality: 'Canazei' })).toBe('Passo montano · 2214 m · Canazei');
  expect(hitDetail({ name: 'Sella', kind: 'village', lat: 46, lng: 11, ele: 0, locality: 'Sella' })).toBe('Paese');
});

it('due punti senza nome si distinguono per il paese vicino', () => {
  expect(placeName({ name: 'Rifugio Viel dal Pan' }, 'Canazei')).toBe('Rifugio Viel dal Pan');
  expect(placeName({ name: 'Cima', unnamed: true }, 'Canazei')).toBe('Cima vicino a Canazei');
  expect(placeName({ name: 'Canazei', unnamed: true }, 'Canazei')).toBe('Canazei');
  expect(placeName({}, 'Canazei')).toBe('Vicino a Canazei'); expect(placeName({}, '')).toBe('Punto sulla mappa');
});
it('«1 ora fa», non «1 ore fa»', () => {
  expect([59, 70, 100].map(m => agoText(NOW.getTime() - m * 60_000))).toEqual(['59 min fa', '1 ora fa', '2 ore fa']);
});

describe('previsioni', () => {
  it('una richiesta sola per tutti, ognuno riceve la sua', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url); return answer(url.includes('air-quality') ? [{ current: { european_aqi: 20 } }, {}] : [forecast(3), forecast(-7)]); });
    savePlaces([CANAZEI, PORDOI]);
    expect(await refreshPlacesWeather(loadPlaces())).toBe('saved');
    expect(urls).toHaveLength(2); // previsione e aria
    expect(urls[0]).toContain('latitude=46.477,46.487&longitude=11.771,11.813');
    expect(savedWeatherFor([CANAZEI, PORDOI]).map(w => w?.temp)).toEqual([3, -7]);
    // Ancora buone: riaprendo il pannello non si riscarica; dopo mezz'ora sì
    expect(await refreshPlacesWeather(loadPlaces())).toBe('none'); expect(urls).toHaveLength(2);
    vi.setSystemTime(NOW.getTime() + 31 * 60_000);
    expect(await refreshPlacesWeather(loadPlaces())).toBe('saved'); expect(urls).toHaveLength(4);
  });
  it('un posto solo: la risposta non è un elenco', async () => {
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? { current: { european_aqi: 20 } } : forecast(4)));
    expect(await refreshPlacesWeather([CANAZEI])).toBe('saved');
    expect(savedWeatherFor([CANAZEI])[0]?.temp).toBe(4);
  });
  it('senza rete o con il servizio fermo resta la previsione di prima; una scaduta non si mostra', async () => {
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? {} : forecast(4)));
    await refreshPlacesWeather([CANAZEI]);
    vi.setSystemTime(NOW.getTime() + 3 * 3600_000);
    vi.stubGlobal('fetch', async () => { throw new Error('rete'); });
    expect(await refreshPlacesWeather([CANAZEI])).toBe('none');
    expect(savedWeatherFor([CANAZEI])[0]).toMatchObject({ temp: 4, savedAt: NOW.getTime() });
    vi.setSystemTime(NOW.getTime() + 48 * 3600_000);
    expect(savedWeatherFor([CANAZEI])).toEqual([null]);
  });
  it('una risposta incompleta non sostituisce la previsione buona', async () => {
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? { current: { european_aqi: 45 } } : forecast(4)));
    await refreshPlacesWeather([CANAZEI]);
    vi.setSystemTime(NOW.getTime() + 40 * 60_000);
    const empty = forecast(9); empty.hourly.temperature_2m = Array(24).fill(null);
    const { weather_code: _, ...noCode } = forecast(9).hourly;
    for (const bad of [empty, { ...forecast(9), hourly: noCode }, { error: true, reason: 'x' }]) {
      vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? {} : bad));
      expect(await refreshPlacesWeather([CANAZEI])).toBe('none');
      expect(savedWeatherFor([CANAZEI])[0]).toMatchObject({ temp: 4, savedAt: NOW.getTime() });
    }
    // Aria non arrivata: resta il valore di prima, mai «0», che vuol dire aria perfetta
    vi.stubGlobal('fetch', async (url: string) => { if (url.includes('air-quality')) throw new Error('rete'); return answer(forecast(6)); });
    expect(await refreshPlacesWeather([CANAZEI])).toBe('saved');
    expect(Object.values(JSON.parse(store.get(CACHE)!) as Record<string, { aqi: number }>)[0].aqi).toBe(45);
    await refreshPlacesWeather([PORDOI]);
    expect(JSON.parse(store.get(CACHE)!)['46.487,11.813'].aqi).toBeNull();
  });
  it('memoria piena: lo dice, e chiedere due volte insieme fa una richiesta sola', async () => {
    let calls = 0;
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} });
    vi.stubGlobal('fetch', async (url: string) => { calls++; return answer(url.includes('air-quality') ? {} : forecast(4)); });
    expect(await Promise.all([refreshPlacesWeather([CANAZEI]), refreshPlacesWeather([CANAZEI])])).toEqual(['full', 'full']);
    expect(calls).toBe(2); // previsione e aria
  });
  it('i punti toccati sulla mappa non buttano via la previsione di un posto scelto', async () => {
    savePlaces([CANAZEI]);
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? {} : forecast(4)));
    await refreshPlacesWeather([CANAZEI]);
    vi.setSystemTime(NOW.getTime() + 60_000);
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? [] : Array(45).fill(forecast(9))));
    await refreshPlacesWeather(Array.from({ length: 45 }, (_, i) => ({ lat: 45 + i / 100, lng: 12 })));
    expect(Object.keys(JSON.parse(store.get(CACHE)!))).toHaveLength(41); // 40 punti più il posto
    expect(savedWeatherFor([CANAZEI])[0]?.temp).toBe(4);
  });
});

describe('pannello', () => {
  it('senza posti spiega come farne; il centro della mappa è acceso', () => {
    const html = panel({ lat: 45, lng: 10, onMap: true });
    expect(html).toContain('Centro della mappa'); expect(html).toContain('crei il tuo elenco'); expect(html).toContain('Aggiungi');
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Sulla mappa/);
  });
  it('un posto salvato mostra nome, temperatura e «Togli»', async () => {
    savePlaces([CANAZEI]);
    vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? {} : forecast(4)));
    await refreshPlacesWeather([CANAZEI]);
    let html = panel({ ...CANAZEI, onMap: false });
    expect(html).toMatch(/data-weather-place="true" aria-pressed="true"/); expect(html).toContain('4°'); expect(html).toContain('Togli'); expect(html).not.toContain('ore fa');
    vi.setSystemTime(NOW.getTime() + 5 * 3600_000);
    html = panel(CANAZEI); expect(html).toContain('5 ore fa'); // mai una temperatura vecchia senza la sua età
  });
  it('senza rete e senza previsione dice che serve la rete', () => {
    vi.stubGlobal('navigator', { onLine: false }); savePlaces([CANAZEI]);
    expect(panel(CANAZEI)).toContain('Serve la rete');
  });
});

it('difetto 164: Meteoblue apre il punto del meteo, non il centro della mappa', async () => {
  vi.stubGlobal('fetch', async (url: string) => answer(url.includes('air-quality') ? {} : forecast(4)));
  await refreshPlacesWeather([PORDOI]);
  const html = renderToStaticMarkup(
    <WeatherPanel avalanche={{ set: null, regions: null, loading: false, error: null, refresh() {}, open() {} }} isWeatherPanelOpen areaWeatherInfo={{ exposure: '', terrainType: '', aqi: 0, weather: savedWeatherFor([PORDOI])[0] }} isLoadingAreaWeather={false} setIsWeatherPanelOpen={() => {}} handleOpenWeatherPanel={() => {}} weatherSearching={false} setWeatherSearching={() => {}}
      mapRef={{ current: { getCenter: () => ({ lat: 45, lng: 10 }) } }} weatherTarget={PORDOI} />);
  expect(html).toContain('settimana/46.4870N11.8130E');
});

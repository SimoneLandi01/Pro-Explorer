// Richiesta 44, schermata Meteo: prima un'icona enorme spingeva in basso i dati, con sigle e inglese («Cop.», «AQI», «UV Index»)
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WeatherDays from '../components/WeatherDays';
import WeatherPanel from '../components/WeatherPanel';
import { weatherFromForecast } from '../services/analysisService';
import { cardWeather, iceRisk } from '../utils/mapPoint';
import { fmtMax, fmtNum } from '../utils/poiText';
import { airLevel, hourSky, uvLevel, weatherDescription } from '../utils/weatherText';

const NOW = new Date(2026, 11, 29, 10, 20), HOURS = 24;
const all = (value: unknown) => Array(HOURS).fill(value);
const essential = { time: Array.from({ length: HOURS }, (_, i) => `2026-12-29T${String(i).padStart(2, '0')}:00`), temperature_2m: all(-1.6), weather_code: all(3), precipitation_probability: all(35), wind_speed_10m: all(12.4) };
const rest = {
  apparent_temperature: all(-6.2), wind_direction_10m: all(225), wind_gusts_10m: all(38.5), relative_humidity_2m: all(71), surface_pressure: all(803.4), visibility: all(6300),
  cloud_cover: all(100), dew_point_2m: all(-5), snow_depth: all(0), freezing_level_height: all(1240),
};
const daily = { time: ['2026-12-29'], uv_index_max: [1.9] };
const read = (hourly: object, d: object = daily) => weatherFromForecast({ hourly, daily: d }, NOW, 46.48, 11.77);
const full = read({ ...essential, ...rest }), poor = read(essential, {});
const page = (more: object = {}) => renderToStaticMarkup(<WeatherPanel avalanche={{ set: null, regions: null, loading: false, error: null, refresh() {}, open() {} }} {...{
  isWeatherPanelOpen: true, areaWeatherInfo: { exposure: 'Sud', terrainType: '', aqi: 29, weather: full }, isLoadingAreaWeather: false, setIsWeatherPanelOpen: () => {}, handleOpenWeatherPanel: () => {},
  weatherSearching: false, setWeatherSearching: () => {}, mapRef: { current: null }, weatherTarget: { lat: 46.48, lng: 11.77, onMap: true }, ...more,
}} />);
/** Il valore scritto sotto un nome */
const value = (html: string, label: string) => new RegExp(`<dt[^>]*>${label}</dt><dd[^>]*>(.*?)</dd>`).exec(html.replace(/&#x27;/g, "'"))?.[1].trim();

beforeAll(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('navigator', { onLine: true });
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('parole', () => {
  it('difetto 174: rovesci di pioggia e di neve non sono «Variabile», il cielo tutto coperto non è «Nuvolosità variabile»', () => {
    expect([0, 1, 2, 3, 45, 61, 73, 80, 82, 85, 86, 95].map(weatherDescription)).toEqual(['Cielo sereno', 'Quasi sereno', 'Nuvolosità variabile', 'Cielo coperto', 'Nebbia o nubi basse', 'Pioggia',
      'Neve o nevischio', 'Rovesci di pioggia', 'Rovesci di pioggia', 'Rovesci di neve', 'Rovesci di neve', 'Temporali']);
    expect([56, 57, 66, 67].map(weatherDescription)).toEqual(Array(4).fill('Pioggia che gela'));
    expect(full!.description).toBe('Cielo coperto');
  });
  it('indici: la parola accanto al numero', () => {
    expect([0, 2.4, 2.5, 5.4, 6, 8, 11].map(uvLevel)).toEqual(['basso', 'basso', 'moderato', 'moderato', 'alto', 'molto alto', 'estremo']);
    expect([0, 20, 21, 60, 80, 100, 101].map(airLevel)).toEqual(['buona', 'buona', 'discreta', 'moderata', 'scarsa', 'molto scarsa', 'pessima']);
  });
});

describe('difetto 175: un dato che manca è «–», mai 0', () => {
  it('nel Meteo', () => {
    const html = page({ areaWeatherInfo: { exposure: '', terrainType: '', aqi: null, weather: poor } });
    for (const label of ['Percepita', 'Raffiche', 'Zero termico', 'Visibilità', 'Umidità', 'Punto di rugiada', 'Nuvole', 'Pressione sul posto', 'Raggi UV, massimo di oggi', "Qualità dell'aria"]) expect([label, value(html, label)]).toEqual([label, '–']);
    expect(value(html, 'Vento')).toBe('12,4 km/h'); // direzione ignota: non «N»
  });
  it('nei dati della scheda in basso e nel rischio ghiaccio', () => {
    expect(iceRisk(2400, poor!)).toBe(false); // con lo zero termico a 0 m segnalava ghiaccio
    expect(cardWeather({ weather: poor } as any)!.humidity).toBeNull();
  });
});

describe('difetto 176: raffiche, pioggia e temporali dell\'ora in corso, non di quella finita', () => {
  // Alle 10:20 vale la riga delle 11, che Open-Meteo scrive per le 10-11; temperatura e nuvole sono quelle delle 10
  const only = (hour: number, value: number, other: number) => all(other).map((v, i) => (i === hour ? value : v));
  it('un temporale tra le 10 e le 11 si vede alle 10:20', () => {
    const w = read({ ...essential, ...rest, weather_code: only(11, 95, 1), precipitation_probability: only(11, 70, 10), wind_gusts_10m: only(11, 60, 15) })!;
    expect([w.description, w.conditionCode, w.precipProb, w.windGusts]).toEqual(['Temporali', 95, 70, 60]);
    expect(w.hourly.slice(0, 2).map(h => [h.time, h.conditionCode, h.precipProb])).toEqual([['10:00', 95, 70], ['11:00', 1, 10]]);
  });
  it('la pioggia finita alle 10 non è più di adesso', () => {
    const w = read({ ...essential, ...rest, weather_code: only(10, 61, 2), precipitation_probability: only(10, 80, 5), wind_gusts_10m: only(10, 50, 12) })!;
    expect([w.description, w.precipProb, w.windGusts]).toEqual(['Nuvolosità variabile', 5, 12]);
  });
  it('nuvole e nebbia sono quelle del momento; ultima ora o codice che manca', () => {
    expect([hourSky(0, 3), hourSky(45, 0), hourSky(61, null), hourSky(null, 2), hourSky(null, null)]).toEqual([0, 45, 61, 2, null]);
    expect(read({ ...essential, weather_code: all(null) })).toBeNull(); // era «Nebbia o nubi basse» con il sole
  });
});

it('difetto 177: -0,3 gradi è 0, non «-0»', () => {
  expect([fmtNum(-0.3, 0), fmtNum(-0.04), fmtMax(-0.02), fmtNum(-0.6, 0), fmtNum(-10, 0)]).toEqual(['0', '0,0', '0', '-1', '-10']);
});

describe('disegno', () => {
  const at = (html: string, texts: string[]) => texts.map(t => html.indexOf(t));
  it('prima adesso, poi le ore, poi il resto; valori con le unità', () => {
    const html = page(), order = at(html, ['>Adesso<', '>Cielo coperto<', '>Raffiche<', '>Ora per ora<', '>Altri valori<', '>Ore di luce<', 'Secondo parere su Meteoblue']);
    expect(order.every(i => i > 0)).toBe(true); expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(['Percepita', 'Pioggia o neve', 'Vento', 'Raffiche', 'Zero termico', 'Visibilità'].map(l => value(html, l))).toEqual(['-6°', '35%', '12,4 km/h SO', '38,5 km/h', '1240 m', '6,3 km']);
    expect(value(html, 'Raggi UV, massimo di oggi')).toBe('1,9, basso'); expect(value(html, "Qualità dell'aria")).toBe('discreta (indice 29)');
  });
  it('niente sigle, testi da 12, pulsanti da 44, un solo livello di riquadri', () => {
    const html = page(); let open = 0, max = 0;
    expect(html).not.toMatch(/Cop\.|Prob\.|Umid\.|AQI|UV Index|0° Termico/); expect(html).not.toMatch(/text-\[(8|9|10|11)px\]/);
    expect([...html.matchAll(/<(?:button|a)\b[^>]*class="([^"]*)"/g)].map(m => m[1]).filter(c => !/min-h-1[1-4]|\bh-11\b|\btouch\b/.test(c))).toEqual([]);
    for (const [tag] of html.matchAll(/<\/?section/g)) { open += tag.startsWith('</') ? -1 : 1; max = Math.max(max, open); }
    expect(max).toBe(1);
  });
  it('mentre cerca non mostra i dati di prima; se manca, dice perché', () => {
    const loading = page({ isLoadingAreaWeather: true });
    expect(loading).toContain('Cerco il meteo…'); expect(loading).not.toMatch(/Percepita|Altri valori/);
    const down = page({ areaWeatherInfo: null });
    expect(down).toMatch(/non risponde.*Riprova/); expect(down).not.toContain('Altri valori'); expect(down).toContain('Ore di luce');
  });
});

describe('sette giorni (richiesta 51)', () => {
  const N = 7 * 24, time = Array.from({ length: N }, (_, i) => `${i < 72 ? `2026-12-${29 + Math.floor(i / 24)}` : `2027-01-0${Math.floor(i / 24) - 2}`}T${String(i % 24).padStart(2, '0')}:00`);
  const flat = (v: unknown) => Array(N).fill(v);
  const h = { time, temperature_2m: time.map((_, i) => (i % 24) - 10), weather_code: time.map((_, i) => (i === 24 + 3 ? 95 : i === 48 + 12 ? 73 : 1)), precipitation_probability: time.map((_, i) => (i === 24 + 15 ? 60 : 10)),
    wind_speed_10m: flat(10), wind_gusts_10m: flat(40), freezing_level_height: flat(1234), snowfall: time.map((_, i) => (i === 48 + 12 ? 2 : 0)) };
  const w = weatherFromForecast({ hourly: h, daily }, NOW, 46.48, 11.77)!;
  it('oggi da adesso, poi giorni interi: minima, massima, tempo del giorno, pioggia e neve', () => {
    expect(w.days.map(d => d.hours.length)).toEqual([14, 24, 24, 24, 24, 24, 24]);
    expect(w.hourly).toHaveLength(24);
    expect(w.days[1]).toMatchObject({ date: '2026-12-30', min: -10, max: 13, conditionCode: 1, precipProb: 60, snowfall: 0 }); // il temporale delle 3 di notte non è il tempo del giorno
    expect(w.days[2]).toMatchObject({ conditionCode: 73, snowfall: 2 });
  });
  it('ore senza dati in fondo: niente giorni inventati', () => {
    const cut = weatherFromForecast({ hourly: { ...h, temperature_2m: h.temperature_2m.map((t, i) => (i < 100 ? t : null)) }, daily }, NOW, 46.48, 11.77)!;
    expect(cut.days).toHaveLength(5); expect(cut.days[4].hours).toHaveLength(4);
  });
  it('«meno sicuro» dal quinto giorno, contato da quando la previsione è stata scaricata', () => {
    const rows = (savedAt?: number) => renderToStaticMarkup(<WeatherDays days={w.days} savedAt={savedAt} />);
    expect(rows().match(/meno sicuro/g)).toHaveLength(3); expect(rows(NOW.getTime() - 3 * 864e5).match(/meno sicuro/g)).toHaveLength(6);
    expect(rows()).toMatch(/Oggi.*Domani.*neve 2 cm/);
  });
});

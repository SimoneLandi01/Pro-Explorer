import { describe, expect, it } from 'vitest';
import { weatherFromForecast } from '../services/analysisService';
import { createCustomIcon } from '../services/mapIcons';
import { processOsmElements } from '../services/osmService';
import { POIType, SignalStrength } from '../types';
import { computeSolarTimes, isNightAt } from '../utils/geo';
import { equipmentText, signalEstimateText } from '../utils/pointInfo';

const hut = (tags: Record<string, string>) =>
  processOsmElements([{ type: 'node', id: 1, lat: 46.48, lon: 11.81, tags: { tourism: 'alpine_hut', name: 'Rifugio Prova', ele: '2400', ...tags } }], [POIType.REFUGE])[0];
const PORDOI = [46.48, 11.81] as const;

describe('dati dei punti (difetti 74 e 75)', () => {
  it('acqua e stufa: un dato che manca non è «Assente»', () => {
    expect([hut({}).hasWater, hut({}).hasFireplace]).toEqual([undefined, undefined]);
    expect(equipmentText(hut({}).hasWater)).toBe('Non indicata');
    expect(equipmentText(hut({ drinking_water: 'no' }).hasWater)).toBe('Assente');
    expect(equipmentText(hut({ drinking_water: 'yes' }).hasWater)).toBe('Presente');
    expect(equipmentText(hut({ heating: 'stove' }).hasFireplace)).toBe('Presente');
    expect(equipmentText(hut({ fireplace: 'no' }).hasFireplace)).toBe('Assente');
  });

  it('segnale: è una stima, mai «4G» o «5G»', () => {
    for (const level of Object.values(SignalStrength)) expect(signalEstimateText(level)).not.toMatch(/\d|G\b|H\+/);
    const analysis: any = { signalEstimate: { level: SignalStrength.HIGH, reason: '' }, weather: { temp: -8.2, description: 'Cielo sereno' } };
    const html = (createCustomIcon(hut({}), true, false, analysis) as any).options?.html ?? JSON.stringify(createCustomIcon(hut({}), true, false, analysis));
    expect(html).toContain('Rifugio Prova');
    expect(html).toContain('-8° · Cielo sereno');
    expect(html).not.toMatch(/4G|Meteo OK/);
  });
});

describe('notte e alba (difetti 76 e 77)', () => {
  // Pordoi, 23 dicembre: alba 07:54 e tramonto 16:29 secondo Open-Meteo
  const day = (h: number, m = 0) => new Date(2026, 11, 23, h, m);
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

  it('alba e tramonto come le tabelle ufficiali, senza anticipo per la quota', () => {
    const s = computeSolarTimes(...PORDOI, day(12));
    const shift = -day(12).getTimezoneOffset() - 60; // il calcolo usa il fuso di chi lancia la prova
    expect(Math.abs(minutes(s.sunrise) - shift - (7 * 60 + 54))).toBeLessThanOrEqual(2);
    expect(Math.abs(minutes(s.sunset) - shift - (16 * 60 + 29))).toBeLessThanOrEqual(2);
  });

  it('le ore di buio sono segnate e l\'alba del meteo è quella delle schede', () => {
    const time = Array.from({ length: 48 }, (_, k) => `2026-12-${23 + Math.floor(k / 24)}T${String(k % 24).padStart(2, '0')}:00`);
    const keys = ['temperature_2m', 'weather_code', 'precipitation_probability', 'wind_speed_10m'];
    const forecast = { hourly: { time, ...Object.fromEntries(keys.map(k => [k, time.map(() => 0)])) }, daily: { time: ['2026-12-23', '2026-12-24'] } };
    const w = weatherFromForecast(forecast, day(0), ...PORDOI)!;
    expect(w.night).toBe(true);
    expect(w.hourly.map(h => h.night)).toEqual(w.hourly.map((_, k) => isNightAt(...PORDOI, day(k))));
    expect(w.hourly.filter(h => !h.night).length).toBeGreaterThan(6);
    expect(w.sunrise).toBe(computeSolarTimes(...PORDOI, day(0)).sunrise);
  });
});

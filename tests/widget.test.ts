import fs from 'node:fs';
import { expect, it } from 'vitest';
import { placeKey, widgetPlace } from '../services/homeWidget.ts';
import { weatherDescription } from '../utils/weatherText.ts';

// Richiesta 30. Che cosa vale adesso nella previsione salvata: WidgetWeatherTest.java
const CANAZEI = { name: 'Canazei', lat: 46.4769, lng: 11.7706, alerts: true }, PORDOI = { name: 'Passo Pordoi', lat: 46.4886, lng: 11.8113 };

it('il widget usa le stesse parole dell\'app per ogni codice del meteo', () => {
  const java = fs.readFileSync('android/app/src/main/java/it/mountpro/explorer/WidgetWeather.java', 'utf8');
  const body = java.match(/static String sky\(int code\) \{([\s\S]*?)\n {4}\}/)![1];
  const sky = new Function('code', body) as (code: number) => string;
  for (let code = 0; code <= 99; code++) expect(sky(code), `codice ${code}`).toBe(weatherDescription(code));
});

it('posto del widget: quello scelto, se tolto il primo dell\'elenco, senza posti nessuno', () => {
  expect(widgetPlace([CANAZEI, PORDOI], '', null)).toEqual({ name: 'Canazei', lat: 46.4769, lng: 11.7706 });
  expect(widgetPlace([CANAZEI, PORDOI], placeKey(PORDOI), null)).toEqual(PORDOI);
  expect(widgetPlace([CANAZEI], placeKey(PORDOI), null)?.name).toBe('Canazei');
  expect(widgetPlace([], '', null)).toBeNull();
  expect(widgetPlace([CANAZEI], 'qui', { lat: 46.48, lng: 11.77 })?.name).toBe('Vicino a te');
  expect(widgetPlace([CANAZEI], 'qui', null)?.name).toBe('Canazei');
});

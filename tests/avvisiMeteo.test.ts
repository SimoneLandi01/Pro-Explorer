import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALERT_KINDS, alertPlaces, noteHere } from '../services/weatherAlerts.ts';
import { parsePlaces } from '../services/weatherPlaces.ts';

// Richiesta 18. Quando avvisare e con quali parole: WeatherRiskTest.java
const CANAZEI = { name: 'Canazei', lat: 46.4769, lng: 11.7706 }, PORDOI = { name: 'Passo Pordoi', lat: 46.4886, lng: 11.8113 };
const java = fs.readFileSync('android/app/src/main/java/it/mountpro/explorer/WeatherRisk.java', 'utf8');

beforeEach(() => {
  const m = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } } as Storage;
});

it('pericoli e soglie sono gli stessi in pagina e in Android', () => {
  for (const k of ALERT_KINDS) expect(java, k.id).toContain(`kinds.contains("${k.id}")`);
  expect(java.match(/kinds\.contains\("/g)).toHaveLength(ALERT_KINDS.length);
  expect(java).toMatch(/RAIN_3H = 10, SNOW_24H = 10, GUST = 60, COLD = -15, FOG_M = 200/);
  const note = (id: string) => ALERT_KINDS.find(k => k.id === id)!.note;
  expect([note('pioggia'), note('neve'), note('vento'), note('freddo')].join()).toMatch(/10 mm.*10 cm.*60 km.*−15°/);
});

describe('posti da controllare', () => {
  it('solo quelli accesi', () => {
    expect(alertPlaces([CANAZEI, { ...PORDOI, alerts: true }], false, null)).toEqual([PORDOI]);
    expect(alertPlaces([CANAZEI], false, { lat: 46.48, lng: 11.77 })).toEqual([]);
  });
  it('vicino a te solo se acceso e se una posizione si conosce', () => {
    expect(alertPlaces([], true, null)).toEqual([]);
    expect(alertPlaces([], true, { lat: 46.48, lng: 11.77 })).toEqual([{ name: 'Vicino a te', lat: 46.48, lng: 11.77, here: true }]);
  });
  it('la scelta resta nell\'elenco salvato e nel backup, i valori strani no', () => {
    expect(parsePlaces([{ ...PORDOI, alerts: true }, { ...CANAZEI, alerts: 'si' }])).toEqual([{ ...PORDOI, alerts: true }, CANAZEI]);
  });
});

it('la posizione si salva arrotondata e solo se ci si è spostati di qualche chilometro', () => {
  expect(noteHere(CANAZEI)).toBe(true);
  expect(alertPlaces([], true)[0]).toMatchObject({ lat: 46.48, lng: 11.77 });
  expect(noteHere({ lat: 46.482, lng: 11.775 })).toBe(false);
  expect(noteHere(PORDOI)).toBe(true);
});

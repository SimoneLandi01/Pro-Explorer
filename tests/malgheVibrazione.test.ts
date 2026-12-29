import fs from 'node:fs';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hitDetail } from '../components/PlaceSearch';
import { describeFeature } from '../services/mapInspect';
import { poiKind } from '../services/maplibreStyle';
import { cardPointToPoi, cleanGpxExtras } from '../services/trackWaypoints';
import { classifyOsmSearchFeature, nameHitToPoi } from '../services/osmService';
import { DEFAULT_USER_SETTINGS, loadUserSettings } from '../services/settingsService';
import { setPointVibration, vibrateOnPoint } from '../services/vibration';
import type { POI } from '../types';
import { fixFoodLabel, foodKind, placeKind } from '../utils/placeKind';

// Difetto 168: «Malga Paraciora» era un caffè, perché in OpenStreetMap l'edificio è amenity=cafe
describe('malghe segnate come caffè o bar', () => {
  const hit = (name: string, kind = 'cafe') => ({ name, kind, lat: 46.59718, lng: 11.89954, ele: 1377, locality: '' });
  it('ricerca, scheda della mappa e risultati in rete dicono «Ristoro»', () => {
    const poi = nameHitToPoi(hit('Malga Paraciora'));
    expect(poi).toMatchObject({ categoryLabel: 'Ristoro', id: 'nam-cafe-46.5972-11.8995' }); // id di prima: chi l'ha tra i preferiti lo ritrova
    expect(placeKind(poi)).toBe('food'); expect(hitDetail(hit('Malga Paraciora'))).toContain('Ristoro');
    const f = { sourceLayer: 'pois', id: 1, properties: { kind: 'cafe', name: 'Malga Paraciora' }, geometry: { type: 'Point', coordinates: [11.89954, 46.59718] } };
    expect(describeFeature(f as never, { lat: 46.59718, lng: 11.89954 } as never)).toMatchObject({ kind: 'food', kindLabel: 'Ristoro' });
    expect(classifyOsmSearchFeature({ amenity: 'cafe' }, undefined, undefined, 'Malga Paraciora').categoryLabel).toBe('Ristoro');
    expect(classifyOsmSearchFeature({ amenity: 'cafe' }, undefined, undefined, 'Caffè Centrale').categoryLabel).toBe('Caffè');
  });
  it('icona sulla mappa e scheda seguono la stessa regola, su tutti i caffè e i bar dell\'elenco', () => {
    const compiled = createExpression(poiKind, 'layers[0].layout.icon-image'); if (compiled.result !== 'success') throw new Error(JSON.stringify(compiled.value));
    const onMap = (kind: string, name?: string) => compiled.value.evaluate({ zoom: 15 }, { type: 1, properties: { kind, name } } as never);
    const { kinds, names } = JSON.parse(fs.readFileSync('public/data/nomi-nordest.json', 'utf8')) as { kinds: string[]; names: [string, number][] };
    const changed: string[] = [];
    for (const [name, k] of names) {
      if (!['cafe', 'bar', 'restaurant', 'hotel'].includes(kinds[k])) continue;
      const kind = foodKind(kinds[k], name); if (kind !== kinds[k]) changed.push(name);
      if (onMap(kinds[k], name) !== kind) throw new Error(`${name}: ${onMap(kinds[k], name)} sulla mappa, ${kind} nella scheda`);
    }
    expect(changed).toEqual(expect.arrayContaining(['Malga Paraciora', 'Malga Cima Verle', 'Waidegger Alm', 'Giggeralm']));
    for (const no of ['The Palm', 'La Malga', 'Bar Malgari', 'Skialm']) expect(changed).not.toContain(no);
    expect(onMap('cafe')).toBe('cafe'); expect(onMap('bench', 'Malga X')).toBe('bench');
  });
  it('un punto salvato con l\'etichetta vecchia si corregge, gli altri restano gli stessi', () => {
    const old = { id: 'nam-cafe-1', name: 'Malga Paraciora', categoryLabel: 'Caffè' } as POI;
    expect(fixFoodLabel(old).categoryLabel).toBe('Ristoro');
    expect(fixFoodLabel({ ...old, mapKind: 'cafe' })).toMatchObject({ categoryLabel: 'Ristoro', mapKind: 'food' });
    expect(fixFoodLabel({ ...old, description: 'Caffè • Canazei' }).description).toBe('Ristoro • Canazei');
    expect(fixFoodLabel({ ...old, description: 'Caffè buono e torte' }).description).toBe('Caffè buono e torte'); // scritto da qualcuno: non si tocca
    for (const same of [{ ...old, name: 'Caffè Centrale' }, { ...old, categoryLabel: 'Ristorante' }, { ...old, categoryLabel: undefined }]) expect(fixFoodLabel(same)).toBe(same);
  });
});

it('anche i punti dentro i GPX: messi dalla mappa, riletti da un file o già salvati con la traccia', () => {
  const at = { lat: 46.48, lng: 11.81, altitude: 1900 };
  const wpt = cardPointToPoi({ ...at, title: 'Malga Prova', kindLabel: 'Caffè', pinKind: 'cafe' } as never);
  expect(wpt).toMatchObject({ mapKind: 'food', categoryLabel: 'Ristoro' }); // la stessa strada (makeWaypoint) dei file riletti
  const saved = { ...wpt, mapKind: 'cafe', categoryLabel: 'Caffè' };
  expect(cleanGpxExtras({ waypoints: [saved] } as never).waypoints![0]).toMatchObject({ mapKind: 'food', categoryLabel: 'Ristoro' });
});

describe('vibrazione alla scelta di un punto (richiesta 36)', () => {
  const vibrate = vi.fn();
  let now = Date.now();
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now += 10_000); vibrate.mockReset(); vi.stubGlobal('navigator', { vibrate }); });
  afterEach(() => { setPointVibration(true); vi.unstubAllGlobals(); vi.useRealTimers(); });
  const later = () => vi.setSystemTime(now += 1000);
  it('vibra, tace se spenta e non si ferma se il telefono non può', () => {
    vibrateOnPoint(); expect(vibrate).toHaveBeenCalledTimes(1);
    setPointVibration(false); vibrateOnPoint(); expect(vibrate).toHaveBeenCalledTimes(1);
    vibrateOnPoint(); setPointVibration(true); vibrate.mockImplementation(() => { throw new Error('no'); }); expect(vibrateOnPoint).not.toThrow();
    later(); vi.stubGlobal('navigator', {}); expect(vibrateOnPoint).not.toThrow();
  });
  it('chiesta due volte per la stessa scelta, vibra una volta sola', () => {
    vibrateOnPoint(); vibrateOnPoint(); expect(vibrate).toHaveBeenCalledTimes(1);
    later(); vibrateOnPoint(); expect(vibrate).toHaveBeenCalledTimes(2);
  });
  it('difetto 169: se la prima volta è rifiutata, vibra quando il dito si alza, una volta sola', () => {
    const win = new EventTarget(); vi.stubGlobal('window', win);
    vibrate.mockReturnValueOnce(false).mockReturnValue(true); vibrateOnPoint();
    win.dispatchEvent(new Event('touchend')); win.dispatchEvent(new Event('touchend')); expect(vibrate).toHaveBeenCalledTimes(2);
    later(); vibrateOnPoint(); win.dispatchEvent(new Event('touchend')); expect(vibrate).toHaveBeenCalledTimes(3); // accettata: niente doppione
  });
  it('accesa di base, anche per chi ha impostazioni salvate prima; la scelta resta', () => {
    const saved = (v: object) => vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(v) });
    expect(DEFAULT_USER_SETTINGS.vibrateOnPoint).toBe(true);
    saved({ highContrast: true }); expect(loadUserSettings().vibrateOnPoint).toBe(true);
    saved({ vibrateOnPoint: false }); expect(loadUserSettings().vibrateOnPoint).toBe(false);
  });
  it('nessun\'altra parte dell\'app fa vibrare il telefono per conto suo', () => {
    const files = ['App.tsx', ...['components', 'services', 'hooks', 'utils'].flatMap(d => fs.readdirSync(d).filter(f => /\.tsx?$/.test(f)).map(f => `${d}/${f}`))];
    expect(files.filter(f => /navigator\.vibrate/.test(fs.readFileSync(f, 'utf8')))).toEqual(['services/vibration.ts']);
  });
});

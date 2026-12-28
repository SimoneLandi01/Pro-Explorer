// Preset sport (richiesta 14), mappe offline solo nelle Impostazioni e conferma di «Rimuovi» (difetti 143 e 144).
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });

import SportPage from '../components/SportPage';
import SportChoice from '../components/SportChoice';
import { loadMapsPrefs, MAPS_DEFAULT } from '../services/mapContent';
import { loadUserSettings } from '../services/settingsService';
import { cleanSportStore, loadSport, mapOf, PRACTICED, saveSport, sportDefault, sportFromBackup, sportName, sportStart, sportState, startState, switchSport, visibleSports, withMap, type SportState, type SportStore } from '../services/sportPresets';
import { walkSeconds, withPace } from '../services/trackEdit';
import type { LoadedTrack } from '../services/trackTypes';
import { POIType } from '../types';

beforeEach(() => store.clear());
const EMPTY: SportStore = { current: 'explorer', saved: {}, practiced: [], customName: '' };
const app = fs.readFileSync('App.tsx', 'utf8').replace(/\r\n/g, '\n');
const mine: SportState = {
  ...sportDefault('explorer'), mapStyle: 'satellite', contours: false, avalanche: true,
  maps: { ...MAPS_DEFAULT, webcams: true },
  filters: { ...sportDefault('explorer').filters, selectedTypes: [POIType.FOUNTAIN], minAltitude: 1200, homeMaxKm: 40 },
  pace: { pacePreset: 'fast', horizSpeedKmh: 4.8, ascentSpeedMh: 450, descentSpeedMh: 650 },
};

describe('preset sport', () => {
  it('chi aggiorna parte da Explorer e non cambia niente', () => {
    expect(loadSport()).toEqual(EMPTY);
    expect(startState(loadSport())).toBeNull();
  });
  it('andata e ritorno: Explorer torna identico, Scialpinismo ricorda le sue scelte', () => {
    const ski = switchSport(loadSport(), 'skitour', mine);
    expect(ski.current).toBe('skitour'); expect(sportState(ski, 'skitour')).toEqual(sportDefault('skitour'));
    saveSport(ski);
    const live = { ...sportDefault('skitour'), avalanche: true };
    const back = switchSport(loadSport(), 'explorer', live); // riletto dal telefono, come dopo un riavvio
    expect(sportState(back, 'explorer')).toEqual(mine);
    expect(sportState(switchSport(back, 'skitour', mine), 'skitour')).toEqual(live);
  });
  it('Scialpinismo di partenza: Neve, pendenze, rifugi e bivacchi, passo con le pelli', () => {
    const s = sportDefault('skitour');
    expect(mapOf(s)).toBe('neve'); expect(s.slopes && !s.aspect).toBe(true); expect(s.winter.skitour).toBe(true);
    expect(s.filters.selectedTypes).toEqual([POIType.REFUGE, POIType.BIVOUAC]);
    // Il passo deve sopravvivere ai limiti con cui si rileggono le impostazioni
    store.set('mountpro_user_settings_v1', JSON.stringify(s.pace));
    expect(loadUserSettings()).toMatchObject(s.pace);
  });
  it('le quattro mappe', () => {
    for (const id of ['montagna', 'satellite', 'neve', 'nevesat'] as const) expect(mapOf(withMap(mine, id))).toBe(id);
  });
  it('salvataggio rovinato o di un\'altra versione: sempre uno stato valido', () => {
    for (const bad of ['', '{', 'null', '[]', '{"current":"sub","saved":7}', '{"saved":{"explorer":null}}']) {
      store.set('mountpro_sport_v1', bad); expect(loadSport(), bad).toEqual(EMPTY);
    }
    const s = cleanSportStore({ current: 'skitour', saved: { skitour: { mapStyle: 'x', slopes: 'sì', pace: { ascentSpeedMh: null, pacePreset: 'x' }, filters: { selectedTypes: 3 } } } });
    const d = sportDefault('skitour');
    expect(s.saved.skitour).toEqual(d);
    expect(startState({ ...EMPTY, current: 'skitour' })).toEqual(d);
  });
  it('le scelte del menu Mappe restano nella chiave di prima', () => {
    store.set('mountpro_prova_mappe_v2', JSON.stringify({ snowSat: true, sat: { pistes: true } }));
    expect(loadMapsPrefs()).toEqual({ ...MAPS_DEFAULT, snowSat: true, sat: { ...MAPS_DEFAULT.sat, pistes: true } });
  });
  it('la pagina mostra le scelte di Scialpinismo', () => {
    const html = renderToStaticMarkup(<SportPage sport={{ ...EMPTY, current: 'skitour', practiced: ['skitour'] }} choose={() => {}} state={sportDefault('skitour')} edit={() => {}} reset={() => {}} rename={() => {}} openProfile={() => {}} home={null} />);
    const on = (label: string) => new RegExp(`aria-checked="true"[^>]*>(?:(?!</button>).)*${label}`).test(html);
    expect(on('Scialpinismo') && /aria-checked="true"[^>]*>Neve</.test(html) && on('Pendenze oltre 30°') && on('Rifugio')).toBe(true);
    expect(html).toMatch(/aria-checked="false" aria-label="Fontana"/); expect(html).toContain('+400 m/h');
  });
  it('gli sport praticati compaiono nel menu, più Explorer e il preset personale', () => {
    expect(visibleSports(EMPTY).map(s => s.id)).toEqual(['explorer', 'custom']);
    // Ordine fisso, qualunque sia quello in cui si segnano; doppioni e sport sconosciuti non contano
    const s = cleanSportStore({ practiced: ['ski', 'trekking', 'ski', 'sub', 3] });
    expect(visibleSports(s).map(x => x.id)).toEqual(['explorer', 'trekking', 'ski', 'custom']);
    const html = (x: SportStore) => renderToStaticMarkup(<SportChoice sport={x} onPick={() => {}} addSports={() => {}} />);
    expect(html(EMPTY)).toContain('Scegli gli sport che pratichi'); expect(html(s)).not.toContain('Scegli gli sport che pratichi');
    expect(html(s)).toContain('data-sport="ski"'); expect(html(s)).not.toContain('data-sport="trail"');
  });
  it('dalla 1.9.16: chi ha usato Scialpinismo lo ritrova, chi l\'ha tolto no', () => {
    const skitour = sportDefault('skitour');
    expect(cleanSportStore({ current: 'explorer', saved: { skitour } }).practiced).toEqual(['skitour']);
    expect(cleanSportStore({ current: 'explorer', saved: { skitour }, practiced: [] }).practiced).toEqual([]);
    expect(cleanSportStore({ current: 'skitour', saved: {}, practiced: [] }).practiced).toEqual(['skitour']);
  });
  it('il preset personale parte da Explorer, tiene nome e scelte', () => {
    const on = switchSport(EMPTY, 'custom', mine);
    expect(sportState(on, 'custom')).toEqual(mine); expect(sportName(on, 'custom')).toBe('Personalizzato');
    const changed = { ...mine, slopes: true, maps: { ...mine.maps, webcams: false } };
    saveSport({ ...switchSport(on, 'explorer', changed), customName: ' Ferrate ' });
    const back = loadSport();
    expect(sportName(back, 'custom')).toBe('Ferrate'); expect(sportState(back, 'custom')).toEqual(changed); expect(sportState(back, 'explorer')).toEqual(mine);
    // «Riparti dalle scelte di Explorer»
    expect(sportStart(back, 'custom')).toEqual(mine); expect(sportStart(back, 'skitour')).toEqual(sportDefault('skitour'));
    expect(cleanSportStore({ customName: 'x'.repeat(99) }).customName).toHaveLength(24); expect(cleanSportStore({ customName: 7 }).customName).toBe('');
  });
  it('un backup della 1.9.16 non cancella sport praticati e preset personale', () => {
    const now: SportStore = { current: 'custom', saved: { custom: mine, explorer: sportDefault('explorer') }, practiced: ['trekking', 'snowshoe'], customName: 'Ferrate' };
    const old = { current: 'explorer', saved: { explorer: mine, skitour: sportDefault('skitour') } };
    const s = sportFromBackup(old, now);
    expect(s).toEqual({ current: 'explorer', saved: { ...now.saved, ...old.saved }, practiced: ['trekking', 'skitour', 'snowshoe'], customName: 'Ferrate' });
    // Un file nuovo invece vale per intero
    expect(sportFromBackup({ ...old, practiced: ['ski'], customName: 'Mio' }, now)).toMatchObject({ practiced: ['ski'], customName: 'Mio', saved: old.saved });
  });
  it('passando da una pagina delle Impostazioni all\'altra si parte dall\'alto', () => {
    expect(fs.readFileSync('components/SettingsPage.tsx', 'utf8')).toMatch(/key=\{settingsPage \?\? 'list'\} className="[^"]*overflow-y-auto/);
  });
  it('ogni sport parte da valori che reggono al riavvio', () => {
    for (const { id } of PRACTICED) {
      const s = sportDefault(id);
      expect(cleanSportStore({ saved: { [id]: JSON.parse(JSON.stringify(s)) } }).saved[id], id).toEqual(s);
      store.set('mountpro_user_settings_v1', JSON.stringify(s.pace)); expect(loadUserSettings(), id).toMatchObject(s.pace);
      expect(s.slopes && s.aspect, id).toBe(false);
    }
    expect(mapOf(sportDefault('ski'))).toBe('neve'); expect(sportDefault('ski').winter).toMatchObject({ pistes: true, lifts: true, skitour: false, hike: false });
    expect(sportDefault('snowshoe').winter).toMatchObject({ hike: true, skitour: false }); expect(mapOf(sportDefault('trekking'))).toBe('montagna');
  });
  it('la pagina: nome solo per il preset personale, niente da configurare con Explorer', () => {
    const html = (current: SportStore['current']) => renderToStaticMarkup(<SportPage sport={{ ...EMPTY, current, customName: 'Ferrate' }} choose={() => {}} state={mine} edit={() => {}} reset={() => {}} rename={() => {}} openProfile={() => {}} home={null} />);
    expect(html('custom')).toContain('value="Ferrate"'); expect(html('custom')).toContain('Cosa cambia con Ferrate'); expect(html('custom')).toContain('Riparti dalle scelte di Explorer');
    expect(html('trekking')).not.toContain('Nome del preset'); expect(html('trekking')).toContain('Rimetti i valori di partenza');
    expect(html('explorer')).not.toContain('data-sport-config');
  });
  it('il menu dell\'omino si chiude con Indietro e porta alle Impostazioni', () => {
    expect(app).toContain('if (isSportMenuOpen) { setIsSportMenuOpen(false); return true; }');
    expect(app).toMatch(/isTrailsMenuOpen \|\|\n    isSportMenuOpen \|\|/);
  });
});

describe('tempi stimati e passo (difetto 144)', () => {
  const t = (id: string, stats = {}) => ({ id, stats: { totalDistance: 12, elevationGain: 1000, isEstimatedTime: true, totalTimeSeconds: 1000, ...stats } }) as unknown as LoadedTrack;
  const slow = { horizKmh: 4, ascentMh: 350 }, ski = { horizKmh: 4, ascentMh: 400 };
  it('cambiando passo cambia il tempo; con lo stesso passo l\'elenco è lo stesso', () => {
    const a = withPace([t('a')], slow), b = withPace(a, ski);
    expect(a[0].stats.totalTimeSeconds).toBeCloseTo(walkSeconds(a[0].stats, slow)); expect(b[0].stats.totalTimeSeconds).toBeCloseTo(5.5 * 3600);
    expect(withPace(b, ski)).toBe(b);
  });
  it('non tocca i giri registrati e i percorsi pianificati', () => {
    const list = [t('a', { isEstimatedTime: false }), t('tour-1')];
    expect(withPace(list, ski)).toBe(list);
  });
});

describe('mappe offline solo nelle Impostazioni (28/12/2026)', () => {
  it('nessun pulsante in alto; dalle Impostazioni Indietro torna alle Impostazioni', () => {
    expect(app).not.toContain('data-tour="offline"');
    expect(app.indexOf('if (isOfflineManagerOpen) {')).toBeLessThan(app.indexOf('if (isSettingsOpen) {'));
    const z = (f: string) => Number(/fixed inset-0 z-\[(\d+)\]/.exec(fs.readFileSync(`components/${f}.tsx`, 'utf8'))![1]);
    expect(z('OfflineManager')).toBeGreaterThan(z('SettingsPage'));
  });
});

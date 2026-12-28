// Impostazioni a gruppi, «I miei percorsi» e pulsanti in alto (richieste 1, 2 e 5 del 27/12/2026).
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal('__WEB_VERSION__', '0.0.0');

import SettingsPage from '../components/SettingsPage';
import TrackList, { climbText } from '../components/TrackList';
import { DEFAULT_USER_SETTINGS } from '../services/settingsService';
import type { LoadedTrack } from '../services/trackTypes';

const track = (id: string, stats = {}, more = {}): LoadedTrack => ({
  id, name: `giro ${id}`, color: '#f00', latlngs: [[46.4, 11.8], [46.5, 11.9]],
  points: [{ lat: 46.4, lng: 11.8, ele: 1500, dist: 0 }, { lat: 46.5, lng: 11.9, ele: 2320, dist: 12.4 }],
  stats: { totalDistance: 12.4, elevationGain: 820.4, elevationLoss: 0, minElevation: 1500, maxElevation: 2320, totalTimeSeconds: 15000, ...stats }, ...more,
});
const no = () => {};
const list = (tracks: LoadedTrack[], roomy = false) => renderToStaticMarkup(<TrackList tracks={tracks} roomy={roomy} onShow={no} onStats={no} onToggle={no} onRemove={no} onLoad={no} />);
const page = (over = {}) => renderToStaticMarkup(<SettingsPage {...({
  isSettingsOpen: true, settingsPage: null, allPois: [], tracks: [], favorites: new Set(), savedOfflinePackages: [], userSettings: DEFAULT_USER_SETTINGS,
  sport: 'explorer', currentSportState: () => null, offlineBusy: null, mapViewState: { current: { center: { lat: 46.4, lng: 11.8 } } }, pendingUpdate: null, fromList: false, ...over } as any)} />);

describe('impostazioni', () => {
  it('voci divise in gruppi, nessuna persa', () => {
    const html = page();
    const order = ['>Tu<', 'Il mio profilo', 'I miei percorsi', 'Preset sport', '>Sicurezza<', 'Sicurezza e SOS 112', '>App<', '>Mappa<', 'Mappe offline', 'Dati e backup', 'Guida dell', 'Informazioni'].map(t => html.indexOf(t));
    expect(order.every((at, i) => at > (order[i - 1] ?? -1)), String(order)).toBe(true);
  });
  it('la freccia dice dove si torna', () => {
    expect(page()).toContain('Torna alla Mappa'); expect(page({ fromList: true })).toContain('Torna alla Lista');
    expect(page({ fromList: true })).not.toContain('Torna alla Mappa');
  });
  it('«I miei percorsi» mostra le tracce, salita arancione, pulsanti alti 44 con la scritta', () => {
    const html = page({ settingsPage: 'tracks', tracks: [track('a'), track('b', {}, { hidden: true })] });
    expect(html).toContain('giro a'); expect(html).toContain('giro b');
    expect(html.replace(/<[^>]+>/g, '')).toContain('12,4 km · +820 m · 4 h 10 min');
    expect(html).toContain('<span class="text-orange-400">+820 m</span>');
    for (const label of ['Nascondi', 'Mostra', 'Statistiche', 'Rimuovi']) expect(html).toMatch(new RegExp(`<button[^>]*min-h-11[^>]*>(<svg.*?</svg>)${label}<`));
  });
  it('senza quote la salita è «–», mai 0', () => {
    expect(climbText(track('a', { elevationUnknown: true }))).toBe('–');
    const flat = track('a', { elevationGain: 0 });
    flat.points.forEach(p => { p.ele = 0; });
    expect(climbText(flat)).toBe('–'); expect(climbText(track('a', { elevationGain: 0 }))).toBe('+0');
  });
  it('la guida delle Impostazioni si apre anche dalla sotto-pagina Guida: prima si torna all\'elenco', () => {
    expect(fs.readFileSync('App.tsx', 'utf8')).toMatch(/case 'settings': setSettingsPage\(null\); setIsSettingsOpen\(true\)/);
  });
  it('un solo elenco per menu e pagina; vuoto propone di caricare', () => {
    for (const name of ['Statistiche', 'Rimuovi', 'Mostra traccia sulla mappa']) {
      expect(list([track('a', {}, { hidden: true })])).toContain(name); expect(list([track('a', {}, { hidden: true })], true)).toContain(name);
    }
    expect(list([])).toContain('Carica GPX');
    expect(fs.readFileSync('App.tsx', 'utf8')).not.toContain('title="Rimuovi"');
  });
});

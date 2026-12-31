// Bollettino valanghe (richiesta 63): pagina, riga, sette giorni, tratti critici di un percorso. Dati veri del Trentino, 31/12/2026.
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AvalancheData, BulletinSet, MicroRegionFeature } from '../services/avalancheService';

vi.mock('../services/contourLayer.ts', () => ({ sampleTerrainAt: vi.fn(async () => ({ elevation: 2400, slopeDeg: 36, aspectDeg: 0, aspect: 'N', sourceZoom: 13 })) }));
const FILE = JSON.parse(fs.readFileSync('tests/fixtures/valanghe-trentino.json', 'utf8'));
const { AVALANCHE_REGIONS, fetchAvalancheBulletins } = await import('../services/avalancheService');
const { highLow, loadHistory, savedHistory, pastDays, dayOf } = await import('../services/avalancheHistory');
const { checkRoute, spread } = await import('../services/avalancheRoute');
const { default: AvalanchePage } = await import('../components/AvalanchePage');
const { default: AvalancheRow } = await import('../components/AvalancheRow');

const NOW = new Date('2026-12-31T10:00:00Z');
const regions: MicroRegionFeature[] = JSON.parse(fs.readFileSync('public/data/avalanche-regions.json', 'utf8')).features;
/** Canazei: zona con il grado più alto o più basso non importa, basta che sia coperta */
const CANAZEI = { lat: 46.4769, lng: 11.7706 };
let set: BulletinSet, asked: string[];

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); }, removeItem: (k: string) => { saved.delete(k); } });
  asked = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { asked.push(url); return url.includes('IT-32-TN') ? { ok: true, status: 200, json: async () => FILE } : { ok: false, status: 404 }; }));
  set = await fetchAvalancheBulletins(); asked = [];
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const data = (more: Partial<AvalancheData> = {}): AvalancheData => ({ set, regions, loading: false, error: null, refresh() {}, open() {}, ...more });
const count = (html: string, what: string) => html.split(what).length - 1;

// I tocchi (altra zona, domani, controllo del pendio) li prova lo scenario «bollettino» sul telefono
it('la pagina dice zona, gradi, problemi, testi, sette giorni e altre zone', async () => {
  const page = () => renderToStaticMarkup(<AvalanchePage avalanche={data()} spot={CANAZEI} onClose={() => {}} />);
  const zone = page().match(/data-zone="([^"]+)"/)![1];
  expect(zone).toMatch(/^IT-32-TN/);
  await loadHistory(zone);
  const html = page();
  expect(html).toContain('Vale fino a');
  expect(count(html, 'data-problem=')).toBeGreaterThan(0);
  for (const t of ['Manto nevoso', 'Tendenza', 'Bollettino ufficiale']) expect(html).toContain(t);
  expect(count(html, 'data-history-day=')).toBe(8);
  expect(count(html, 'data-other-zone=')).toBe(5);
  expect(html).not.toContain(`data-other-zone="${zone}"`);
});

it('bollettino scaduto: avviso, grado non colorato, nessuna altra zona proposta', () => {
  vi.setSystemTime(new Date('2027-01-03T10:00:00Z'));
  const html = renderToStaticMarkup(<AvalanchePage avalanche={data()} spot={{ ...CANAZEI, point: true }} onClose={() => {}} />);
  expect(html).toContain('BOLLETTINO SCADUTO');
  expect(html).toContain('grayscale');
  expect(html).not.toContain('data-verdict');
  expect(html).not.toContain('data-other-zone');
});

it('la riga: grado, avviso del pendio critico, scaduto, e niente fuori stagione', () => {
  const steep = { elevation: 2400, slopeDeg: 36, aspectDeg: 0, aspect: 'N', sourceZoom: 13 };
  const row = (terrain = steep, a = data()) => renderToStaticMarkup(<AvalancheRow avalanche={a} spot={{ ...CANAZEI, point: true }} terrain={terrain} />);
  expect(row()).toContain('data-danger');
  expect(row()).toContain('data-critical');
  expect(row({ ...steep, slopeDeg: 20 })).not.toContain('data-critical');
  expect(row(steep, data({ set: null, error: 'rete assente' }))).toContain('mai scaricato');
  vi.setSystemTime(new Date('2027-01-03T10:00:00Z'));
  expect(row()).toContain('Bollettino scaduto');
  expect(row()).not.toMatch(/data-danger|data-critical/);
  vi.setSystemTime(new Date('2027-07-03T10:00:00Z'));
  expect(row()).toBe('');
  expect(row(steep, data({ set: null, error: 'fuori stagione' }))).toBe('');
});

it('sette giorni: un giorno passato si scarica una volta sola, quello di oggi si richiede', async () => {
  const zone = FILE.bulletins[0].regions[0].regionID;
  const days = await loadHistory(zone);
  expect(days.map(d => d.day)).toEqual(pastDays());
  expect(days.length).toBe(8);
  expect(asked.length).toBe(8);
  asked = []; await loadHistory(zone);
  expect(asked.length).toBe(1);
  expect(asked[0]).toContain('2026-12-31');
  expect(savedHistory(zone)).toEqual(days);
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('rete'); }));
  await expect(loadHistory(zone)).rejects.toThrow();
  expect(savedHistory(zone).length).toBe(8);
});

it('gradi in alto e in basso, e giorno di un bollettino che finisce a mezzanotte', () => {
  const r = (level: any, more = {}) => ({ level, period: 'all_day', ...more });
  expect(highLow([r(2, { upper: 2200 }), r(3, { lower: 2200 })])).toEqual([3, 2]);
  expect(highLow([r(2)])).toEqual([2, 2]);
  expect(highLow([r(1, { upperTreeline: true }), r(2, { lowerTreeline: true }), r(3, { lowerTreeline: true, period: 'later' })])).toEqual([3, 1]);
  expect(dayOf({ validTo: '2026-12-31T23:00:00Z' })).toBe('2026-12-31');
  expect(dayOf({ validTo: '2026-12-31T16:00:00Z' })).toBe('2026-12-31');
});

it('percorso: tratti critici uniti, zone senza bollettino a quell’ora dette', async () => {
  const line = [0, 1, 2, 3].map(km => ({ lat: CANAZEI.lat + (km * 1000) / 111195, lng: CANAZEI.lng, dist: km }));
  expect(spread(line).length).toBe(101);
  // Ripido e a nord tra il km 1 e 1,5; ripido anche tra 1,6 e 1,7: lo stesso pendio
  const terrain = async (lat: number) => {
    const km = ((lat - CANAZEI.lat) * 111195) / 1000, steep = (km > 1 && km < 1.5) || (km > 1.6 && km < 1.7);
    return { elevation: 2400, slopeDeg: steep ? 37 : 12, aspectDeg: 0, aspect: 'N', sourceZoom: 13 };
  };
  const r = await checkRoute(line, set, regions, () => NOW, terrain);
  expect(r.stretches.length).toBe(1);
  expect(r.stretches[0].fromKm).toBeCloseTo(1.02, 1);
  expect(r.stretches[0].toKm).toBeCloseTo(1.68, 1);
  expect(r.stretches[0].maxSlope).toBe(37);
  expect(r.noBulletinKm).toBe(0);
  const later = await checkRoute(line, set, regions, () => new Date('2027-01-05T09:00:00Z'), terrain);
  expect(later.stretches).toEqual([]);
  expect(later.noBulletinKm).toBeGreaterThan(2.9);
  const blind = await checkRoute(line, set, regions, () => NOW, async () => null);
  expect(blind.noTerrainKm).toBeGreaterThan(2.9);
  expect(AVALANCHE_REGIONS.length).toBe(5);
});

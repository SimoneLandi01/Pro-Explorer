import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadHome, saveHome, withinHome } from '../services/homePlace';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
const canazei = { name: 'Canazei', lat: 46.4769, lng: 11.7706 }, pordoi = { lat: 46.4871, lng: 11.8128 };

describe('casa e distanza', () => {
  it('filtra per distanza; senza casa o senza distanza passa tutto', () => {
    expect(withinHome(pordoi, canazei, 10)).toBe(true);
    expect(withinHome(pordoi, canazei, 2)).toBe(false);
    expect(withinHome(pordoi, null, 2)).toBe(true);
    expect(withinHome(pordoi, canazei, 0)).toBe(true);
  });
  it('si salva, si toglie, e un dato rovinato non blocca', () => {
    saveHome(canazei); expect(loadHome()).toEqual(canazei);
    saveHome(null); expect(loadHome()).toBeNull();
    store.set('mountpro_home_v1', '{rotto'); expect(loadHome()).toBeNull();
    store.set('mountpro_home_v1', '{"name":"x","lat":"46"}'); expect(loadHome()).toBeNull();
  });
  it('non entra nel backup né nelle impostazioni', () => {
    const app = readFileSync('App.tsx', 'utf8');
    const backup = app.slice(app.indexOf('const handleExportFullBackupJson'), app.indexOf('const handleExportFullBackupJson') + 2500);
    expect(backup).toContain('filtersStartup');
    expect(backup).not.toMatch(/\bhome\b|homePlace|mountpro_home/);
    expect(readFileSync('services/settingsService.ts', 'utf8')).not.toMatch(/mountpro_home|HomePlace/);
  });
});

// Un aggiornamento scaricato resta in attesa: lo attiva solo l'utente (richiesta del proprietario, 27/12/2026).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let bundles: { id: string; version: string; status: string }[] = [];
const spy = (name: string, result?: unknown) => vi.fn(async (a?: any) => { calls.push(a?.id ? `${name}:${a.id}` : name); return typeof result === 'function' ? result(a) : result; });
vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: {
    list: spy('list', () => ({ bundles })), current: spy('current', { bundle: { id: 'attivo', version: '1.0.0' } }),
    download: spy('download', { id: 'nuovo', version: '99.0.0' }), next: spy('next'), set: spy('set'), delete: spy('delete'),
  },
}));
vi.mock('@capacitor/app', () => ({ App: { getInfo: async () => ({ id: 'it.mountpro.explorer', build: '9' }) } }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  registerPlugin: () => ({}),
  CapacitorHttp: { get: async () => ({ status: 200, data: { version: '99.0.0', url: 'https://x/y.zip', minApkVersionCode: 1, apkVersionCode: 9 } }) },
}));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const connection: { type?: string } = {};
vi.stubGlobal('navigator', { onLine: true, connection });
vi.stubGlobal('__WEB_VERSION__', '1.0.0');

const { applyWebUpdateNow, checkForUpdates, isUpdateLater, updateLater } = await import('../services/appUpdater');

beforeEach(() => { calls.length = 0; bundles = []; store.clear(); connection.type = undefined; });

describe('aggiornamenti', () => {
  it('scarica la versione nuova ma non la attiva da sola', async () => {
    const r = await checkForUpdates({ force: true });
    expect([r.webReady, r.webBundleId]).toEqual(['99.0.0', 'nuovo']);
    expect(calls).toContain('download');
    expect(calls.filter(c => /^(next|set)/.test(c))).toEqual([]);
    await applyWebUpdateNow('nuovo');
    expect(calls).toContain('set:nuovo');
  });
  it('già scaricata: non la riscarica, e toglie solo i pacchetti vecchi mai attivati', async () => {
    bundles = [{ id: 'attivo', version: '1.0.0', status: 'success' }, { id: 'builtin', version: '0.9.0', status: 'success' },
      { id: 'saltato', version: '98.0.0', status: 'pending' }, { id: 'nuovo', version: '99.0.0', status: 'pending' }];
    await checkForUpdates({ force: true });
    expect(calls).not.toContain('download');
    expect(calls.filter(c => c.startsWith('delete'))).toEqual(['delete:saltato']);
  });
  it('la X vale solo per quella versione', () => {
    updateLater('99.0.0');
    expect(isUpdateLater('99.0.0')).toBe(true);
    expect(isUpdateLater('99.0.1')).toBe(false);
  });
});

// Richiesta 21: con i dati del telefono non si scarica niente da solo
describe('aggiornamenti solo con il Wi-Fi', () => {
  it('sui dati dice che c\'è la versione nuova ma non la scarica, e col Wi-Fi ricontrolla subito', async () => {
    connection.type = 'cellular';
    const r = await checkForUpdates();
    expect([r.webReady, r.webWaiting, r.waitsWifi]).toEqual([null, '99.0.0', true]);
    expect(calls).not.toContain('download');
    connection.type = 'wifi';
    expect((await checkForUpdates()).webReady).toBe('99.0.0');
    expect(calls).toContain('download');
  });
  it('sui dati propone quella già scaricata', async () => {
    connection.type = 'cellular';
    bundles = [{ id: 'nuovo', version: '99.0.0', status: 'pending' }];
    expect((await checkForUpdates()).webReady).toBe('99.0.0');
    expect(calls).not.toContain('download');
  });
  it('sui dati scarica se lo chiede l\'utente o se la scelta è spenta', async () => {
    connection.type = 'cellular';
    expect((await checkForUpdates({ force: true, anyNetwork: true })).webReady).toBe('99.0.0');
    store.set('mountpro_user_settings_v1', JSON.stringify({ updatesWifiOnly: false }));
    calls.length = 0;
    expect((await checkForUpdates({ force: true })).webReady).toBe('99.0.0');
    expect(calls).toContain('download');
  });
});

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
vi.stubGlobal('navigator', { onLine: true });
vi.stubGlobal('__WEB_VERSION__', '1.0.0');

const { applyWebUpdateNow, checkForUpdates, isUpdateLater, updateLater } = await import('../services/appUpdater');

beforeEach(() => { calls.length = 0; bundles = []; store.clear(); });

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

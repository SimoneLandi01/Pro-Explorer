import { afterEach, expect, it, vi } from 'vitest';
import { withLowPower } from '../services/settingsService.ts';

// Richiesta 6: si spegne quello che fa l'app, senza toccare le scelte salvate
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}), Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { get: vi.fn() } }));
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('accesi: rete spenta e punti radi; spenti: valgono le scelte di prima', () => {
  const mine = { lowPower: false, forceOfflineMode: false, recordMode: 'precisa' as const };
  expect(withLowPower(mine)).toBe(mine);
  expect(withLowPower({ ...mine, lowPower: true })).toMatchObject({ forceOfflineMode: true, recordMode: 'due-giorni' });
  expect(mine).toEqual({ lowPower: false, forceOfflineMode: false, recordMode: 'precisa' });
});

it('la rete è spenta già all\'avvio e il messaggio dice dove riaccenderla', async () => {
  vi.stubGlobal('localStorage', { getItem: () => '{"lowPower":true}', setItem() {}, removeItem() {} });
  vi.stubGlobal('navigator', { onLine: true });
  const { isOnline, assertNetworkAllowed } = await import('../services/network.ts');
  expect(isOnline()).toBe(false);
  expect(assertNetworkAllowed).toThrow(/Bassi consumi/);
});

import { beforeEach, expect, it, vi } from 'vitest';

// Permessi al primo avvio e avviso nei download (richiesta del proprietario, 30/12/2026)
let answer: Record<string, boolean> = {}, available = true;
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => available },
  registerPlugin: () => ({ status: async () => answer }),
}));
const { markPermissionsSeen, mayStopInBackground, missing, shouldAskAtStart } = await import('../services/appPermissions.ts');

beforeEach(() => {
  const m = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } } as unknown as Storage;
  answer = { location: true, notifications: false, battery: false, powerSave: true }; available = true;
});

it('si chiede una volta sola, solo se manca qualcosa e solo con l\'APK nuovo', async () => {
  expect(await shouldAskAtStart()).toBe(true);
  markPermissionsSeen();
  expect(await shouldAskAtStart()).toBe(false);
  globalThis.localStorage = { getItem: () => null } as unknown as Storage;
  available = false;
  expect(await shouldAskAtStart()).toBe(false);
  available = true;
  answer = { location: true, notifications: true, battery: true };
  expect(await shouldAskAtStart()).toBe(false);
});

it('un telefono che non conta i passi non li ha tra i permessi mancanti', () => {
  expect(missing({ location: false, notifications: true, battery: false })).toEqual(['location', 'battery']);
});

it('l\'avviso c\'è solo col risparmio acceso e senza il permesso', () => {
  expect(mayStopInBackground({ powerSave: true, battery: false })).toBe(true);
  expect(mayStopInBackground({ powerSave: true, battery: true })).toBe(false);
  expect(mayStopInBackground({ powerSave: false, battery: false })).toBe(false);
  expect(mayStopInBackground({})).toBe(false);
});

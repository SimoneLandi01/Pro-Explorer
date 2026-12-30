// GPX aperto da un'altra app, come Esplora file (richiesta 33). La parte Android si prova con lo scenario `gpx-da-fuori`.
import { beforeEach, expect, it, vi } from 'vitest';

let send: (e: { path?: string; name?: string; error?: string }) => Promise<void>;
let hasPlugin = true;
const remove = vi.fn();
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => hasPlugin, convertFileSrc: (p: string) => `https://localhost/_capacitor_file_${p}` },
  registerPlugin: () => ({ addListener: async (_: string, cb: typeof send) => { send = cb; return { remove }; } }),
}));
const { GPX_OPEN_ERRORS, listenOpenedGpx } = await import('../services/gpxOpen');

const onFile = vi.fn(), onError = vi.fn();
beforeEach(() => { hasPlugin = true; vi.clearAllMocks(); });

it('consegna il file con il suo nome e il suo contenuto', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<gpx/>')));
  listenOpenedGpx(onFile, onError);
  await send({ path: '/cache/aperto1.gpx', name: 'Giro.gpx' });
  const file: File = onFile.mock.calls[0][0];
  expect([file.name, await file.text()]).toEqual(['Giro.gpx', '<gpx/>']);
  expect(onError).not.toHaveBeenCalled();
});
it('dice cosa non va, invece di non fare niente', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  listenOpenedGpx(onFile, onError);
  await send({ error: 'notGpx' });
  await send({ path: '/cache/sparito.gpx' });
  expect(onError.mock.calls.flat()).toEqual([GPX_OPEN_ERRORS.notGpx, GPX_OPEN_ERRORS.unreadable]);
  expect(onFile).not.toHaveBeenCalled();
});
it('con un APK vecchio senza il plugin non ascolta e non dà errori', () => {
  hasPlugin = false;
  expect(listenOpenedGpx(onFile, onError)).not.toThrow();
  expect(remove).not.toHaveBeenCalled();
});

// Difetto 156: con «Forza modalità offline» alcune richieste partivano lo stesso.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

const get = vi.fn(async () => ({ status: 200, data: '{}', headers: {}, url: '' }));
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}), Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { get } }));
vi.mock('../services/demSample', () => ({ profileDemZoom: () => 12, elevationsFromDem: async (p: unknown[]) => p.map(() => null) }));

it('quote, neve, webcam e aggiornamenti non usano la rete; spenta la scelta tornano a usarla', async () => {
  const store = new Map([['mountpro_user_settings_v1', '{}']]), events: string[] = [];
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', { dispatchEvent: (e: Event) => events.push(e.type), addEventListener() {}, removeEventListener() {} });
  const fetched = vi.fn(async (_url: string) => new Response(JSON.stringify({ elevation: [1234] })));
  vi.stubGlobal('fetch', fetched);
  const { setForcedOffline, isOnline } = await import('../services/network');
  const { fetchAltitudes } = await import('../services/osmService');
  const { refreshSnow } = await import('../services/snowData');
  const { loadWebcams } = await import('../services/webcams');
  const { checkForUpdates } = await import('../services/appUpdater');

  setForcedOffline(true);
  expect(isOnline()).toBe(false);
  expect(await fetchAltitudes([{ lat: 46.1, lng: 11.1 }])).toEqual([null]);
  await refreshSnow();
  await expect(loadWebcams(() => {})).rejects.toThrow('offline');
  expect((await checkForUpdates({ force: true })).checked).toBe(false);
  expect(fetched).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();

  setForcedOffline(false);
  expect(events).toEqual(['offline', 'online']);
  expect(await fetchAltitudes([{ lat: 46.1, lng: 11.1 }])).toEqual([1234]);
  await refreshSnow();
  expect(get).toHaveBeenCalled();
});

it('spenta la scelta, si torna in rete solo quando il service worker ha tolto il blocco', async () => {
  const events: string[] = [], replies: (() => void)[] = [];
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: () => '{"forceOfflineMode":true}', setItem() {}, removeItem() {} });
  vi.stubGlobal('window', { dispatchEvent: (e: Event) => events.push(e.type) });
  const active = { postMessage: (m: { on: boolean }, [port]: MessagePort[]) => { replies.push(() => { port.postMessage(String(m.on)); port.close(); }); } };
  vi.stubGlobal('navigator', { onLine: true, serviceWorker: { ready: Promise.resolve({ active }), addEventListener() {} } });
  const { setForcedOffline, isOnline } = await import('../services/network');
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

  setForcedOffline(false); await wait(30);
  expect([isOnline(), events]).toEqual([false, []]); // il blocco c'è ancora: la prima richiesta fallirebbe
  replies.pop()!(); await wait(30);
  expect([isOnline(), events]).toEqual([true, ['online']]);

  setForcedOffline(true); // accesa: subito
  expect([isOnline(), events]).toEqual([false, ['online', 'offline']]);
  setForcedOffline(false); setForcedOffline(true); await wait(30); replies.forEach(r => r()); await wait(30); // ripensamento
  expect([isOnline(), events.length]).toEqual([false, 2]);
  setForcedOffline(false); await wait(1100); // nessuno risponde
  expect(isOnline()).toBe(true);
});

it('il service worker ferma tutto ciò che va fuori, anche dopo essere stato riavviato da Android', async () => {
  const caches = new Map<string, Map<string, Response>>();
  const cacheApi = {
    open: async (name: string) => {
      const c = caches.get(name) ?? caches.set(name, new Map()).get(name)!, key = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url);
      return { match: async (r: string) => c.get(key(r)), put: async (r: string, v: Response) => { c.set(key(r), v); }, delete: async (r: string) => c.delete(key(r)), keys: async () => [] };
    },
    keys: async () => [...caches.keys()], delete: async (n: string) => caches.delete(n),
  };
  const asked: string[] = [];
  const start = () => {
    const on: Record<string, (e: unknown) => void> = {};
    const self = { addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f; }, clients: { claim() {} }, skipWaiting() {}, location: { origin: 'https://localhost' } };
    new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(self, cacheApi, async (r: { url: string }) => { asked.push(r.url); return new Response('x'); });
    const say = async (v: boolean, port?: object) => { const jobs: Promise<unknown>[] = []; on.message({ data: { type: 'offline-forzato', on: v }, ports: port ? [port] : [], waitUntil: (p: Promise<unknown>) => jobs.push(p) }); await Promise.all(jobs); };
    const ask = async (url: string, method = 'GET') => {
      let answer: Promise<Response> | undefined;
      on.fetch({ request: { method, url, headers: new Headers(), mode: 'cors', destination: '' }, respondWith: (p: Promise<Response>) => { answer = p; }, waitUntil() {} });
      if (answer) await answer.catch(() => {}); else asked.push(url); // non toccata: va in rete da sola
    };
    return { say, ask };
  };
  const outside: [string, string?][] = [
    ['https://api.open-meteo.com/v1/forecast?x=1'], ['https://overpass-api.de/api/interpreter', 'POST'], ['https://brouter.de/brouter?x=1'],
    ['https://tiles.mapterhorn.com/12/1/1.webp'], ['https://a.tile.openstreetmap.org/9/1/1.png'], ['https://static.avalanche.report/bulletins/a.json'], ['https://fonts.googleapis.com/css2'],
  ];
  let sw = start();
  await sw.say(true);
  for (const o of outside) await sw.ask(...o);
  sw = start(); // riavviato: rilegge la scelta
  for (const o of outside) await sw.ask(...o);
  expect(asked).toEqual([]);
  await sw.ask('https://localhost/data/antenne.json');
  expect(asked).toEqual(['https://localhost/data/antenne.json']);
  let replied = 0;
  await sw.say(false, { postMessage: () => replied++ });
  expect(replied).toBe(1);
  for (const o of outside) await sw.ask(...o);
  expect(asked).toHaveLength(1 + outside.length);
});

it('nessun altro file decide da solo se c\'è rete', () => {
  const files = ['App.tsx', ...['services', 'components', 'utils'].flatMap(d => readdirSync(d).filter(f => /\.tsx?$/.test(f)).map(f => `${d}/${f}`))];
  const wrong = files.filter(f => f !== 'services/network.ts' && /navigator\.onLine|CapacitorHttp\./.test(readFileSync(f, 'utf8')));
  expect(wrong).toEqual([]);
});

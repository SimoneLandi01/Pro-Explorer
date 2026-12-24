import { beforeEach, expect, it, vi } from 'vitest';

// Difetto 104: sotto 2 GB liberi la WebView cancella IndexedDB, con tracce, tappe e punti salvati
const files = new Map<string, string>();
let noFiles = false;
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' }, Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async ({ path, data }: any) => { if (noFiles) throw new Error('ENOSPC'); files.set(path, data); },
    stat: async ({ path }: any) => { if (!files.has(path)) throw new Error('manca'); return {}; },
    deleteFile: async ({ path }: any) => { files.delete(path); },
    rename: async ({ from, to }: any) => { files.set(to, files.get(from)!); files.delete(from); },
    readFile: async ({ path }: any) => { if (!files.has(path)) throw new Error('manca'); return { data: files.get(path) }; },
  },
}));

/** Un IndexedDB finto, abbastanza per dbService */
const stores: Record<string, Map<string, any>> = { pois: new Map(), offline_state: new Map() };
const req = (result: any) => { const r: any = { result }; queueMicrotask(() => r.onsuccess?.()); return r; };
let full = false; // spazio finito: Chromium manda solo 'abort'
const db = {
  objectStoreNames: { contains: () => true },
  transaction: () => {
    const t: any = { error: new Error('QuotaExceededError'), objectStore: (n: string) => ({
      put: (v: any) => !full && stores[n].set(v.id ?? v.key, structuredClone(v)), delete: (k: string) => stores[n].delete(k), clear: () => stores[n].clear(),
      get: (k: string) => req(stores[n].get(k)), getAll: () => req([...stores[n].values()]),
    }) };
    setTimeout(() => (full ? t.onabort : t.oncomplete)?.());
    return t;
  },
};
vi.stubGlobal('indexedDB', { open: () => req(db) });
const wipe = () => Object.values(stores).forEach(s => s.clear());
const local = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => { local.set(k, v); } });
beforeEach(() => { full = false; noFiles = false; local.clear(); files.clear(); wipe(); vi.resetModules(); });
const load = async () => (await import('../services/dbService')).dbService;

it('tracce e punti salvati tornano dopo che la WebView ha cancellato l\'archivio', async () => {
  let s = await load();
  await s.setOfflineItem('active_gpx_tracks_v1', [{ id: 't1' }]);
  await s.savePois([{ id: 'custom-1', name: 'Mio' }, { id: 'osm-2', name: 'Rifugio' }] as any);
  await vi.waitFor(() => expect(files.size).toBe(2));
  wipe(); vi.resetModules(); s = await load(); // riavvio dell'app
  expect(await s.getOfflineItem('active_gpx_tracks_v1')).toEqual([{ id: 't1' }]);
  expect((await s.getAllPois()).map(p => p.id)).toEqual(['custom-1']);
});
it('chi ha già dei dati riceve la copia alla prima lettura', async () => {
  stores.offline_state.set('tour_waypoints_v1', { key: 'tour_waypoints_v1', value: [1] });
  await (await load()).getOfflineItem('tour_waypoints_v1');
  await vi.waitFor(() => expect(files.get('copia-personale-tour_waypoints_v1.json')).toBe('[1]'));
});
it('quello che si cancella apposta non torna', async () => {
  const s = await load();
  await s.savePois([{ id: 'custom-1' }] as any);
  await s.deletePois(['custom-1']);
  expect(await s.getAllPois()).toEqual([]);
  await s.setOfflineItem('active_gpx_tracks_v1', [{ id: 't1' }]);
  await s.clearAll();
  expect(await s.getOfflineItem('active_gpx_tracks_v1') ?? []).toEqual([]);
});
// Difetto 108: trovato dalla seconda revisione, prima di pubblicare
it('col telefono pieno i dati della copia si vedono lo stesso', async () => {
  let s = await load();
  await s.savePois([{ id: 'custom-1' }] as any);
  await s.setOfflineItem('active_gpx_tracks_v1', [{ id: 't1' }]);
  await vi.waitFor(() => expect(files.size).toBe(2));
  wipe(); vi.resetModules(); full = true; s = await load();
  expect((await s.getAllPois()).map(p => p.id)).toEqual(['custom-1']);
  expect(await s.getOfflineItem('active_gpx_tracks_v1')).toEqual([{ id: 't1' }]);
});
it('archivio svuotato ad app aperta: salvare un punto nuovo non cancella la copia di quelli di prima', async () => {
  let s = await load();
  await s.savePois([{ id: 'custom-1' }] as any);
  wipe();
  await s.savePois([{ id: 'custom-2' }] as any);
  vi.resetModules(); s = await load();
  expect((await s.getAllPois()).map(p => p.id).sort()).toEqual(['custom-1', 'custom-2']);
});
it('tornano anche i preferiti e i punti con una nota, non quelli scaricati soltanto', async () => {
  local.set('mountpro_favorites', JSON.stringify(['osm-1']));
  let s = await load();
  await s.savePois([{ id: 'osm-1' }, { id: 'osm-2', userNote: 'acqua' }, { id: 'osm-3' }] as any);
  wipe(); vi.resetModules(); s = await load();
  expect((await s.getAllPois()).map(p => p.id)).toEqual(['osm-1', 'osm-2']);
});
// Difetto 110: terza revisione, prima di pubblicare
const settle = () => new Promise(r => setTimeout(r, 30));
const restart = async () => { await settle(); vi.resetModules(); return load(); };
it('modifica rifiutata dall\'archivio pieno: al riavvio vale la copia, non il dato vecchio', async () => {
  let s = await load();
  await s.setOfflineItem('active_gpx_tracks_v1', ['t1', 't2']);
  await s.savePois([{ id: 'custom-1' }, { id: 'osm-2', userNote: 'vecchia' }] as any);
  await settle(); full = true;
  await s.setOfflineItem('active_gpx_tracks_v1', ['t2', 't3']);
  await s.savePois([{ id: 'custom-1', userNote: 'nuova' }] as any);
  await s.savePois([{ id: 'osm-2', userNote: '' }] as any);
  for (const stillFull of [true, false, false]) {
    s = await restart(); full = stillFull;
    expect(await s.getOfflineItem('active_gpx_tracks_v1')).toEqual(['t2', 't3']);
    expect((await s.getAllPois()).map(p => [p.id, p.userNote])).toEqual([['custom-1', 'nuova'], ['osm-2', '']]);
  }
  expect(stores.offline_state.get('active_gpx_tracks_v1').value).toEqual(['t2', 't3']);
});
it('punto non salvato da nessuna parte: errore, non silenzio', async () => {
  full = noFiles = true;
  await expect((await load()).savePois([{ id: 'custom-1' }] as any)).rejects.toThrow();
});
it('svuotare il database cancella le copie anche col telefono pieno', async () => {
  let s = await load();
  await s.savePois([{ id: 'custom-1' }] as any);
  await s.setOfflineItem('active_gpx_tracks_v1', ['t1']);
  await settle(); noFiles = true;
  await s.clearAll();
  s = await restart();
  expect(files.size).toBe(0);
  expect(await s.getAllPois()).toEqual([]);
  expect(await s.getOfflineItem('active_gpx_tracks_v1')).toBeNull();
});
it('copia rimasta indietro: al riavvio si riallinea; se è già giusta non si riscrive', async () => {
  let s = await load();
  await s.savePois([{ id: 'custom-1', userNote: 'vecchia' }] as any);
  noFiles = true;
  await s.savePois([{ id: 'custom-1', userNote: 'nuova' }] as any);
  await s.setOfflineItem('active_gpx_tracks_v1', ['t1']);
  noFiles = false; s = await restart();
  await s.getAllPois(); await s.getOfflineItem('active_gpx_tracks_v1'); await settle();
  expect(files.get('copia-personale-punti.json')).toContain('nuova');
  expect(files.get('copia-personale-active_gpx_tracks_v1.json')).toBe('["t1"]');
  files.set('copia-personale-active_gpx_tracks_v1.json', 'intatto');
  s = await restart(); await s.getOfflineItem('active_gpx_tracks_v1'); await settle();
  expect(files.get('copia-personale-active_gpx_tracks_v1.json')).toBe('intatto');
});

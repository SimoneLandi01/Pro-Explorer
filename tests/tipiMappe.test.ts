// Mappe offline con scelta del tipo (richiesta 4): Montagna, Neve e Satellite, ognuna per conto suo
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('maplibre-gl', () => ({ addProtocol: () => {}, setWorkerUrl: () => {} }));
vi.mock('../services/maplibreProtocols.ts', () => ({ getDemTile: async () => null }));

const store = new Map<string, string>(), blocks = new Set<string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
vi.stubGlobal('window', new EventTarget());
vi.stubGlobal('caches', { open: async () => ({ keys: async () => [...blocks].map(url => ({ url })), delete: async (r: { url: string }) => blocks.delete(r.url) }) });

import { loadOfflineTypes, loadPhotoFine, offlineTypeState, savedTypeBytes } from '../components/OfflineTypes.tsx';
import { OUTDOOR_LATEST_SIZES, outdoorToDownload } from '../services/appShared.ts';
import { DETAIL_FILE_NAME, detectArchiveKind, SATELLITE_FILE_NAME, type OfflineArchiveKind } from '../services/offlineVectorStore.ts';
import { deleteSavedSnow, savedSnow } from '../services/snowData.ts';

const info = (...kinds: OfflineArchiveKind[]) => Object.fromEntries(kinds.map(kind => [kind, { kind, sizeBytes: OUTDOOR_LATEST_SIZES[kind], savedAt: 1 }]));
const snow = (d: string) => {
  const f = (n: string) => ({ file: `${n}-${d}.pmtiles`, byte: 1000, minzoom: 7, maxzoom: 13 });
  return { versione: 1, creato: '', stima: d, fotoDa: d, fotoA: d, bounds: [10, 45, 13, 47], neve: f('neve'), foto: { ...f('foto'), da: d, a: d } };
};
const setSnow = (latest: string, saved?: string) => store.set('mountpro_prova_neve_v1', JSON.stringify({ latest: snow(latest), saved: saved ? snow(saved) : null, checked: 1 }));
beforeEach(() => { store.clear(); blocks.clear(); });

describe('tipi di mappa da scaricare', () => {
  it('Montagna e Satellite si scaricano separati', () => {
    expect(outdoorToDownload({})).toEqual(['vector', 'terrain', 'trails']);
    expect(outdoorToDownload({}, 'satellite')).toEqual(['satellite']);
    expect(offlineTypeState('montagna', info('vector', 'terrain', 'trails'))).toMatchObject({ todo: 0, partial: false });
    expect(offlineTypeState('montagna', info('vector'))).toMatchObject({ todo: OUTDOOR_LATEST_SIZES.terrain + OUTDOOR_LATEST_SIZES.trails, partial: true });
    expect(offlineTypeState('satellite', info('satellite')).todo).toBe(0);
  });
  it('senza una data vera dei dati non se ne mostra una inventata', () => {
    const dated = (dataDate: string) => offlineTypeState('montagna', { vector: { ...info('vector').vector, dataDate } as any }).line;
    expect(dated('1970-01-01T00:00:00Z')).toBe(''); expect(dated('2026-12-20T00:00:00Z')).toContain('2026');
  });
  it('satellite leggero o dettagliato: passando al dettagliato si scarica solo la parte che manca', () => {
    expect(outdoorToDownload({}, 'satellite', true)).toEqual(['satellite', 'detail']);
    expect(outdoorToDownload(info('satellite'), 'satellite', true)).toEqual(['detail']);
    expect(offlineTypeState('satellite', info('satellite'), true)).toMatchObject({ partial: true });
    expect(offlineTypeState('satellite', info('satellite'), false)).toMatchObject({ partial: false, todo: 0 });
    // Dettagliata già sul telefono e scelta «Leggera»: resta completa, e un file rovinato si riscarica
    expect(outdoorToDownload(info('satellite', 'detail'), 'satellite', false)).toEqual([]);
    expect(outdoorToDownload({ ...info('satellite'), detail: { kind: 'detail', sizeBytes: 5, savedAt: 1, damaged: true } as any }, 'satellite', false)).toEqual(['detail']);
    expect(loadPhotoFine()).toBe(true); store.set('mountpro_offline_photo_v1', 'leggera'); expect(loadPhotoFine()).toBe(false);
  });
  it('la neve salvata ieri va scaricata di nuovo, quella di oggi no', () => {
    setSnow('2026-12-28', '2026-12-27'); expect(offlineTypeState('neve', {})).toMatchObject({ used: 1000, todo: 1000 });
    setSnow('2026-12-28', '2026-12-28'); expect(offlineTypeState('neve', {})).toMatchObject({ used: 1000, todo: 0 });
    store.clear(); expect(offlineTypeState('neve', {})).toMatchObject({ used: 0, unknown: true });
  });
  it('di partenza Montagna, più la neve per chi l\'aveva già salvata; scelta rovinata: si riparte da lì', () => {
    expect(loadOfflineTypes()).toEqual(['montagna']);
    setSnow('2026-12-28', '2026-12-27'); expect(loadOfflineTypes()).toEqual(['montagna', 'neve']);
    store.set('mountpro_offline_types_v1', '["satellite","altro"]'); expect(loadOfflineTypes()).toEqual(['satellite']);
    store.set('mountpro_offline_types_v1', '{rotto'); expect(loadOfflineTypes()).toEqual(['montagna', 'neve']);
  });
  it('eliminando la neve spariscono i suoi pezzi e restano quelli della stima nuova', async () => {
    setSnow('2026-12-28', '2026-12-27');
    for (const d of ['2026-12-27', '2026-12-28']) blocks.add(`https://neve.local/neve-${d}.pmtiles?b=0`);
    await deleteSavedSnow();
    expect(savedSnow()).toBeNull(); expect([...blocks]).toEqual(['https://neve.local/neve-2026-12-28.pmtiles?b=0']);
  });
});

it('file importato: la foto dal satellite non finisce al posto del rilievo', async () => {
  const file = (name: string) => {
    const meta = new TextEncoder().encode(JSON.stringify({ name })), b = new Uint8Array(127 + 1 + meta.length), v = new DataView(b.buffer);
    b.set(new TextEncoder().encode('PMTiles')); b[7] = 3;
    const at = (o: number, n: number) => v.setBigUint64(o, BigInt(n), true);
    at(8, 127); at(16, 1); at(24, 128); at(32, meta.length); at(56, b.length);
    b[97] = 1; b[98] = 1; b[99] = 4; b.set(meta, 128); // senza compressione, tessere WebP
    return new File([b], 'x.pmtiles');
  };
  expect(await detectArchiveKind(file(SATELLITE_FILE_NAME))).toBe('satellite');
  expect(await detectArchiveKind(file(DETAIL_FILE_NAME))).toBe('detail');
  expect(await detectArchiveKind(file('Rilievo'))).toBe('terrain');
});

// Difetto 146: nelle Impostazioni si contava solo la mappa Montagna
it('il contatore delle mappe sul telefono conta ogni tipo', () => {
  const file = { kind: 'vector' as const, sizeBytes: 5, savedAt: 0 };
  expect(savedTypeBytes({}).length).toBe(0);
  expect(savedTypeBytes({ satellite: file }).length).toBe(1);
  expect(savedTypeBytes({ vector: file, satellite: file, detail: file }).length).toBe(2);
});

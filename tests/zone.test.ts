// Montagna divisa per zone (richiesta 47)
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('maplibre-gl', () => ({ addProtocol: () => {}, setWorkerUrl: () => {} }));
vi.mock('../services/maplibreProtocols.ts', () => ({ getDemTile: async () => null }));
const get = vi.hoisted(() => vi.fn());
vi.mock('../services/network.ts', async original => ({ ...(await original<object>()), nativeGet: get }));
const memory = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });
vi.stubGlobal('window', new EventTarget());
vi.stubGlobal('caches', { open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [] }) });

import PIECES from '../services/mapZones.json';
import { loadZonePick, offlineTypeState } from '../components/OfflineTypes.tsx';
import { OUTDOOR_LATEST_SIZES } from '../services/appShared.ts';
import { fileNameOf } from '../services/offlineVectorStore.ts';
import { isMapFile, MAP_ZONES, mapFileSpec, montagnaToDownload, openZoneArchive, placeInZone, readZoneTail, zoneBytes, ZoneSource, zonesInfo, zoneTail, type OutdoorInfo, type Ranges, type ZoneInfo } from '../services/mapZones.ts';

const file = (kind: 'vector' | 'terrain' | 'trails') => ({ kind, sizeBytes: OUTDOOR_LATEST_SIZES[kind], savedAt: 1 });
const zone = (v: Partial<ZoneInfo> = {}): ZoneInfo => ({ sizeBytes: 1000, savedAt: 1, todo: [], stale: false, ...v });
beforeEach(() => { get.mockReset().mockRejectedValue(new Error('senza rete')); memory.clear(); });

describe('tratti delle zone', () => {
  it('vengono dai file pubblicati oggi: dopo una mappa nuova va rilanciato npm run maps:zone', () => {
    expect(PIECES.vector.size).toBe(OUTDOOR_LATEST_SIZES.vector); expect(PIECES.terrain.size).toBe(OUTDOOR_LATEST_SIZES.terrain);
  });
  it('sono in ordine, dentro il file, senza sovrapporsi, e cominciano dall\'inizio (serve ad aprire la mappa)', () => {
    for (const { size, zones } of Object.values(PIECES)) {
      expect(Object.keys(zones).sort()).toEqual(MAP_ZONES.map(z => z.id).sort());
      for (const ranges of Object.values(zones) as Ranges[]) {
        expect(ranges[0][0]).toBe(0); expect(ranges[0][1]).toBeGreaterThanOrEqual(16384);
        ranges.reduce((end, [from, bytes]) => { expect(from).toBeGreaterThanOrEqual(end); expect(bytes).toBeGreaterThan(0); return from + bytes; }, 0);
        const [from, bytes] = ranges.at(-1)!; expect(from + bytes).toBeLessThanOrEqual(size);
      }
    }
  });
  it('in coda vanno con il peso giusto e un nome che Android accetta', () => {
    for (const id of ['vectorbz', 'terrainvn'] as const) {
      const s = mapFileSpec(id); expect(id).toMatch(/^[a-z0-9]+$/); expect(isMapFile(id)).toBe(true);
      expect(s.ranges!.split(',').reduce((n, r) => n + Number(r.split('-')[1]), 0)).toBe(s.total); expect(s.fileBytes).toBeGreaterThan(s.total);
    }
    expect(mapFileSpec('trails').ranges).toBeUndefined(); expect(isMapFile('apk')).toBe(false);
    expect(new Set([...MAP_ZONES.flatMap(z => [fileNameOf(`vector${z.id}`), fileNameOf(`terrain${z.id}`)]), fileNameOf('vector')]).size).toBe(9);
  });
});

describe('lettura', () => {
  const ranges: Ranges = [[0, 3], [10, 4]], saved = new Blob(['abcklmn']);
  const text = async (s: ZoneSource, o: number, n: number) => new TextDecoder().decode((await s.getBytes(o, n)).data);
  it('trova il posto di un tratto, e solo se c\'è tutto', () => {
    expect([placeInZone(ranges, 0, 3), placeInZone(ranges, 11, 2), placeInZone(ranges, 2, 2), placeInZone(ranges, 5, 1), placeInZone(ranges, 13, 2)]).toEqual([0, 4, -1, -1, -1]);
  });
  it('quello che la zona ha si legge senza rete, il resto si chiede alla rete; senza rete è un errore, non una tessera vuota', async () => {
    const s = new ZoneSource('https://x/f', [{ ranges, file: saved }]);
    expect(await text(s, 11, 2)).toBe('lm'); expect(get).not.toHaveBeenCalled();
    await expect(s.getBytes(5, 2)).rejects.toThrow();
    get.mockResolvedValue({ status: 206, data: btoa('fg'), url: '' }); expect(await text(s, 5, 2)).toBe('fg');
  });
  it('il file dice da quale mappa viene; tagliato o rovinato non conta', async () => {
    const good = new Blob([saved, zoneTail({ url: 'https://x/f', ranges })]);
    expect(await readZoneTail(good)).toEqual({ url: 'https://x/f', ranges });
    for (const bad of [good.slice(0, good.size - 1), good.slice(1), saved, new Blob([])]) expect(await readZoneTail(bad)).toBeNull();
  });
  it('a metà di un aggiornamento le zone vengono da due mappe: senza rete si vedono tutte e due', async () => {
    // Un file vero, piccolo: indice con una tessera sola (la 0/0/0), poi il contenuto
    const HEAD = 16384, make = (text: string) => { // la prima lettura è sempre di 16 KB
      const dir = [1, 0, 1, text.length, 1], json = '{}', b = new Uint8Array(HEAD + text.length), v = new DataView(b.buffer);
      b.set(new TextEncoder().encode('PMTiles')); b[7] = 3;
      [127, dir.length, 127 + dir.length, json.length, 0, 0, HEAD, text.length].forEach((n, i) => v.setBigUint64(8 + i * 8, BigInt(n), true));
      b[96] = 1; b[97] = 1; b[98] = 1; b[99] = 1;
      b.set(dir, 127); b.set(new TextEncoder().encode(json), 127 + dir.length); b.set(new TextEncoder().encode(text), HEAD);
      return b;
    };
    // «nuova» non ha la tessera (solo l'indice), «vecchia» sì
    const z = (id: string, url: string, bytes: Uint8Array, has: number) => ({ id, kind: 'terrain', zone: id.slice(-2), url, ranges: [[0, has]], stale: url === 'vecchia', file: new File([bytes.slice(0, has) as BlobPart], id, { lastModified: 1 }) }) as any;
    const vecchia = make('monti'), nuova = make('altro');
    const read = async (saved: any[]) => new TextDecoder().decode((await openZoneArchive('terrain', saved)!.archive.getZxy(0, 0, 0))!.data);
    expect(await read([z('terrainbz', 'nuova', nuova, HEAD), z('terraintn', 'vecchia', vecchia, vecchia.length)])).toBe('monti');
    expect(await read([z('terrainbz', 'nuova', nuova, nuova.length), z('terraintn', 'vecchia', vecchia, HEAD)])).toBe('altro');
    await expect(read([z('terrainbz', 'nuova', nuova, HEAD), z('terraintn', 'vecchia', vecchia, HEAD)])).rejects.toThrow(); // in nessuna delle due: errore, non vuota
  });
  it('dalla rete si legge una mappa sola: quella di più zone, a parità la nuova', () => {
    const z = (id: string, url: string, stale: boolean) => ({ id, kind: 'vector', zone: id.slice(-2), url, ranges, stale, file: new File(['x'], id, { lastModified: 1 }) }) as any;
    const vecchie = [z('vectorbz', 'v', true), z('vectortn', 'v', true)];
    expect(openZoneArchive('vector', vecchie)!.archive.source.getKey()).toBe('v');
    expect(openZoneArchive('vector', [vecchie[0], z('vectortn', 'n', false)])!.archive.source.getKey()).toBe('n');
    const a = openZoneArchive('vector', vecchie); expect(openZoneArchive('vector', vecchie)!.archive).toBe(a!.archive); // non riparte a ogni controllo
    expect(openZoneArchive('vector', [])).toBeNull();
    expect(zonesInfo([vecchie[0]])).toMatchObject({ bz: { stale: true, todo: ['vectorbz', 'terrainbz'] } }); expect(zonesInfo([])).toBeUndefined();
  });
});

describe('scelta', () => {
  it('una zona sono mappa e rilievo, più la rete per i percorsi una volta sola', () => {
    expect(montagnaToDownload({}, 'tutta')).toEqual(['vector', 'terrain', 'trails']);
    expect(montagnaToDownload({}, [])).toEqual([]);
    expect(montagnaToDownload({}, ['tn', 'bz'])).toEqual(['vectorbz', 'terrainbz', 'vectortn', 'terraintn', 'trails']);
    expect(montagnaToDownload({ trails: file('trails'), zones: { bz: zone() } }, ['bz', 'bl'])).toEqual(['vectorbl', 'terrainbl']);
  });
  it('chi ha già il file intero non scarica niente, qualunque zona sia scelta', () => {
    expect(montagnaToDownload({ vector: file('vector'), terrain: file('terrain'), trails: file('trails') }, ['bz'])).toEqual([]);
  });
  it('una zona salvata a metà o vecchia si completa anche se non è più tra le scelte', () => {
    expect(montagnaToDownload({ trails: file('trails'), zones: { bz: zone({ todo: ['terrainbz'] }) } }, [])).toEqual(['terrainbz']);
  });
  it('peso e stato nella pagina', () => {
    const info: OutdoorInfo = { trails: file('trails'), zones: { bz: zone() } }, used = 1000 + OUTDOOR_LATEST_SIZES.trails;
    expect(offlineTypeState('montagna', info, false, ['bz'])).toMatchObject({ used, todo: 0, partial: false, line: 'Alto Adige' });
    expect(offlineTypeState('montagna', info, false, ['bz', 'tn'])).toMatchObject({ used, todo: zoneBytes('tn'), partial: false, adding: true });
    expect(offlineTypeState('montagna', { ...info, zones: { bz: zone({ todo: ['terrainbz'] }) } }, false, ['bz'])).toMatchObject({ partial: true, adding: false });
    expect(offlineTypeState('montagna', { ...info, zones: { bz: zone({ todo: ['vectorbz', 'terrainbz'], stale: true }) } }, false, ['bz'])).toMatchObject({ partial: false, adding: false });
    // La rete per i percorsi vecchia è un aggiornamento, non una zona in più; se manca, la mappa è da completare
    expect(offlineTypeState('montagna', { ...info, trails: { ...file('trails'), sizeBytes: 5 } }, false, ['bz'])).toMatchObject({ todo: OUTDOOR_LATEST_SIZES.trails, partial: false, adding: false });
    expect(offlineTypeState('montagna', { zones: { bz: zone() } }, false, ['bz'])).toMatchObject({ partial: true, adding: false });
  });
  it('i resti di una zona accanto al file intero si contano nello spazio occupato', () => {
    expect(offlineTypeState('montagna', { vector: file('vector'), zones: { bz: zone() } }).used).toBe(OUTDOOR_LATEST_SIZES.vector + 1000);
  });
  it('di partenza tutta; la scelta si ricorda, rovinata riparte da lì', () => {
    expect(loadZonePick()).toBe('tutta');
    memory.set('mountpro_offline_zones_v1', '["vn","bz","altro"]'); expect(loadZonePick()).toEqual(['bz', 'vn']);
    memory.set('mountpro_offline_zones_v1', '{rotto'); expect(loadZonePick()).toBe('tutta');
  });
});

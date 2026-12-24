import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemUrl, fetchOnlineDem, halveTerrarium } from '../services/demOnline';

// Difetto 93: scheda, isoipse e profili usavano fonti diverse, e senza rete la quota era la media dei punti vicini
const elevationsFromDem = vi.fn();
vi.mock('../services/demSample', () => ({ profileDemZoom: () => 12, elevationsFromDem }));
const load = () => import('../services/osmService');
const net = vi.fn();
beforeEach(() => {
  vi.resetModules();
  elevationsFromDem.mockReset(); net.mockReset();
  vi.stubGlobal('fetch', net); vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => { vi.useRealTimers(); });
const P = { lat: 46.53635, lng: 11.82153 }, Q = { lat: 46.53627, lng: 11.8219 };

describe('una sola fonte per le quote (difetto 93)', () => {
  it('dove c\'è il rilievo non chiede niente alla rete', async () => {
    elevationsFromDem.mockResolvedValue([2590, 2585]);
    expect(await (await load()).fetchAltitudes([P, Q])).toEqual([2590, 2585]);
    expect(net).not.toHaveBeenCalled();
  });
  it('dove il rilievo manca chiede Open-Meteo solo per quel punto', async () => {
    elevationsFromDem.mockResolvedValue([2590, null]);
    net.mockResolvedValue(new Response(JSON.stringify({ elevation: [2587.4] })));
    expect(await (await load()).fetchAltitudes([P, Q])).toEqual([2590, 2587]);
    expect(net).toHaveBeenCalledTimes(1);
    expect(String(net.mock.calls[0][0])).toContain('latitude=46.53627&');
  });
  it('senza rilievo e senza rete la quota resta ignota, non una media dei punti vicini', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    elevationsFromDem.mockResolvedValue([null]);
    const m = await load();
    m.seedElevationCacheFromPoints([{ lat: 46.54, lng: 11.82, ele: 2100 }, { lat: 46.53, lng: 11.825, ele: 2900 }]);
    expect(await m.fetchAltitudeForCoordinate(P.lat, P.lng)).toBeNull();
  });
});

describe('rilievo dalla rete', () => {
  it('stessa fonte del file salvato', () => expect(buildDemUrl(12, 1, 2)).toBe('https://tiles.mapterhorn.com/12/1/2.webp'));
  it('dimezza facendo la media delle quote, non dei colori', () => {
    const px = new Uint8ClampedArray(512 * 512 * 4);
    // A cavallo di un multiplo di 256 la media dei colori darebbe una quota sbagliata di oltre 100 m
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const v = 32768 + (x % 2 ? 2560 : 2559), i = (y * 512 + x) * 4;
      px[i] = v >> 8; px[i + 1] = v & 255; px[i + 3] = 255;
    }
    const o = halveTerrarium(px);
    expect(o[0] * 256 + o[1] + o[2] / 256 - 32768).toBe(2559.5);
  });
});

describe('quote dentro l\'app', () => {
  const pois = JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8'));
  const names = JSON.parse(readFileSync('public/data/nomi-nordest.json', 'utf8'));
  it('punti e nomi hanno quote possibili (Ortles 3905 m)', () => {
    const all = [...pois.elements.map((e: any) => e.demEle ?? parseFloat(String(e.tags.ele).replace(',', '.'))), ...names.names.map((r: any[]) => r[4]).filter(Boolean)];
    expect(all.length).toBeGreaterThan(100000);
    expect(all.filter((v: number) => !(v > -20 && v <= 3905))).toEqual([]);
  });
  it('le quote stimate vengono dal rilievo controllato', () => expect(pois.meta.elevationSource).toContain('Mapterhorn'));
});

// Difetti 96-98, trovati rileggendo il lavoro
const mai = (_u: unknown, o?: RequestInit) => new Promise<Response>((_, ko) => o?.signal?.addEventListener('abort', () => ko(new Error('interrotto'))));
describe('rete lenta o assente (difetto 96)', () => {
  it('il service worker pubblicato salva le tessere del rilievo', () => expect(readFileSync('public/sw.js', 'utf8')).toContain("url.hostname === 'tiles.mapterhorn.com'"));
  it('senza rete chiede lo stesso: risponde la copia salvata', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    net.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await fetchOnlineDem(12, 1, 2)).toBeNull();
    expect(net).toHaveBeenCalledTimes(1);
  });
  it('rilievo e quote non aspettano più di 8 secondi', async () => {
    vi.useFakeTimers();
    net.mockImplementation(mai);
    const dem = fetchOnlineDem(12, 1, 2);
    elevationsFromDem.mockResolvedValue([null]);
    const alt = (await load()).fetchAltitudes([P]);
    await vi.advanceTimersByTimeAsync(8100);
    expect(await dem).toBeNull();
    expect(await alt).toEqual([null]);
  });
  it('un rilievo bloccato non nasconde il meteo', async () => {
    vi.useFakeTimers();
    elevationsFromDem.mockReturnValue(new Promise(() => {}));
    net.mockResolvedValue(new Response('{}', { status: 500 }));
    let done = false;
    (await import('../services/analysisService')).analyzeLocationPhysics(P.lat, P.lng).then(() => { done = true; }, () => { done = true; });
    await vi.advanceTimersByTimeAsync(8100);
    expect(done).toBe(true);
  });
});

describe('quote di un percorso (difetto 97)', () => {
  it('con più di 160 punti chiede quote lungo tutto il percorso, fino in fondo', async () => {
    const pts = Array.from({ length: 400 }, (_, i) => ({ lat: 46 + i / 1000, lng: 11 }));
    elevationsFromDem.mockResolvedValue(pts.map(() => null));
    net.mockImplementation(async (u: string) => new Response(JSON.stringify({ elevation: new URL(u).searchParams.get('latitude')!.split(',').map(() => 1500) })));
    const out = await (await load()).fetchAltitudes(pts);
    expect(out[399]).toBe(1500);
    const known = out.flatMap((e, i) => (e === null ? [] : [i]));
    expect(known).toHaveLength(160);
    expect(Math.max(...known.slice(1).map((k, i) => k - known[i]))).toBeLessThanOrEqual(3);
  });
  const tappe = [{ id: 'a', name: 'A', ...P }, { id: 'b', name: 'B', lat: 46.55, lng: 11.85 }] as any[];
  const percorso = async () => (await load()).computeHikingTourRoute(tappe);
  it('senza nessuna quota lo dice, invece di mostrare dislivello zero', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    net.mockRejectedValue(new TypeError('Failed to fetch'));
    elevationsFromDem.mockImplementation(async (p: unknown[]) => p.map(() => null));
    const r = (await percorso())!;
    expect(r.profileUnknown).toBe(true);
    expect(r.stats.elevationUnknown).toBe(true);
  });
  it('col rilievo il dislivello è noto', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    net.mockRejectedValue(new TypeError('Failed to fetch'));
    elevationsFromDem.mockImplementation(async (p: { lat: number }[]) => p.map(q => Math.round((q.lat - 46) * 4000)));
    const r = (await percorso())!;
    expect(r.stats.elevationUnknown).toBeUndefined();
    expect(r.stats.elevationGain).toBeGreaterThan(30);
  });
});

describe('quote scritte in OSM (difetto 98)', () => {
  const pois = JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')).elements;
  it('«1.450 m» è 1450 m, non 1: resta e l\'app la legge giusta', async () => {
    const e = pois.find((x: any) => x.id === 12622887101);
    expect(e.tags.ele).toBe('1.450 m');
    expect((await load()).processOsmElements([e], 'All')[0].altitude).toBe(1450);
  });
  it('una quota impossibile per il terreno è sostituita da quella del rilievo', () => {
    const e = pois.find((x: any) => x.id === 199514203); // rifugio scritto a 2160 m, terreno 2059-2096
    expect(e.tags.ele).toBeUndefined();
    expect(e.demEle).toBeGreaterThan(2050); expect(e.demEle).toBeLessThan(2100);
  });
});

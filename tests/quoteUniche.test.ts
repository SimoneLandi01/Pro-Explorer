import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemUrl, halveTerrarium } from '../services/demOnline';

// Difetto 93: scheda, isoipse e profili usavano fonti diverse, e senza rete la quota era la media dei punti vicini
const elevationsFromDem = vi.fn();
vi.mock('../services/demSample', () => ({ elevationsFromDem }));
const load = () => import('../services/osmService');
const net = vi.fn();
beforeEach(() => {
  vi.resetModules();
  elevationsFromDem.mockReset(); net.mockReset();
  vi.stubGlobal('fetch', net); vi.stubGlobal('navigator', { onLine: true });
});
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

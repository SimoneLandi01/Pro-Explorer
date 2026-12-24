import { beforeEach, describe, expect, it, vi } from 'vitest';

const getDemTile = vi.fn();
vi.mock('../services/maplibreProtocols', () => ({ getDemTile }));

const SIZE = 256;
let height: (x: number, y: number) => number;
beforeEach(() => {
  vi.resetModules();
  getDemTile.mockReset().mockResolvedValue(new ArrayBuffer(8));
  height = () => 0;
  vi.stubGlobal('createImageBitmap', async () => {
    const b = { width: SIZE, height: SIZE, close() { b.width = 0; b.height = 0; } }; // come nel browser: dopo close vale 0
    return b;
  });
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() {
      return {
        drawImage() {},
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          if (!w || !h) throw new Error('IndexSizeError');
          const data = new Uint8ClampedArray(w * h * 4);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const v = height(x, y) + 32768, i = (y * w + x) * 4; // formato Terrarium: (R*256 + G + B/256) - 32768
            data[i] = Math.floor(v / 256); data[i + 1] = Math.floor(v) % 256; data[i + 2] = Math.floor((v % 1) * 256);
          }
          return { data };
        },
      };
    }
  });
});
const load = () => import('../services/demSample');
// Posizione del punto con la formula delle tessere di OpenStreetMap
const tileOf = (lat: number, lng: number, z: number) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n };
};
const P = { lat: 46.4769, lng: 11.7706 }; // Canazei

describe('demSample', () => {
  it('chiede la tessera giusta e legge la quota Terrarium', async () => {
    height = () => 1465;
    const { elevationsFromDem } = await load();
    expect(await elevationsFromDem([P], 12)).toEqual([1465]);
    const t = tileOf(P.lat, P.lng, 12);
    expect(getDemTile).toHaveBeenCalledWith(12, Math.floor(t.x), Math.floor(t.y));
  });
  it('interpola tra i pixel (pendio di 10 m per pixel)', async () => {
    height = x => 1000 + x * 10;
    const { elevationsFromDem } = await load();
    const fx = (tileOf(P.lat, P.lng, 12).x % 1) * SIZE - 0.5;
    const [e] = await elevationsFromDem([P], 12);
    expect(Math.abs(e! - (1000 + fx * 10))).toBeLessThanOrEqual(1);
  });
  it('dove il rilievo manca, o la quota è impossibile, dà null e non zero', async () => {
    height = () => 9500;
    const { elevationsFromDem } = await load();
    expect(await elevationsFromDem([P], 12)).toEqual([null]);
    getDemTile.mockResolvedValue(null);
    expect(await elevationsFromDem([{ lat: 45, lng: 11 }], 12)).toEqual([null]);
  });
  it('punti vicini leggono la tessera una volta sola', async () => {
    const { elevationsFromDem } = await load();
    await elevationsFromDem([P, { lat: P.lat + 0.0001, lng: P.lng }, P], 12);
    expect(getDemTile).toHaveBeenCalledTimes(1);
  });
  // Difetto 95: restava «senza rilievo» fino al riavvio dopo un attimo senza rete
  it('una tessera non letta si richiede di nuovo', async () => {
    height = () => 2590;
    getDemTile.mockResolvedValueOnce(null);
    const { elevationsFromDem } = await load();
    expect(await elevationsFromDem([P], 12)).toEqual([null]);
    expect(await elevationsFromDem([P], 12)).toEqual([2590]);
  });
  // Difetto 95: dopo aver scaricato un rilievo nuovo si leggevano ancora le tessere del vecchio
  it('con un rilievo nuovo si dimenticano le tessere del vecchio', async () => {
    const { elevationsFromDem, setDemSampleZoom } = await load();
    height = () => 2102; expect(await elevationsFromDem([P], 12)).toEqual([2102]);
    setDemSampleZoom(12);
    height = () => 2380; expect(await elevationsFromDem([P], 12)).toEqual([2380]);
  });
});

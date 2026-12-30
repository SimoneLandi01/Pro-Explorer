// Pendenze ed esposizione: mai colorate da un rilievo troppo grossolano, che spiana i versanti ripidi
import { beforeEach, describe, expect, it, vi } from 'vitest';
const online = vi.hoisted(() => vi.fn());
vi.mock('../services/demOnline', () => ({ fetchOnlineDem: online, ONLINE_DEM_MAX_ZOOM: 12 }));
vi.stubGlobal('createImageBitmap', async () => ({}));
vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(256 * 256 * 4).fill(128) }) }) }) });

import { buildElevationGrid, setLocalDemSource } from '../services/contourLayer.ts';

/** Rilievo salvato che ha solo questi zoom, come fuori dalle zone scaricate */
const saved = (...zooms: number[]) => setLocalDemSource({ minZoom: 0, maxZoom: 13, getTile: async z => { if (!zooms.includes(z)) throw new Error('senza rete'); return new ArrayBuffer(8); } });
beforeEach(() => { online.mockReset().mockResolvedValue(null); });

describe('rilievo per le pendenze', () => {
  it('fuori dalle zone salvate, senza rete, resta solo il rilievo generale (zoom 9): niente colori', async () => {
    saved(0, 5, 9);
    for (const z of [10, 11, 12, 13, 15]) expect(await buildElevationGrid(z, 0, 0, 4)).toBeNull();
  });
  it('dentro le zone usa quello più fine', async () => {
    saved(9, 10, 11, 12, 13);
    for (const z of [10, 13, 15]) expect(await buildElevationGrid(z, 0, 0, 4)).not.toBeNull();
  });
  it('dove il 13 manca va bene il 12, anche dalla rete', async () => {
    saved(12); expect(await buildElevationGrid(14, 0, 0, 4)).not.toBeNull();
    saved(); online.mockImplementation(async (z: number) => (z === 12 ? new ArrayBuffer(8) : null)); expect(await buildElevationGrid(14, 0, 0, 4)).not.toBeNull();
  });
});

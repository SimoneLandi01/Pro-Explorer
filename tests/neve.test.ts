import { describe, expect, it, vi } from 'vitest';
vi.mock('maplibre-gl', () => ({ addProtocol: () => {}, setWorkerUrl: () => {} }));
vi.mock('../services/maplibreProtocols.ts', () => ({ getDemTile: async () => null }));
import { isSnowManifest, snowAge } from '../services/snowData.ts';
import { MARGIN, SIDE, boxBlur, paintSnow, shade } from '../services/snowPaint.ts';

const file = { file: 'neve-20261222-0310.pmtiles', byte: 1000, minzoom: 7, maxzoom: 13 };
const ok = { versione: 1, creato: '', stima: '2026-12-22', fotoDa: '2026-12-05', fotoA: '2026-12-16', bounds: [10, 45, 13, 47], neve: file, foto: { ...file, da: '', a: '' } };

describe('neve di oggi', () => {
  it('accetta solo indici completi, con nomi di file semplici', () => {
    expect(isSnowManifest(ok)).toBe(true);
    for (const bad of [null, {}, { ...ok, versione: 2 }, { ...ok, stima: 'ieri' }, { ...ok, neve: { ...file, file: '../altro.pmtiles' } }, { ...ok, foto: undefined }]) expect(isSnowManifest(bad)).toBe(false);
  });
  it("conta i giorni dalla stima sul calendario, non sulle ore", () => {
    expect(snowAge('2026-12-22', new Date(2026, 11, 22, 23, 59).getTime())).toBe(0);
    expect(snowAge('2026-12-22', new Date(2026, 11, 23, 0, 1).getTime())).toBe(1);
    expect(snowAge('2026-12-31', new Date(2027, 0, 3, 12).getTime())).toBe(3);
  });
});

describe('disegno della neve', () => {
  const n = SIDE * SIDE, all = (v: number) => new Float32Array(n).fill(v);
  const photo = (r: number, g: number, b: number) => { const p = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) p.set([r, g, b, 255], i * 4); return p; };
  const mid = (128 * 256 + 128) * 4;
  const alpha = (p: Uint8ClampedArray, snow: number, forest: number, rock = 0) => paintSnow(p, all(snow), all(forest), all(1), all(1), all(rock))[mid + 3];
  it('copre i prati, non dove non c’è neve', () => {
    expect(alpha(photo(120, 110, 80), 1, 0)).toBeGreaterThan(245);
    expect(alpha(photo(120, 110, 80), 0, 0)).toBe(0);
  });
  it('copre anche i versanti neri d’ombra, ma lascia vedere bosco e pareti', () => {
    expect(alpha(photo(4, 10, 8), 1, 0)).toBeGreaterThan(245);
    expect(alpha(photo(20, 35, 20), 1, 1)).toBeLessThan(60);
    expect(alpha(photo(60, 60, 60), 1, 0, 1)).toBeLessThan(80);
  });
  it('la media non sposta e non cambia un campo uniforme', () => {
    expect([...boxBlur(new Float32Array(100).fill(3), 10, 10, 2)].every(v => Math.abs(v - 3) < 1e-4)).toBe(true);
    const peak = new Float32Array(121); peak[60] = 9;
    expect(boxBlur(peak, 11, 11, 1)[60]).toBeCloseTo(1);
  });
  it('il sole viene da sud: versante sud più chiaro del nord, pareti riconosciute', () => {
    const w = 20, tilt = (s: number) => shade(Float32Array.from({ length: w * w }, (_, i) => Math.floor(i / w) * s), w, w, 25);
    const south = tilt(-15), north = tilt(15), wall = tilt(-60); // la riga cresce verso sud
    expect(south.sun[210]).toBeGreaterThan(1.3); expect(north.sun[210]).toBeLessThan(0.3);
    expect(south.rock[210]).toBe(0); expect(wall.rock[210]).toBe(1);
  });
  it('il margine basta per la media più larga', () => { expect(MARGIN).toBeGreaterThanOrEqual(14 + 4); });
});

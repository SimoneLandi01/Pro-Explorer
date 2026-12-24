import { expect, it } from 'vitest';
import { terrariumPixels, upscaleQuarter } from '../services/demUpscale';

// Rilievo fine solo sui monti: dove la tessera di zoom 14 manca, si ricava da quella sopra senza spostare niente
const at = (x: number, y: number) => 1500 + 3 * x - 2 * y;
const parent = new Float32Array(65536).map((_, i) => at((i % 256) + 0.5, (i >> 8) + 0.5));
it('un quarto ingrandito resta allo stesso posto e alla stessa quota', () => {
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const up = upscaleQuarter(parent, sx, sy);
    for (const [x, y] of [[1, 1], [100, 30], [254, 254], [128, 200]]) expect(up[y * 256 + x]).toBeCloseTo(at(sx * 128 + (x + 0.5) / 2, sy * 128 + (y + 0.5) / 2), 2);
  }
});
it('le quote tornano uguali dopo il giro in pixel', () => {
  const px = terrariumPixels(Float32Array.of(2881.25, -3.5, 0));
  expect([0, 4, 8].map(i => px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768)).toEqual([2881.25, -3.5, 0]);
});

import { expect, it } from 'vitest';
import { toAppZoom, toMapZoom } from '../services/mainMap';

const EARTH = 40075016.686;
it('zoom app (tessere 256) e zoom MapLibre (tessere 512) danno gli stessi metri per pixel', () => {
  for (const z of [8, 13, 15.5, 17]) {
    expect(EARTH / (512 * 2 ** toMapZoom(z))).toBeCloseTo(EARTH / (256 * 2 ** z), 6);
    expect(toAppZoom(toMapZoom(z))).toBe(z);
  }
});

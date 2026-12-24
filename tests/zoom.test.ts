import { expect, it } from 'vitest';
import { setupContours, toAppZoom, toMapZoom } from '../services/mainMap';

const EARTH = 40075016.686;
it('zoom app (tessere 256) e zoom MapLibre (tessere 512) danno gli stessi metri per pixel', () => {
  for (const z of [8, 13, 15.5, 17]) {
    expect(EARTH / (512 * 2 ** toMapZoom(z))).toBeCloseTo(EARTH / (256 * 2 ** z), 6);
    expect(toAppZoom(toMapZoom(z))).toBe(z);
  }
});

// Difetto 102: scaricato il rilievo fine, le isolinee restavano a 26 m fino al riavvio dell'app
it('le isolinee cambiano indirizzo con il dettaglio del rilievo', () => {
  expect(setupContours(14)).not.toBe(setupContours(12));
  expect(setupContours(14)).toBe(setupContours(14));
});

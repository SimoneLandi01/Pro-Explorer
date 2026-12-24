import { describe, expect, it } from 'vitest';
import { isKeyboardOpen } from '../services/keyboardHeight.ts';

// Difetto 111: la mappa conserva l'altezza solo quando è la tastiera ad accorciare la pagina
describe('altezza della mappa con la tastiera', () => {
  const full = { w: 360, h: 800 };
  it('pagina più bassa con una casella attiva: tastiera', () => {
    expect(isKeyboardOpen(full, { w: 360, h: 491 }, false, true)).toBe(true);
  });
  it('la casella perde il fuoco prima che la tastiera si chiuda: ancora aperta', () => {
    expect(isKeyboardOpen(full, { w: 360, h: 520 }, true, false)).toBe(true);
  });
  it('pagina tornata alta: chiusa', () => {
    expect(isKeyboardOpen(full, full, true, true)).toBe(false);
  });
  it('schermo diviso o telefono ruotato: non è la tastiera', () => {
    expect(isKeyboardOpen(full, { w: 360, h: 400 }, false, false)).toBe(false);
    expect(isKeyboardOpen(full, { w: 800, h: 200 }, true, true)).toBe(false);
  });
});

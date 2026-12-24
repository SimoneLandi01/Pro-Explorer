import { describe, expect, it } from 'vitest';
import { describeFeature } from '../services/mapInspect';

// Difetto 92: Sfornioi di Mezzo mostrava «Cima · 2256 m» (stima del rilievo) e sotto «Quota 2425 m» (mappa)
const feature = (sourceLayer: string, properties: Record<string, unknown>) =>
  ({ sourceLayer, properties, geometry: { type: 'Point', coordinates: [12.26729, 46.34869] } }) as any;
const open = (layer: string, p: Record<string, unknown>) => describeFeature(feature(layer, p), {} as any)!;

describe('quota di un punto della mappa (difetto 92)', () => {
  it('cime, passi e rifugi portano alla scheda la quota della mappa, una volta sola', () => {
    for (const [layer, kind] of [['peaks', 'peak'], ['peaks', 'saddle'], ['pois', 'food']]) {
      const item = open(layer, { kind, name: 'Sfornioi Di Mezzo', ele: 2425 });
      expect(item.ele).toBe(2425);
      expect(item.facts.some(f => f.label === 'Quota')).toBe(false);
    }
  });
  it('senza quota nella mappa resta vuota: la scheda la cerca nel rilievo', () => {
    expect(open('peaks', { kind: 'peak', name: 'Senza quota' }).ele).toBeUndefined();
    expect(open('pois', { kind: 'bench', ele: '' }).ele).toBeUndefined();
  });
});

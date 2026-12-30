import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { legVia } from '../utils/legShape';

// Difetto 161: spostata una tappa il tratto torna dritto, ma sulla mappa restava continuo come un sentiero
const via: [number, number][] = [[46.48, 11.8], [46.482, 11.803], [46.485, 11.805]];
const a = { lat: 46.48, lng: 11.8 }, b = { lat: 46.485, lng: 11.805, via };

describe('forma di un tratto da GPX', () => {
  it('resta finché le due tappe sono al loro posto', () => {
    expect(legVia(a, b)).toBe(via);
    expect(legVia({ lat: 46.4805, lng: 11.8 }, b)).toBe(via); // 55 m
  });
  it('sparisce se una delle due è spostata o tolta', () => {
    expect(legVia({ lat: 46.482, lng: 11.8 }, b)).toEqual([]);
    expect(legVia(a, { ...b, lat: 46.49 })).toEqual([]);
    expect(legVia(a, { lat: 46.485, lng: 11.805 })).toEqual([]);
  });
  it('calcolo e disegno usano la stessa regola', () => {
    expect(fs.readFileSync('services/osmService.ts', 'utf8')).toMatch(/\.\.\.legVia\(a, b\)/);
    expect(fs.readFileSync('services/osmService.ts', 'utf8')).toMatch(/dashed: !legVia\(/);
    expect(fs.readFileSync('App.tsx', 'utf8')).toMatch(/drawn \?\?/);
  });
});

// Itinerari inclusi nell'app (components/dati/scialp.json): dati completi e dentro la zona della mappa.
import fs from 'node:fs';
import { expect, it } from 'vitest';

const { features } = JSON.parse(fs.readFileSync('components/dati/scialp.json', 'utf8'));

it('gli itinerari di scialpinismo sono inclusi e completi', () => {
  expect(new Set(features.map((f: any) => f.properties.id)).size).toBeGreaterThan(250);
  for (const { properties: p, geometry: g } of features) {
    expect(p.nome, p.id).toBeTruthy();
    expect(['c2c', 'osm'], p.id).toContain(p.fonte); // la fonte va sempre citata
    expect(['salita', 'discesa', 'entrambe'], p.id).toContain(p.verso);
    expect([0, 1, 2, 3, 4], p.id).toContain(p.liv);
    expect(p.max, p.id).toBeGreaterThan(p.min);
    expect(g.type).toBe('LineString');
    expect(g.coordinates.length, p.id).toBeGreaterThan(1);
    expect(g.coordinates.every(([lng, lat]: number[]) => lng > 10 && lng < 14.5 && lat > 45 && lat < 47.5), p.id).toBe(true);
  }
});
it('il menu delle mappe usa il file incluso nella compilazione', () => {
  expect(fs.readFileSync('components/MapsSheet.tsx', 'utf8')).toContain("from './dati/scialp.json?url'");
});

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { normalizeSearchText, searchLocalPois } from '../services/localSearch';
import { parsePoiBundle } from '../services/poiBundle';
import type { POI } from '../types';
import { KM_PER_DEG } from './helpers';

const CANAZEI = { lat: 46.4769, lng: 11.7706 };
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * KM_PER_DEG;
const search = (pois: POI[], q: string, extra = {}) => searchLocalPois(pois, q, {
  category: 'all', sortMode: 'relevance', favorites: new Set<string>(),
  distanceKm: p => km(CANAZEI, p.coordinates),
  distanceBetweenKm: (a, b) => km(a.coordinates, b.coordinates), ...extra,
});

let pois: POI[];
// I punti veri dell'app: con pochi punti inventati il blocco della 1.2.41 non si vedeva
beforeAll(() => { pois = parsePoiBundle(JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')))!.pois; });

describe('ricerca tra i punti dell\'app', () => {
  it('scrivendo una lettera alla volta non si ferma (prima «fo» bloccava oltre un minuto)', () => {
    expect(pois.length).toBeGreaterThan(20000);
    search(pois, 'zz'); // prepara i testi
    for (const word of ['fontana', 'marmolada', 'rifugio', 'acqua']) {
      for (let n = 2; n <= word.length; n++) {
        const t = performance.now();
        search(pois, word.slice(0, n));
        expect(performance.now() - t, word.slice(0, n)).toBeLessThan(500);
      }
    }
  });
  it('trova tutte le parole, senza badare ad accenti e maiuscole', () => {
    const hits = search(pois, 'RIFÙGIO canazei');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(normalizeSearchText(`${h.name} ${h.categoryLabel} ${h.locality} ${h.description}`)).toMatch(/canazei/);
    expect(search(pois, 'zzqqxx')).toEqual([]);
  });
  it('al massimo 14 risultati; per distanza dal più vicino', () => {
    const hits = search(pois, 'fontana', { sortMode: 'distance' });
    expect(hits.length).toBe(14);
    const d = hits.map(h => km(CANAZEI, h.coordinates));
    expect(d).toEqual([...d].sort((a, b) => a - b));
  });
  it('lo stesso punto salvato due volte compare una volta sola, gli omonimi lontani restano', () => {
    const base = { ...search(pois, 'rifugio')[0], name: 'Prova Doppione' };
    const at = (id: string, dLat: number) => ({ ...base, id, coordinates: { lat: CANAZEI.lat + dLat, lng: CANAZEI.lng } });
    expect(search([at('a', 0), at('b', 0.001), at('c', 0.1)], 'prova doppione').map(p => p.id)).toEqual(['a', 'c']);
  });
});

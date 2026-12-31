import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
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
  }, 20000); // conta il limite per lettera: il totale dipende da quanto va veloce il PC
  it('trova tutte le parole, senza badare ad accenti e maiuscole', () => {
    const hits = search(pois, 'RIFÙGIO canazei');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(normalizeSearchText(`${h.name} ${h.categoryLabel} ${h.locality} ${h.description}`)).toMatch(/canazei/);
    expect(search(pois, 'zzqqxx')).toEqual([]);
  });
  it('al massimo 14 risultati; per distanza dal più vicino', () => {
    const hits = search(pois, 'fontan', { sortMode: 'distance' });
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

it('difetto 165: con la mappa lontana i luoghi dell\'elenco dentro l\'app non spariscono', async () => {
  const { dropFarNamesakes } = await import('../services/osmService');
  const at = (id: string, lat: number, lng: number) => ({ id, name: id, coordinates: { lat, lng } }) as any;
  const pordoi = at('nam-saddle-pordoi', 46.487, 11.813), hut = at('osm-rifugio', 46.49, 11.81), polonia = at('pho-1', 52.2, 21);
  const roma = { lat: 41.9, lng: 12.5 }, canazei = { lat: 46.477, lng: 11.771 };
  // Da Roma il rifugio già nell'app è lontano come il passo: prima bastava a far sparire tutto il resto
  expect(dropFarNamesakes([pordoi, polonia], [hut], roma)).toEqual([pordoi, polonia]);
  expect(dropFarNamesakes([pordoi, polonia, at('pho-2', 41.8, 12.6)], [], roma).map(p => p.id)).toEqual(['nam-saddle-pordoi', 'pho-2']);
  expect(dropFarNamesakes([pordoi, polonia], [hut], canazei)).toEqual([pordoi]);
});

it('difetto 165: un omonimo trovato in rete vicino a Roma non fa sparire il luogo dell\'elenco interno', async () => {
  const names = { kinds: ['town'], names: [['Bolzano - Bozen', 0, 4649000, 1135000, 262]] };
  const photon = { features: [{ geometry: { coordinates: [12.5, 41.9] }, properties: { osm_id: 1, osm_type: 'W', osm_key: 'highway', osm_value: 'residential', name: 'Via Bolzano', city: 'Roma', countrycode: 'IT' } }] };
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (String(url).includes('nomi-nordest') ? names : String(url).includes('photon') ? photon : []) }));
  vi.resetModules();
  const { searchOsmPoisByName } = await import('../services/osmService');
  const found = (await searchOsmPoisByName('Bolzano', true, { lat: 41.9, lng: 12.5 })).map(p => p.name);
  vi.unstubAllGlobals(); vi.resetModules();
  expect(found.some(n => /Via Bolzano/.test(n))).toBe(true); // altrimenti la prova non vale
  expect(found).toContain('Bolzano - Bozen');
});

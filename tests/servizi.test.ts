// Bagni e servizi nella ricerca (richiesta 49): categoria, dati dentro l'app, scheda.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { isServiceWord, SERVICES, serviceFacts, serviceOf, servicesNear, serviceToPoi } from '../services/publicServices.ts';
import { getDistance } from '../utils/geo.ts';
import { searchKindOf } from '../services/searchKinds.ts';

const images = readFileSync('services/mapImages.ts', 'utf8');
const data = JSON.parse(readFileSync('public/data/servizi-nordest.json', 'utf8')) as { kinds: Record<string, [number, number, string, string | number, Record<string, string>?][]> };

describe('servizi nella ricerca', () => {
  it('riconosce la categoria da come si scrive', () => {
    const cases: [string, string | null][] = [['bagno', 'toilets'], ['Bagni', 'toilets'], ['wc', 'toilets'], ['farm', 'pharmacy'], ['pronto soccorso', 'hospital'], ['bancomat', 'bank'],
      ['stazione', 'train'], ['autobus', 'bus'], ['negozio sport', 'sports'], ['Canazei', null], ['Passo Pordoi', null], ['Bagni di Lusnizza', null], ['b', null], ['', null]];
    for (const [term, kind] of cases) expect(serviceOf(term), term).toBe(kind);
  });
  it('con poche lettere propone la categoria ma non mette i posti davanti ai nomi', () => {
    expect(isServiceWord('bagno')).toBe(true);
    expect(isServiceWord('bagn')).toBe(false);
  });
  it('nessuna parola vale per due categorie, nemmeno per rifugi, laghi e bar', () => {
    const words = Object.values(SERVICES).flatMap(s => s.words);
    expect(new Set(words).size).toBe(words.length);
    expect(words.filter(w => searchKindOf(w))).toEqual([]);
  });
  it('ogni categoria ha un simbolo e dei posti, tutti nella zona', () => {
    expect(Object.keys(data.kinds).sort()).toEqual(Object.keys(SERVICES).sort());
    for (const [kind, rows] of Object.entries(data.kinds)) {
      expect(images, kind).toMatch(new RegExp(`'?(poi-)?${kind}'?: \\{ icon`));
      expect(rows.length, kind).toBeGreaterThan(200);
      expect(rows.filter(([lat, lng]) => !(lat > 44.5 && lat < 47.3 && lng > 10 && lng < 14.2)).length, kind).toBe(0);
      expect(new Set(rows.map(r => r[3])).size, kind).toBe(rows.length);
    }
  });
  it('la scheda ha tipo, nome e quota ancora da leggere dal rilievo', () => {
    const poi = serviceToPoi('toilets', data.kinds.toilets.find(r => !r[2])! as never);
    expect(poi).toMatchObject({ mapKind: 'toilets', categoryLabel: 'Bagno pubblico', altitude: 0 });
    expect(poi.name).toBe('Bagno pubblico');
    expect(poi.id).toMatch(/^srv-toilets-/);
  });
  it('dice «gratis» solo se è scritto nei dati', () => {
    expect(serviceFacts('toilets', {})).toEqual([]);
    expect(serviceFacts('toilets', { fee: 'no', wheelchair: 'yes' })).toEqual(['gratis', 'accessibile in sedia a rotelle']);
    expect(serviceFacts('toilets', { fee: '1 €' })).toEqual(['a pagamento']);
    expect(serviceFacts('pharmacy', { fee: 'no' })).toEqual([]);
  });
  it('dal più vicino al più lontano', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => data }));
    const near = (await servicesNear('toilets', { lat: 46.4767, lng: 11.7704 }))!;
    const km = near.map(p => getDistance(46.4767, 11.7704, p.coordinates.lat, p.coordinates.lng));
    expect(near.length).toBe(data.kinds.toilets.length);
    expect(km[0]).toBeLessThan(1); // Canazei
    expect(km.slice(0, 50)).toEqual([...km.slice(0, 50)].sort((a, b) => a - b));
    vi.unstubAllGlobals();
  });
});

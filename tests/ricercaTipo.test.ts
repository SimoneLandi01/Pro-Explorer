// Difetto 182: «rifugio» dava per primi i posti chiamati proprio «Rifugio», a 55 km. Una parola generica vale come tipo.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { searchLocalPois } from '../services/localSearch';
import { sameKindSamePlace, searchOsmPoisByName } from '../services/osmService';
import { parsePoiBundle } from '../services/poiBundle';
import { kindRank, nearestOfKind, RANK_LIMITS, searchKindOf } from '../services/searchKinds';
import { POIType, type POI } from '../types';
import { getDistance } from '../utils/geo';

const CANAZEI = { lat: 46.4769, lng: 11.7706 }, MERANO = { lat: 46.67, lng: 11.16 };
const [KIND_RESULTS] = RANK_LIMITS;
const km = (p: POI) => getDistance(CANAZEI.lat, CANAZEI.lng, p.coordinates.lat, p.coordinates.lng);
const local = (pois: POI[], q: string) => searchLocalPois(pois, q, {
  category: 'all', sortMode: 'relevance', favorites: new Set<string>(), distanceKm: km,
  distanceBetweenKm: (a, b) => getDistance(a.coordinates.lat, a.coordinates.lng, b.coordinates.lat, b.coordinates.lng),
});
const online = (q: string, from = CANAZEI) => searchOsmPoisByName(q, true, from, undefined, true);
const rising = (d: number[]) => d.every((x, i) => !i || x >= d[i - 1] - 0.05);

// Punti e nomi veri dell'app
let pois: POI[];
beforeAll(() => {
  pois = parsePoiBundle(JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')))!.pois;
  const raw = JSON.parse(readFileSync('public/data/nomi-nordest.json', 'utf8'));
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (String(url).includes('nomi-nordest') ? raw : JSON.parse(readFileSync(`public${url}`, 'utf8'))) }));
});

describe('una parola generica vale come tipo', () => {
  it('singolare, plurale, accenti e maiuscole; con un nome accanto no', () => {
    for (const q of ['rifugio', 'Rifugi', ' RIFUGIO ']) expect(searchKindOf(q)?.labels).toEqual(['Rifugio']);
    for (const q of ['rifug', 'rifugio contrin', 'passo pordoi', 'cima undici', 'Canazei', '']) expect(searchKindOf(q)).toBeNull();
  });
  it('nell\'archivio: i più vicini di quel tipo, dal più vicino', () => {
    for (const [q, type] of [['rifugio', POIType.REFUGE], ['bivacchi', POIType.BIVOUAC], ['fontane', POIType.FOUNTAIN], ['picnic', POIType.PICNIC]] as const) {
      const hits = local(pois, q), first = hits.slice(0, KIND_RESULTS), nearest = Math.min(...pois.filter(p => p.type === type).map(km));
      expect(first.length, q).toBe(KIND_RESULTS); expect(first.every(p => p.type === type), q).toBe(true);
      expect(rising(first.map(km)), q).toBe(true); expect(km(first[0]), q).toBeCloseTo(nearest, 5);
    }
  });
  it('il posto lontano chiamato solo «Rifugio» non passa davanti', () => {
    const far = { ...pois[0], id: 'nam-restaurant-1', name: 'Rifugio', type: POIType.VIEWPOINT, categoryLabel: 'Ristorante', osmSubkind: 'place' as const, coordinates: { lat: 46.68, lng: 11.12 } };
    const hits = local([far, ...pois], 'rifugio'); expect(km(hits[0])).toBeLessThan(3); expect(hits.findIndex(p => p.id === far.id)).not.toBe(0);
  });
  it('i bivacchi segnati «Ricovero» contano come bivacchi; la parola scritta in una nota si ritrova', () => {
    const at = (id: string, name: string, categoryLabel: string, d: number, more = {}): POI => ({ ...pois[0], id, name, type: POIType.BIVOUAC, categoryLabel, osmSubkind: 'bivouac', coordinates: { lat: CANAZEI.lat + d, lng: CANAZEI.lng }, ...more });
    expect(local([at('b', 'Bivacco B', 'Bivacco', 0.2), at('r', 'Bivacco R', 'Ricovero', 0.1)], 'bivacco').map(p => p.id)).toEqual(['r', 'b']);
    expect(local([at('n', 'Rifugio N', 'Rifugio', 0.1, { userNote: 'Bella cascata, dietro' })], 'cascata').map(p => p.id)).toEqual(['n']);
  });
  it('due fontane senza nome a 100 metri sono due fontane; lo stesso punto due volte no', () => {
    const at = (id: string, m: number): POI => ({ ...pois[0], id, name: 'Fontana Senza Nome', type: POIType.FOUNTAIN, categoryLabel: 'Fontana / Sorgente', osmSubkind: 'fountain', coordinates: { lat: CANAZEI.lat + m / 111190, lng: CANAZEI.lng } });
    expect(local([at('a', 0), at('b', 100), at('c', 105)], 'fontana').map(p => p.id)).toEqual(['a', 'b']);
  });
});

describe('cime, passi e altri luoghi dall\'elenco dei nomi, anche senza rete', () => {
  it('i più vicini del tipo giusto (prima «passo» dava una frazione a 52 km)', async () => {
    for (const [q, label, within] of [['passo', 'Passo montano', 6], ['cima', 'Picco montuoso', 5], ['lago', 'Lago alpino', 12], ['picnic', 'Area picnic', 2], ['ricoveri', 'Pensilina o ricovero', 5], ['ferrata', 'Via ferrata', 15]] as const) {
      const hits = await online(q), first = hits.filter(p => p.categoryLabel === label);
      expect(first.length, q).toBeGreaterThan(5); expect(hits[0].categoryLabel, q).toBe(label);
      expect(km(hits[0]), q).toBeLessThan(within); expect(rising(first.map(km)), q).toBe(true);
    }
  });
  it('le malghe si riconoscono dal nome; chi ha la parola in mezzo viene dopo', async () => {
    const hits = await online('malghe'), kind = searchKindOf('malghe')!, ranks = hits.map(p => kindRank(kind, p));
    expect(ranks[0]).toBe(0); expect(ranks).toEqual([...ranks].sort()); expect(hits[0].name).toMatch(/^(Malga|Casera)/); expect(km(hits[0])).toBeLessThan(10);
  });
  it('da Merano: le malghe col nome in due lingue («Leiteralm - Malga Leiter») e tutte le più vicine', async () => {
    const from = (p: POI) => getDistance(MERANO.lat, MERANO.lng, p.coordinates.lat, p.coordinates.lng), hits = (await online('malga', MERANO)).slice(0, KIND_RESULTS);
    expect(hits).toHaveLength(KIND_RESULTS); expect(hits.slice(0, 5).some(p => / - Malga/.test(p.name))).toBe(true); expect(from(hits[0])).toBeLessThan(8); expect(rising(hits.map(from))).toBe(true);
    // Prima i ristoranti con «malga» nel nome toglievano il posto alle malghe subito dietro
    const raw = JSON.parse(readFileSync('public/data/nomi-nordest.json', 'utf8')), last = from(hits.at(-1)!);
    const missing = raw.names.filter((r: any) => /^Malga /.test(r[0]) && getDistance(MERANO.lat, MERANO.lng, r[2] / 1e5, r[3] / 1e5) < last - 1.5 && !hits.some(h => getDistance(h.coordinates.lat, h.coordinates.lng, r[2] / 1e5, r[3] / 1e5) < 1.5));
    expect(missing.map((r: any) => r[0])).toEqual([]);
  });
  it('il paese che si chiama proprio così resta trovabile: Laghi (VI)', async () => {
    const hits = await online('laghi', { lat: 45.91, lng: 11.27 }); expect(hits.findIndex(p => p.name === 'Laghi' && p.categoryLabel === 'Paese')).toBeGreaterThan(-1);
  });
  it('il paese vince sulle frazioni, e conta la parola scritta: Laghi, non Lago; Casere, dopo le malghe', async () => {
    const at = (p: POI, lat: number, lng: number) => getDistance(p.coordinates.lat, p.coordinates.lng, lat, lng) < 2;
    expect((await online('laghi')).some(p => p.name === 'Laghi' && at(p, 45.82, 11.27))).toBe(true);
    expect((await online('casere', { lat: 46.5, lng: 11.35 })).some(p => p.name === 'Casere' && at(p, 46.25, 11.49))).toBe(true);
  });
  it('funivie, parcheggi e pareti non sono malghe; una fontana segnata come lago non è un lago', async () => {
    const lift = (await online('malga', MERANO)).slice(0, KIND_RESULTS).filter(p => /Impianto|Stazione|Parcheggio|Sentiero|Parete/.test(p.categoryLabel || ''));
    expect(lift.map(p => p.name)).toEqual([]);
    expect((await online('lago', { lat: 46.5, lng: 11.35 })).filter(p => /fontana|brunnen/i.test(p.name)).map(p => p.name)).toEqual([]);
  });
  it('le valli non perdono il posto per i tanti nomi con «valle»: da Vicenza ce ne sono 30', async () => {
    const hits = (await online('valle', { lat: 45.55, lng: 11.55 })).slice(0, KIND_RESULTS);
    expect(hits.filter(p => p.categoryLabel === 'Valle')).toHaveLength(KIND_RESULTS);
  });
  it('due cime vicine con quote diverse sono due cime; due fontane a 50 metri sono due fontane', async () => {
    expect((await online('cima')).slice(0, KIND_RESULTS).filter(p => /Ciampanil dl Sela/.test(p.name)).length).toBeGreaterThan(1);
    const p = (id: string, osmSubkind: any, m: number, altitude: number): POI => ({ ...pois[0], id, osmSubkind, altitude, coordinates: { lat: CANAZEI.lat + m / 111190, lng: CANAZEI.lng } });
    expect(sameKindSamePlace(p('nam-1', 'peak', 0, 2600), p('nam-2', 'peak', 98, 2560))).toBe(false);
    expect(sameKindSamePlace(p('nam-1', 'peak', 0, 2600), p('pho-2', 'peak', 98, 0))).toBe(true);
    expect(sameKindSamePlace(p('a', 'fountain', 0, 0), p('nam-2', 'fountain', 50, 0))).toBe(false);
    expect(sameKindSamePlace(p('a', 'fountain', 0, 0), p('nam-2', 'fountain', 10, 0))).toBe(true);
  });
  it('un nome vero si cerca come prima', async () => {
    expect((await online('passo pordoi'))[0].name).toMatch(/Pordoi/); expect((await online('marmolada'))[0].name).toMatch(/Marmolada/);
  });
  it('chi non c\'entra non compare', () => {
    const p = (name: string, categoryLabel: string): any => ({ name, categoryLabel, type: POIType.VIEWPOINT, coordinates: CANAZEI });
    expect(nearestOfKind(searchKindOf('passo')!, [p('Compasso', 'Frazione'), p('Passo', 'Frazione'), p('Forcella Pordoi', 'Passo montano')], km).map(x => x.name)).toEqual(['Forcella Pordoi', 'Passo']);
  });
});

// Nomi e numeri dei sentieri (richiesta 27): regole con cui si costruisce lo strato `trails` e cosa apre il dito
import { describe, expect, it } from 'vitest';
import { mergeLines, packEles, signOf, trailClimb, trailFeatures, trailLine, trailName } from '../maps-build/sentieri.mjs';
import { describeTrails, trailProfile } from '../services/mapInspect';
import { mapLegend } from '../services/mapLegend';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { signImage, signWithRef, trailSignSvg } from '../services/trailSign';
import { climbAlong } from '../utils/climb';
import { CONTENT_LAYERS } from '../services/mapContent';
import { buildOutdoorStyle } from '../services/maplibreStyle';

type Tags = Record<string, string>;
const nodes = new Map(Array.from({ length: 20 }, (_, i) => [i, [11 + i * 0.001, 46]] as [number, number[]]));
const way = (id: number, refs: number[], tags: Tags = {}) => [id, { id, type: 'way', refs, tags: { highway: 'path', ...tags } }] as const;
const rel = (id: number, members: (number | [number, string] | { rel: number })[], tags: Tags) => ({
  id, tags: { type: 'route', route: 'hiking', network: 'lwn', ...tags },
  members: members.map(m => (typeof m === 'number' ? { type: 'way', ref: m, role: '' } : Array.isArray(m) ? { type: 'way', ref: m[0], role: m[1] } : { type: 'relation', ref: m.rel, role: '' })),
});
const build = (ways: ReturnType<typeof way>[], relations: ReturnType<typeof rel>[] = []) => {
  const { features, trails } = trailFeatures({ ways: new Map(ways as any), relations, nodes, inBox: () => true });
  return { trails, list: features.map((f: any) => ({ ...f.properties, info: JSON.parse(f.properties.info), points: f.geometry.coordinates.length })) };
};

describe('numeri e nomi dei sentieri nella mappa', () => {
  it('il numero viene dalla relazione, la difficoltà dal tratto', () => {
    const { list } = build([way(1, [0, 1]), way(2, [1, 2], { sac_scale: 'demanding_mountain_hiking' })], [rel(9, [1, 2], { ref: '512', name: 'Sentiero CAI 512', cai_scale: 'EE' })]);
    expect(list.map(f => [f.sign, f.sac])).toEqual([['red|white_bar|', undefined], ['red|white_bar|', 'T3']]);
    expect(list[0].ids).toBe(',9,');
    expect(list[0].info[0]).toMatchObject({ i: '9', r: '512', c: 'EE', g: 'T3' }); // anche dal tratto senza grado: vale il più difficile
    expect(list[0].info[0].m).toBeGreaterThan(150); // lunghezza di tutto il sentiero, non del tratto
  });
  it('più sentieri sullo stesso tratto: prima quello del posto, poi le lunghe vie', () => {
    const { list } = build([way(1, [0, 1])], [rel(1, [1], { ref: 'AV2', network: 'rwn' }), rel(2, [1], { ref: '601' }), rel(3, [1], { ref: '601' })]);
    expect(list[0].sign).toBe('red|white_bar|');
    expect(list[0].info.map((t: any) => t.i)).toEqual(['2', '3', '1']);
  });
  it('un percorso diviso in tappe con lo stesso numero è un sentiero solo, con un altro numero no', () => {
    const { trails } = build([way(1, [0, 1]), way(2, [1, 2]), way(3, [2, 3])], [
      rel(10, [{ rel: 11 }, { rel: 12 }, { rel: 13 }], { ref: '601', name: 'Alta Via' }), rel(11, [1], { ref: '601' }), rel(12, [2], { name: 'Tappa 2' }), rel(13, [3], { ref: '7' }),
    ]);
    expect(trails.map((t: any) => [t.id, t.members.length])).toEqual([['13', 1], ['10', 2]]);
  });
  it('le varianti si evidenziano ma non allungano il sentiero', () => {
    const { trails } = build([way(1, [0, 1]), way(2, [1, 5])], [rel(9, [1, [2, 'alternative']], { ref: '5' })]);
    expect(trails[0].meters).toBeLessThan(100);
  });
  it('senza relazione vale il nome della via; vie lontane con lo stesso nome restano due sentieri', () => {
    const { trails, list } = build([way(1, [0, 1], { name: 'Viel del Pan' }), way(2, [1, 2], { name: 'Viel del Pan' }), way(3, [8, 9], { name: 'Viel del Pan' }), way(4, [4, 5], { highway: 'footway', name: 'Vicolo Stretto' })]);
    expect(trails.map((t: any) => t.id)).toEqual(['w1', 'w3']);
    expect(list.find(f => f.ids === ',w1,')!.points).toBe(3);
  });
  it('nomi che ripetono il numero: si toglie il doppione', () => {
    expect(trailName('Percorso CAI 817A', '817A')).toBe('');
    expect(trailName('04 Sentiero dei busi', '04')).toBe('Sentiero dei busi');
    expect(trailName('Sentiero delle Creste', '636')).toBe('Sentiero delle Creste');
  });
  it('il segnavia è quello dipinto sul posto, senza il numero', () => {
    const osm = (symbol: string, ref = '') => signOf({ 'osmc:symbol': symbol, ref });
    expect(osm('red:red:white_stripe:512:black', '512')).toBe('red|white_stripe|');
    expect(osm('blue:blue::E7:yellow', 'E7')).toBe('blue||E7');
    expect(osm('red:white:red_triangle_line:2:black')).toBe('white|red_triangle_line|');
    expect(osm('red:rosso:strano')).toBe('');
    expect(signOf({ ref: '512' })).toBe('red|white_bar|');
    expect(signOf({ ref: 'PR' })).toBe('white||PR');
    expect(signOf({ name: 'Giro dei masi' })).toBe('');
  });
  it('salita, discesa e profilo solo se il sentiero è una linea continua', () => {
    expect(trailLine([[1, 2, 3], [5, 4, 3], [5, 6]])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(trailLine([[3, 2, 1], [3, 4]])).toEqual([1, 2, 3, 4]);
    expect(trailLine([[1, 2], [4, 5]])).toBeNull();
    // 1.000 m verso est salendo di 200 m
    const line = [[11, 46], [11.01295, 46]], up = (_lat: number, lng: number) => 1000 + ((lng - 11) / 0.01295) * 200;
    const c = trailClimb(line, up, climbAlong)!;
    expect([c.u, c.d, c.lo, c.hi]).toEqual([200, 0, 1000, 1200]);
    const profile = trailProfile(c.p, 1);
    expect([profile[0].ele, profile.at(-1)!.ele, profile.at(-1)!.dist]).toEqual([1000, 1200, 1]);
    expect(trailClimb(line, () => 0, climbAlong)).toBeNull(); // rilievo mancante: niente numeri inventati
    expect(trailProfile(packEles([0, 64, 3905]), 2).map(q => q.ele)).toEqual([0, 64, 3905]);
    expect(trailProfile(packEles([300, 900, 1500]), 2, 298, 1501).map(q => q.ele)).toEqual([298, 900, 1501]); // stesse quote della scheda
  });
  it('i pezzi si uniscono solo dove non c\'è un bivio', () => {
    expect(mergeLines([[1, 2], [3, 2], [3, 4]]).map(l => l.length)).toEqual([4]);
    expect(mergeLines([[1, 2], [2, 3], [2, 4]])).toHaveLength(3);
    expect(mergeLines([[1, 2, 3, 1]])).toHaveLength(1);
  });
});

describe('sentiero sotto il dito', () => {
  const tap = { lat: 46, lng: 11.0005 };
  const line = (sourceLayer: string, properties: object, lat = 46) => ({ sourceLayer, layer: { id: 'x' }, properties, geometry: { type: 'LineString', coordinates: [[11, lat], [11.001, lat]] } }) as any;
  const info = (list: object[]) => JSON.stringify(list);
  it('una voce per sentiero, e la linea della strada non si propone due volte', () => {
    const road = line('roads', { kind: 'path', sac: 'T3', visibility: 'good' }), other = line('roads', { kind: 'path' }, 46.0002);
    const trail = line('trails', { ids: ',9,10,', sac: 'T3', info: info([{ i: '9', r: '512', m: 7100, c: 'EE', f: 'Penia', t: 'Forcella', s: 'red|white_bar|', g: 'T4', u: 900, d: 20, lo: 1500, hi: 2380, p: packEles([1500, 2380]) }, { i: '10', n: 'Alta Via', m: 150000 }]) });
    const { items, covered } = describeTrails([road, other, trail, trail], tap);
    expect(items.map(i => [i.title, i.trailId])).toEqual([['Sentiero 512', '9'], ['Alta Via', '10']]);
    expect(items[0].facts.map(f => `${f.label}: ${f.value}`)).toEqual(['Difficoltà: T4 · alpinistico', 'Qui: T3 · escursionistico impegnativo', 'Quote: 1500–2380 m', 'Grado CAI: EE · escursionisti esperti', 'Da: Penia', 'A: Forcella', 'Traccia: Buona']);
    expect(items[0].trail).toMatchObject({ sign: 'red|white_bar|512', km: 7.1, climb: { up: 900, down: 20 } });
    expect(items[1].trail).toEqual({ sign: '', km: 150 }); // senza linea continua: solo la lunghezza
    expect([...covered]).toEqual([road]);
  });
  it('con la mappa vecchia, o rovinata, resta la linea della strada', () => {
    const road = line('roads', { kind: 'path', ref: '512' });
    for (const hits of [[road], [road, line('trails', { ids: ',9,', info: '{' })]]) {
      const { items, covered } = describeTrails(hits, tap);
      expect([items.length, covered.size]).toEqual([0, 0]);
    }
  });
  it('spegnendo «Sentieri e ferrate» spariscono anche numeri e nomi', () => {
    const ids = buildOutdoorStyle({ origin: '', demMaxZoom: 12 }).layers.filter(l => (l as any)['source-layer'] === 'trails').map(l => l.id);
    expect(ids).toEqual(['trail-hit', 'label-trail']);
    for (const id of ids) expect(CONTENT_LAYERS.trails).toContain(id);
  });
  it('i segnavia non ingombrano: solo il numero o la sigla, dentro il disegno', () => {
    const layer = buildOutdoorStyle({ origin: '', demMaxZoom: 12 }).layers.find(l => l.id === 'label-trail') as any;
    expect(layer.layout['text-field']).toBeUndefined();
    expect(trailSignSvg('red|white_stripe|')).not.toContain('<text');
    expect(trailSignSvg('white||PR')).toContain('>PR</text>');
    expect(trailSignSvg('white||<b>')).toContain('&#60;b&#62;');
    expect(trailSignSvg('boh|white_bar|')).toBe('');
  });
  // Proprietario, 30/12/2026: «mi piaceva il numero o sigla del sentiero nel simbolo»
  it('il numero nel segnavia: quello del suo sentiero, solo se corto', () => {
    const compiled = createExpression(signImage(true), 'icon-image');
    if (compiled.result !== 'success') throw new Error(JSON.stringify(compiled.value));
    const image = (sign: string, trails: object[]) => compiled.value.evaluate({ zoom: 14 }, { type: 2, properties: { sign, info: JSON.stringify(trails) } } as never);
    const bar = 'red|white_bar|';
    expect(image(bar, [{ i: '1', r: '512', n: 'Viel', m: 900, s: bar, g: 'T3' }, { i: '2', r: '601', m: 5, s: bar }])).toBe('trail:red|white_bar|512');
    expect(image('blue||E7', [{ i: '1', r: 'E7', m: 900, s: 'blue||E7' }])).toBe('trail:blue||E7'); // sigla già dipinta: non due volte
    expect(image(bar, [{ i: '1', r: '2 Santuari', m: 900, s: bar }])).toBe('trail:red|white_bar|');
    expect(image(bar, [{ i: '1', n: 'Giro', m: 900, s: bar }, { i: '2', r: '601', m: 5, s: bar }])).toBe('trail:red|white_bar|'); // il 601 è di un altro
    expect(image(bar, [{ i: '1', r: 'X1', m: 900 }, { i: '2', r: '601', m: 5, s: bar }])).toBe('trail:red|white_bar|');
    expect(signWithRef(bar, '512')).toBe('red|white_bar|512');
    expect(signWithRef('', '512')).toBe(''); // senza segnavia niente disegno
    for (const s of ['red|white_bar|512', 'white|red_dot|12', 'blue|yellow_bar|VA-B21']) expect(trailSignSvg(s)).toContain(`>${s.split('|')[2]}</text>`);
  });
  it('la legenda spiega il segnavia', () => {
    const item = mapLegend('montagna').find(s => s.id === 'sentieri')!.items.find(i => i.sample.type === 'icon')!;
    expect(item.sample).toMatchObject({ kind: 'trail-sign' });
  });
});

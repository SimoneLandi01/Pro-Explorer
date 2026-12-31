// Scheda GPX: due punti a confronto e punti principali sul profilo, su tracce finte con valori noti.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import RouteProfile from '../components/RouteProfile';
import { candidatesNear, placesAlong, thinOnMap, thinPlaces } from '../services/profilePlaces';
import { createCustomIcon } from '../services/mapIcons';
import { poiGlyph } from '../services/mapImages';
import { nameHitToPoi } from '../services/osmService';
import { distsOf, elesUnknown } from '../services/trackEdit';
import { POIType, type POI } from '../types';
import { climbAlong, climbBetween } from '../utils/climb';
import { DEFAULT_LAYOUT, smallNumbers, TRACK_LABELS } from '../services/layoutChoices';
import { withPoi } from '../utils/poiList';
import { KM_PER_DEG, track } from './helpers';

/** Verso nord da 46,45°, un punto ogni 10 m; ele: quota a ogni km. */
const north = (km: number, ele: (km: number) => number) => Array.from({ length: Math.round(km * 100) + 1 }, (_, i) => ({ lat: 46.45 + i / 100 / KM_PER_DEG, lng: 11.77, ele: ele(i / 100), dist: i / 100 }));
const EAST_M = 1 / (KM_PER_DEG * 1000 * Math.cos((46.47 * Math.PI) / 180));
const spot = (km: number, offM = 0, kind = 'rifugio', ele = 0) => ({ id: `${kind}${km}`, kind, name: `${kind} ${km}`, lat: 46.45 + km / KM_PER_DEG, lng: 11.77 + offM * EAST_M, ele, poi: {} as POI });

describe('due punti a confronto', () => {
  // 6 km: su 300 m fino al km 3, poi giù 300, con 2 m di rumore a punto
  const line = north(6, km => 1300 - Math.abs(3 - km) * 100).map((p, i) => ({ ...p, ele: p.ele + (i % 2 ? 2 : -2) }));
  const eles = line.map(p => p.ele), dists = line.map(p => p.dist), between = climbBetween(eles, dists);

  it('dall\'inizio alla fine dà lo stesso valore della scheda', () => {
    expect(between(0, 6)).toEqual(climbAlong(eles, dists));
  });
  it('tratto in salita, tratto in discesa e tratto con la cima in mezzo', () => {
    const near = (r: { up: number; down: number }, up: number, down: number) => { expect(Math.abs(r.up - up)).toBeLessThan(6); expect(Math.abs(r.down - down)).toBeLessThan(6); };
    near(between(1, 2), 100, 0); near(between(4, 5), 0, 100); near(between(2, 5), 100, 200);
    expect(between(2, 2)).toEqual({ up: 0, down: 0 });
  });
  it('quote mancanti riconosciute: file senza quote o percorso senza rilievo, non un lago in piano', () => {
    const at = (eles: number[], stats = {}) => { const t = track(eles.map((_, i) => [46 + i / 1000, 11]), eles); return elesUnknown({ ...t, stats: { ...t.stats, ...stats } }); };
    expect([at([0, 0]), at([900, 900], { profileUnknown: true }), at([900, 950], { elevationUnknown: true })]).toEqual([true, true, true]);
    expect([at([900, 900]), at([0, 5])]).toEqual([false, false]);
  });
  it('km dalla partenza', () => {
    const d = distsOf(line); expect(d).toHaveLength(line.length); expect(d[600]).toBeCloseTo(6, 3); expect(distsOf([])).toEqual([]);
  });
  it('la differenza si legge nel senso di marcia, qualunque punto venga prima', () => {
    const pts = north(6, km => 1000 + km * 100);
    const html = (index: number, pair: number) => renderToStaticMarkup(<RouteProfile points={pts} totalSeconds={7200} index={index} pair={pair} climb={climbBetween(pts.map(p => p.ele), pts.map(p => p.dist))} />);
    const text = html(100, 400).match(/data-profile-span.*?<\/div>/)![0].replace(/<[^>]+>/g, ' ');
    for (const s of ['3,0 km', '+300 m', '-0 m', '1 h', '+10%']) expect(text).toContain(s);
    expect(html(100, 400).indexOf('data-profile-span')).toBeLessThan(html(100, 400).indexOf('<svg')); // sopra il grafico: sotto la coprono le dita (difetto 221)
    expect(html(400, 100).match(/data-profile-span.*?<\/div>/)![0]).toBe(html(100, 400).match(/data-profile-span.*?<\/div>/)![0]);
  });
  it('senza quote vere niente salita e niente pendenza inventate', () => {
    const html = renderToStaticMarkup(<RouteProfile points={north(6, () => 0)} totalSeconds={7200} index={100} pair={400} />);
    expect(html.match(/data-profile-span.*?<\/div>/)![0]).not.toMatch(/%|\d m</);
  });
  it('stessi comandi su ogni profilo, piccoli e sotto il grafico; nella scheda ridotta bastano le dita (proprietario, 31/12/2026)', () => {
    const html = renderToStaticMarkup(<RouteProfile points={north(2, () => 1000)} totalSeconds={60} />);
    expect(html).toContain('tieni premuto'); expect(html).toContain('&gt;30%');
    expect(html).not.toMatch(/data-profile-(span|place|cursor)/);
    const pills = (p: object) => [...renderToStaticMarkup(<RouteProfile points={north(2, () => 1000)} totalSeconds={60} places={[]} findSegments={async () => null} {...p} />).matchAll(/<button[^>]*data-tour="([^"]+)"/g)].map(m => m[1]);
    expect(pills({})).toEqual(['track-places', 'track-compare', 'profile-colors']); // pianificatore e giri proposti
    expect(pills({ index: null, onPair: () => {} })).toEqual(['track-places', 'track-compare', 'profile-colors']); // traccia
    const all = renderToStaticMarkup(<RouteProfile points={north(2, () => 1000)} totalSeconds={60} places={[]} />); expect(all.indexOf('data-profile-pills')).toBeGreaterThan(all.indexOf('</svg>'));
    expect(pills({ index: null })).toEqual(['track-places', 'profile-colors']); // mentre si taglia conta un punto solo
    expect(pills({ index: null, onPair: () => {}, compact: true })).toEqual([]);
    for (const f of ['TrackPanel', 'PlannerBar', 'LoopFinder']) expect(readFileSync(`components/${f}.tsx`, 'utf8')).not.toMatch(/label="(Confronta due punti|Punti sul percorso)"/);
  });
});

describe('punti sul profilo', () => {
  const line = north(6, () => 2000);
  it('al chilometro giusto, solo entro 100 m', () => {
    const got = placesAlong(line, [spot(2, 50), spot(4, 150), spot(5.5)]);
    expect(got.map(p => p.name)).toEqual(['rifugio 2', 'rifugio 5.5']);
    expect(got[0].dist).toBeCloseTo(2, 2); expect(got[1].dist).toBeCloseTo(5.5, 2);
  });
  it('andata e ritorno: due volte il rifugio a metà strada, una sola la cima in fondo', () => {
    const back = [...line, ...line.slice(0, -1).reverse().map(p => ({ ...p, dist: 12 - p.dist }))];
    expect(placesAlong(back, [spot(2), spot(6, 0, 'peak', 2010)]).map(p => +p.dist.toFixed(1))).toEqual([2, 6, 10]);
  });
  it('una cima molto più in alto del sentiero non è sul percorso', () => {
    expect(placesAlong(line, [spot(3, 80, 'peak', 2200), spot(4, 80, 'peak', 2040)]).map(p => p.name)).toEqual(['peak 4']);
  });
  it('traccia senza quote: la cima si vede lo stesso', () => {
    expect(placesAlong(line.map(p => ({ ...p, ele: NaN })), [spot(3, 0, 'peak', 2200)])).toHaveLength(1);
  });
  it('tra due che si coprono resta il più importante', () => {
    const got = thinPlaces(placesAlong(line, [spot(2, 0, 'app-fountain'), spot(2.1), spot(2.2, 0, 'peak'), spot(5, 0, 'app-fountain')]), 0.45);
    expect(got.map(p => p.kind)).toEqual(['peak', 'app-fountain']);
  });
  it('gocce come col filtro acceso, anche cime, passi e acqua', () => {
    const at = (type: POIType) => ({ id: 'x', name: 'Prova', type, altitude: 2000, coordinates: { lat: 46.4, lng: 11.8 } }) as POI;
    for (const type of [POIType.REFUGE, POIType.BIVOUAC]) expect(createCustomIcon(at(type), false, false, true)).toEqual(createCustomIcon(at(type), false, false));
    const summit = (kind: string) => nameHitToPoi({ name: 'Prova', kind, lat: 46.4, lng: 11.8, ele: 2000, locality: '' });
    for (const [poi, paths] of [[at(POIType.FOUNTAIN), 'M12 2C'], [summit('peak'), poiGlyph('peak').paths], [summit('saddle'), poiGlyph('saddle').paths]] as const) {
      const icon = createCustomIcon(poi, false, false, true);
      expect(icon.html).toContain('M12 2C7.58 2 4 5.58 4 10C4 15.2'); expect(icon.html).toContain(paths); expect(icon.html).not.toContain('r="10"');
      expect([icon.iconSize, icon.iconAnchor]).toEqual([[35, 35], [17.5, 35 * 22 / 24]]);
      expect(createCustomIcon(poi, false, false).html).toContain('r="10"'); // fuori dal percorso resta il tondo
    }
  });
  it('sulla mappa: un simbolo per luogo, al suo posto, e il più importante se si coprono', () => {
    const at = (id: string, kind: string, lng: number, dist: number) => ({ id, kind, name: id, lat: 46, lng, dist, poi: { id } as POI });
    const all = [at('acqua', 'app-fountain', 11, 1), at('cima', 'peak', 11.001, 2), at('rifugio', 'rifugio', 11.1, 3), at('rifugio, ritorno', 'rifugio', 11.1, 9)];
    const seen = (pxPerDeg: number) => thinOnMap(all, p => ({ x: p.lng * pxPerDeg, y: 0 }), 26).map(p => p.id);
    expect(seen(1000)).toEqual(['cima', 'rifugio']);
    expect(seen(100000)).toEqual(['acqua', 'cima', 'rifugio']);
    expect(placesAlong(line, [spot(2, 50)])[0]).toMatchObject({ lat: spot(2, 50).lat, lng: spot(2, 50).lng });
  });
  it('preferito o nota su una cima non ancora tra i punti: entra subito nell\'elenco', () => {
    const cima = { id: 'nam-peak-1', name: 'Cima' } as POI, altro = { id: 'x' } as POI, conNota = { ...cima, userNote: 'mia' };
    expect(withPoi([altro], cima)).toEqual([altro, cima]);
    expect(withPoi([altro], conNota, true)).toEqual([altro, conNota]);
    expect(withPoi([cima, altro], conNota, true)).toEqual([conNota, altro]);
    const list = [conNota]; expect(withPoi(list, cima)).toBe(list);
    const app = readFileSync('App.tsx', 'utf8');
    expect(app).toContain('setAllPois(prev => withPoi(prev, poi))'); expect(app).toContain('setAllPois(prev => withPoi(prev, updatedPoi, true))');
  });
  it('150.000 punti e mille luoghi senza bloccare la pagina', () => {
    const big = Array.from({ length: 150000 }, (_, i) => ({ lat: 46.45 + i * 1e-6, lng: 11.77, ele: 2000, dist: (i * 1e-6) * KM_PER_DEG }));
    const t = performance.now(); placesAlong(big, Array.from({ length: 1000 }, (_, i) => spot(i / 100, 50)));
    expect(performance.now() - t).toBeLessThan(1500);
  });
  it('traccia di 1100 km con migliaia di luoghi attorno', () => {
    const wide = Array.from({ length: 110000 }, (_, i) => { const km = i / 100, row = Math.floor(km / 100), x = km % 100; return { lat: 45.8 + row / 11, lng: 10.8 + (row % 2 ? 100 - x : x) / 78, ele: 2000, dist: km }; });
    const many = Array.from({ length: 5000 }, (_, i) => ({ ...spot(0), id: `${i}`, lat: 45.8 + (i % 100) / 100, lng: 10.8 + Math.floor(i / 100) / 40 }));
    const t = performance.now(); expect(placesAlong(wide, many).length).toBeGreaterThan(0); expect(performance.now() - t).toBeLessThan(1000);
  });
  it('dai dati dentro l\'app, senza rete: Passo Pordoi e i rifugi, non le aree picnic', async () => {
    vi.stubGlobal('fetch', async (u: string) => { if (!u.startsWith('/data/')) throw new Error('rete'); return { ok: true, json: async () => JSON.parse(readFileSync(`public${u}`, 'utf8')) }; });
    const poi = (id: string, type: POIType) => ({ id, type, name: id, altitude: 2240, coordinates: { lat: 46.4875, lng: 11.813 } }) as POI;
    const got = await candidatesNear([{ lat: 46.485, lng: 11.81 }, { lat: 46.49, lng: 11.816 }], [poi('Rifugio di prova', POIType.REFUGE), poi('copia', POIType.REFUGE), poi('Tavolo', POIType.PICNIC)]);
    expect(got.some(c => c.kind === 'saddle' && /Pordoi/.test(c.name) && c.ele > 2200)).toBe(true);
    expect(got.filter(c => c.kind === 'rifugio').map(c => c.name)).toEqual(['Rifugio di prova']);
    expect(got.some(c => c.name === 'Tavolo')).toBe(false);
    // Lo stesso punto della ricerca: col paese, e con la nota se c'è già (si apriva vuoto e la nota si perdeva)
    const pass = got.find(c => c.kind === 'saddle' && /Pordoi/.test(c.name))!.poi;
    expect(pass.id).toMatch(/^nam-saddle-/); expect(pass.locality).toBeTruthy();
    const again = await candidatesNear([{ lat: 46.485, lng: 11.81 }, { lat: 46.49, lng: 11.816 }], [{ ...pass, userNote: 'mia' }]);
    expect(again.find(c => c.poi.id === pass.id)!.poi.userNote).toBe('mia');
    vi.unstubAllGlobals();
  });
});

it('scheda ridotta: niente titolo, legenda, OSM e analisi; quota minima presente', () => {
  const src = readFileSync('components/TrackPanel.tsx', 'utf8');
  expect(src).toContain('compact={!isTrackPanelExpanded}'); expect(smallNumbers(DEFAULT_LAYOUT.track).map(x => TRACK_LABELS[x])).toEqual(['Distanza', 'Salita', 'Tempo', 'Quota max', 'Quota min']);
  expect(src).toMatch(/isTrackPanelExpanded && gpxTrailAnalysis\[currentStatsTrack\.id\]\?\.maxElevationSource/);
});

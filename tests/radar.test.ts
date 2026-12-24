import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dayName, frameLabel } from '../components/WeatherMapStrip';
import { dropExpired, keepIndex, lastMeasuredIndex } from '../hooks/useRadar';
import { EDGES, GRID, h as rows, w as cols, x0, y0 } from '../scripts/pioggia/griglia.mjs';
import { fetchRain, isRainFile, meanCode, mercatorRows, rainColor, rainFrameTimes, rainSteps, unpackRain, type RainFile } from '../services/rainForecast';

const cells = new Uint8Array(2 * 3 * 4).map((_, i) => i);
const file: RainFile = { v: 1, run: '2026-12-23T12:00:00.000Z', first: '2026-12-23T12:15:00.000Z', stepMin: 15, frames: 4, w: 3, h: 2, north: 47.2, south: 44.7, west: 10, east: 14, data: gzipSync(cells).toString('base64') };
const T = Date.parse(file.run) / 1000, min = (m: number) => T + m * 60;

describe('ore previste nel radar', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('legge il file e rifiuta quelli rovinati o incompleti', async () => {
    expect(isRainFile(file)).toBe(true);
    for (const bad of [null, {}, 'x', { ...file, v: 2 }, { ...file, first: 'boh' }, { ...file, w: 0 }, { ...file, north: 40 }, { ...file, data: undefined }]) expect(isRainFile(bad)).toBe(false);
    expect([...await unpackRain(file)]).toEqual([...cells]);
    await expect(unpackRain({ ...file, frames: 5 })).rejects.toThrow('incompleto');
  });
  it('dopo l\'ultima misura, mai istanti già passati', () => {
    const t = (last: number, now: number) => rainFrameTimes(file, min(last), min(now)).map(f => (f.time - T) / 60);
    expect(t(10, 18)).toEqual([15, 30, 45, 60]);
    expect(t(15, 18)).toEqual([30, 45, 60]);
    expect(t(10, 40)).toEqual([45, 60]);
    expect(t(200, 210)).toEqual([]); // previsione vecchia: non si mostra
    expect(rainFrameTimes(file, min(30), min(31))[0].at).toBe(2);
  });
  it('colori come nel radar: più pioggia, colore più forte; neve diversa; dato mancante scuro, mai vuoto', () => {
    expect(rainColor(0)).toBeNull(); expect(rainColor(128)).toBeNull();
    expect(rainColor(1)).toEqual([0x51, 0xc5, 0xe8, 255]); // 0,4 mm/h
    expect(rainColor(30)).toEqual([0xff, 0xaa, 0x00, 255]); // 12 mm/h: forte
    expect(rainColor(126)![0]).toBeGreaterThan(0xa0);
    expect(rainColor(128 + 30)).not.toEqual(rainColor(30));
    expect(rainColor(255)![3]).toBeGreaterThan(0);
  });
  it('righe in Mercatore: ogni latitudine cade al suo posto (senza, a metà zona l\'errore supera 1 km)', () => {
    const h = 250, out = 1000, rows = mercatorRows(file, h, out);
    expect(rows[0]).toBe(0); expect(rows[out - 1]).toBe(h - 1);
    const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    for (const lat of [45, 45.95, 46.48, 47]) {
      const px = Math.floor(((y(47.2) - y(lat)) / (y(47.2) - y(44.7))) * out);
      expect(Math.abs(47.2 - (rows[px] + 0.5) * 0.01 - lat)).toBeLessThan(0.011);
    }
  });
  it('misurato e previsto non si confondono', () => {
    const m = { time: min(0), path: '/a', isForecast: false }, p = { time: min(75), path: '', isForecast: true };
    expect(frameLabel(m, true, min(8))).toEqual({ title: 'Adesso', note: 'misurato 8 min fa', late: false });
    expect(frameLabel(m, true, min(40)).late).toBe(true);
    expect(frameLabel(m, false, min(60)).title).toBe('Misurato');
    expect(frameLabel(p, false, min(0))).toMatchObject({ title: 'Previsto', note: 'tra 1 h 15 min' });
    expect(frameLabel(p, false, min(75 + 120))).toMatchObject({ note: '2 h fa', late: true }); // mai «adesso» per un'ora passata
    expect(lastMeasuredIndex([m, m, p, p])).toBe(1);
    expect(lastMeasuredIndex([])).toBe(-1);
  });
  const seq = (measured: number[], ahead: number[]) => [...measured.map(t => ({ time: min(t), path: '/a', isForecast: false })), ...ahead.map((t, i) => ({ time: min(t), path: '', isForecast: true, layer: measured.length + i }))];
  it('senza rete le ore previste scadono, e le altre tengono il loro livello', () => {
    const f = seq([0, 10], [15, 30, 45]);
    expect(dropExpired(f, min(12))).toBe(f);
    expect(dropExpired(f, min(40)).map(x => x.layer)).toEqual([undefined, undefined, 4]);
    expect(dropExpired(f, min(300))).toHaveLength(2);
  });
  it('un aggiornamento non sposta l\'ora scelta', () => {
    const a = seq([0, 10], [15, 30, 45]), b = seq([10, 20], [30, 45, 60]);
    expect(keepIndex(a, 1, b)).toBe(1); // era su «Adesso»: nuovo «Adesso»
    expect(b[keepIndex(a, 4, b)].time).toBe(min(45));
    expect(b[keepIndex(a, 2, b)]).toMatchObject({ time: min(30), isForecast: true }); // la più vicina ancora valida
    expect(keepIndex(a, 4, seq([10, 20], []))).toBe(1);
    expect(keepIndex([], -1, b)).toBe(1);
  });
  it('se il download fallisce resta la previsione salvata', async () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ at: Date.now() - 30 * 60_000, file }), setItem: () => {} });
    for (const net of [async () => { throw new Error('senza rete'); }, async () => ({ status: 404, json: async () => ({}) }), async () => ({ status: 200, json: async () => ({ v: 9 }) })]) {
      vi.stubGlobal('fetch', net);
      expect((await fetchRain())?.run).toBe(file.run);
    }
    vi.stubGlobal('fetch', async () => ({ status: 200, json: async () => ({ ...file, run: '2026-12-23T13:00:00.000Z' }) }));
    expect((await fetchRain())?.run).toBe('2026-12-23T13:00:00.000Z');
  });
  // Modello tedesco dopo quello francese (25/12/2026): il giro su GitHub parte anche ogni 8 ore e le prime 6 ore finivano
  const long = (over: Partial<RainFile> = {}): RainFile => ({ ...file, frames: 24, later: { ...file, frames: 108, data: '', ...over } });
  it('dopo il primo modello continua quello lungo: ogni 15 minuti fino a 6 ore, poi una volta all\'ora', () => {
    const s = rainSteps(long(), min(30), min(35)), t = s.map(x => (x.time - T) / 60);
    expect(s.filter(x => x.part.frames === 24).map(x => x.at[0])).toEqual(Array.from({ length: 22 }, (_, i) => i + 2)); // 45 min … 6 h
    expect(t.slice(21)).toEqual([360, ...Array.from({ length: 21 }, (_, i) => 420 + i * 60)]); // 6 h, 7 h … 27 h
    expect(s.at(-1)!.at).toEqual([104, 105, 106, 107]);
    expect(new Set(t).size).toBe(t.length);
  });
  it('primo modello scaduto: nessun buco, restano 6 ore fitte e poi quelle fino alla fine', () => {
    const t = rainSteps(long(), min(8 * 60), min(8 * 60 + 5)).map(x => (x.time - T) / 60);
    expect(t[0]).toBe(8 * 60 + 15); expect(t[23]).toBe(14 * 60); expect(t.slice(24)).toEqual(Array.from({ length: 13 }, (_, i) => (15 + i) * 60));
    expect(rainSteps({ ...file, frames: 24 }, min(8 * 60), min(8 * 60 + 5))).toEqual([]); // senza il modello lungo: il difetto
    expect(rainSteps(long(), min(28 * 60), min(28 * 60 + 5))).toEqual([]); // tutto scaduto: non si mostra
  });
  it('una parte lunga rovinata o con un\'altra cornice non toglie la prima', () => {
    for (const bad of [long({ w: 0 }), long({ north: 48 }), { ...long(), later: 'x' as any }]) expect(rainSteps(bad, min(30), min(35))).toHaveLength(22);
  });
  it('media di un\'ora: pioggia, neve, dato mancante', () => {
    expect(meanCode([133])).toBe(133);
    expect(meanCode([4, 8, 0, 0])).toBe(3);
    expect(meanCode([0, 1, 0, 0])).toBe(0); expect(meanCode([0, 0, 0, 0])).toBe(0);
    expect(meanCode([128 + 8, 128 + 8, 4, 0])).toBe(128 + 5);
    expect(meanCode([4, 255, 4, 4])).toBe(255);
  });
  it('l\'ora di domani dice «domani»', () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime() / 1000;
    expect(dayName(at(25, 22), at(25, 20))).toBe('');
    expect(dayName(at(25, 23), at(26, 1))).toBe('ieri');
    expect(dayName(at(27, 1), at(25, 23))).toBe('domenica');
    const f = { time: at(26, 5), path: '', isForecast: true };
    expect(frameLabel(f, false, at(25, 20)).note).toBe('domani, tra 9 h');
    expect(frameLabel(f, false, at(26, 1)).note).toBe('tra 4 h');
  });
  it('una copia vecchia arrivata dalla rete non sostituisce quella nuova', async () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ at: Date.now() - 30 * 60_000, file: { ...file, run: '2026-12-23T13:00:00.000Z' } }), setItem: () => {} });
    vi.stubGlobal('fetch', async () => ({ status: 200, json: async () => file }));
    expect((await fetchRain())?.run).toBe('2026-12-23T13:00:00.000Z');
  });
  it('ogni cella ha al centro il punto della fonte', () => {
    for (const [i, j] of [[0, 0], [177, 177], [rows - 1, cols - 1]]) {
      expect(EDGES.south + ((i + 0.5) * (EDGES.north - EDGES.south)) / rows).toBeCloseTo(GRID.lat0 + (y0 + i) * GRID.step, 6);
      expect(EDGES.west + ((j + 0.5) * (EDGES.east - EDGES.west)) / cols).toBeCloseTo(GRID.lon0 + (x0 + j) * GRID.step, 6);
    }
  });
  it('griglia tedesca: ogni cella ha un triangolo valido', () => {
    const g = JSON.parse(readFileSync('scripts/pioggia/griglia-tedesca.json', 'utf8')), b = gunzipSync(Buffer.from(g.cells, 'base64'));
    const ids = new Uint32Array(new Uint8Array(b).buffer);
    expect(ids).toHaveLength(g.w * g.h); expect(Math.max(...ids)).toBeLessThan(g.points); expect(new Set(ids).size).toBeGreaterThan(15000);
  });
});

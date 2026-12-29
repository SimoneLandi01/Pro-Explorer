// Difetto 154: il grado CAI / SAC ricavato da pendenza e quota si leggeva come se lo dicesse la mappa.
import { beforeEach, expect, it, vi } from 'vitest';
import { gradeSourceNote } from '../utils/gradeNote';

vi.mock('../services/demSample', () => ({ profileDemZoom: () => 12, elevationsFromDem: async (p: unknown[]) => p.map(() => null) }));
const { analyzeGpxTrailAndPeaks } = await import('../services/osmService');

const KM = 1 / 111.195;
// 4 km verso nord, salita del 10%
const line = Array.from({ length: 41 }, (_, i) => ({ lat: 46 + i * 0.1 * KM, lng: 11, ele: 1500 + i * 10, dist: i * 0.1 }));
const way = (id: number, from: number, to: number, tags: object) => ({ type: 'way', id, tags: { highway: 'path', ...tags }, geometry: [from, to].map(km => ({ lat: 46 + km * KM, lon: 11 })) });
let elements: unknown[] = [];
beforeEach(() => {
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ elements })));
});
const pct = async (id: string, e: unknown[]) => { elements = e; return (await analyzeGpxTrailAndPeaks(id, line, 1900))?.gradeFromMapPct; };

it('dice per quanta parte del percorso il grado viene dalla mappa', async () => {
  expect(await pct('tutta', [way(1, 0, 4, { sac_scale: 'mountain_hiking' })])).toBe(100);
  const half = (await pct('meta', [way(1, 0, 2, { sac_scale: 'mountain_hiking' }), way(2, 2, 4, {})]))!;
  expect(half).toBeGreaterThan(45);
  expect(half).toBeLessThan(60);
  expect(await pct('niente', [way(1, 0, 4, {})])).toBe(0);
});

it('se la pendenza cambia il grado scritto nella mappa, quel tratto conta come stima', async () => {
  const steep = line.map((p, i) => ({ ...p, ele: 1500 + i * 30 })); // 30%
  elements = [way(1, 0, 4, { sac_scale: 'hiking' })];
  expect((await analyzeGpxTrailAndPeaks('ripida', steep, 2700))?.gradeFromMapPct).toBe(0);
});

it('non dice mai che la mappa non dà la difficoltà: un sentiero T1 della mappa diventa T2 per il tipo di sentiero', async () => {
  const note = gradeSourceNote(await pct('t1', [way(1, 0, 4, { sac_scale: 'hiking' })]));
  expect(note).toContain('tipo di sentiero');
  for (const n of [undefined, 0, 40]) expect(gradeSourceNote(n)).not.toMatch(/mappa (non )?dà/);
});

it('la scheda lo scrive, anche per le analisi già salvate', () => {
  expect(gradeSourceNote(100)).toBe('');
  expect(gradeSourceNote(40)).toContain('40%');
  expect(gradeSourceNote(0)).toContain('Stima');
  expect(gradeSourceNote(undefined)).toContain('Stima');
});

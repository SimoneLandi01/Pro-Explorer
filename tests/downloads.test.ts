import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Richiesta 45: scarica il servizio di Android, la pagina ritira i pezzi. Qui un servizio finto, con pezzi da 4 byte
const PIECE = 4;
let job: { id: string; url: string; label: string; total: number; done: number; consumed: number; complete: boolean } | null;
let ready: Map<number, Uint8Array>, error: string | undefined, log: string[];
const status = async () => ({ jobs: job ? [{ ...job }] : [], running: true, waiting: false, paused: false, pieceBytes: PIECE, error });
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => true, convertFileSrc: (p: string) => p },
  CapacitorHttp: {},
  registerPlugin: () => ({
    status: () => status(),
    piece: async ({ piece }: { piece: number }) => (ready.has(piece) ? { path: String(piece) } : {}),
    consumed: async ({ piece }: { piece: number }) => { log.push(`via ${piece}`); ready.delete(piece); if (job) job.consumed = piece + 1; return status(); },
    restart: async () => { log.push('da capo'); if (job) job.consumed = 0; arrive(0, 1, 2); return status(); },
    addListener: async () => ({ remove: async () => {} }),
  }),
}));
const { receivePieces } = await import('../services/downloads.ts');

const all = Uint8Array.from({ length: 10 }, (_, i) => i + 1);
const arrive = (...n: number[]) => n.forEach(i => ready.set(i, all.slice(i * PIECE, (i + 1) * PIECE)));
const store = (start: number[] = []) => {
  const file = [...start];
  return { file, size: async () => file.length, write: async (at: number, b: ArrayBuffer) => { log.push(`scritto ${at / PIECE}`); new Uint8Array(b).forEach((v, i) => { file[at + i] = v; }); } };
};

beforeEach(() => {
  ready = new Map(); log = []; error = undefined;
  job = { id: 'trails', url: 'https://a', label: 'x', total: 10, done: 0, consumed: 0, complete: false };
  vi.stubGlobal('fetch', async (p: string) => ({ ok: ready.has(Number(p)), arrayBuffer: async () => ready.get(Number(p))!.slice().buffer }));
});
afterEach(() => vi.unstubAllGlobals());

it('scrive ogni pezzo al suo posto e lo fa cancellare solo dopo averlo scritto', async () => {
  arrive(0, 1, 2);
  const s = store();
  expect(await receivePieces('trails', s)).toBe(10);
  expect(s.file).toEqual([...all]);
  expect(log).toEqual(['scritto 0', 'via 0', 'scritto 1', 'via 1', 'scritto 2', 'via 2']);
});

it('dopo la chiusura dell\'app riprende dal pezzo giusto', async () => {
  job!.consumed = 1; arrive(1, 2);
  const s = store([1, 2, 3, 4]);
  await receivePieces('trails', s);
  expect(s.file).toEqual([...all]);
  expect(log[0]).toBe('scritto 1');
});

it('se la parte già scritta è sparita quel file ricomincia: niente buchi nella mappa', async () => {
  job!.consumed = 2; arrive(2);
  const s = store();
  await receivePieces('trails', s);
  expect(log[0]).toBe('da capo');
  expect(s.file).toEqual([...all]);
});

it('annullato dalla notifica vale come annullato; un errore di Android si dice', async () => {
  job = null;
  await expect(receivePieces('trails', store())).rejects.toMatchObject({ name: 'AbortError' });
  job = { id: 'trails', url: 'https://a', label: 'x', total: 10, done: 0, consumed: 0, complete: false }; error = 'Spazio finito';
  await expect(receivePieces('trails', store())).rejects.toThrow('Spazio finito');
});

import { expect, it, vi } from 'vitest';
import { cleanPartialArchives, pieceRetryWait } from '../services/offlineVectorStore';
import { OUTDOOR_LATEST_SIZES, outdoorDownloadBytes, outdoorFreeSpaceGB, outdoorToDownload } from '../services/appShared';

// Difetto 105: ogni scaricamento interrotto lasciava una copia nascosta, fino a 762 MB l'una
it('i resti degli scaricamenti interrotti si cancellano, le mappe buone no', async () => {
  const names = new Set(['montagna-nordest.pmtiles', 'rilievo-nordest.pmtiles.part', 'rilievo-nordest.pmtiles.part.crswap', 'rilievo-nordest.pmtiles.part.1.crswap']);
  const dir = { keys: async function* () { yield* [...names]; }, removeEntry: async (n: string) => { names.delete(n); } };
  vi.stubGlobal('navigator', { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => dir }) } });
  await cleanPartialArchives();
  expect([...names]).toEqual(['montagna-nordest.pmtiles']);
  vi.unstubAllGlobals();
});
// Difetto 106: il pulsante diceva «~580 MB» per 1,1 GB
it('peso e spazio da liberare vengono dai file veri', () => {
  const all = outdoorToDownload({});
  expect(outdoorDownloadBytes(all)).toBe(OUTDOOR_LATEST_SIZES.vector + OUTDOOR_LATEST_SIZES.terrain + OUTDOOR_LATEST_SIZES.trails);
  expect(outdoorFreeSpaceGB(all)).toBeGreaterThanOrEqual(outdoorDownloadBytes(all) / 1024 ** 3 + 2);
  expect(outdoorToDownload({ trails: { kind: 'trails', sizeBytes: OUTDOOR_LATEST_SIZES.trails, savedAt: 1 } })).toEqual(['vector', 'terrain']);
});
// Difetto 145: dopo 3 secondi senza rete si buttava via tutto il file, fino a 1,7 GB
it('una caduta di rete di un paio di minuti non butta via lo scaricamento', () => {
  const total = (status?: number) => { let ms = 0; for (let n = 1; ; n++) { const w = pieceRetryWait(n, status); if (w === null) return ms / 1000; ms += w; } };
  expect(total()).toBeGreaterThan(110); expect(total(503)).toBe(total());
  expect(total(404)).toBeLessThan(5);
});

import { expect, it, vi } from 'vitest';
import { cleanPartialArchives } from '../services/offlineVectorStore';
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
  expect(outdoorDownloadBytes(all)).toBe(Object.values(OUTDOOR_LATEST_SIZES).reduce((a, b) => a + b));
  expect(outdoorFreeSpaceGB(all)).toBeGreaterThanOrEqual(outdoorDownloadBytes(all) / 1024 ** 3 + 2);
  expect(outdoorToDownload({ trails: { kind: 'trails', sizeBytes: OUTDOOR_LATEST_SIZES.trails, savedAt: 1 } })).toEqual(['vector', 'terrain']);
});

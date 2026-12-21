import { describe, expect, it } from 'vitest';
import { downloadRanges, isArchiveComplete, untilAborted } from '../services/offlineVectorStore';
import { outdoorStale, OUTDOOR_LATEST_SIZES } from '../services/appShared';
import { radarFramesFrom } from '../services/radarFrames';

describe('download delle mappe', () => {
  it('i pezzi coprono tutto il file, senza buchi né doppioni', () => {
    for (const [total, chunk] of [[10, 4], [8, 4], [3, 4], [OUTDOOR_LATEST_SIZES.vector, 8 * 1024 * 1024]]) {
      const r = downloadRanges(total, chunk);
      expect(r[0][0]).toBe(0);
      expect(r.at(-1)![1]).toBe(total - 1);
      r.slice(1).forEach(([from], i) => expect(from).toBe(r[i][1] + 1));
    }
  });
  it('«Annulla» interrompe subito anche se la rete non risponde', async () => {
    const c = new AbortController();
    const p = untilAborted(new Promise(() => {}), c.signal);
    c.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await expect(untilAborted(Promise.resolve(1), c.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(untilAborted(Promise.resolve(1), new AbortController().signal)).resolves.toBe(1);
  });
});

describe('file mappa danneggiato', () => {
  const h = { rootDirectoryOffset: 127, rootDirectoryLength: 1000, tileDataOffset: 5000, tileDataLength: 100000 };
  it('intero solo se contiene tutte le tessere dichiarate', () => {
    expect(isArchiveComplete(h, 105000)).toBe(true);
    expect(isArchiveComplete(h, 104999)).toBe(false);
    expect(isArchiveComplete(h, 500)).toBe(false);
  });
  it('un file danneggiato va riscaricato anche se la dimensione è giusta', () => {
    const info = { kind: 'vector' as const, sizeBytes: OUTDOOR_LATEST_SIZES.vector, savedAt: 0 };
    expect(outdoorStale('vector', info)).toBe(false);
    expect(outdoorStale('vector', { ...info, damaged: true })).toBe(true);
  });
});

describe('radar', () => {
  it('mostra solo i fotogrammi dichiarati da RainViewer, ognuno con la sua ora', () => {
    const past = [{ time: 1200, path: '/v2/radar/b' }, { time: 600, path: 'v2/radar/a' }];
    const { host, frames } = radarFramesFrom({ host: 'https://t.example/', radar: { past } });
    expect(host).toBe('https://t.example');
    expect(frames.map(f => [f.time, f.path])).toEqual([[600, '/v2/radar/a'], [1200, '/v2/radar/b']]);
  });
  it('risposta vuota o rovinata: nessun fotogramma', () => {
    for (const d of [null, {}, { radar: {} }, { radar: { past: [{}] } }]) expect(radarFramesFrom(d).frames).toEqual([]);
  });
});

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('../services/network.ts', () => ({ nativeGet: get }));
const { RangeSource, bytesOf } = await import('../services/onlineArchive.ts');

const store = new Map<string, Response>();
vi.stubGlobal('caches', { open: async () => ({ match: async (k: string) => store.get(k)?.clone(), put: async (k: string, r: Response) => void store.set(k, r) }) });
const piece = (text: string, url = 'https://diretto/f') => ({ status: 206, data: btoa(text), url, headers: {} });
const text = (b: { data: ArrayBuffer }) => new TextDecoder().decode(b.data);

describe('mappa Montagna letta dalla rete a pezzi', () => {
  beforeEach(() => { store.clear(); get.mockReset(); });

  it('chiede solo i byte che servono', async () => {
    get.mockResolvedValue(piece('ciao'));
    expect(text(await new RangeSource('https://x/f').getBytes(100, 4))).toBe('ciao');
    expect(get.mock.calls[0][0].headers.Range).toBe('bytes=100-103');
  });
  it('una parte già vista non si riscarica, nemmeno senza rete', async () => {
    get.mockResolvedValueOnce(piece('ciao')).mockRejectedValue(new Error('senza rete'));
    await new RangeSource('https://x/f').getBytes(0, 4);
    expect(text(await new RangeSource('https://x/f').getBytes(0, 4))).toBe('ciao');
    expect(get).toHaveBeenCalledTimes(1);
  });
  it('usa l\'indirizzo diretto e, quando scade, torna a quello della release', async () => {
    const s = new RangeSource('https://x/f');
    get.mockResolvedValueOnce(piece('a')).mockResolvedValueOnce({ status: 403, data: '' }).mockResolvedValueOnce(piece('b', 'https://nuovo/f'));
    await s.getBytes(0, 1);
    expect(text(await s.getBytes(1, 1))).toBe('b');
    expect(get.mock.calls.map(c => c[0].url)).toEqual(['https://x/f', 'https://diretto/f', 'https://x/f']);
  });
  it('una risposta intera o sbagliata non diventa un pezzo di mappa', async () => {
    get.mockResolvedValue({ status: 200, data: btoa('tutto il file'), url: '' });
    await expect(new RangeSource('https://x/f').getBytes(0, 4)).rejects.toThrow();
    expect(store.size).toBe(0);
  });
  it('legge il base64 con gli a capo di Android', () => expect(new Uint8Array(bytesOf('AAEC\n/w==\n'))).toEqual(new Uint8Array([0, 1, 2, 255])));
  it('gli aggiornamenti dell\'app non cancellano le parti già viste', () => {
    const name = /const STORE = '([^']+)'/.exec(readFileSync('services/onlineArchive.ts', 'utf8'))![1];
    expect(/allowedCaches = new Set\((.*?)\)/s.exec(readFileSync('public/sw.js', 'utf8'))![1]).toContain(`'${name}'`);
  });
});

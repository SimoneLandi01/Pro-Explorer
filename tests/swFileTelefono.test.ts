import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

// Difetto 101: i pezzi delle mappe scaricate restavano per sempre nella memoria del service worker
it('i file del telefono non finiscono in memoria, e le copie vecchie si cancellano', async () => {
  const on: Record<string, (e: unknown) => void> = {}, kept = new Set(['https://localhost/index.html', 'https://localhost/_capacitor_file_/data/cache/download-rilievo']);
  const cache = { keys: async () => [...kept].map(url => ({ url })), delete: async (r: { url: string }) => kept.delete(r.url), match: async () => undefined, put: async (r: { url: string }) => { kept.add(r.url); } };
  const self = { addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f; }, clients: { claim() {} }, skipWaiting() {}, location: { origin: 'https://localhost' } };
  const caches = { open: async () => cache, keys: async () => [], delete: async () => true, match: async () => undefined };
  new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(self, caches, async () => new Response('x'));
  const respondWith = vi.fn();
  on.fetch({ request: { method: 'GET', url: 'https://localhost/_capacitor_file_/data/cache/download-rilievo', headers: new Headers() }, respondWith, waitUntil() {} });
  expect(respondWith).not.toHaveBeenCalled();
  const jobs: Promise<unknown>[] = [];
  on.activate({ waitUntil: (p: Promise<unknown>) => jobs.push(p) });
  await Promise.all(jobs);
  expect([...kept]).toEqual(['https://localhost/index.html']);
});

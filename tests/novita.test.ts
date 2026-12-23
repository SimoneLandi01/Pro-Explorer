import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { compareVersions } from '../services/appUpdater';
import { CHANGELOG, pendingNews, releasesSince } from '../services/whatsNew';

describe('novità dopo un aggiornamento', () => {
  it('la versione da pubblicare ha la sua voce in cima al registro', () => {
    expect(CHANGELOG[0].version).toBe(JSON.parse(fs.readFileSync('package.json', 'utf8')).version);
  });
  it('registro in ordine, con date e testi validi', () => {
    CHANGELOG.forEach((r, i) => {
      if (i) expect(compareVersions(CHANGELOG[i - 1].version, r.version), r.version).toBeGreaterThan(0);
      if (i) expect(CHANGELOG[i - 1].date >= r.date, r.version).toBe(true);
      expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(r.changes.length).toBeGreaterThan(0);
      for (const [kind, text] of r.changes) {
        expect(['nuovo', 'migliorato', 'corretto']).toContain(kind);
        expect(text, text).toMatch(/^.{10,160}\.$/);
      }
    });
  });
  it('racconta solo le versioni saltate, mai quelle più nuove dell\'app', () => {
    const v = (seen: string | null, now: string) => releasesSince(seen, now).map(r => r.version);
    expect(v('1.6.0', '1.6.2')).toEqual(['1.6.2', '1.6.1']);
    expect(v('1.6.2', '1.6.2')).toEqual([]);
    expect(v('1.2.9', '1.2.10')).toEqual(['1.2.10']);
    expect(v(null, '1.6.2')).toEqual(['1.6.2', '1.6.1', '1.6.0']);
    expect(v('99.0.0', '1.6.2')).toEqual([]);
  });
});

it('prima installazione: nessuna novità (c\'è la guida), poi si conta da questa versione', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  expect(pendingNews(true)).toEqual([]);
  expect([...store.values()]).toEqual([__WEB_VERSION__]);
  vi.unstubAllGlobals();
});

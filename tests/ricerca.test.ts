import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { nameParts, normalizeName, searchNames } from '../services/nameIndex';

const CANAZEI = { lat: 46.4769, lng: 11.7706 };
// L'elenco vero dell'app: la ricerca offline deve trovare i posti che l'utente cerca davvero
beforeAll(() => {
  const raw = JSON.parse(readFileSync('public/data/nomi-nordest.json', 'utf8'));
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => raw }));
});

describe('ricerca per nome offline', () => {
  it('ignora accenti, apostrofi e maiuscole; Sasso = Sass', () => {
    expect(normalizeName("Cima d'Àsta")).toBe('cima dasta');
    expect(normalizeName('Sasso Lungo')).toBe(normalizeName('Sass Lungo'));
    expect(nameParts(normalizeName('Bolzano - Bozen'))).toEqual(['bolzano', 'bozen']);
  });
  it('Marmolada: 3343 m, a circa 46,434 N 11,850 E', async () => {
    const hit = (await searchNames('Marmolada', CANAZEI)).find(h => h.kind === 'peak')!;
    expect(Math.abs(hit.ele - 3343)).toBeLessThan(15);
    expect(hit.lat).toBeCloseTo(46.434, 1);
    expect(hit.lng).toBeCloseTo(11.85, 1);
  });
  it('trova Canazei e il Passo Pordoi per primi, anche con il nome tedesco delle città', async () => {
    expect((await searchNames('canazei', CANAZEI))[0].name.toLowerCase()).toContain('canazei');
    expect((await searchNames('passo pordoi', CANAZEI))[0].name.toLowerCase()).toContain('pordoi');
    expect((await searchNames('Bozen', CANAZEI))[0].name).toMatch(/Bolzano/);
  });
  it('tutte le parole devono esserci; parola troppo corta o inesistente = niente', async () => {
    for (const h of await searchNames('lago fedaia', CANAZEI)) expect(normalizeName(h.name)).toMatch(/lago.*fedaia|fedaia.*lago/);
    expect(await searchNames('x', CANAZEI)).toEqual([]);
    expect(await searchNames('zzqqxxyy', CANAZEI)).toEqual([]);
  });
  it('rispetta il numero massimo di risultati', async () => {
    expect((await searchNames('cima', CANAZEI, 5)).length).toBe(5);
  });
});

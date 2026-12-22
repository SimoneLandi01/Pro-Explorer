// Avviso «calcolo della neve fermo»: le tre risposte di GitHub, simulate (senza sospendere davvero il lavoro).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const github = vi.fn();
vi.stubGlobal('fetch', github);
const answer = (state: string) => github.mockImplementation(async () => new Response(JSON.stringify({ state })));

import { checkSnowProblem, snowProblemText, snowSeason, takeSnowToast } from '../services/snowStatus';

const JAN = new Date(2027, 0, 10, 9), OCT1 = new Date(2027, 9, 1, 9), JUL = new Date(2027, 6, 10);
beforeEach(() => { store.clear(); github.mockReset(); });

describe('calcolo della neve fermo', () => {
  it('sospeso da GitHub', async () => {
    answer('disabled_inactivity');
    expect(await checkSnowProblem('2027-01-05', 5, JAN)).toBe('sospeso');
    expect(snowProblemText('sospeso', 5)).toContain('GitHub ha sospeso');
  });
  it('acceso ma senza stime nuove', async () => {
    answer('active');
    expect(await checkSnowProblem('2027-01-05', 5, JAN)).toBe('fermo');
    expect(snowProblemText('fermo', 5)).toContain('da 5 giorni');
  });
  it('senza rete o con un errore non dice niente, e riprova la volta dopo', async () => {
    github.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await checkSnowProblem('2027-01-05', 5, JAN)).toBeNull();
    github.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    expect(await checkSnowProblem('2027-01-05', 5, JAN)).toBeNull();
    answer('disabled_inactivity');
    expect(await checkSnowProblem('2027-01-05', 5, JAN)).toBe('sospeso');
  });
  it('chiede a GitHub solo se serve e una volta al giorno', async () => {
    answer('active');
    expect(await checkSnowProblem('2027-01-08', 2, JAN)).toBeNull();
    expect(await checkSnowProblem('2027-05-31', 40, JUL)).toBeNull(); // d'estate il calcolo è fermo apposta
    expect(github).not.toHaveBeenCalled();
    await checkSnowProblem('2027-01-05', 5, JAN); await checkSnowProblem('2027-01-05', 5, JAN);
    expect(github).toHaveBeenCalledTimes(1);
    await checkSnowProblem('2027-01-05', 6, new Date(2027, 0, 11, 9));
    expect(github).toHaveBeenCalledTimes(2);
  });
  it('a inizio ottobre avvisa subito se è sospeso, altrimenti aspetta che riparta', async () => {
    answer('active');
    expect(await checkSnowProblem('2027-05-31', 123, OCT1)).toBeNull();
    store.clear(); answer('disabled_inactivity');
    expect(await checkSnowProblem('2027-05-31', 123, OCT1)).toBe('sospeso');
  });
  it('sulla mappa: ogni giorno con la neve accesa, una volta per stagione senza', () => {
    expect([snowSeason(OCT1), snowSeason(JAN), snowSeason(JUL)]).toEqual(['2027', '2026', '']);
    expect(takeSnowToast(false, JAN)).toBe(true);
    expect(takeSnowToast(false, new Date(2027, 0, 12))).toBe(false);
    expect(takeSnowToast(true, new Date(2027, 0, 12))).toBe(true);
    expect(takeSnowToast(true, new Date(2027, 0, 12))).toBe(false);
    expect(takeSnowToast(false, OCT1)).toBe(true);
  });
});

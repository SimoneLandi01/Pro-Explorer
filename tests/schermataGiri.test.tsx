// «Proponi un giro»: richiesta, memoria della scelta e testi (docs/gruppo-6-pianificatore.md, passo 2).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoopAnswer, LoopProposal } from '../services/loopGenerator';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const { default: LoopFinder, loopNotes, whyText } = await import('../components/LoopFinder');
const { loadLoopForm, LOOP_DEFAULT, loopRequest, saveLoopForm, toggleGoal } = await import('../utils/loopForm');

const answer = (a: Partial<LoopAnswer>): LoopAnswer => ({ loops: [], ms: 1, ...a });
const loop = (l: Partial<LoopProposal>) => ({ lengthM: 10000, repeatedM: 0, roadM: 0, unknownSacM: 0, ferrata: false, off: {}, goals: [], ...l }) as LoopProposal;

describe('richiesta di un giro', () => {
  beforeEach(() => store.clear());
  it('una misura o due: la terza prende il posto della più vecchia, l\'ultima non si spegne', () => {
    expect(toggleGoal(['km'], 'up')).toEqual(['km', 'up']);
    expect(toggleGoal(['km', 'up'], 'hours')).toEqual(['up', 'hours']);
    expect(toggleGoal(['km', 'up'], 'km')).toEqual(['up']);
    expect(toggleGoal(['up'], 'up')).toEqual(['up']);
  });
  it('al generatore arrivano solo le misure accese', () => {
    const r = loopRequest({ ...LOOP_DEFAULT, goals: ['up'], up: 800, direction: 0 }, [46.4, 11.8], [], 1, [], []);
    expect(r).toMatchObject({ up: 800, direction: 0, maxSac: 2, ferrata: false });
    expect('km' in r || 'hours' in r).toBe(false);
    expect('direction' in loopRequest(LOOP_DEFAULT, [46.4, 11.8], [], 1, [], [])).toBe(false);
  });
  it('ricorda la scelta; con la memoria rovinata riparte da valori buoni', () => {
    const f = { ...LOOP_DEFAULT, goals: ['hours', 'up'] as const, hours: 6.5, maxSac: 3, direction: 270, peaks: true };
    saveLoopForm({ ...f, goals: [...f.goals] });
    expect(loadLoopForm()).toEqual(f);
    for (const bad of ['non json', 'null', '{"km":900,"goals":["x"],"maxSac":9,"roads":"boh","direction":45}']) {
      store.set('proexplorer_loop_form_v1', bad);
      expect(loadLoopForm()).toEqual(LOOP_DEFAULT);
    }
  });
});

describe('quello che si legge', () => {
  it('dice da dove parte e da dove passa', () => {
    const html = renderToStaticMarkup(<LoopFinder from="Passo Pordoi" through={['Rifugio Boè']} onSearch={async () => null} onPreview={() => {}} onUse={() => {}} />).replace(/<[^>]+>/g, '');
    expect(html).toContain('Da Passo Pordoi, passando da Rifugio Boè. Si torna alla partenza.');
  });
  it('senza giri dice perché e che cosa fare', () => {
    expect(whyText(null, [])).toMatch(/scaricala da Impostazioni › Mappe offline/);
    expect(whyText(answer({ why: 'no-trail' }), [])).toMatch(/sposta la partenza/);
    expect(whyText(answer({ why: 'via-too-far', unreachableVia: [1] }), ['Uno', 'Due'])).toMatch(/^Due: /);
    expect(whyText(answer({ why: 'nothing', minimum: { km: 14.25, hours: 5.5 } }), ['Uno'])).toMatch(/14,3 km, 5 h 30 min|14,2 km, 5 h 30 min/);
    expect(whyText(answer({ loops: [loop({})] }), [])).toBe('');
  });
  it('scarti, strada, ripetizioni e difficoltà ignota si dicono; le piccolezze no', () => {
    expect(loopNotes(loop({ off: { km: 0.1 }, roadM: 300, repeatedM: 500 }))).toEqual([]);
    expect(loopNotes(loop({ off: { up: -0.3 }, roadM: 2000, repeatedM: 1500, unknownSacM: 4000, ferrata: true })))
      .toEqual(['meno salita di quanto chiesto', 'via ferrata', '15% sulla stessa strada', '20% su strada', 'difficoltà non indicata per il 40%']);
  });
});

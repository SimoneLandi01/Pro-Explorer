// La guida deve parlare dell'app com'è: ogni passo punta a un elemento che esiste e i menu nuovi hanno i loro passi.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

import { newsTourSteps, pendingTourSteps, saveSeen, TOURS } from '../components/AppTour';

const files = ['App.tsx', ...fs.readdirSync('components').filter(f => f.endsWith('.tsx') && f !== 'AppTour.tsx').map(f => `components/${f}`)];
const source = files.map(f => fs.readFileSync(f, 'utf8')).join('\n').replace(/&agrave;/g, 'à');
const steps = Object.values(TOURS).flat();

describe('guida', () => {
  it('dopo un aggiornamento spiega solo le versioni nuove, menu per menu', () => {
    const ids = (v: string[]) => newsTourSteps(v).flatMap(x => x.steps.map(s => `${x.section}:${s.id}`));
    expect(ids(['1.9.7'])).toEqual(['track:track.compare', 'track:track.places']);
    expect(ids(['1.9.8', '1.9.7'])).toContain('track:track.repair');
    expect(ids(['1.9.6'])).toEqual([]); // solo correzioni: niente pulsante
    expect(ids(['1.2.5'])).not.toContain('main:welcome');
  });
  it('ogni passo ha un id diverso e un testo', () => {
    expect(new Set(steps.map(s => s.id)).size).toBe(steps.length);
    for (const s of steps) expect(s.text.length, s.id).toBeGreaterThan(20);
  });
  it('ogni bersaglio esiste nel codice', () => {
    const lost = steps.filter(s => s.target && !(s.target.startsWith('text:')
      ? source.toLowerCase().includes(s.target.slice(5).toLowerCase())
      : source.includes(`data-tour="${s.target}"`) || source.includes(`'data-tour': '${s.target}'`) || source.includes(` tour="${s.target}"`))); // tour=: i pulsantini del profilo
    expect(lost.map(s => `${s.id} → ${s.target}`)).toEqual([]);
  });
  it('spiega il menu nuovo e il pulsante 3D', () => {
    expect(TOURS.main.map(s => s.id)).toEqual(expect.arrayContaining(['maps', 'view3d']));
    for (const name of ['Montagna', 'Satellite', 'Neve', 'Neve satellite']) expect(TOURS.main.find(s => s.id === 'maps')!.text).toContain(name);
    expect(TOURS.layers.every(s => s.id.startsWith('maps.'))).toBe(true);
  });
  it('chi ha già visto la guida vecchia vede solo le novità', () => {
    saveSeen(TOURS.main.map(s => s.id).filter(id => id !== 'maps' && id !== 'view3d').concat('layers'));
    const news = pendingTourSteps('main');
    expect(news.isNews).toBe(true);
    expect(news.steps.map(s => s.id)).toEqual(['maps', 'view3d']);
  });
});

// Un giro di più giorni si incrocia al massimo una volta, come un «8» (proprietario, 31/12/2026)
import { describe, expect, it } from 'vitest';
import { crossingsOf } from '../utils/crossings';

const M = 1 / 111195, ML = M / Math.cos((46.4 * Math.PI) / 180);
/** Linea da punti in metri, con un punto ogni 50 m circa come i sentieri veri */
const line = (...v: [number, number][]) => v.flatMap(([x, y], i): [number, number][] => {
  if (!i) return [[x, y]];
  const [a, b] = v[i - 1], n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / 50));
  return Array.from({ length: n }, (_, k) => [a + ((x - a) * (k + 1)) / n, b + ((y - b) * (k + 1)) / n]);
}).map(([x, y]): [number, number] => [46.4 + y * M, 11.8 + x * ML]);

describe('incroci di una linea', () => {
  it('un anello non ne ha, un «8» ne ha uno, con o senza bivio', () => {
    expect(crossingsOf(line([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]))).toBe(0);
    expect(crossingsOf(line([0, 0], [1000, 0], [1000, 1000], [2000, 1000], [2000, 0], [1000, 0], [1000, -1000], [0, -1000], [0, 0]))).toBe(1);
    expect(crossingsOf(line([0, 0], [1010, 1030], [1010, 0], [0, 1030], [0, 0]))).toBe(1); // ponte: nessun punto in comune
  });
  it('due incroci lontani contano due, vicini uno; un tratto rifatto conta una volta', () => {
    expect(crossingsOf(line([0, 0], [3000, 0], [3000, 500], [2500, 500], [2500, -500], [1000, -500], [1000, 500], [0, 500], [0, 0]))).toBe(2);
    expect(crossingsOf(line([0, 0], [3000, 0], [3000, 500], [1600, 500], [1600, -500], [1500, -500], [1500, 500], [0, 500], [0, 0]))).toBe(2); // vicini sulla mappa, lontani lungo il giro
    expect(crossingsOf(line([0, 0], [2000, 0], [2000, 1000], [500, 1000], [500, 0], [1500, 0], [1500, -1000], [0, -1000], [0, 0]))).toBe(1);
  });
  it('il sentierino del rifugio e il primo tratto rifatto al ritorno non sono incroci', () => {
    expect(crossingsOf(line([0, 0], [1000, 0], [1000, 400], [1000, 0], [2000, 0], [2000, 1000], [0, 1000], [0, 0]))).toBe(0);
    // Dal rifugio si riparte da un punto spostato di qualche metro
    const there = line([0, 0], [1000, 0], [1000, 400]);
    expect(crossingsOf([...there, ...line([1000, 407]), ...there.slice(-8, -1).reverse(), ...line([1000, 0], [2000, 0], [2000, 1000], [0, 1000], [0, 0])])).toBe(0);
    expect(crossingsOf(line([0, 0], [500, 0], [1000, 0], [1000, 1000], [500, 1000], [500, 0], [0, 0]))).toBe(0);
  });
  it('una tappa a metà del tratto rifatto non aggiunge incroci', () => {
    // All'andata c'è un punto in più, al ritorno no: prima contava 1 e il giro spariva
    const stem = line([0, 0], [600, 0]), via = [46.4, 11.8 + 325 * ML] as [number, number], out = [...stem.slice(0, 7), via, ...stem.slice(7)];
    expect(crossingsOf([...out, ...line([600, 0], [1600, 0], [1600, 1000], [600, 1000], [600, 0]).slice(1), ...stem.slice(0, -1).reverse()])).toBe(0);
    // Lo stesso sul sentierino di un rifugio
    const spur = line([1000, 0], [1000, 400]), half = [46.4 + 175 * M, 11.8 + 1000 * ML] as [number, number];
    expect(crossingsOf([...line([0, 0], [1000, 0]), ...spur.slice(1, 4), half, ...spur.slice(4), ...spur.slice(0, -1).reverse(), ...line([1000, 0], [2000, 0], [2000, 1000], [0, 1000], [0, 0]).slice(1)])).toBe(0);
  });
  it('un tratto rifatto vale uno anche se è una strada dritta con pochi punti', () => {
    for (const step of [50, 300, 600]) {
      const link = Array.from({ length: 600 / step + 1 }, (_, i): [number, number] => [46.4, 11.8 + (1000 + i * step) * ML]);
      const l = [...line([0, 0], [1000, 0]), ...link.slice(1), ...line([1600, 0], [2600, 0], [2600, 1000], [1600, 1000], [1600, 0]).slice(1), ...link.slice(0, -1).reverse(), ...line([1000, 0], [1000, 1000], [0, 1000], [0, 0]).slice(1)];
      expect(crossingsOf(l), `${step} m`).toBe(1);
    }
  });
  it('con pochi punti non si rompe', () => {
    for (const l of [[], line([0, 0]), line([0, 0], [100, 0], [0, 0]), line([0, 0], [0, 0], [0, 0], [0, 0], [0, 0])]) expect(crossingsOf(l)).toBe(0);
  });
});

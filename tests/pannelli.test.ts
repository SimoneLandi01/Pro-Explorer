// Pannello a tre altezze e tocco sui giri della mappa (richiesta 55)
import { describe, expect, it } from 'vitest';
import { snapSize } from '../hooks/useSheetDrag';
import { lineDistancePx } from '../utils/geo';

const H = { low: 0, mid: 340, full: 600 };
describe('pannello trascinato', () => {
  it('si ferma all\'altezza più vicina, anche saltandone una', () => {
    expect(snapSize('low', 560, H, 560)).toBe('full');
    expect(snapSize('full', 20, H, -580)).toBe('low');
    expect(snapSize('low', 300, H, 300)).toBe('mid');
  });
  it('una tirata corta arriva comunque all\'altezza dopo', () => {
    expect(snapSize('mid', 380, H, 40)).toBe('full');
    expect(snapSize('mid', 300, H, -40)).toBe('low');
    expect(snapSize('full', 600, H, 30)).toBe('full');
  });
  it('scheda della traccia: anche un terzo, e in fondo resta il nome, non si chiude', () => {
    const T = { low: 0, third: 200, mid: 420, full: 640 };
    expect(snapSize('third', 230, T, 30)).toBe('mid');
    expect(snapSize('third', 170, T, -30)).toBe('low');
    expect(snapSize('low', 0, T, -40)).toBe('low');
    expect(snapSize('full', 190, T, -450)).toBe('third');
  });
});

it('distanza del tocco dalla linea di un giro, non solo dai suoi punti', () => {
  const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 0 }];
  expect(lineDistancePx(line, { x: 50, y: 10 })).toBe(10);
  expect(lineDistancePx(line, { x: 103, y: 4 })).toBe(5);
  expect(lineDistancePx([], { x: 0, y: 0 })).toBe(Infinity);
});

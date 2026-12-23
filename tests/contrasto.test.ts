import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Colori scritti in index.css e usati da tailwind.config.js (difetto 88)
const css = fs.readFileSync('index.css', 'utf8');
const vars = (selector: string): Record<string, number[]> => {
  const block = css.slice(css.indexOf(`${selector} {`)).split('}')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (\d+) (\d+) (\d+);/g)].map(m => [m[1], [+m[2], +m[3], +m[4]]]));
};
const lum = (c: number[]) => {
  const [r, g, b] = c.map(v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const ZINC_800 = [39, 39, 42], WHITE = [255, 255, 255];

describe('contrasto dei testi', () => {
  for (const [name, selector, min] of [['base', ':root', 4.5], ['alto', 'html.alto-contrasto', 7]] as const) {
    it(`${name}: testi grigi e pulsanti pieni almeno ${min}`, () => {
      const v = vars(selector);
      for (const text of ['testo-400', 'testo-500']) expect(ratio(v[text], ZINC_800), text).toBeGreaterThanOrEqual(min);
      for (const fill of ['arancio-600', 'verde-600']) expect(ratio(WHITE, v[fill]), fill).toBeGreaterThanOrEqual(min);
    });
  }

  it('le classi dei testi grigi usano questi colori', () => {
    const tw = fs.readFileSync('tailwind.config.js', 'utf8');
    for (const name of ['testo-400', 'testo-500', 'arancio-600', 'verde-600']) expect(tw).toContain(`--${name}`);
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Difetto 73: su un riquadro con angoli tondi che scorre, la barra usciva dagli angoli.
// La classe scroll-tondo (index.css) la ferma prima.
it('ogni riquadro con angoli grandi che scorre ha la classe scroll-tondo', () => {
  const files = ['App.tsx', ...readdirSync('components').filter(f => f.endsWith('.tsx')).map(f => `components/${f}`)];
  const bad: string[] = [];
  let found = 0;
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const [cls] of line.matchAll(/className=("[^"]*"|\{`[^\n]*`\})/g)) {
      if (!/rounded-(t-)?[23]xl/.test(cls) || !/overflow-(y-)?auto/.test(cls)) continue;
      found++;
      if (!cls.includes('scroll-tondo')) bad.push(`${f}:${i + 1}`);
    }
  });
  expect(bad).toEqual([]);
  expect(found).toBeGreaterThanOrEqual(3);
  expect(readFileSync('index.css', 'utf8')).toMatch(/\.scroll-tondo::-webkit-scrollbar-track\s*\{[^}]*margin: 20px 0/);
});

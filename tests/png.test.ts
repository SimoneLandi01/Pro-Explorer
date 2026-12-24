import { readdirSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { expect, it } from 'vitest';
import { encodePng } from '../services/png';

// Difetto 99: copertura e pendenze arrivavano anche 14 secondi dopo, in attesa di toBlob/convertToBlob
it('il PNG fatto a mano conserva ogni valore, anche dove è trasparente', async () => {
  const w = 37, h = 11, rgba = new Uint8ClampedArray(w * h * 4).map((_, i) => (i * 73 + (i >> 5)) & 255);
  rgba.set([200, 100, 50, 0]);
  const png = PNG.sync.read(Buffer.from(await (await encodePng(rgba, w, h)).arrayBuffer())); // controlla anche i CRC
  expect([png.width, png.height]).toEqual([w, h]);
  expect(Buffer.compare(png.data, Buffer.from(rgba))).toBe(0);
});
it('nessuna conversione che il browser può rimandare', () => {
  const files = ['services', 'components', 'hooks'].flatMap(d => readdirSync(d).filter(f => /\.tsx?$/.test(f) && f !== 'png.ts').map(f => `${d}/${f}`));
  expect([...files, 'App.tsx'].filter(f => /\.(convertToBlob|toBlob)\(/.test(readFileSync(f, 'utf8')))).toEqual([]);
});

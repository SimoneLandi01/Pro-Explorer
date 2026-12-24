// Scarica le tessere Mapterhorn di uno zoom in maps-build/data/mapterhorn/ (una volta sola). Le usa build-terrain.mjs.
// Uso: node maps-build/scarica-fine.mjs [zoom, default 13 = 6,6 m]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'mapterhorn');
const Z = Number(process.argv[2] || 13), BBOX = [10.25, 44.75, 13.25, 47.25];
const X = lon => Math.floor(((lon + 180) / 360) * 2 ** Z);
const Y = lat => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z); };
const todo = [], absent = [], failed = [];
for (let x = X(BBOX[0]); x <= X(BBOX[2]); x++) for (let y = Y(BBOX[3]); y <= Y(BBOX[1]); y++) {
  const file = path.join(DIR, String(Z), String(x), `${y}.webp`);
  if (!fs.existsSync(file) || !fs.statSync(file).size) todo.push({ x, y, file });
}
const total = todo.length; let bytes = 0;
console.log(`zoom ${Z}: da scaricare ${total}`);
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let t = todo.shift(); t; t = todo.shift()) {
    for (let n = 1; ; n++) try {
      const res = await fetch(`https://tiles.mapterhorn.com/${Z}/${t.x}/${t.y}.webp`, { headers: { 'User-Agent': 'MountPro-data-build/1.0' }, signal: AbortSignal.timeout(60000) });
      if (res.status === 404) { absent.push(`${t.x}/${t.y}`); break; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(t.file), { recursive: true });
      fs.writeFileSync(t.file + '.tmp', buf); fs.renameSync(t.file + '.tmp', t.file); bytes += buf.length; break;
    } catch (e) { if (n === 5) { failed.push(`${t.x}/${t.y} ${e.message}`); break; } await new Promise(r => setTimeout(r, 1500 * n)); }
  }
}));
console.log(`scaricate ${total - absent.length - failed.length}, ${(bytes / 1e6).toFixed(0)} MB; assenti alla fonte ${absent.length} ${absent.slice(0, 5)}; fallite ${failed.length} ${failed.slice(0, 3)}`);
process.exit(failed.length ? 1 : 0);

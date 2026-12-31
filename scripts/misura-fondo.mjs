// Quanto fondo si conosce sotto le tracce vere (richiesta 56): percentuali, pezzi fuori sentiero, tratti cortissimi.
// Uso: node scripts/misura-fondo.mjs <cartella con i GPX>. Stampa solo numeri, mai nomi o luoghi.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { attrKind, attrSurface, KIND_NAMES, parseTrailGraph } from '../services/trailGraph.ts';
import { matchTrack } from '../services/trackMatch.ts';

const b = gunzipSync(fs.readFileSync(new URL('../maps-build/out/rilievo/sentieri-nordest.bin.gz', import.meta.url)));
const g = parseTrailGraph(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), dir = process.argv[2];
const dist = (a, c) => Math.hypot(a[0] - c[0], (a[1] - c[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111195;
const all = { off: 0, tot: 0, s: [0, 0, 0, 0], unknown: {}, shortRuns: 0, runs: 0 };
for (const [n, f] of fs.readdirSync(dir).filter(x => x.endsWith('.gpx')).entries()) {
  const pts = [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/<trkpt[^>]*?lat="([\d.-]+)"[^>]*?lon="([\d.-]+)"/g)].map(m => [+m[1], +m[2]]);
  if (pts.length < 2 || pts[0][0] < 44.75 || pts[0][0] > 47.25 || pts[0][1] < 10.25 || pts[0][1] > 13.25) { console.log(n, 'fuori zona'); continue; }
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const at = x => { const i = Math.min(Math.floor(x), pts.length - 1); return cum[i] + ((cum[i + 1] ?? cum[i]) - cum[i]) * (x - i); };
  const t0 = Date.now(), m = matchTrack(g, pts), ms = Date.now() - t0, tot = cum.at(-1), s = [0, 0, 0, 0]; let on = 0, runs = 0, short = 0, last = null;
  for (const t of m?.trails ?? []) {
    const l = at(t.to) - at(t.from), k = attrSurface(t.attr); s[k] += l; on += l;
    if (!k) { const name = KIND_NAMES[attrKind(t.attr)]; all.unknown[name] = (all.unknown[name] ?? 0) + l; }
    if (last && last.k === k) last.l += l; else { if (last && last.l < 100) short++; runs++; last = { k, l }; }
  }
  const p = x => `${Math.round((100 * x) / tot)}%`;
  console.log(n, `${(tot / 1000).toFixed(1)} km`, 'fuori', p(tot - on), 'ignoto', p(s[0]), 'asfalto', p(s[1]), 'sterrato', p(s[2]), 'roccia', p(s[3]), `tratti ${runs}, sotto 100 m ${short}`, `${ms} ms`);
  all.off += tot - on; all.tot += tot; s.forEach((x, i) => { all.s[i] += x; }); all.runs += runs; all.shortRuns += short;
}
const p = x => `${Math.round((100 * x) / all.tot)}%`;
console.log('TUTTE', `${Math.round(all.tot / 1000)} km`, 'fuori', p(all.off), 'ignoto', p(all.s[0]), 'asfalto', p(all.s[1]), 'sterrato', p(all.s[2]), 'roccia', p(all.s[3]), `tratti ${all.runs}, sotto 100 m ${all.shortRuns}`);
console.log('ignoto per tipo:', Object.entries(all.unknown).map(([k, v]) => `${k} ${p(v)}`).join(', '));

// Misura del generatore di giri (services/loopGenerator.ts) sulla rete vera: sei zone per sei richieste, come nello
// studio (docs/studio-pianificatore.md). Serve maps-build/out/rilievo/sentieri-nordest.bin.gz.
//   node --experimental-strip-types scripts/misura-giri.mjs [richiesta 1..6 | tutte] [partenze per zona, 10] [tempo massimo ms, 2500]
// Ogni richiesta resta sotto il minuto: lanciarle una alla volta se il computer è lento.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { attrKind, connected, parseTrailGraph, routeStops, snapToTrail } from '../services/trailGraph.ts';
import { generateLoops } from '../services/loopGenerator.ts';

const b = gunzipSync(fs.readFileSync(new URL('../maps-build/out/rilievo/sentieri-nordest.bin.gz', import.meta.url)));
const g = parseTrailGraph(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const { of, main } = connected(g);
const ZONES = { Canazei: [46.4767, 11.7707], Pordoi: [46.4881, 11.8128], Paganella: [46.1436, 11.0369], Civetta: [46.38, 12.053], Asiago: [45.8757, 11.5096], Ortles: [46.545, 10.59] };
const ASK = [
  ['8 km', { km: 8 }], ['5 ore', { hours: 5 }], ['10 km e 500 m', { km: 10, up: 500 }], ['12 km e 900 m', { km: 12, up: 900 }],
  ['6 ore e 1000 m', { hours: 6, up: 1000 }], ['20 km e 1200 m', { km: 20, up: 1200 }],
];

/** Partenze: incroci tra una strada e un sentiero entro 5 km dal centro della zona, sparsi e sempre gli stessi */
export function starts([la, lo], count) {
  const all = [];
  for (let v = 0; v < g.n; v++) {
    const y = g.vLat[v] / 1e6 - la, x = (g.vLon[v] / 1e6 - lo) * Math.cos(la * Math.PI / 180);
    if (Math.hypot(x, y) * 111 > 5 || of[v] !== main) continue;
    let road = false, trail = false;
    for (let k = g.adjStart[v]; k < g.adjStart[v + 1]; k++) { const t = attrKind(g.attr[g.adj[k] >> 1]); if (t === 2 || t === 3) road = true; if (t === 0) trail = true; }
    if (road && trail) all.push(v);
  }
  return Array.from({ length: Math.min(count, all.length) }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / count)]);
}

const which = process.argv[2] ?? 'tutte', per = Number(process.argv[3] ?? 10), budgetMs = Number(process.argv[4] ?? 2500);
const pct = (x, n) => `${Math.round((x / n) * 100)}%`, q = (a, f) => Math.round([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))]);
generateLoops(g, { start: ZONES.Pordoi, km: 8, maxSac: 3, ferrata: false, via: [], roads: 'some' }); // riscaldamento
ASK.forEach(([name, want], i) => {
  if (which !== 'tutte' && Number(which) !== i + 1) return;
  const r = { n: 0, in10: 0, in15: 0, three: 0, rep10: 0, none: 0, over: 0, wrong: 0 }, ms = [], stops = [], bad = {};
  for (const [zone, c] of Object.entries(ZONES)) for (const v of starts(c, per)) {
    const start = [g.vLat[v] / 1e6, g.vLon[v] / 1e6], a = generateLoops(g, { start, ...want, maxSac: 3, ferrata: false, via: [], roads: 'some', budgetMs });
    r.n++; ms.push(a.ms); if (a.ms > budgetMs) r.over++;
    const devs = a.loops.map(p => Math.max(...Object.values(p.off).map(Math.abs))), best = Math.min(...devs, 9);
    if (!a.loops.length) r.none++;
    if (best <= 0.1) r.in10++; else bad[zone] = (bad[zone] ?? 0) + 1;
    if (best <= 0.15) r.in15++;
    if (a.loops.filter(p => p.good).length === 3) r.three++;
    if (a.loops[0] && a.loops[0].repeatedM < a.loops[0].lengthM * 0.1) r.rep10++;
    for (const p of a.loops) {
      stops.push(p.stops.length);
      // Controllo indipendente: il pianificatore, con queste tappe, dà gli stessi numeri e nessun tratto vietato?
      const { legs } = routeStops(g, [...p.stops, p.stops[0]].map(s => [s.lat, s.lng]), p.profile);
      if (Math.abs(legs.reduce((s, l) => s + (l?.lengthM ?? 1e9), 0) - p.lengthM) > 1 || p.maxSac > 3 || p.ferrata) r.wrong++;
    }
  }
  console.log(`${name.padEnd(15)} partenze ${r.n} | entro 10% ${pct(r.in10, r.n)} | entro 15% ${pct(r.in15, r.n)} | tre buoni ${pct(r.three, r.n)} | ripetuto <10% ${pct(r.rep10, r.n)} | ms metà ${q(ms, 0.5)}, 90% ${q(ms, 0.9)}, max ${q(ms, 1)} | tappe metà ${q(stops, 0.5)}, max ${q(stops, 1)} | nessuno ${r.none}, oltre il tempo ${r.over}, non rifatti ${r.wrong} | fuori dal 10%: ${Object.entries(bad).map(x => x.join(' ')).join(', ') || '-'}`);
});

// Misura dei giri di più giorni (services/tripGenerator.ts) sulla rete vera, da rifugio a rifugio. Serve
// maps-build/out/rilievo/sentieri-nordest.bin.gz. Senza argomenti le richieste vanno insieme, una per processo: circa un minuto.
//   node --experimental-strip-types scripts/misura-giri-giorni.mjs [richiesta 1..6] [partenze per zona, 5] [tempo massimo ms, 5000] [rifugi|bivacchi|entrambi]
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { attrKind, connected, parseTrailGraph, routeStops } from '../services/trailGraph.ts';
import { generateTrips } from '../services/tripGenerator.ts';
import { crossingsOf } from '../utils/crossings.ts';

const ASK = [
  ['2 giorni, 5 ore', { days: 2, hours: 5 }], ['2 giorni, 12 km', { days: 2, km: 12 }], ['3 giorni, 5 ore', { days: 3, hours: 5 }],
  ['3 giorni, 12 km e 800 m', { days: 3, km: 12, up: 800 }], ['4 giorni, 6 ore', { days: 4, hours: 6 }], ['5 giorni, 5 ore', { days: 5, hours: 5 }],
];
const which = Number(process.argv[2] ?? 0), beds0 = process.argv[5] ?? 'rifugi', per = Number(process.argv[3] ?? 5), budgetMs = Number(process.argv[4] ?? 5000);
if (!which) {
  await Promise.all(ASK.map((_, i) => new Promise(done => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), String(i + 1), String(per), String(budgetMs), beds0], { stdio: 'inherit' }).on('exit', done))));
  process.exit(0);
}
const KIND = { rifugi: ['alpine_hut'], bivacchi: ['wilderness_hut'], entrambi: ['alpine_hut', 'wilderness_hut'] }[beds0];
const read = f => new URL(`../${f}`, import.meta.url), b = gunzipSync(fs.readFileSync(read('maps-build/out/rilievo/sentieri-nordest.bin.gz')));
const g = parseTrailGraph(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), { of, main } = connected(g);
const beds = JSON.parse(fs.readFileSync(read('public/data/poi-nordest.json'), 'utf8')).elements.filter(e => KIND.includes(e.tags?.tourism) && e.tags.name)
  .map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, name: e.tags.name, kind: e.tags.tourism === 'alpine_hut' ? 'hut' : 'bivouac' }));
const ZONES = { Canazei: [46.4767, 11.7707], Pordoi: [46.4881, 11.8128], Paganella: [46.1436, 11.0369], Civetta: [46.38, 12.053], Asiago: [45.8757, 11.5096], Ortles: [46.545, 10.59] };
/** Le stesse partenze di misura-giri.mjs: incroci fra una strada e un sentiero entro 5 km dal centro della zona */
const starts = ([la, lo], count) => {
  const all = [];
  for (let v = 0; v < g.n; v++) {
    const y = g.vLat[v] / 1e6 - la, x = (g.vLon[v] / 1e6 - lo) * Math.cos(la * Math.PI / 180);
    if (Math.hypot(x, y) * 111 > 5 || of[v] !== main) continue;
    let road = false, trail = false;
    for (let k = g.adjStart[v]; k < g.adjStart[v + 1]; k++) { const t = attrKind(g.attr[g.adj[k] >> 1]); if (t === 2 || t === 3) road = true; if (t === 0) trail = true; }
    if (road && trail) all.push(v);
  }
  return Array.from({ length: Math.min(count, all.length) }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / count)]);
};
const pct = (x, n) => `${Math.round((x / n) * 100)}%`, q = (a, f) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))] : NaN);
const [name, want] = ASK[which - 1], r = { n: 0, one: 0, three: 0, near: 0, none: 0, over: 0, wrong: 0 }, ms = [], stops = [], rep = [], worst = [], why = {}, bad = {}, cross = [0, 0, 0, 0];
generateTrips(g, { start: ZONES.Pordoi, days: 2, km: 8, maxSac: 3, ferrata: false, via: [], roads: 'some', beds }); // riscaldamento
for (const [zone, c] of Object.entries(ZONES)) for (const v of starts(c, per)) {
  const a = generateTrips(g, { start: [g.vLat[v] / 1e6, g.vLon[v] / 1e6], ...want, maxSac: 3, ferrata: false, via: [], roads: 'some', beds, budgetMs });
  r.n++; ms.push(a.ms); if (a.ms > budgetMs) r.over++;
  if (!a.loops.length) { r.none++; why[a.why] = (why[a.why] ?? 0) + 1; }
  if (a.loops.some(p => p.good)) r.one++; else bad[zone] = (bad[zone] ?? 0) + 1;
  if (a.loops.filter(p => p.good).length === 3) r.three++;
  for (const p of a.loops) {
    cross[Math.min(3, crossingsOf(p.coords))]++; stops.push(p.stops.length); rep.push(p.repeatedM / p.lengthM);
    worst.push(Math.max(...p.days.map(d => Math.max(want.km ? Math.abs(d.lengthM / 1000 / want.km - 1) : 0, want.up ? Math.abs(d.upM / want.up - 1) : 0, want.hours ? Math.abs(d.seconds / 3600 / want.hours - 1) : 0))));
    // Controllo indipendente: con queste tappe il pianificatore dà gli stessi numeri, i giorni sono quelli chiesti e ogni notte è a un rifugio diverso
    const { legs } = routeStops(g, [...p.stops, p.stops[0]].map(s => [s.lat, s.lng]), p.profile), nights = p.stops.filter(s => s.night);
    if (Math.abs(legs.reduce((s, l) => s + (l?.lengthM ?? 1e9), 0) - p.lengthM) > 1 || p.maxSac > 3 || p.ferrata || nights.length !== want.days - 1 || p.days.length !== want.days || new Set(nights.map(s => s.name + s.lat)).size !== nights.length) r.wrong++;
  }
}
console.log(`${name.padEnd(24)} partenze ${r.n} | almeno uno buono ${pct(r.one, r.n)} | tre buoni ${pct(r.three, r.n)} | nessuno ${r.none} ${JSON.stringify(why)} | giorno peggiore: metà ${Math.round(q(worst, 0.5) * 100)}%, 90% ${Math.round(q(worst, 0.9) * 100)}% | incroci 0/1/2/3+ ${cross.join('/')} | rifatto metà ${Math.round(q(rep, 0.5) * 100)}%, 90% ${Math.round(q(rep, 0.9) * 100)}% | tappe metà ${q(stops, 0.5)}, max ${q(stops, 1)} | ms metà ${Math.round(q(ms, 0.5))}, max ${Math.round(q(ms, 1))}, oltre ${r.over} | sbagliati ${r.wrong} | senza un buono: ${Object.entries(bad).map(x => x.join(' ')).join(', ') || '-'}`);

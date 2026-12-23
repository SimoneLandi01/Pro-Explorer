// Pioggia prevista per il radar dell'app: AROME France HD di Météo-France (1 km, ogni 15 minuti, +6 ore),
// letto dai file aperti di Open-Meteo (CC BY 4.0). Si ritaglia il Nord-Est e si scrive un solo file piccolo,
// che l'app scarica dalla release «pioggia». Perché questa fonte: docs/radar-previsione.md.
//   node prepara.mjs uscita.json [corsa già pubblicata]   (esce con 0 senza scrivere se non c'è niente di nuovo)
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { OmDataType, OmFileReader, OmHttpBackend } from '@openmeteo/file-reader';
import { EDGES, GRID, h, w, x0, y0 } from './griglia.mjs';

const [, , out, published] = process.argv;
const SRC = 'https://openmeteo.s3.amazonaws.com/data_spatial/meteofrance_arome_france_hd_15min/';
const ranges = [{ start: y0, end: y0 + h }, { start: x0, end: x0 + w }];

const retry = async f => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i === 4) throw e; await new Promise(r => setTimeout(r, i * 4000)); } };
const latest = await retry(async () => { const r = await fetch(`${SRC}latest.json`); if (!r.ok) throw new Error(`latest.json: ${r.status}`); return r.json(); });
if (!latest.completed) throw new Error('corsa non completa');
const run = new Date(latest.reference_time);
if (published && new Date(published).getTime() === run.getTime()) { console.log(`${latest.reference_time}: già pubblicata`); process.exit(0); }
const dir = `${run.toISOString().slice(0, 10).replace(/-/g, '/')}/${run.toISOString().slice(11, 13)}00Z/`;
const times = latest.valid_times.filter(t => new Date(t) > run); // il primo istante non ha pioggia: è una somma sui 15 minuti prima
times.forEach((t, i) => { if (new Date(t) - run !== (i + 1) * 900_000) throw new Error(`orari inattesi: ${t}`); });
if (times.length < 12) throw new Error(`solo ${times.length} istanti`);

const read = async (reader, name) => {
  const v = await reader.getChildByName(name);
  if (!v) throw new Error(`manca ${name}`);
  if (v.getDimensions().join() !== `${GRID.ny},${GRID.nx}`) throw new Error(`griglia cambiata: ${v.getDimensions()}`);
  return v.read({ type: OmDataType.FloatArray, ranges });
};
// Un byte per cella: 0 asciutto, 1-126 pioggia in decimi di mm nei 15 minuti, 129-254 lo stesso ma neve, 255 dato mancante
const frame = async t => {
  const reader = await OmFileReader.create(new OmHttpBackend({ url: `${SRC}${dir}${t.replace(/:/g, '').replace('Z', '')}.om` }));
  const rain = await read(reader, 'precipitation'), snow = await read(reader, 'snowfall_water_equivalent');
  const cells = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = (h - 1 - y) * w + x, mm = rain[from], v = Math.min(126, Math.round(mm * 10)); // in uscita la prima riga è a nord
    cells[y * w + x] = Number.isNaN(mm) ? 255 : v <= 0 ? 0 : snow[from] >= mm / 2 ? 128 + v : v;
  }
  return cells;
};
const frames = new Array(times.length);
let next = 0;
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (next < times.length) { const i = next++; frames[i] = await retry(() => frame(times[i])); } }));

const all = Buffer.concat(frames), missing = all.reduce((n, v) => n + (v === 255), 0) / all.length;
if (missing > 0.15) throw new Error(`manca il ${Math.round(missing * 100)}% dei dati`);
const file = { v: 1, run: run.toISOString(), first: new Date(times[0]).toISOString(), stepMin: 15, frames: times.length, w, h, ...EDGES, data: gzipSync(all, { level: 9 }).toString('base64') };
fs.writeFileSync(out, JSON.stringify(file));
const wet = frames.map(f => f.reduce((n, v) => n + (v > 0 && v < 255), 0));
console.log(`${file.run}: ${times.length} istanti, ${Math.round(fs.statSync(out).size / 1000)} KB, celle bagnate ${Math.min(...wet)}-${Math.max(...wet)}, senza dato ${(missing * 100).toFixed(1)}%`);

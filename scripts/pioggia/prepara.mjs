// Pioggia prevista per il radar dell'app, dai file aperti di Open-Meteo (CC BY 4.0). Si ritaglia il Nord-Est e si scrive
// un solo file, che l'app scarica dalla release «pioggia». Perché queste fonti: docs/radar-previsione.md.
// - parte principale: AROME France HD di Météo-France (1 km, ogni 15 minuti, +6 ore);
// - `later`: ICON-D2-RUC del servizio tedesco DWD (2 km, ogni 15 minuti, +27 ore), per dopo e per quando questo giro parte
//   tardi. Sta in una parte separata perché le versioni dell'app fino alla 1.9.2 mostrerebbero tutti gli istanti insieme.
//   node prepara.mjs uscita.json [corsa già pubblicata]   (esce con 0 senza scrivere se non c'è niente di nuovo)
// FILE = indirizzo del file già pubblicato: se una fonte non risponde si tiene la sua parte vecchia, che ha ancora ore utili.
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MemoryHttpBackend, OmDataType, OmFileReader, OmHttpBackend } from '@openmeteo/file-reader';
import { EDGES, GRID, h, w, x0, y0 } from './griglia.mjs';

const [, , out, published] = process.argv;
const BASE = 'https://openmeteo.s3.amazonaws.com/data_spatial/';
const ICON = JSON.parse(fs.readFileSync(new URL('griglia-tedesca.json', import.meta.url), 'utf8'));
const iconCells = new Uint32Array(new Uint8Array(gunzipSync(Buffer.from(ICON.cells, 'base64'))).buffer);

const AROME = {
  src: `${BASE}meteofrance_arome_france_hd_15min/`, w, h, least: 12, shape: `${GRID.ny},${GRID.nx}`, lanes: 6, Backend: OmHttpBackend,
  ranges: [{ start: y0, end: y0 + h }, { start: x0, end: x0 + w }],
  from: (x, y) => (h - 1 - y) * w + x, // in uscita la prima riga è a nord
};
const RUC = {
  src: `${BASE}dwd_icon_d2_ruc_native_15min/`, w: ICON.w, h: ICON.h, least: 48, shape: `1,${ICON.points}`, lanes: 8, Backend: MemoryHttpBackend,
  ranges: [{ start: 0, end: 1 }, { start: 0, end: ICON.points }],
  from: (x, y) => iconCells[y * ICON.w + x],
};

const retry = async f => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i === 4) throw e; await new Promise(r => setTimeout(r, i * 4000)); } };

/** La corsa più recente di un modello, o null se è quella già pubblicata. */
const build = async (m, have) => {
  const latest = await retry(async () => { const r = await fetch(`${m.src}latest.json`, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`latest.json: ${r.status}`); return r.json(); });
  if (!latest.completed) throw new Error('corsa non completa');
  const run = new Date(latest.reference_time);
  if (have && new Date(have).getTime() >= run.getTime()) return null;
  const dir = `${run.toISOString().slice(0, 10).replace(/-/g, '/')}/${run.toISOString().slice(11, 13)}00Z/`;
  const times = latest.valid_times.filter(t => new Date(t) > run); // il primo istante non ha pioggia: è una somma sui 15 minuti prima
  times.forEach((t, i) => { if (new Date(t) - run !== (i + 1) * 900_000) throw new Error(`orari inattesi: ${t}`); });
  if (times.length < m.least) throw new Error(`solo ${times.length} istanti`);

  const read = async (reader, name) => {
    const v = await reader.getChildByName(name);
    if (!v) throw new Error(`manca ${name}`);
    if (v.getDimensions().join() !== m.shape) throw new Error(`griglia cambiata: ${v.getDimensions()}`);
    return v.read({ type: OmDataType.FloatArray, ranges: m.ranges });
  };
  // Un byte per cella: 0 asciutto, 1-126 pioggia in decimi di mm nei 15 minuti, 129-254 lo stesso ma neve, 255 dato mancante
  const frame = async t => {
    const reader = await OmFileReader.create(new m.Backend({ url: `${m.src}${dir}${t.replace(/:/g, '').replace('Z', '')}.om` }));
    const rain = await read(reader, 'precipitation'), snow = await read(reader, 'snowfall_water_equivalent');
    const cells = Buffer.alloc(m.w * m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const from = m.from(x, y), mm = rain[from], v = Math.min(126, Math.round(mm * 10));
      cells[y * m.w + x] = Number.isNaN(mm) ? 255 : v <= 0 ? 0 : snow[from] >= mm / 2 ? 128 + v : v;
    }
    return cells;
  };
  const frames = new Array(times.length);
  let next = 0;
  await Promise.all(Array.from({ length: m.lanes }, async () => { while (next < times.length) { const i = next++; frames[i] = await retry(() => frame(times[i])); } }));

  const all = Buffer.concat(frames), missing = all.reduce((n, v) => n + (v === 255), 0) / all.length;
  if (missing > 0.15) throw new Error(`manca il ${Math.round(missing * 100)}% dei dati`);
  const wet = frames.map(f => f.reduce((n, v) => n + (v > 0 && v < 255), 0));
  const part = { v: 1, run: run.toISOString(), first: new Date(times[0]).toISOString(), stepMin: 15, frames: times.length, w: m.w, h: m.h, ...EDGES, data: gzipSync(all, { level: 9 }).toString('base64') };
  console.log(`${m.src.split('/').at(-2)} ${part.run}: ${times.length} istanti, ${Math.round(part.data.length / 1000)} KB, celle bagnate ${Math.min(...wet)}-${Math.max(...wet)}, senza dato ${(missing * 100).toFixed(1)}%`);
  return part;
};

const old = process.env.FILE ? await retry(async () => { const r = await fetch(process.env.FILE, { signal: AbortSignal.timeout(30_000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`file pubblicato: ${r.status}`); return r.json(); }).catch(e => { console.log(`::warning::${e.message}`); return null; }) : null;
const { later: oldLater, ...oldMain } = old ?? {};
const errors = [];
const part = (m, have) => build(m, have).catch(e => { errors.push(e); console.log(`::warning::${m.src.split('/').at(-2)}: ${e.message}`); return null; });
const [main, later] = await Promise.all([part(AROME, oldMain.run ?? published), part(RUC, oldLater?.run)]);
if (errors.length === 2) throw errors[0];
if (!main && !later) { console.log('niente di nuovo'); process.exit(0); }
if (!main && !oldMain.run) { if (errors.length) throw errors[0]; console.log('file pubblicato non letto: si riprova al prossimo giro'); process.exit(0); }
const file = { ...(main ?? oldMain), ...((later ?? oldLater) && { later: later ?? oldLater }) };
fs.writeFileSync(out, JSON.stringify(file));
console.log(`scritto: ${Math.round(fs.statSync(out).size / 1000)} KB, principale ${file.run}, dopo ${file.later?.run ?? 'assente'}`);

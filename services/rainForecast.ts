// Pioggia e neve previste per le prossime ore, dopo il radar misurato (docs/radar-previsione.md).
// Le prepara scripts/pioggia (GitHub Actions), via Open-Meteo: prima AROME France HD di Météo-France (1 km, 6 ore), poi
// ICON-D2-RUC del servizio tedesco DWD (2 km, 27 ore), che copre anche i buchi quando il giro su GitHub parte tardi.
import { Capacitor } from '@capacitor/core';
import { nativeGet } from './network.ts';
import type { RadarFrame } from './trackTypes';

const URL_FILE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/pioggia/pioggia.json';
const KEY = 'proexplorer_rain_v1';
const KEEP_MS = 10 * 60_000;

export interface RainFile {
  v: 1; run: string; first: string; stepMin: number; frames: number; w: number; h: number;
  north: number; south: number; west: number; east: number;
  /** gzip in base64: un byte per cella, da nord-ovest, un istante dopo l'altro (codici in scripts/pioggia/prepara.mjs) */
  data: string;
  /** Il modello tedesco, più lungo e meno fitto: vale dopo la fine del primo. Manca nei file fino al 24/12/2026. */
  later?: RainFile;
}
export type RainArea = Pick<RainFile, 'north' | 'south' | 'west' | 'east'>;

export const isRainFile = (m: any): m is RainFile =>
  m?.v === 1 && Number.isFinite(Date.parse(m.first)) && Number.isFinite(Date.parse(m.run)) && typeof m.data === 'string' &&
  [m.stepMin, m.frames, m.w, m.h].every((n: unknown) => Number.isInteger(n) && (n as number) > 0) &&
  [m.north, m.south, m.west, m.east].every(Number.isFinite) && m.north > m.south && m.east > m.west;

/** Istanti da mostrare dopo l'ultima immagine misurata; quelli già passati non servono. */
export const rainFrameTimes = (f: RainFile, lastMeasured: number, now = Date.now() / 1000): { time: number; at: number }[] =>
  Array.from({ length: f.frames }, (_, at) => ({ at, time: Date.parse(f.first) / 1000 + at * f.stepMin * 60 }))
    .filter(t => t.time > Math.max(lastMeasured, now - 5 * 60));

const FINE_S = 6 * 3600; // oltre, un'immagine all'ora: ogni 15 minuti sarebbero più di 100
export interface RainStep { time: number; part: RainFile; /** istanti del file: uno, o i quattro di un'ora */ at: number[] }

/** Tutti gli istanti da mostrare: il modello più fitto finché ne ha, poi quello lungo. */
export const rainSteps = (f: RainFile, lastMeasured: number, now = Date.now() / 1000): RainStep[] => {
  const steps: RainStep[] = rainFrameTimes(f, lastMeasured, now).map(t => ({ time: t.time, part: f, at: [t.at] }));
  const long = f.later, same = (['north', 'south', 'west', 'east'] as const).every(k => long?.[k] === f[k]); // una sola cornice sulla mappa
  if (!isRainFile(long) || !same || long.stepMin !== 15) return steps;
  const from = steps.at(-1)?.time ?? -Infinity, fine = Math.floor((now + FINE_S) / 3600) * 3600;
  for (const t of rainFrameTimes(long, lastMeasured, now)) {
    if (t.time <= from) continue;
    if (t.time <= fine) steps.push({ time: t.time, part: long, at: [t.at] });
    else if (t.time % 3600 === 0 && t.at >= 3) steps.push({ time: t.time, part: long, at: [t.at - 3, t.at - 2, t.at - 1, t.at] });
  }
  return steps;
};

/** Media di più istanti con gli stessi codici del file: neve se è neve almeno metà; un dato mancante resta mancante. */
export const meanCode = (codes: number[]): number => {
  if (codes.length === 1) return codes[0];
  if (codes.includes(255)) return 255;
  const all = codes.reduce((t, v) => t + (v & 127), 0), snow = codes.reduce((t, v) => t + (v > 128 ? v & 127 : 0), 0);
  const mean = Math.round(all / codes.length);
  return mean && snow >= all / 2 ? 128 + mean : mean;
};

// Colori «Universal Blue» di RainViewer da 16 a 51 dBZ, gli stessi delle immagini misurate
const RAIN = '6cd1eb 51c5e8 36bae5 1baee2 00a3e0 009ad5 0091ca 0088bf 007fb4 0077aa 0070a3 00699c 006295 005b8e 005588 005180 004e78 004a70 004768 ffee00 ffe000 ffd200 ffc500 ffb700 ffaa00 ff9f00 ff9500 ff8b00 ff8100 ff4400 f23600 e62800 d91b00 cd0d00 c10000 a80000'.split(' ');
const SNOW = '98d8ff 92d2ff 8bcbff 85c5ff 7fbfff 78b8ff 72b2ff 6babff 65a5ff 5f9fff 5b9bff 5898ff 5595ff 5292ff 4f8fff 4b8bff 4888ff 4585ff 4282ff 3f7fff 3b7bff 3878ff 3575ff 3272ff 2f6fff 2b6bff 2868ff 2565ff 2262ff 1f5fff 1b5bff 1858ff 1555ff 1252ff 0f4fff 0c4bff'.split(' ');

/** Colore di una cella, come nel radar: da mm in 15 minuti a mm/h, poi a dBZ (Marshall-Palmer). null = asciutto. */
export const rainColor = (v: number): [number, number, number, number] | null => {
  if (v === 0 || v === 128) return null;
  if (v === 255) return [24, 24, 27, 120]; // dato mancante: scuro, come fuori zona
  const dbz = 10 * Math.log10(200 * ((v & 127) * 0.4) ** 1.6);
  const hex = parseInt((v > 128 ? SNOW : RAIN)[Math.max(0, Math.min(35, Math.round(dbz) - 16))], 16);
  return [hex >> 16, (hex >> 8) & 255, hex & 255, 255];
};

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
/** Riga del file per ogni riga dell'immagine: la mappa stira le immagini in Mercatore, il file va per gradi. */
export const mercatorRows = (a: RainArea, h: number, out: number): number[] => {
  const top = mercator(a.north), bottom = mercator(a.south);
  return Array.from({ length: out }, (_, i) => {
    const lat = (Math.atan(Math.exp(top + ((i + 0.5) / out) * (bottom - top))) * 360) / Math.PI - 90;
    return Math.max(0, Math.min(h - 1, Math.floor(((a.north - lat) / (a.north - a.south)) * h)));
  });
};

export async function unpackRain(f: RainFile): Promise<Uint8Array> {
  const zipped = Uint8Array.from(atob(f.data), c => c.charCodeAt(0));
  const cells = new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (cells.length !== f.w * f.h * f.frames) throw new Error('Pioggia prevista: file incompleto');
  return cells;
}

const drawFrame = (f: RainFile, cells: Uint8Array, at: number[], rows: number[]): string => {
  const canvas = document.createElement('canvas');
  canvas.width = f.w; canvas.height = rows.length;
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(f.w, rows.length);
  rows.forEach((row, y) => {
    for (let x = 0; x < f.w; x++) {
      const c = rainColor(meanCode(at.map(k => cells[(k * f.h + row) * f.w + x])));
      if (c) img.data.set(c, (y * f.w + x) * 4);
    }
  });
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
};

const newestRun = (f: RainFile) => Math.max(Date.parse(f.run), Date.parse(f.later?.run ?? '') || 0);

/** File più recente; se la rete manca resta buona l'ultima copia (gli istanti passati li toglie rainFrameTimes). */
export async function fetchRain(): Promise<RainFile | null> {
  let saved: RainFile | null = null;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (isRainFile(s?.file)) saved = s.file;
    if (saved && Date.now() - s.at < KEEP_MS) return saved;
  } catch { /* copia rovinata: si riscarica */ }
  let file: unknown;
  try {
    const url = `${URL_FILE}?t=${Date.now()}`; // il parametro evita copie vecchie
    const r = Capacitor.isNativePlatform()
      ? await nativeGet({ url, connectTimeout: 10000, readTimeout: 15000 })
      : await fetch(url).then(async x => ({ status: x.status, data: await x.json() }));
    if (r.status !== 200) return saved;
    file = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  } catch { return saved; }
  if (!isRainFile(file)) return saved;
  if (saved && newestRun(saved) > newestRun(file)) return saved; // arrivata una copia vecchia: resta quella nuova
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), file })); } catch { /* memoria piena: si riscaricherà */ }
  return file;
}

export interface RainForecast { frames: RadarFrame[]; images: string[]; area: RainArea; run: number }

/** Immagini della pioggia prevista dopo l'ultima misura, o null se non ce n'è di utilizzabile. */
export async function loadRainForecast(lastMeasured: number): Promise<RainForecast | null> {
  const file = await fetchRain();
  const steps = file ? rainSteps(file, lastMeasured) : [];
  if (!file || !steps.length) return null;
  const images: string[] = [], parts = new Map<RainFile, { cells: Uint8Array; rows: number[] }>();
  for (const s of steps) {
    let p = parts.get(s.part);
    if (!p) parts.set(s.part, p = { cells: await unpackRain(s.part), rows: mercatorRows(s.part, s.part.h, Math.round(s.part.h * 1.45)) });
    images.push(drawFrame(s.part, p.cells, s.at, p.rows));
    await new Promise(r => setTimeout(r)); // non blocca la mappa
  }
  const frames = steps.map(s => ({
    time: s.time, path: '', isForecast: true,
    model: { run: Date.parse(s.part.run) / 1000, source: s.part === file ? 'Météo-France' : 'DWD', hourly: s.at.length > 1 },
  }));
  return { frames, images, area: file, run: frames[0].model.run };
}

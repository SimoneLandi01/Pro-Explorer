// Dati della neve di oggi (docs/prova-neve.md, sezione 8). Li calcola GitHub ogni mattina (scripts/neve) e li pubblica
// nella release «neve»: neve-oggi.json più due file PMTiles, neve e foto Sentinel-2. L'app ne legge solo i pezzi che servono.
// Le release di GitHub non hanno le intestazioni CORS: si passa dalla rete di Android (CapacitorHttp).
import * as maplibregl from 'maplibre-gl';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import { Capacitor } from '@capacitor/core';
import { isOnline, nativeGet } from './network.ts';
import { getDemTile } from './maplibreProtocols.ts';

const RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/neve/';
const KEY = 'mountpro_prova_neve_v1';
/** Nome anche in public/sw.js: senza, il service worker lo cancella a ogni versione dell'app. */
const CACHE = 'mountpro-neve-v1';
const BLOCK = 256 * 1024;

export interface SnowFile { file: string; byte: number; minzoom: number; maxzoom: number }
export interface SnowManifest {
  versione: 1;
  /** Ora in cui è finito il calcolo (ISO). */
  creato: string;
  /** Giorni AAAA-MM-GG: della stima, della foto più vecchia e più nuova usate per correggerla. */
  stima: string; fotoDa: string; fotoA: string;
  bounds: [number, number, number, number];
  neve: SnowFile;
  foto: SnowFile & { da: string; a: string };
}
interface Stored { latest: SnowManifest | null; saved: SnowManifest | null; checked: number }

const isFile = (f: any) => typeof f?.file === 'string' && /^[\w.-]+\.pmtiles$/.test(f.file) && f.byte > 0 && f.maxzoom >= f.minzoom;
export const isSnowManifest = (m: any): m is SnowManifest =>
  m?.versione === 1 && /^\d{4}-\d\d-\d\d$/.test(m.stima) && Array.isArray(m.bounds) && m.bounds.length === 4 && isFile(m.neve) && isFile(m.foto);

function read(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { latest: isSnowManifest(s.latest) ? s.latest : null, saved: isSnowManifest(s.saved) ? s.saved : null, checked: Number(s.checked) || 0 };
  } catch { return { latest: null, saved: null, checked: 0 }; }
}
const write = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };

/** Giorni passati dalla stima (0 = oggi). */
export const snowAge = (stima: string, now = Date.now()): number => {
  const d = new Date(now), [y, m, g] = stima.split('-').map(Number);
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(y, m - 1, g)) / 86400000);
};

/**
 * In montagna il telefono è spesso agganciato a una cella che non trasmette: isOnline() resta true.
 * Se una lettura fallisce e c'è una stima salvata, per qualche minuto si usa quella.
 */
let badUntil = 0;
const CHANGED = 'neve-cambiata';
const changed = () => window.dispatchEvent(new Event(CHANGED));
/** Avvisa quando currentSnow() può essere cambiata o quando conviene ricaricare i tasselli falliti. */
export function onSnowChange(fn: () => void): () => void {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
}
function networkFailed(file: string) {
  const { saved } = read();
  if (!saved || saved.neve.file === file || saved.foto.file === file || Date.now() < badUntil) return;
  badUntil = Date.now() + 5 * 60_000;
  setTimeout(changed, 5 * 60_000 + 100);
  changed();
}

async function getBytes(file: string, from: number, to: number): Promise<ArrayBuffer> {
  const url = RELEASE + file, headers = { Range: `bytes=${from}-${to}` };
  let data: ArrayBuffer, status: number;
  if (Capacitor.isNativePlatform()) {
    const r = await nativeGet({ url, headers, responseType: 'arraybuffer', connectTimeout: 15000, readTimeout: 30000 });
    status = r.status;
    if (status !== 206) throw httpError(status);
    data = typeof r.data === 'string' ? Uint8Array.from(atob(r.data), c => c.charCodeAt(0)).buffer : r.data;
  } else {
    const r = await fetch(url, { headers });
    status = r.status;
    if (status !== 206) throw httpError(status);
    data = await r.arrayBuffer();
  }
  if (data.byteLength !== to - from + 1) throw new Error('Dati della neve incompleti');
  return data;
}

function httpError(status: number) {
  // File tolto dalla rete: l'indice sul telefono è vecchio, va richiesto subito
  if (status === 404) { write({ ...read(), checked: 0 }); void refreshSnow().then(changed); }
  return new Error(`Dati della neve: risposta ${status}`);
}

/** Legge il file a blocchi da 256 KB: i tasselli vicini stanno nello stesso blocco, quindi poche richieste. */
class BlockSource implements Source {
  private mem = new Map<number, Promise<ArrayBuffer>>();
  constructor(private info: SnowFile) {}
  getKey() { return this.info.file; }
  private key(i: number) { return `https://neve.local/${this.info.file}?b=${i}`; }

  block(i: number): Promise<ArrayBuffer> {
    const hit = this.mem.get(i);
    if (hit) { this.mem.delete(i); this.mem.set(i, hit); return hit; }
    const task = (async () => {
      const cache = await caches.open(CACHE).catch(() => null);
      const old = await cache?.match(this.key(i));
      if (old) return old.arrayBuffer();
      const data = await getBytes(this.info.file, i * BLOCK, Math.min(this.info.byte, (i + 1) * BLOCK) - 1)
        .catch(e => { networkFailed(this.info.file); throw e; });
      await cache?.put(this.key(i), new Response(data.slice(0))).catch(() => {});
      return data;
    })();
    this.mem.set(i, task);
    task.catch(() => this.mem.delete(i)); // un errore di rete non resta in memoria
    if (this.mem.size > 24) this.mem.delete(this.mem.keys().next().value!);
    return task;
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const end = Math.min(offset + length, this.info.byte), first = Math.floor(offset / BLOCK), last = Math.floor((end - 1) / BLOCK);
    const parts = await Promise.all(Array.from({ length: last - first + 1 }, (_, k) => this.block(first + k)));
    const out = new Uint8Array(Math.max(end - offset, 0));
    parts.forEach((p, k) => {
      const start = (first + k) * BLOCK, a = Math.max(offset, start), b = Math.min(end, start + p.byteLength);
      if (b > a) out.set(new Uint8Array(p, a - start, b - a), a - offset);
    });
    return { data: out.buffer };
  }
}

const open = new Map<string, { source: BlockSource; archive: PMTiles }>();
function archive(info: SnowFile) {
  let a = open.get(info.file);
  if (!a) { const source = new BlockSource(info); a = { source, archive: new PMTiles(source) }; open.set(info.file, a); }
  return a;
}

/** PMTiles ricorda anche le letture fallite: dopo un errore serve un archivio nuovo sullo stesso file. */
async function readTile(info: SnowFile, z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const a = archive(info), used = a.archive;
  try {
    return (await used.getZxy(z, x, y, signal))?.data ?? null;
  } catch (e) {
    if (!signal?.aborted && a.archive === used) a.archive = new PMTiles(a.source);
    throw e;
  }
}

let downloading = '';
/** Tiene in memoria solo i file della stima attuale, di quella salvata e di quella in download. */
async function prune(s: Stored) {
  const keep = [downloading, ...[s.latest, s.saved].flatMap(m => (m ? [m.neve.file, m.foto.file] : []))].filter(Boolean);
  for (const f of [...open.keys()]) if (!keep.includes(f)) open.delete(f);
  const cache = await caches.open(CACHE).catch(() => null);
  for (const r of (await cache?.keys()) ?? []) if (!keep.some(f => r.url.includes(`/${f}?`))) await cache!.delete(r);
}

/** Stima da mostrare: l'ultima, oppure quella salvata quando manca la rete. */
export function currentSnow(): SnowManifest | null {
  const s = read();
  return (isOnline() && Date.now() > badUntil ? s.latest : s.saved) ?? s.latest;
}
export const savedSnow = () => read().saved;
/** Ultima stima pubblicata di cui l'app sa, anche se non salvata: è quella che si scarica. */
export const latestSnow = () => read().latest;

/** Chiede se c'è una stima nuova, al massimo una volta all'ora. */
export async function refreshSnow(): Promise<SnowManifest | null> {
  if (isOnline() && Date.now() - read().checked > 3600_000) {
    try {
      const url = `${RELEASE}neve-oggi.json?t=${Date.now()}`; // il parametro evita copie vecchie
      const m = Capacitor.isNativePlatform()
        ? await nativeGet({ url, connectTimeout: 15000, readTimeout: 20000 }).then(r => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data))
        : await fetch(url).then(r => r.json());
      if (isSnowManifest(m)) {
        const s = { ...read(), latest: m, checked: Date.now() }; // riletto: nel frattempo può essere finito un salvataggio
        write(s);
        badUntil = 0; // la rete risponde
        await prune(s);
      }
    } catch { /* senza rete si resta con la stima che c'è */ }
  }
  return currentSnow();
}

/** Stima più recente pubblicata, se l'indice è stato letto dalla rete da poco (poco più di un'ora); altrimenti null. */
export function freshSnow(): SnowManifest | null {
  const s = read();
  return Date.now() - s.checked < 70 * 60_000 ? s.latest : null;
}

/** Scarica tutto il file della neve (la foto no: è grande e il satellite serve comunque con la rete). */
export async function saveSnow(onProgress: (part: number) => void, signal: AbortSignal): Promise<void> {
  const m = read().latest;
  if (!m) throw new Error('Dati della neve non ancora disponibili.');
  if (downloading) throw new Error('La neve si sta già scaricando.');
  const { source } = archive(m.neve), total = Math.ceil(m.neve.byte / BLOCK);
  let next = 0, done = 0;
  downloading = m.neve.file;
  try {
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (next < total) {
        if (signal.aborted) throw new DOMException('Download annullato', 'AbortError');
        const i = next++;
        await source.block(i).catch(() => source.block(i)); // un secondo tentativo
        onProgress(++done / total);
      }
    }));
  } catch (e) {
    next = total; // ferma anche gli altri
    throw e;
  } finally { downloading = ''; }
  const cache = await caches.open(CACHE);
  const stored = (await cache.keys()).filter(r => r.url.includes(`/${m.neve.file}?`)).length;
  if (stored < total) throw new Error('Memoria del telefono insufficiente per salvare la neve.');
  const s = { ...read(), saved: m };
  write(s);
  await prune(s);
  changed();
}

/** C'è almeno un pezzo di questo file sul telefono: salvato, o già visto sulla mappa. */
export async function isOnPhone(file: string): Promise<boolean> {
  const cache = await caches.open(CACHE).catch(() => null);
  return ((await cache?.keys()) ?? []).some(r => r.url.includes(`/${file}?`));
}

/** Toglie dal telefono la neve salvata, compresi i pezzi già visti sulla mappa. */
export async function deleteSavedSnow(): Promise<void> {
  const s = read(), file = s.saved?.neve.file;
  if (!file) return;
  write({ ...s, saved: null });
  open.delete(file);
  const cache = await caches.open(CACHE).catch(() => null);
  for (const r of (await cache?.keys()) ?? []) if (r.url.includes(`/${file}?`)) await cache!.delete(r);
  await prune(read());
  changed();
}

// --- Tasselli per la mappa: neve://sat/z/x/y (bianca, disegnata sulla foto), neve://mappa/… (azzurra), neve://foto/… ---

let worker: Worker | null = null;
let workerFile = ''; // il worker tiene in memoria i tasselli letti: con una stima nuova riparte da zero
let seq = 0;
const jobs = new Map<number, { resolve: (v: ImageBitmap | null) => void; reject: (e: Error) => void }>();

async function tileBytes(kind: 'neve' | 'quota', z: number, x: number, y: number): Promise<ArrayBuffer | null> {
  if (kind === 'quota') return getDemTile(z, x, y);
  const m = currentSnow();
  return m ? readTile(m.neve, z, x, y) : null;
}

function stopWorker(why: string) {
  for (const j of jobs.values()) j.reject(new Error(why));
  jobs.clear();
  worker?.terminate();
  worker = null;
}

function getWorker(): Worker {
  const file = currentSnow()?.neve.file ?? '';
  if (worker && file === workerFile) return worker;
  if (worker) stopWorker('Stima della neve cambiata');
  workerFile = file;
  worker = new Worker(new URL('./snowPaint.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  worker.onmessage = ({ data: d }) => {
    if (d.ask) {
      // I file aperti stanno qui: il worker chiede i byte dei tasselli che gli servono
      tileBytes(d.kind, d.z, d.x, d.y).then(
        bytes => w.postMessage({ answer: d.ask, bytes }),
        e => w.postMessage({ answer: d.ask, error: String(e?.message || e) }),
      );
      return;
    }
    const job = jobs.get(d.id);
    jobs.delete(d.id);
    if (d.error) job?.reject(new Error(d.error)); else job?.resolve(d.image);
  };
  worker.onerror = () => stopWorker('Disegno della neve non riuscito');
  return worker;
}

const blank = () => createImageBitmap(new ImageData(1, 1));

async function load(params: { url: string }, abort: AbortController): Promise<{ data: any }> {
  const m = /^neve:\/\/(sat|mappa|foto)\/(\d+)\/(\d+)\/(\d+)/.exec(params.url);
  if (!m) throw new Error(`Indirizzo tessera non valido: ${params.url}`);
  const [z, x, y] = m.slice(2).map(Number);
  if (m[1] === 'foto') {
    const info = currentSnow();
    const tile = info && await readTile(info.foto, z, x, y, abort.signal);
    return { data: tile ?? await blank() };
  }
  const id = ++seq;
  const w = getWorker();
  const image = await new Promise<ImageBitmap | null>((resolve, reject) => {
    jobs.set(id, { resolve, reject });
    abort.signal.addEventListener('abort', () => {
      if (!jobs.delete(id)) return;
      w.postMessage({ cancel: id });
      reject(new DOMException('Annullato', 'AbortError'));
    }, { once: true });
    w.postMessage({ id, mode: m[1], z, x, y });
  });
  return { data: image ?? await blank() };
}

let registered = false;
export function registerSnowProtocol() {
  if (registered) return;
  maplibregl.addProtocol('neve', load);
  registered = true;
}

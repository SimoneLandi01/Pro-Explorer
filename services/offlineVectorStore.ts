// Archivi della mappa offline "OSM Montagna" (file PMTiles) nella memoria privata dell'app.
// Usa l'Origin Private File System del browser/WebView: i file restano sul telefono, non serve
// rete per leggerli e Android non li cancella se la memoria è marcata come persistente.
//
// Il pacchetto è fatto di tre file:
//  - vector:  mappa vettoriale generata dai dati OpenStreetMap (maps-build/montagna.yml)
//  - terrain: quote del terreno (Terrarium) per curve di livello, ombreggiatura, pendenze
//  - trails:  rete dei sentieri per il planner senza rete (maps-build/build-trails.mjs, gzip)
// A parte, se la si sceglie:
//  - satellite: foto dal satellite per la mappa Satellite senza rete, 10 m (maps-build/satellite.py)
//  - detail: foto aerea 1,6 m di Trentino e Alto Adige, sopra quella da 10 m (maps-build/satellite-dettaglio.py)

import { canQueueDownloads, queueDownloads, queueStatus, receivePieces, removeDownload, type DownloadPhase, type QueuedFile } from './downloads.ts';
import { assertNetworkAllowed } from './network.ts';
import { PMTiles, FileSource } from 'pmtiles';
import { Capacitor } from '@capacitor/core';
import { fmtNum } from '../utils/poiText.ts';

const DIR_NAME = 'offline-maps';

export type OfflineArchiveKind = 'vector' | 'terrain' | 'trails' | 'satellite' | 'detail';
export const ARCHIVE_FILE_NAMES: Record<OfflineArchiveKind, string> = {
  vector: 'montagna-nordest.pmtiles',
  terrain: 'rilievo-nordest.pmtiles',
  trails: 'sentieri-nordest.bin.gz',
  satellite: 'satellite-nordest.pmtiles',
  detail: 'satellite-dettaglio.pmtiles',
};
/** File sul telefono di quello che sta in coda con quel nome: mappe intere e zone (services/mapZones.ts) */
export const fileNameOf = (id: string): string => ARCHIVE_FILE_NAMES[id as OfflineArchiveKind] ?? `${id}.zona`;
/** Nome scritto dentro il file della foto: rilievo e foto sono tutti e due immagini, si distinguono da qui */
export const SATELLITE_FILE_NAME = 'Satellite Nord-Est';
export const DETAIL_FILE_NAME = 'Satellite dettagliato';

export interface OfflineArchiveInfo {
  kind: OfflineArchiveKind;
  sizeBytes: number;
  savedAt: number;
  dataDate?: string;
  bounds?: [number, number, number, number]; // ovest, sud, est, nord
  minZoom?: number;
  maxZoom?: number;
  /** Il file è tagliato o rovinato: non si usa e va scaricato di nuovo */
  damaged?: boolean;
}

/** Dall'intestazione PMTiles: il file contiene tutte le parti che dichiara? */
export const isArchiveComplete = (
  h: { tileDataOffset: number; tileDataLength?: number; rootDirectoryOffset: number; rootDirectoryLength: number },
  sizeBytes: number,
): boolean =>
  sizeBytes >= h.rootDirectoryOffset + h.rootDirectoryLength && sizeBytes >= h.tileDataOffset + (h.tileDataLength ?? 0);

export const isOpfsSupported = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.storage && typeof navigator.storage.getDirectory === 'function';

export const mapsDir = async (): Promise<FileSystemDirectoryHandle> => {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR_NAME, { create: true });
};

const getExistingFile = async (kind: OfflineArchiveKind): Promise<File | null> => {
  if (!isOpfsSupported()) return null;
  try {
    const dir = await mapsDir();
    const handle = await dir.getFileHandle(ARCHIVE_FILE_NAMES[kind]);
    const file = await handle.getFile();
    return file.size > 0 ? file : null;
  } catch {
    return null;
  }
};

const cached: Partial<Record<OfflineArchiveKind, { archive: PMTiles; lastModified: number; size: number }>> = {};

/** Apre il file salvato (se c'è). Restituisce la stessa istanza finché il file non cambia. */
export const openOfflineArchive = async (kind: OfflineArchiveKind): Promise<PMTiles | null> => {
  const file = await getExistingFile(kind);
  if (!file) {
    delete cached[kind];
    return null;
  }
  const hit = cached[kind];
  if (hit && hit.lastModified === file.lastModified && hit.size === file.size) return hit.archive;
  const archive = new PMTiles(new FileSource(file));
  cached[kind] = { archive, lastModified: file.lastModified, size: file.size };
  return archive;
};

export const getOfflineArchiveInfo = async (kind: OfflineArchiveKind): Promise<OfflineArchiveInfo | null> => {
  const file = await getExistingFile(kind);
  if (!file) return null;
  const info: OfflineArchiveInfo = { kind, sizeBytes: file.size, savedAt: file.lastModified };
  if (kind === 'trails') return info;
  try {
    const archive = await openOfflineArchive(kind);
    if (archive) {
      const h = await archive.getHeader();
      if (!isArchiveComplete(h, file.size)) info.damaged = true;
      info.bounds = [h.minLon, h.minLat, h.maxLon, h.maxLat];
      info.minZoom = h.minZoom;
      info.maxZoom = h.maxZoom;
      const meta: any = await archive.getMetadata().catch(() => null);
      const date = meta?.['planetiler:osm:osmosisreplicationtime'] || meta?.builtAt;
      if (typeof date === 'string') info.dataDate = date;
    }
  } catch {
    info.damaged = true; // intestazione illeggibile
  }
  return info;
};

/** Quanti salvataggi sono in corso: i loro file .part non si toccano */
let saving = 0;
/** Mappa che sta arrivando dal servizio di Android: resta anche se l'app si chiude, finché è in coda */
const QUEUED = '.scarico';

/**
 * Resti di scaricamenti interrotti (app chiusa a metà): il file .part e le copie .crswap che il sistema crea accanto, una per
 * tentativo. Con il rilievo fine ognuna può valere 794 MB (difetto 105).
 */
export const cleanPartialArchives = async (): Promise<void> => {
  if (!isOpfsSupported() || saving > 0) return;
  try {
    const dir = await mapsDir(), names: string[] = [];
    for await (const name of (dir as any).keys()) if (name.includes('.part') || name.endsWith(QUEUED)) names.push(name);
    const queued = names.some(n => n.endsWith(QUEUED)) ? (await queueStatus())?.jobs.map(j => fileNameOf(j.id) + QUEUED) ?? [] : [];
    for (const name of names) if (!queued.includes(name)) await dir.removeEntry(name).catch(() => {});
  } catch {}
};

const requestPersistence = async () => {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {}
};

/** Controlla che i primi byte siano un archivio PMTiles v3 (o, per la rete sentieri, un file gzip). */
const checkMagic = async (file: Blob, kind?: OfflineArchiveKind): Promise<boolean> => {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (kind === 'trails') return head[0] === 0x1f && head[1] === 0x8b;
  return String.fromCharCode(...head.slice(0, 7)) === 'PMTiles' && head[7] === 3;
};

/** Il file della rete dei sentieri (compresso), da passare al worker del planner. */
export const readTrailGraphFile = async (): Promise<ArrayBuffer | null> => {
  const file = await getExistingFile('trails');
  return file ? file.arrayBuffer() : null;
};

export type ProgressFn = (loadedBytes: number, totalBytes: number | null, phase?: DownloadPhase) => void;

/** Come la promessa, ma «Annulla» la interrompe subito anche se la rete non risponde. */
export const untilAborted = <T>(task: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) return task;
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new DOMException('Download annullato', 'AbortError'));
    if (signal.aborted) { task.catch(() => {}); stop(); return; }
    signal.addEventListener('abort', stop, { once: true });
    task.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
};

/** Pezzi da scaricare: [primo byte, ultimo byte], compresi. */
export const downloadRanges = (total: number, chunk: number): [number, number][] =>
  Array.from({ length: Math.ceil(total / chunk) }, (_, i) => [i * chunk, Math.min(total, (i + 1) * chunk) - 1]);

const saveStream = async (...args: Parameters<typeof writeStream>): Promise<OfflineArchiveInfo> => {
  await cleanPartialArchives();
  saving++;
  try { return await writeStream(...args); } finally { saving--; }
};

/** Scrive uno stream in un file temporaneo e, se è valido, lo sostituisce a quello attuale. */
const writeStream = async (
  kind: OfflineArchiveKind,
  stream: ReadableStream<Uint8Array>,
  total: number | null,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<OfflineArchiveInfo> => {
  if (!isOpfsSupported()) throw new Error('Questo dispositivo non permette di salvare mappe offline.');
  await requestPersistence();
  const name = ARCHIVE_FILE_NAMES[kind];
  const tempName = name + '.part';
  const dir = await mapsDir();
  const tmp = await dir.getFileHandle(tempName, { create: true });
  const writable = await (tmp as any).createWritable();
  let loaded = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException('Download annullato', 'AbortError');
      const { done, value } = await untilAborted(reader.read(), signal);
      if (done) break;
      await writable.write(value);
      loaded += value.byteLength;
      onProgress?.(loaded, total);
    }
    await writable.close();
  } catch (e) {
    reader.cancel().catch(() => {}); // senza aspettare: il pezzo in arrivo può metterci qualche secondo
    try { await writable.abort(); } catch {}
    try { await dir.removeEntry(tempName); } catch {}
    throw e;
  }

  return adopt(kind, dir, tmp, total);
};

/** Il file appena scritto è intero e valido? Allora prende il posto di quello attuale */
const adopt = async (kind: OfflineArchiveKind, dir: FileSystemDirectoryHandle, tmp: FileSystemFileHandle, total: number | null): Promise<OfflineArchiveInfo> => {
  const name = ARCHIVE_FILE_NAMES[kind], tempName = tmp.name;
  const tmpFile = await tmp.getFile();
  if (total && tmpFile.size !== total) {
    await dir.removeEntry(tempName).catch(() => {});
    throw new Error('Download incompleto: riprova con una connessione stabile.');
  }
  if (!(await checkMagic(tmpFile, kind))) {
    await dir.removeEntry(tempName).catch(() => {});
    throw new Error(kind === 'trails' ? 'Il file della rete dei sentieri non è valido.' : 'Il file non è una mappa valida (PMTiles).');
  }

  delete cached[kind];
  await replaceFile(dir, tmp, name);
  const info = await getOfflineArchiveInfo(kind);
  if (!info) throw new Error('Salvataggio della mappa non riuscito.');
  return info;
};

const adoptZone = async (dir: FileSystemDirectoryHandle, tmp: FileSystemFileHandle, name: string) => {
  if (await checkMagic(await tmp.getFile())) return replaceFile(dir, tmp, name);
  await dir.removeEntry(tmp.name).catch(() => {});
  throw new Error('La zona scaricata non è una mappa valida: riprova.');
};

const replaceFile = async (dir: FileSystemDirectoryHandle, tmp: FileSystemFileHandle, name: string) => {
  if (typeof (tmp as any).move === 'function') {
    await dir.removeEntry(name).catch(() => {});
    await (tmp as any).move(dir, name);
  } else {
    const finalHandle = await dir.getFileHandle(name, { create: true });
    const out = await (finalHandle as any).createWritable();
    await (await tmp.getFile()).stream().pipeTo(out);
    await dir.removeEntry(tmp.name).catch(() => {});
  }
};

const CHUNK_BYTES = 8 * 1024 * 1024;

/**
 * Quanto aspettare prima di richiedere un pezzo non arrivato; `null` = basta così. Senza rete si insiste per
 * circa due minuti (una galleria, l'hotspot che cade): arrendersi butta via tutto il file. Se invece è il server
 * a rifiutare (file tolto, richiesta sbagliata) insistere non serve.
 */
export const pieceRetryWait = (attempt: number, httpStatus?: number): number | null =>
  attempt >= (httpStatus && httpStatus >= 400 && httpStatus < 500 ? 3 : 12) ? null : Math.min(15000, 1000 * 2 ** (attempt - 1));

/**
 * Nell'APK il download lo fa Android (plugin File Transfer): niente limiti CORS (le release di
 * GitHub non li consentono) e niente file intero in memoria. Il plugin non sa interrompere un
 * download, quindi si chiede il file a pezzi: con «Annulla» non ne parte più nessuno.
 */
const downloadNative = async (
  kind: OfflineArchiveKind,
  url: string,
  total: number,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<OfflineArchiveInfo> => {
  const [{ FileTransfer }, { Filesystem, Directory }] = await Promise.all([
    import('@capacitor/file-transfer'),
    import('@capacitor/filesystem'),
  ]);
  const tmpPath = `download-${ARCHIVE_FILE_NAMES[kind]}-${Date.now()}`; // nome nuovo: un pezzo annullato può ancora arrivare
  const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path: tmpPath });
  const cleanup = () => Filesystem.deleteFile({ directory: Directory.Cache, path: tmpPath }).catch(() => {});
  const fetchPiece = async (from: number, to: number): Promise<Uint8Array> => {
    for (let attempt = 1; ; attempt++) {
      assertNetworkAllowed(); // fuori dal try: insistere non serve
      try {
        await FileTransfer.downloadFile({ url, path: uri, headers: { Range: `bytes=${from}-${to}` } });
        const res = await fetch(Capacitor.convertFileSrc(uri));
        if (!res.ok) throw new Error('File scaricato non leggibile.');
        const piece = new Uint8Array(await res.arrayBuffer());
        if (piece.byteLength !== to - from + 1) throw new Error('Download incompleto: riprova con una connessione stabile.');
        return piece;
      } catch (e) {
        const wait = pieceRetryWait(attempt, (e as any)?.data?.httpStatus ?? (e as any)?.httpStatus);
        if (wait === null || signal?.aborted) throw e;
        await untilAborted(new Promise(r => setTimeout(r, wait)), signal); // con «Annulla» non riparte
      } finally {
        await cleanup();
      }
    }
  };
  const ranges = downloadRanges(total, CHUNK_BYTES);
  let next = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      if (signal?.aborted || next >= ranges.length) { ctrl.close(); return; }
      ctrl.enqueue(await fetchPiece(...ranges[next++]));
    },
  }, { highWaterMark: 1 });
  return saveStream(kind, stream, total, onProgress, signal);
};

/** Il worker che scrive i pezzi: una richiesta alla volta, con la sua risposta */
const openPieceWriter = async (name: string) => {
  const worker = new Worker(new URL('./pieceWriter.worker.ts', import.meta.url), { type: 'module' });
  const open = new Map<number, { resolve: (n: number) => void; reject: (e: Error) => void }>();
  let asks = 0;
  worker.onmessage = ({ data }) => { const p = open.get(data.ask); open.delete(data.ask); if (data.error) p?.reject(new Error(data.error)); else p?.resolve(data.value); };
  worker.onerror = () => { for (const p of open.values()) p.reject(new Error('Scrittura della mappa non riuscita.')); open.clear(); };
  const ask = (msg: object, transfer: Transferable[] = []) => new Promise<number>((resolve, reject) => { open.set(++asks, { resolve, reject }); worker.postMessage({ ...msg, ask: asks }, transfer); });
  let closed = false;
  const close = async (total?: number) => {
    if (closed) return;
    closed = true;
    try { await ask({ op: 'close', total }); } finally { worker.terminate(); }
  };
  try {
    const size = await ask({ op: 'open', dir: DIR_NAME, name });
    return { size: async () => size, write: async (at: number, bytes: ArrayBuffer) => { await ask({ op: 'write', at, bytes }, [bytes]); }, close };
  } catch (e) { worker.terminate(); throw e; }
};

/** Segue una mappa in coda fino in fondo (DownloadService). Annullata da qui o dalla notifica: si butta quello che era arrivato.
 *  tail: da scrivere in fondo al file di una zona */
export const downloadQueued = async (id: string, onProgress?: ProgressFn, signal?: AbortSignal, tail?: ArrayBuffer): Promise<void> => {
  await requestPersistence();
  const temp = fileNameOf(id) + QUEUED, dir = await mapsDir();
  saving++;
  try {
    const store = await openPieceWriter(temp);
    let total: number | undefined;
    try {
      const got = await receivePieces(id, store, onProgress, signal);
      if (tail) await store.write(got, tail.slice(0));
      total = got + (tail?.byteLength ?? 0);
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        await store.close().catch(() => {});
        await dir.removeEntry(temp).catch(() => {});
        await removeDownload(id).catch(() => {});
      }
      throw e;
    } finally {
      await store.close(total).catch(() => {});
    }
    const tmp = await dir.getFileHandle(temp);
    await (tail ? adoptZone(dir, tmp, fileNameOf(id)) : adopt(id as OfflineArchiveKind, dir, tmp, total)).catch(async e => { await removeDownload(id).catch(() => {}); throw e; });
    await removeDownload(id, true);
  } finally { saving--; }
};

/** Mette in coda le mappe tutte insieme: così continuano da sole anche se la pagina si ferma */
export const queueArchives = async (files: QueuedFile[]) => {
  if (canQueueDownloads() && files.length) await queueDownloads(files);
};

/** Scarica un archivio da un indirizzo web e lo salva sul telefono. */
export const downloadOfflineArchive = async (
  kind: OfflineArchiveKind,
  url: string,
  /** dimensione esatta del file pubblicato */
  total: number,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
) => {
  if (canQueueDownloads()) return downloadQueued(kind, onProgress, signal);
  if (Capacitor.isNativePlatform()) return downloadNative(kind, url, total, onProgress, signal);
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`Download non riuscito (HTTP ${res.status}).`);
  const len = Number(res.headers.get('content-length'));
  return saveStream(kind, res.body, Number.isFinite(len) && len > 0 ? len : null, onProgress, signal);
};

/** Riconosce il tipo di archivio dal contenuto (vettoriale MVT, foto dal satellite o rilievo). */
export const detectArchiveKind = async (file: File): Promise<OfflineArchiveKind | null> => {
  if (await checkMagic(file, 'trails')) return 'trails';
  if (!(await checkMagic(file))) return null;
  const head = new Uint8Array(await file.slice(99, 100).arrayBuffer());
  if (head[0] === 1) return 'vector';
  if (head[0] === 2 || head[0] === 4) { // png / webp
    const meta: any = await new PMTiles(new FileSource(file)).getMetadata().catch(() => null);
    return meta?.name === SATELLITE_FILE_NAME ? 'satellite' : meta?.name === DETAIL_FILE_NAME ? 'detail' : 'terrain';
  }
  return null;
};

/** Importa un file .pmtiles scelto dall'utente (es. copiato nel telefono via USB o Drive). */
export const importOfflineArchiveFile = async (file: File, onProgress?: ProgressFn) => {
  const kind = await detectArchiveKind(file);
  if (!kind) throw new Error('Il file scelto non è una mappa MountPro (PMTiles).');
  return saveStream(kind, file.stream(), file.size, onProgress);
};

export const deleteOfflineArchive = async (kind: OfflineArchiveKind): Promise<void> => {
  if (!isOpfsSupported()) return;
  const dir = await mapsDir();
  const name = ARCHIVE_FILE_NAMES[kind];
  await dir.removeEntry(name).catch(() => {});
  delete cached[kind];
  await cleanPartialArchives();
};

export const formatBytes = (n: number): string => {
  if (n >= 1024 ** 3) return `${fmtNum(n / 1024 ** 3, 2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
};

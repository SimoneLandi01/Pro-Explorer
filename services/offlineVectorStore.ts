// Archivi della mappa offline "OSM Montagna" (file PMTiles) nella memoria privata dell'app.
// Usa l'Origin Private File System del browser/WebView: i file restano sul telefono, non serve
// rete per leggerli e Android non li cancella se la memoria è marcata come persistente.
//
// Il pacchetto è fatto di tre file:
//  - vector:  mappa vettoriale generata dai dati OpenStreetMap (maps-build/montagna.yml)
//  - terrain: quote del terreno (Terrarium) per curve di livello, ombreggiatura, pendenze
//  - trails:  rete dei sentieri per il planner senza rete (maps-build/build-trails.mjs, gzip)

import { PMTiles, FileSource } from 'pmtiles';
import { Capacitor } from '@capacitor/core';

const DIR_NAME = 'offline-maps';

export type OfflineArchiveKind = 'vector' | 'terrain' | 'trails';
export const ARCHIVE_FILE_NAMES: Record<OfflineArchiveKind, string> = {
  vector: 'montagna-nordest.pmtiles',
  terrain: 'rilievo-nordest.pmtiles',
  trails: 'sentieri-nordest.bin.gz',
};

export interface OfflineArchiveInfo {
  kind: OfflineArchiveKind;
  sizeBytes: number;
  savedAt: number;
  dataDate?: string;
  bounds?: [number, number, number, number]; // ovest, sud, est, nord
  minZoom?: number;
  maxZoom?: number;
}

export const isOpfsSupported = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.storage && typeof navigator.storage.getDirectory === 'function';

const getDir = async (): Promise<FileSystemDirectoryHandle> => {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR_NAME, { create: true });
};

const getExistingFile = async (kind: OfflineArchiveKind): Promise<File | null> => {
  if (!isOpfsSupported()) return null;
  try {
    const dir = await getDir();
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
      info.bounds = [h.minLon, h.minLat, h.maxLon, h.maxLat];
      info.minZoom = h.minZoom;
      info.maxZoom = h.maxZoom;
      const meta: any = await archive.getMetadata().catch(() => null);
      const date = meta?.['planetiler:osm:osmosisreplicationtime'] || meta?.builtAt;
      if (typeof date === 'string') info.dataDate = date;
    }
  } catch {
    // file danneggiato: lo intercetta la verifica in saveStream
  }
  return info;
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

export type ProgressFn = (loadedBytes: number, totalBytes: number | null) => void;

/** Scrive uno stream in un file temporaneo e, se è valido, lo sostituisce a quello attuale. */
const saveStream = async (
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
  const dir = await getDir();
  const tmp = await dir.getFileHandle(tempName, { create: true });
  const writable = await (tmp as any).createWritable();
  let loaded = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException('Download annullato', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      loaded += value.byteLength;
      onProgress?.(loaded, total);
    }
    await writable.close();
  } catch (e) {
    try { await reader.cancel(); } catch {}
    try { await writable.abort(); } catch {}
    try { await dir.removeEntry(tempName); } catch {}
    throw e;
  }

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
  if (typeof (tmp as any).move === 'function') {
    await dir.removeEntry(name).catch(() => {});
    await (tmp as any).move(dir, name);
  } else {
    const finalHandle = await dir.getFileHandle(name, { create: true });
    const out = await (finalHandle as any).createWritable();
    await tmpFile.stream().pipeTo(out);
    await dir.removeEntry(tempName).catch(() => {});
  }
  const info = await getOfflineArchiveInfo(kind);
  if (!info) throw new Error('Salvataggio della mappa non riuscito.');
  return info;
};

/**
 * Nell'APK il download lo fa Android (plugin File Transfer): niente limiti CORS (le release di
 * GitHub non li consentono) e niente file in memoria. Il file scaricato viene poi copiato,
 * a flusso, nella memoria dell'app letta dalla mappa e infine cancellato.
 */
const downloadNative = async (
  kind: OfflineArchiveKind,
  url: string,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<OfflineArchiveInfo> => {
  const [{ FileTransfer }, { Filesystem, Directory }] = await Promise.all([
    import('@capacitor/file-transfer'),
    import('@capacitor/filesystem'),
  ]);
  const tmpPath = `download-${ARCHIVE_FILE_NAMES[kind]}`;
  const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path: tmpPath });
  const cleanup = () => Filesystem.deleteFile({ directory: Directory.Cache, path: tmpPath }).catch(() => {});
  // La copia finale vale circa metà del tempo: il download riempie la prima metà della barra
  let downloadTotal: number | null = null;
  const listener = await FileTransfer.addListener('progress', p => {
    if (p.url !== url) return;
    downloadTotal = p.lengthComputable ? p.contentLength : null;
    onProgress?.(p.bytes, downloadTotal);
  });
  try {
    if (signal?.aborted) throw new DOMException('Download annullato', 'AbortError');
    await FileTransfer.downloadFile({ url, path: uri, progress: true });
    if (signal?.aborted) throw new DOMException('Download annullato', 'AbortError');
    const res = await fetch(Capacitor.convertFileSrc(uri));
    if (!res.ok || !res.body) throw new Error('File scaricato non leggibile.');
    const len = Number(res.headers.get('content-length')) || downloadTotal;
    return await saveStream(kind, res.body, len || null, onProgress, signal);
  } finally {
    await listener.remove();
    await cleanup();
  }
};

/** Scarica un archivio da un indirizzo web e lo salva sul telefono. */
export const downloadOfflineArchive = async (
  kind: OfflineArchiveKind,
  url: string,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
) => {
  if (Capacitor.isNativePlatform()) return downloadNative(kind, url, onProgress, signal);
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`Download non riuscito (HTTP ${res.status}).`);
  const len = Number(res.headers.get('content-length'));
  return saveStream(kind, res.body, Number.isFinite(len) && len > 0 ? len : null, onProgress, signal);
};

/** Riconosce il tipo di archivio dal contenuto (vettoriale MVT o rilievo PNG). */
export const detectArchiveKind = async (file: File): Promise<OfflineArchiveKind | null> => {
  if (await checkMagic(file, 'trails')) return 'trails';
  if (!(await checkMagic(file))) return null;
  const head = new Uint8Array(await file.slice(99, 100).arrayBuffer());
  if (head[0] === 1) return 'vector';
  if (head[0] === 2 || head[0] === 4) return 'terrain'; // png / webp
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
  const dir = await getDir();
  const name = ARCHIVE_FILE_NAMES[kind];
  await dir.removeEntry(name).catch(() => {});
  await dir.removeEntry(name + '.part').catch(() => {});
  delete cached[kind];
};

export const formatBytes = (n: number): string => {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
};

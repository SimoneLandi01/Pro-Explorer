// Download che continuano a schermo spento e fuori dall'app, con la notifica di stato (richiesta 45). Scarica Android
// (DownloadService.java, dall'APK 1.1.10); la pagina segue l'avanzamento e ritira i pezzi delle mappe nel suo archivio.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { AppPermissions, canAskPermissions } from './appPermissions.ts';
import { assertNetworkAllowed } from './network.ts';

export interface QueuedFile {
  id: string; url: string; label: string; total: number; single?: boolean;
  /** Solo questi tratti del file, «inizio-byte,inizio-byte» (zone della mappa), e quanto è grande il file intero */
  ranges?: string; fileBytes?: number;
}
export interface QueuedJob { id: string; url: string; label: string; total: number; done: number; /** pezzi già ritirati */ consumed: number; complete: boolean }
export interface QueueStatus { jobs: QueuedJob[]; running: boolean; waiting: boolean; paused: boolean; pieceBytes: number; error?: string; /** Android sa scaricare solo alcuni tratti (APK 1.1.11) */ ranges?: boolean }
/** Come va: serve alla pagina per dirlo e per offrire Pausa o Riprendi */
export type DownloadPhase = 'corre' | 'attesa' | 'pausa';

const Downloads = registerPlugin<{
  status(): Promise<QueueStatus>;
  add(o: { jobs: QueuedFile[] }): Promise<QueueStatus>;
  pause(): Promise<QueueStatus>;
  resume(): Promise<QueueStatus>;
  piece(o: { id: string; piece: number }): Promise<{ path?: string }>;
  consumed(o: { id: string; piece: number }): Promise<QueueStatus>;
  restart(o: { id: string }): Promise<QueueStatus>;
  remove(o: { id: string; ready?: boolean }): Promise<QueueStatus>;
  take(o: { id: string }): Promise<{ path: string }>;
  addListener(event: 'downloads', fn: (s: QueueStatus) => void): Promise<{ remove: () => Promise<void> }>;
}>('Downloads');

export const canQueueDownloads = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Downloads');
export const queueStatus = async (): Promise<QueueStatus | null> => (canQueueDownloads() ? Downloads.status() : null);
export const pauseDownloads = async () => { if (canQueueDownloads()) await Downloads.pause(); };
export const resumeDownloads = async () => { assertNetworkAllowed(); await Downloads.resume(); };
/** ready: il file è al suo posto. Senza, il download è annullato e i pezzi si buttano */
export const removeDownload = async (id: string, ready = false) => { if (canQueueDownloads()) await Downloads.remove({ id, ready }); };

/** Mette in coda e parte. La notifica serve a seguirlo da fuori: se manca il permesso lo si chiede qui; un no non ferma niente */
export async function queueDownloads(files: QueuedFile[]) {
  assertNetworkAllowed();
  if (canAskPermissions()) {
    const s = await AppPermissions.status().catch(() => null);
    if (s?.notifications === false) await AppPermissions.ask({ what: 'notifications' }).catch(() => {});
  }
  await Downloads.add({ jobs: files });
}

const cancelled = () => new DOMException('Download annullato', 'AbortError');

let waiters: (() => void)[] = [];
let listening = false;
/** Fino alla prossima novità del servizio, o al massimo ms */
const nextChange = (ms: number) => {
  if (!listening) {
    listening = true;
    void Downloads.addListener('downloads', () => { const w = waiters; waiters = []; w.forEach(f => f()); });
  }
  return new Promise<void>(done => { waiters.push(done); setTimeout(done, ms); });
};

export type QueueProgress = (loaded: number, total: number, phase: DownloadPhase) => void;

/** Lo stato del file finché non cambia qualcosa; errore se è fallito o se è stato annullato, anche dalla notifica */
const jobNow = (s: QueueStatus, id: string, onProgress?: QueueProgress) => {
  const job = s.jobs.find(j => j.id === id);
  if (!job) throw cancelled();
  if (s.error && !job.complete) throw new Error(s.error);
  onProgress?.(job.done, job.total, s.paused ? 'pausa' : s.waiting ? 'attesa' : 'corre');
  return job;
};

/** Dove la pagina scrive i pezzi: quanto c'è già, e scrittura a un punto preciso, al sicuro su disco quando la promessa torna */
export interface PieceStore { size(): Promise<number>; write(at: number, bytes: ArrayBuffer): Promise<void> }

/** Ritira i pezzi man mano che arrivano, in ordine. Un pezzo si cancella solo dopo averlo scritto: chiudere l'app non perde niente */
export async function receivePieces(id: string, store: PieceStore, onProgress?: QueueProgress, signal?: AbortSignal): Promise<number> {
  let s = await Downloads.status();
  if (await store.size() < Math.min(jobNow(s, id).consumed * s.pieceBytes, jobNow(s, id).total)) s = await Downloads.restart({ id });
  for (;;) {
    if (signal?.aborted) throw cancelled();
    const job = jobNow(s, id, onProgress), piece = job.consumed, at = piece * s.pieceBytes;
    if (at >= job.total) return job.total;
    const { path } = await Downloads.piece({ id, piece });
    if (!path) { await nextChange(2000); s = await Downloads.status(); continue; }
    const res = await fetch(Capacitor.convertFileSrc(path));
    const bytes = res.ok ? await res.arrayBuffer() : null;
    if (bytes?.byteLength !== Math.min(s.pieceBytes, job.total - at)) throw new Error('Pezzo della mappa non leggibile: riprova.');
    await store.write(at, bytes);
    s = await Downloads.consumed({ id, piece });
  }
}

/** Aspetta un file intero (l'APK) e dà il suo percorso. L'installatore si apre solo con l'app davanti: altrimenti si aspetta */
export async function receiveFile(id: string, onProgress?: QueueProgress): Promise<string> {
  for (;;) {
    const job = jobNow(await Downloads.status(), id, onProgress);
    if (job.complete && !document.hidden) return (await Downloads.take({ id })).path;
    await nextChange(2000);
  }
}

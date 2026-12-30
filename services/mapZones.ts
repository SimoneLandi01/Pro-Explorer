// Mappa Montagna a zone (richiesta 47): sul telefono solo le zone scelte, sempre con il rilievo più preciso. Non ci sono file in più da
// pubblicare: di ogni zona si scaricano i suoi tratti dal file intero (services/mapZones.json, scritto da maps-build/build-zone.mjs) e si
// salvano in fila in un file. Quello che manca si legge dalla rete dallo stesso posto, quindi al bordo di una zona la mappa non cambia.
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import PIECES from './mapZones.json';
import { OUTDOOR_DOWNLOAD_URLS, OUTDOOR_KIND_LABELS, OUTDOOR_LATEST_SIZES, outdoorStale, outdoorToDownload } from './appShared.ts';
import { queueStatus, removeDownload, type QueuedFile } from './downloads.ts';
import { ARCHIVE_FILE_NAMES, downloadQueued, fileNameOf, isOpfsSupported, mapsDir, type OfflineArchiveInfo, type OfflineArchiveKind, type ProgressFn } from './offlineVectorStore.ts';
import { RangeSource } from './onlineArchive.ts';

export type MapZone = 'bz' | 'tn' | 'bl' | 'vn';
export type ZoneKind = 'vector' | 'terrain';
type ZoneFileId = `${ZoneKind}${MapZone}`;
/** Tutto quello che si scarica: i file interi e quelli delle zone. È anche il nome in coda (DownloadQueue.java) */
export type MapFileId = OfflineArchiveKind | ZoneFileId;
/** Tratti del file pubblicato: [primo byte, quanti] */
export type Ranges = [number, number][];
/** Tutta la Montagna, o solo queste zone */
export type ZonePick = 'tutta' | MapZone[];

export const MAP_ZONES: { id: MapZone; name: string; hint?: string }[] = [
  { id: 'bz', name: 'Alto Adige' },
  { id: 'tn', name: 'Trentino' },
  { id: 'bl', name: 'Belluno' },
  { id: 'vn', name: 'Prealpi venete', hint: 'Verona, Vicenza, Treviso' },
];
const KINDS: ZoneKind[] = ['vector', 'terrain'];

export interface ZoneInfo { sizeBytes: number; savedAt: number; /** File da scaricare: mancano o vengono da una mappa più vecchia */ todo: ZoneFileId[]; stale: boolean }
export type OutdoorInfo = Partial<Record<OfflineArchiveKind, OfflineArchiveInfo>> & { zones?: Partial<Record<MapZone, ZoneInfo>> };

const rangesOf = (kind: ZoneKind, zone: MapZone) => PIECES[kind].zones[zone] as Ranges;
const bytesIn = (r: Ranges) => r.reduce((n, [, bytes]) => n + bytes, 0);
const zoneFile = (id: string) => /^(vector|terrain)(bz|tn|bl|vn)$/.exec(id)?.slice(1) as [ZoneKind, MapZone] | undefined;
export const isMapFile = (id: string): id is MapFileId => id in ARCHIVE_FILE_NAMES || !!zoneFile(id);

/** Che cosa mettere in coda per avere un file */
export const mapFileSpec = (id: MapFileId): QueuedFile => {
  const z = zoneFile(id);
  if (!z) { const kind = id as OfflineArchiveKind; return { id, url: OUTDOOR_DOWNLOAD_URLS[kind], label: OUTDOOR_KIND_LABELS[kind], total: OUTDOOR_LATEST_SIZES[kind] }; }
  const [kind, zone] = z, ranges = rangesOf(kind, zone);
  return {
    id, url: OUTDOOR_DOWNLOAD_URLS[kind], label: `${MAP_ZONES.find(m => m.id === zone)!.name}: ${kind === 'vector' ? 'mappa' : 'rilievo'}`,
    total: bytesIn(ranges), ranges: ranges.map(r => r.join('-')).join(','), fileBytes: PIECES[kind].size,
  };
};
export const mapFilesBytes = (ids: MapFileId[]) => ids.reduce((n, id) => n + mapFileSpec(id).total, 0);
export const zoneBytes = (zone: MapZone) => mapFilesBytes(KINDS.map(k => `${k}${zone}` as const));

/** File da scaricare per la Montagna scelta. Le zone già salvate restano: se sono vecchie si aggiornano insieme */
export const montagnaToDownload = (info: OutdoorInfo, pick: ZonePick): MapFileId[] => {
  if (pick === 'tutta' || info.vector || info.terrain) return outdoorToDownload(info);
  const wanted = MAP_ZONES.map(z => z.id).filter(id => pick.includes(id) || info.zones?.[id]);
  const files: MapFileId[] = wanted.flatMap(id => info.zones?.[id]?.todo ?? KINDS.map(k => `${k}${id}` as const));
  // La rete per i percorsi è una sola per tutte le zone: i giri passano dall'una all'altra
  return wanted.length && (!info.trails || outdoorStale('trails', info.trails)) ? [...files, 'trails'] : files;
};

/** Dove sta un tratto del file pubblicato dentro quello della zona, o -1 se la zona non ce l'ha tutto */
export const placeInZone = (ranges: Ranges, offset: number, length: number): number => {
  let at = 0;
  for (const [from, bytes] of ranges) {
    if (offset >= from && offset + length <= from + bytes) return at + offset - from;
    at += bytes;
  }
  return -1;
};

interface ZoneTail { url: string; ranges: Ranges }
/** In fondo al file: da quale mappa viene e quali tratti contiene. Così si legge anche quando l'app ne conosce già una più nuova */
export const zoneTail = (t: ZoneTail): ArrayBuffer => {
  const json = new TextEncoder().encode(JSON.stringify(t)), out = new Uint8Array(json.length + 4);
  out.set(json);
  new DataView(out.buffer).setUint32(json.length, json.length);
  return out.buffer;
};
export const readZoneTail = async (file: Blob): Promise<ZoneTail | null> => {
  try {
    const length = new DataView(await file.slice(-4).arrayBuffer()).getUint32(0);
    const tail: ZoneTail = JSON.parse(await file.slice(file.size - 4 - length, file.size - 4).text());
    return bytesIn(tail.ranges) === file.size - 4 - length ? tail : null;
  } catch { return null; }
};

interface SavedZone extends ZoneTail { id: ZoneFileId; kind: ZoneKind; zone: MapZone; file: File; stale: boolean }

/** File delle zone sul telefono. Quelli illeggibili non contano: risultano da scaricare */
export const savedZoneFiles = async (): Promise<SavedZone[]> => {
  if (!isOpfsSupported()) return [];
  const dir = await mapsDir(), out: SavedZone[] = [];
  for (const { id: zone } of MAP_ZONES) for (const kind of KINDS) {
    const id = `${kind}${zone}` as const;
    const file = await dir.getFileHandle(fileNameOf(id)).then(h => h.getFile(), () => null), tail = file && await readZoneTail(file);
    if (file && tail) out.push({ ...tail, id, kind, zone, file, stale: tail.url !== OUTDOOR_DOWNLOAD_URLS[kind] || JSON.stringify(tail.ranges) !== JSON.stringify(rangesOf(kind, zone)) });
  }
  return out;
};

export const zonesInfo = (saved: SavedZone[]): OutdoorInfo['zones'] => {
  const out: NonNullable<OutdoorInfo['zones']> = {};
  for (const { id: zone } of MAP_ZONES) {
    const mine = saved.filter(s => s.zone === zone);
    if (mine.length) out[zone] = {
      sizeBytes: mine.reduce((n, s) => n + s.file.size, 0), savedAt: Math.max(...mine.map(s => s.file.lastModified)), stale: mine.some(s => s.stale),
      todo: KINDS.map(k => `${k}${zone}` as const).filter(id => !mine.some(s => s.id === id && !s.stale)),
    };
  }
  return Object.keys(out).length ? out : undefined;
};

/** Legge dalle zone salvate e, per quello che non hanno, dalla rete (con net falso no: è un errore) */
export class ZoneSource implements Source {
  private net: RangeSource | null;
  constructor(private url: string, private zones: { ranges: Ranges; file: Blob }[], net = true) { this.net = net ? new RangeSource(url) : null; }
  getKey = () => this.url;
  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    for (const { ranges, file } of this.zones) {
      const at = placeInZone(ranges, offset, length);
      if (at >= 0) return { data: await file.slice(at, at + length).arrayBuffer() };
    }
    if (!this.net) throw new Error('Non è nelle zone salvate');
    return this.net.getBytes(offset, length, signal);
  }
}

/** A metà di un aggiornamento ci sono zone di due mappe diverse: ogni tessera si prende da chi ce l'ha sul telefono, poi dalla rete */
class MixedArchive extends PMTiles {
  constructor(source: Source, private saved: PMTiles[]) { super(source); }
  async getZxy(z: number, x: number, y: number, signal?: AbortSignal) {
    for (const a of this.saved) {
      try { return await a.getZxy(z, x, y, signal); } catch (e) { if (signal?.aborted) throw e; }
    }
    return super.getZxy(z, x, y, signal);
  }
}

const opened: Partial<Record<ZoneKind, { key: string; archive: PMTiles }>> = {};
/** La mappa (o il rilievo) delle zone salvate: la stessa istanza finché non cambiano. key cambia insieme a loro */
export const openZoneArchive = (kind: ZoneKind, saved: SavedZone[]): { key: string; archive: PMTiles } | null => {
  const mine = saved.filter(s => s.kind === kind);
  if (!mine.length) { delete opened[kind]; return null; }
  // Dalla rete si legge una mappa sola: quella di più zone, a parità la nuova
  const count = (url: string) => mine.filter(s => s.url === url).length;
  const url = mine.reduce((best, s) => (count(s.url) > count(best) || (count(s.url) === count(best) && !s.stale) ? s.url : best), mine[0].url);
  const from = (u: string) => mine.filter(s => s.url === u), key = mine.map(s => `${s.id}-${s.url}-${s.file.size}-${s.file.lastModified}`).join();
  const openMixed = (net: string) => {
    const urls = [net, ...new Set(mine.map(s => s.url).filter(u => u !== net))], source = new ZoneSource(net, from(net));
    return urls.length === 1 ? new PMTiles(source) : new MixedArchive(source, urls.map(u => new PMTiles(new ZoneSource(u, from(u), false))));
  };
  if (opened[kind]?.key !== key) opened[kind] = { key, archive: openMixed(url) };
  return opened[kind]!;
};

/** Segue in coda il file di una zona e lo mette al suo posto */
export const downloadZoneFile = async (id: MapFileId, onProgress?: ProgressFn, signal?: AbortSignal) => {
  const [kind, zone] = zoneFile(id)!, spec = mapFileSpec(id);
  // In pausa da prima di un aggiornamento dell'app: sono i tratti di una mappa vecchia
  const job = (await queueStatus())?.jobs.find(j => j.id === id);
  if (job && (job.url !== spec.url || job.total !== spec.total)) { await removeDownload(id); throw new Error('È uscita una mappa nuova: scarica di nuovo la zona.'); }
  await downloadQueued(id, onProgress, signal, zoneTail({ url: spec.url, ranges: rangesOf(kind, zone) }));
};

/** Toglie i file delle zone: tutte, una sola, o soltanto le mappe o i rilievi */
export const deleteZoneFiles = async (which: (kind: ZoneKind, zone: MapZone) => boolean = () => true) => {
  if (!isOpfsSupported()) return;
  const dir = await mapsDir();
  for (const { id: zone } of MAP_ZONES) for (const kind of KINDS) if (which(kind, zone)) await dir.removeEntry(fileNameOf(`${kind}${zone}`)).catch(() => {});
};

/** Le zone si scaricano dall'APK 1.1.11: prima Android sa chiedere solo file interi */
export const canDownloadZones = async () => !!(await queueStatus().catch(() => null))?.ranges;
/** Mappe rimaste in coda da prima (app chiusa a metà) */
export const queuedMapFiles = async () => ((await queueStatus())?.jobs ?? []).map(j => j.id).filter(isMapFile);

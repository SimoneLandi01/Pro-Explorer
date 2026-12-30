// Mappa Montagna letta dalla rete, un pezzo alla volta, dallo stesso file che si scarica (richiesta 46): così online e offline
// hanno gli stessi sentieri, simboli, nomi e curve. La richiesta la fa Android: GitHub non la permette alla pagina (CORS).
// Le parti già viste restano sul telefono: non si riscaricano e si rivedono anche senza rete.
import { Capacitor } from '@capacitor/core';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';
import { OUTDOOR_DOWNLOAD_URLS } from './appShared.ts';
import { nativeGet } from './network.ts';

/** Lo stesso nome sta in public/sw.js, che agli aggiornamenti cancella le memorie che non conosce */
const STORE = 'mountpro-mappa-online-v1';
/** Pezzi da tenere: in media 20 KB l'uno, circa 200 MB in tutto. Oltre si tolgono i più vecchi */
const KEEP = 10_000;

export const bytesOf = (base64: string): ArrayBuffer => {
  const text = atob(base64), out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out.buffer;
};

export class RangeSource implements Source {
  private direct: string | null = null;
  constructor(private url: string) {}
  getKey = () => this.url;

  private async ask(offset: number, length: number): Promise<ArrayBuffer> {
    // L'indirizzo della release rimanda a uno che scade: si riusa finché vale, poi si richiede
    for (const url of this.direct ? [this.direct, this.url] : [this.url]) {
      const res = await nativeGet({ url, headers: { Range: `bytes=${offset}-${offset + length - 1}` }, responseType: 'arraybuffer', connectTimeout: 10000, readTimeout: 15000 });
      if (res.status !== 206) { this.direct = null; continue; }
      if (res.url) this.direct = res.url;
      return bytesOf(res.data);
    }
    throw new Error('Mappa online non raggiungibile.');
  }

  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const key = `${this.url}?pezzo=${offset}-${length}`;
    const store = await caches.open(STORE).catch(() => null);
    const hit = await store?.match(key).catch(() => undefined);
    if (hit) return { data: await hit.arrayBuffer() };
    signal?.throwIfAborted();
    const data = await this.ask(offset, length);
    void store?.put(key, new Response(data.slice(0))).catch(() => {}); // memoria piena: la mappa funziona lo stesso
    return { data };
  }
}

type OnlineKind = 'vector' | 'terrain';
const open = new Map<OnlineKind, PMTiles>();

/** L'archivio online, se risponde subito (o se la sua parte iniziale è già sul telefono). null: si resta con le mappe di prima;
 *  se risponde più tardi (rete lenta) lo dice onLate, così l'avvio non aspetta */
export async function openOnlineArchive(kind: OnlineKind, onLate: () => void): Promise<PMTiles | null> {
  if (!Capacitor.isNativePlatform()) return null;
  const ready = open.get(kind);
  if (ready) return ready;
  const archive = new PMTiles(new RangeSource(OUTDOOR_DOWNLOAD_URLS[kind]));
  let waited = false;
  const opened = archive.getHeader().then(() => { open.set(kind, archive); if (waited) onLate(); return archive; }, () => null);
  return Promise.race([opened, new Promise<null>(done => setTimeout(() => { waited = true; done(null); }, 1500))]);
}

/** All'avvio: toglie i pezzi più vecchi e quelli delle mappe pubblicate prima */
export async function trimOnlineStore() {
  try {
    const store = await caches.open(STORE), keys = await store.keys(), now = Object.values(OUTDOOR_DOWNLOAD_URLS);
    const good = keys.filter(k => now.includes(k.url.split('?')[0])), drop = new Set([...keys.filter(k => !good.includes(k)), ...good.slice(0, Math.max(0, good.length - KEEP))]);
    for (const k of drop) await store.delete(k);
  } catch { /* senza memoria si legge sempre dalla rete */ }
}

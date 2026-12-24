import { POI } from '../types.ts';
import { readPersonal, removePersonal, writePersonal } from './personalBackup.ts';

// Dati che non si possono riscaricare: ne resta una copia nei file dell'app (personalBackup.ts)
const PERSONAL_KEYS = new Set(['active_gpx_tracks_v1', 'tour_waypoints_v1']);
const PERSONAL_POIS = 'punti';
/** Chiavi già scritte in questa sessione: la loro copia è più nuova di una lettura cominciata prima */
const mirrored = new Set<string>();
const idsIn = (key: string): Set<string> => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return new Set(Array.isArray(v) ? v : Object.keys(v));
  } catch { return new Set(); }
};
/** Punti creati a mano, con una nota o tra i preferiti */
const personalFilter = () => {
  const favorites = idsIn('mountpro_favorites'), notes = idsIn('mountpro_notes_backup');
  return (p: POI) => p.id.startsWith('custom-') || !!p.userNote || favorites.has(p.id) || notes.has(p.id);
};

// La copia si aggiorna punto per punto, mai rifatta da IndexedDB: se la WebView lo svuota ad app aperta, i punti di prima restano
let copy: Promise<Map<string, POI>> | null = null;
const personalPois = () => copy ??= readPersonal<POI[]>(PERSONAL_POIS).then(v => new Map((Array.isArray(v) ? v : []).map(p => [p.id, p])));
const updatePersonalPois = async (change: (pois: Map<string, POI>) => void): Promise<boolean> => {
  const pois = await personalPois();
  const before = [...pois.values()];
  change(pois);
  const after = [...pois.values()];
  return after.length !== before.length || after.some((p, i) => p !== before[i]) ? writePersonal(PERSONAL_POIS, after) : true;
};

/**
 * Appunti sulla copia, in localStorage (la WebView non lo cancella). at: versione di IndexedDB già copiata, per non riscriverla
 * a ogni avvio. newer: IndexedDB ha rifiutato l'ultima modifica (spazio finito), quindi vale la copia.
 */
const NOTES = 'mountpro_copia_personale';
interface CopyNotes { at?: Record<string, number>; newer?: string[] }
const copyNotes = (): CopyNotes => { try { return JSON.parse(localStorage.getItem(NOTES) || '{}') || {}; } catch { return {}; } };
const setCopyNotes = (change: (n: { at: Record<string, number>; newer: Set<string> }) => void) => {
  try {
    const old = copyNotes(), n = { at: { ...old.at }, newer: new Set(old.newer) };
    change(n);
    localStorage.setItem(NOTES, JSON.stringify({ at: n.at, newer: [...n.newer] }));
  } catch {}
};

const DB_NAME = 'MountProDB';
const DB_VERSION = 2;
const STORE_NAME = 'pois';
const OFFLINE_STATE_STORE = 'offline_state';

export const dbService = {
  openDB: (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(OFFLINE_STATE_STORE)) {
          db.createObjectStore(OFFLINE_STATE_STORE, { keyPath: 'key' });
        }
      };
    });
  },

  /** Errore solo se i punti non sono al sicuro da nessuna parte */
  savePois: async (pois: POI[]): Promise<void> => {
    // Prima la copia: vale anche se l'archivio non riesce a scrivere
    const isPersonal = personalFilter(), kept = new Set<string>();
    let copied = await updatePersonalPois(m => pois.forEach(p => {
      if (isPersonal(p) || m.has(p.id)) kept.add(p.id);
      if (isPersonal(p)) m.set(p.id, p); else m.delete(p.id);
    }));
    try {
      await dbService.writePois(pois);
      if (kept.size > 0 && copyNotes().newer?.length) setCopyNotes(n => kept.forEach(id => n.newer.delete(id)));
    } catch (e) {
      // Anche una nota tolta va ricordata, altrimenti al riavvio torna quella vecchia
      if (kept.size > 0) copied = await updatePersonalPois(m => pois.forEach(p => { if (kept.has(p.id)) m.set(p.id, p); })) && copied;
      if (copied) setCopyNotes(n => kept.forEach(id => n.newer.add(id)));
      if (!copied || kept.size < new Set(pois.map(p => p.id)).size) throw e;
      console.warn('Archivio pieno, punti salvati solo nella copia:', e);
    }
  },

  writePois: async (pois: POI[]): Promise<void> => {
    const db = await dbService.openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      pois.forEach(poi => {
        store.put(poi);
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error); // spazio finito: arriva solo onabort
    });
  },

  deletePois: async (ids: string[]): Promise<void> => {
    if (ids.length === 0) return;
    await updatePersonalPois(m => ids.forEach(id => m.delete(id)));
    const db = await dbService.openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      ids.forEach(id => store.delete(id));
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error); // spazio finito: arriva solo onabort
    });
  },

  /** Tutti i punti; quelli personali spariti con l'archivio tornano dalla copia */
  getAllPois: async (): Promise<POI[]> => {
    const pois = await dbService.readPois().catch(e => { console.warn('Archivio dei punti non letto:', e); return [] as POI[]; });
    const isPersonal = personalFilter(), stored = new Map(pois.map(p => [p.id, p]));
    const newer = new Set(copyNotes().newer), saved = await personalPois();
    // Dalla copia: i punti spariti e quelli che l'archivio non era riuscito a scrivere
    const back = [...saved.values()].filter(p => !stored.has(p.id) || newer.has(p.id));
    void updatePersonalPois(m => pois.forEach(p => {
      if (isPersonal(p) && !newer.has(p.id) && JSON.stringify(m.get(p.id)) !== JSON.stringify(p)) m.set(p.id, p);
    }));
    // Senza aspettare: col telefono pieno la scrittura non riesce, ma i punti si devono vedere lo stesso
    if (back.length > 0) dbService.savePois(back).catch(e => console.warn('Punti non rimessi in archivio:', e));
    back.forEach(p => stored.set(p.id, p));
    return [...stored.values()];
  },

  readPois: async (): Promise<POI[]> => {
    const db = await dbService.openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  // --- [OFFLINE PERSISTENCE EXTENSION] Salvataggio/Lettura stato offline (Tracce GPX, Reti Sentieri OSM, Meteo Cache) ---
  setOfflineItem: async (key: string, value: any): Promise<void> => {
    const at = Date.now(), personal = PERSONAL_KEYS.has(key);
    if (personal) mirrored.add(key);
    const copied = personal ? writePersonal(key, value) : null;
    let stored = false;
    try {
      const db = await dbService.openDB();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction([OFFLINE_STATE_STORE], 'readwrite');
        const store = transaction.objectStore(OFFLINE_STATE_STORE);
        store.put({ key, value, updatedAt: at });
        transaction.oncomplete = () => resolve();
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
      stored = true;
    } catch (e) {
      console.warn('IndexedDB setOfflineItem fallback:', e);
    }
    void copied?.then(ok => setCopyNotes(n => {
      if (stored) n.newer.delete(key); else if (ok) n.newer.add(key);
      if (stored && ok) n.at[key] = at;
    }));
  },

  getOfflineItem: async <T = any>(key: string): Promise<T | null> => {
    const row = await dbService.readRow<T>(key);
    if (!PERSONAL_KEYS.has(key)) return row ? row.value : null;
    const notes = copyNotes();
    if (row && !notes.newer?.includes(key)) {
      if (!mirrored.has(key) && (!row.updatedAt || notes.at?.[key] !== row.updatedAt)) {
        void writePersonal(key, row.value).then(ok => { if (ok) setCopyNotes(n => { n.at[key] = row.updatedAt; }); });
      }
      return row.value;
    }
    // Archivio cancellato dalla WebView, o rimasto indietro perché pieno: si riparte dalla copia
    const saved = await readPersonal<T>(key);
    if (saved === null) return row ? row.value : null;
    if (!mirrored.has(key)) void dbService.setOfflineItem(key, saved);
    return saved;
  },

  readRow: async <T = any>(key: string): Promise<{ value: T; updatedAt: number } | null> => {
    try {
      const db = await dbService.openDB();
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction([OFFLINE_STATE_STORE], 'readonly');
        const store = transaction.objectStore(OFFLINE_STATE_STORE);
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.warn('IndexedDB getOfflineItem fallback:', e);
      return null;
    }
  },

  clearAll: async (): Promise<void> => {
      // Cancellati apposta: via anche le copie, altrimenti tornerebbero
      await Promise.all([...PERSONAL_KEYS, PERSONAL_POIS].map(removePersonal));
      copy = null;
      setCopyNotes(n => { n.at = {}; n.newer.clear(); });
      const db = await dbService.openDB();
      return new Promise((resolve, reject) => {
        const storesToClear = [STORE_NAME];
        if (db.objectStoreNames.contains(OFFLINE_STATE_STORE)) {
          storesToClear.push(OFFLINE_STATE_STORE);
        }
        const transaction = db.transaction(storesToClear, 'readwrite');
        storesToClear.forEach(s => transaction.objectStore(s).clear());
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = transaction.onabort = () => reject(transaction.error); // spazio finito: arriva solo onabort
      });
  }
};
// Copia di sicurezza dei dati personali (tracce, tappe, punti salvati) nei file normali dell'app.
// Sotto 2 GB liberi la WebView può cancellare tutto quello che tiene il sito, IndexedDB compreso (docs/rilievo-quote.md,
// difetto 104): questi file invece Android non li tocca. Serve solo nell'APK.
import { Capacitor } from '@capacitor/core';

const file = (key: string) => `copia-personale-${key}.json`;
const plugin = async () => (Capacitor.isNativePlatform() ? import('@capacitor/filesystem') : null);
/** Una coda per file: chi legge le tappe non aspetta la scrittura delle tracce */
const queues = new Map<string, Promise<unknown>>();
const last = new Map<string, string>();
const enqueue = <T>(key: string, job: () => Promise<T>): Promise<T> => {
  const run = (queues.get(key) ?? Promise.resolve()).then(job);
  queues.set(key, run.catch(() => {}));
  return run;
};

/** Scrive prima in un file a parte: se l'app si chiude a metà la copia di prima resta intera. true se la copia è al sicuro */
export const writePersonal = (key: string, value: unknown): Promise<boolean> => enqueue(key, async () => {
  const fs = await plugin();
  if (!fs) return false;
  const data = JSON.stringify(value);
  if (last.get(key) === data) return true;
  const directory = fs.Directory.Data, part = `${file(key)}.part`;
  await fs.Filesystem.writeFile({ directory, path: part, data, encoding: fs.Encoding.UTF8 });
  await fs.Filesystem.rename({ directory, toDirectory: directory, from: part, to: file(key) });
  last.set(key, data);
  return true;
}).catch(e => { console.warn('Copia di sicurezza non scritta:', key, e); return false; });

/** null se la copia non c'è o non si legge */
export const readPersonal = <T>(key: string): Promise<T | null> => enqueue(key, async () => {
  const fs = await plugin();
  if (!fs) return null;
  // Android cancella il file di prima e poi rinomina: chiusa l'app in quell'istante, resta solo il .part
  for (const path of [file(key), `${file(key)}.part`]) try {
    const { data } = await fs.Filesystem.readFile({ directory: fs.Directory.Data, path, encoding: fs.Encoding.UTF8 });
    if (typeof data === 'string') return JSON.parse(data) as T;
  } catch {}
  return null;
});

/** Cancella la copia: non chiede spazio, quindi riesce anche col telefono pieno. Errore se il file resta */
export const removePersonal = (key: string): Promise<void> => enqueue(key, async () => {
  const fs = await plugin();
  if (!fs) return;
  last.delete(key);
  for (const path of [`${file(key)}.part`, file(key)]) {
    const at = { directory: fs.Directory.Data, path };
    if (!(await fs.Filesystem.stat(at).then(() => true, () => false))) continue;
    await fs.Filesystem.deleteFile(at);
  }
});

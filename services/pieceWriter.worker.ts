// Scrive i pezzi di una mappa direttamente al loro posto nel file. Solo nei worker esiste l'accesso che scrive subito sul disco:
// createWritable lavora su una copia e, se l'app si chiude a metà, butta via tutto.
let file: any = null;

self.onmessage = async ({ data }: MessageEvent) => {
  const { ask, op, dir, name, at, bytes, total } = data;
  try {
    let value = 0;
    if (op === 'open') {
      const root = await navigator.storage.getDirectory();
      const handle: any = await (await root.getDirectoryHandle(dir, { create: true })).getFileHandle(name, { create: true });
      file = await handle.createSyncAccessHandle();
      value = file.getSize();
    } else if (op === 'write') {
      const n = file.write(new Uint8Array(bytes), { at });
      if (n !== bytes.byteLength) throw new Error('Spazio finito sul telefono: liberane un po\' e riprova.');
      file.flush();
    } else if (op === 'close') {
      if (file && typeof total === 'number') { file.truncate(total); file.flush(); }
      file?.close();
      file = null;
    }
    (self as any).postMessage({ ask, value });
  } catch (e: any) {
    (self as any).postMessage({ ask, error: e?.name === 'QuotaExceededError' ? 'Spazio finito sul telefono: liberane un po\' e riprova.' : e?.message || 'Scrittura della mappa non riuscita.' });
  }
};

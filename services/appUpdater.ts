// Aggiornamenti automatici dell'APK (solo app Android).
//
// 1. Parte web (interfaccia, funzioni, dati): si scarica da sola in background e si attiva alla
//    prossima apertura dell'app. Il plugin @capgo/capacitor-updater installa solo pacchetti
//    firmati con la chiave privata keys/live-update-private.pem (la pubblica è in
//    capacitor.config.ts): un pacchetto alterato viene scartato. Se l'app non parte, il plugin
//    torna da solo alla versione precedente.
// 2. Nuovo APK (cambi alla parte Android): l'app lo segnala, lo scarica e apre l'installatore di
//    Android, che chiede conferma. Android accetta solo APK firmati con la stessa chiave.
//
// Tutto viene dalla release GitHub più recente (scripts/publish-update.mjs la crea):
// update.json, il pacchetto web cifrato e ProExplorer.apk.
import { Capacitor } from '@capacitor/core';
import { canQueueDownloads, queueDownloads, queueStatus, receiveFile, removeDownload } from './downloads.ts';
import { assertNetworkAllowed, isOnline, isOnWifi, nativeGet } from './network.ts';
import { loadUserSettings } from './settingsService.ts';

const MANIFEST_URL = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/latest/download/update.json';
const LAST_CHECK_KEY = 'proexplorer_update_last_check_v2';
// Decisione del proprietario (21/12/2026): controllare a ogni apertura dell'app.
// Il minuto evita solo controlli doppi ravvicinati (avvio + ritorno in primo piano).
const MIN_CHECK_INTERVAL_MS = 60 * 1000;

export interface UpdateManifest {
  /** Versione della parte web (package.json). */
  version: string;
  url: string;
  checksum: string;
  sessionKey: string;
  /** versionCode dell'APK pubblicato. */
  apkVersionCode: number;
  apkVersionName: string;
  apkUrl: string;
  /** Il pacchetto web richiede almeno questo APK (es. se usa un plugin Android nuovo). */
  minApkVersionCode: number;
  notes?: string;
  publishedAt?: string;
}

export interface ApkUpdateInfo {
  versionName: string;
  url: string;
  notes?: string;
}

export const currentWebVersion = (): string => (typeof __WEB_VERSION__ === 'string' ? __WEB_VERSION__ : '0.0.0');

/** Confronto di versioni "1.2.3": >0 se a è più nuova di b. */
export const compareVersions = (a: string, b: string): number => {
  const pa = a.split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  const pb = b.split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
};

/** Da chiamare appena l'app è partita: conferma al plugin che la versione attiva funziona. */
export const confirmAppStarted = async () => {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    await CapacitorUpdater.notifyAppReady();
  } catch (err) {
    console.warn('notifyAppReady:', err);
  }
};

/** «Pro Explorer Test» (build di prova): niente aggiornamenti, altrimenti la versione pubblicata la sostituirebbe. */
export const isTestApp = async (): Promise<boolean> => {
  if (!Capacitor.isNativePlatform()) return false;
  const { App } = await import('@capacitor/app');
  return (await App.getInfo()).id.endsWith('.test');
};

const installedApkBuild = async (): Promise<number> => {
  const { App } = await import('@capacitor/app');
  const info = await App.getInfo();
  return parseInt(info.build, 10) || 0;
};

const fetchManifest = async (): Promise<UpdateManifest | null> => {
  // Richiesta nativa: le release GitHub non permettono fetch dal WebView (CORS)
  const res = await nativeGet({
    url: `${MANIFEST_URL}?t=${Date.now()}`,
    responseType: 'json',
    connectTimeout: 15000,
    readTimeout: 15000,
  });
  if (res.status !== 200) return null;
  const m = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  if (!m || typeof m.version !== 'string' || typeof m.url !== 'string') return null;
  return m as UpdateManifest;
};

/**
 * Controlla gli aggiornamenti. Scarica e prepara da solo quello della parte web; per l'APK
 * restituisce le informazioni, l'installazione la decide l'utente.
 * Con «solo Wi-Fi» (richiesta 21) sui dati del telefono controlla ma non scarica: lo fa con `anyNetwork`, se l'utente lo chiede.
 */
export const checkForUpdates = async (opts: { force?: boolean; anyNetwork?: boolean } = {}): Promise<{
  apk: ApkUpdateInfo | null;
  webReady: string | null;
  /** id del pacchetto web pronto: serve ad applyWebUpdateNow per attivarlo subito */
  webBundleId?: string;
  /** versione pubblicata più recente (se il controllo è riuscito) */
  latest?: string;
  /** il controllo non è stato fatto (offline, troppo presto) o è fallito */
  checked?: boolean;
  /** «solo Wi-Fi» acceso e telefono sui dati: l'APK non va proposto da solo */
  waitsWifi?: boolean;
  /** versione nuova non scaricata perché aspetta il Wi-Fi */
  webWaiting?: string;
}> => {
  const none = { apk: null, webReady: null, checked: false };
  if (!Capacitor.isNativePlatform() || !isOnline()) return none;
  const last = Number(localStorage.getItem(LAST_CHECK_KEY) || 0);
  if (!opts.force && Date.now() - last < MIN_CHECK_INTERVAL_MS) return none;
  if (await isTestApp()) {
    // Solo nell'app di prova: aggiornamento finto per lo scenario `aggiornamento`
    const fake = localStorage.getItem('proexplorer_test_update');
    return fake ? { ...none, webReady: fake, webBundleId: 'prova' } : none;
  }
  const manifest = await fetchManifest();
  if (!manifest) return none;
  // Solo dopo una risposta valida: un controllo fallito (rete, release in caricamento) si ripete
  const waitsWifi = !opts.anyNetwork && loadUserSettings().updatesWifiOnly && !isOnWifi();
  // Sui dati non si segna: appena c'è il Wi-Fi si ricontrolla subito
  if (!waitsWifi) localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
  const build = await installedApkBuild();

  const apk =
    manifest.apkVersionCode > build
      ? { versionName: manifest.apkVersionName, url: manifest.apkUrl, notes: manifest.notes }
      : null;

  let webReady: string | null = null;
  let webBundleId: string | undefined;
  let webWaiting: string | undefined;
  const webIsNewer = compareVersions(manifest.version, currentWebVersion()) > 0;
  // Un errore qui (rete, pacchetto scartato) non deve nascondere l'avviso del nuovo APK
  if (webIsNewer && build >= (manifest.minApkVersionCode || 0)) try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const { bundles } = await CapacitorUpdater.list();
    let bundle = bundles.find(b => b.version === manifest.version && b.status !== 'error');
    if (!bundle && waitsWifi) webWaiting = manifest.version;
    else if (!bundle) {
      bundle = await CapacitorUpdater.download({
        url: manifest.url,
        version: manifest.version,
        checksum: manifest.checksum,
        sessionKey: manifest.sessionKey,
      });
    }
    // Resta in attesa: lo attiva solo l'utente con «Riavvia ora» (27/12/2026). Prima si usava `next`, che lo attivava
    // appena l'app andava in background: in montagna bastava mettere il telefono in tasca.
    if (bundle) {
      await removeSkippedBundles(bundles, manifest.version).catch(err => console.warn('Pacchetti vecchi:', err));
      webReady = manifest.version;
      webBundleId = bundle.id;
    }
  } catch (err) {
    console.warn('Aggiornamento contenuti:', err);
  }
  return { apk, webReady, webBundleId, latest: manifest.version, checked: true, waitsWifi, webWaiting };
};

/** Pacchetti scaricati e mai attivati, più vecchi di quello nuovo: occupano spazio e non servono più. */
const removeSkippedBundles = async (bundles: { id: string; version: string }[], latest: string) => {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  const { bundle: current } = await CapacitorUpdater.current();
  for (const b of bundles) {
    if (b.id === current.id || b.id === 'builtin' || compareVersions(b.version, latest) >= 0) continue;
    await CapacitorUpdater.delete({ id: b.id }).catch(err => console.warn('Pacchetto vecchio:', err));
  }
};

const LATER_KEY = 'proexplorer_update_later_v1';
/** Versione rimandata con la X: non si ripropone, resta il pallino. Una versione più nuova si propone di nuovo. */
export const updateLater = (version: string) => localStorage.setItem(LATER_KEY, version);
export const isUpdateLater = (version: string): boolean => localStorage.getItem(LATER_KEY) === version;

/** Attiva subito il pacchetto web già scaricato: l'app si ricarica con la versione nuova. */
export const applyWebUpdateNow = async (bundleId: string) => {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  await CapacitorUpdater.set({ id: bundleId });
};

const APK_TYPE = 'application/vnd.android.package-archive';

/** Quanti byte è un file della release: si chiede il primo e si legge il totale dalla risposta */
const remoteSize = async (url: string): Promise<number> => {
  const res = await nativeGet({ url, headers: { Range: 'bytes=0-0' }, responseType: 'arraybuffer', connectTimeout: 15000, readTimeout: 15000 });
  const range = Object.entries(res.headers).find(([k]) => k.toLowerCase() === 'content-range')?.[1], total = Number(range?.split('/')[1]);
  if (!(total > 0)) throw new Error(`Dimensione dell'aggiornamento sconosciuta (HTTP ${res.status}).`);
  return total;
};

/** Questo APK è già in coda, o già scaricato e da installare? Uno di un'altra versione non serve più: si toglie */
export const isApkQueued = async (url?: string): Promise<boolean> => {
  const job = (await queueStatus())?.jobs.find(j => j.id === 'apk');
  if (job && job.url !== url) await removeDownload('apk');
  return !!job && job.url === url;
};

let installing: Promise<void> | null = null;
/** Scarica il nuovo APK e apre l'installatore di Android. Uno solo per volta: lo chiedono l'avviso, Informazioni e la ripresa all'avvio */
export const downloadAndInstallApk = (url: string, onProgress?: (fraction: number | null) => void): Promise<void> =>
  (installing ??= installApk(url, onProgress).finally(() => { installing = null; }));

const installApk = async (url: string, onProgress?: (fraction: number | null) => void) => {
  if (canQueueDownloads()) {
    // Già in coda (app chiusa a metà): si segue quello, anche senza rete se è finito
    if (!(await isApkQueued(url))) await queueDownloads([{ id: 'apk', url, label: 'Versione nuova', total: await remoteSize(url), single: true }]);
    const path = await receiveFile('apk', (done, total) => onProgress?.(done / total));
    const { FileOpener } = await import('@capawesome-team/capacitor-file-opener');
    await FileOpener.openFile({ path, mimeType: APK_TYPE });
    return;
  }
  assertNetworkAllowed();
  const [{ FileTransfer }, { Filesystem, Directory }, { FileOpener }] = await Promise.all([
    import('@capacitor/file-transfer'),
    import('@capacitor/filesystem'),
    import('@capawesome-team/capacitor-file-opener'),
  ]);
  const path = 'ProExplorer-update.apk';
  await Filesystem.deleteFile({ directory: Directory.Cache, path }).catch(() => {});
  const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path });
  const listener = await FileTransfer.addListener('progress', p => {
    if (p.url === url) onProgress?.(p.lengthComputable && p.contentLength ? p.bytes / p.contentLength : null);
  });
  try {
    await FileTransfer.downloadFile({ url, path: uri, progress: true });
  } finally {
    await listener.remove();
  }
  await FileOpener.openFile({ path: uri.replace(/^file:\/\//, ''), mimeType: APK_TYPE });
};

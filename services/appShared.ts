// Costanti e tipi condivisi tra App.tsx e i suoi pannelli (spostati da App.tsx il 20/12/2026)
import type { OfflineArchiveInfo, OfflineArchiveKind } from './offlineVectorStore.ts';
import type { InspectFact } from './mapInspect.ts';

// Indirizzi da cui scaricare il pacchetto "OSM Montagna" (file generati con npm run maps:build).
// Pubblicati come release GitHub del progetto; per aggiornarli: nuova release e nuovi indirizzi qui.
export const OUTDOOR_KIND_LABELS: Record<OfflineArchiveKind, string> = {
  vector: 'Mappa (sentieri, strade, boschi)',
  terrain: 'Rilievo (curve di livello e ombre)',
  trails: 'Rete sentieri (percorsi senza rete)',
};
// Rete sentieri e rilievo a 26 m del 24/12/2026. Neve e copertura del telefono si calcolano con quel rilievo (TERRAIN_BASE):
// gli zoom 8-12 del rilievo fine sono gli stessi (lo controlla maps-build/controlla-fine.py)
// Rete dei sentieri con tutte le curve, 0,5 m invece di 4 (difetto 129): pubblicare questa release PRIMA dell'app
export const OUTDOOR_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-28';
export const TERRAIN_BASE = { release: 'mappe-2026-12-24', bytes: 122351824 };
// Rilievo fine, 6,6 m sui monti (docs/rilievo-quote.md): pubblicare questa release PRIMA dell'app
export const OUTDOOR_TERRAIN_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-24-fine';
// Mappa Montagna del 24/12/2026: cime rimesse sulla cima vera del terreno (maps-build/cime.py)
export const OUTDOOR_VECTOR_RELEASE = OUTDOOR_TERRAIN_RELEASE;
// Dimensione dei file pubblicati: se il file sul telefono è diverso, c'è una versione nuova da scaricare.
// Va aggiornata insieme agli indirizzi quando si pubblica una mappa nuova.
export const OUTDOOR_LATEST_SIZES: Record<OfflineArchiveKind, number> = {
  vector: 319510144,
  terrain: 794196966,
  trails: 69745967,
};
export const OUTDOOR_UPDATE_DISMISSED_KEY = 'proexplorer_map_update_dismissed_v1';
export const outdoorStale = (kind: OfflineArchiveKind, info?: OfflineArchiveInfo) => !!info && (!!info.damaged || info.sizeBytes !== OUTDOOR_LATEST_SIZES[kind]);
/** File da scaricare: quelli che mancano, danneggiati o più vecchi di quelli pubblicati */
export const outdoorToDownload = (info: Partial<Record<OfflineArchiveKind, OfflineArchiveInfo>>): OfflineArchiveKind[] =>
  (Object.keys(OUTDOOR_LATEST_SIZES) as OfflineArchiveKind[]).filter(k => !info[k] || outdoorStale(k, info[k]));
export const outdoorDownloadBytes = (kinds: OfflineArchiveKind[]) => kinds.reduce((n, k) => n + OUTDOOR_LATEST_SIZES[k], 0);
/** Spazio libero da chiedere: i file nuovi più i 2 GB sotto cui la WebView può cancellare i dati salvati (docs/rilievo-quote.md) */
export const outdoorFreeSpaceGB = (kinds: OfflineArchiveKind[]) => Math.ceil((outdoorDownloadBytes(kinds) / 1024 ** 3 + 2) * 2) / 2;
export const OUTDOOR_DOWNLOAD_URLS: Record<OfflineArchiveKind, string> = {
  vector: `${OUTDOOR_VECTOR_RELEASE}/montagna-nordest.pmtiles`,
  terrain: `${OUTDOOR_TERRAIN_RELEASE}/rilievo-nordest.pmtiles`,
  trails: `${OUTDOOR_RELEASE}/sentieri-nordest.bin.gz`,
};

// ID dei vecchi POI dimostrativi (inventati) inclusi nelle prime versioni: vengono rimossi da DB, preferiti e note
export const LEGACY_MOCK_POI_IDS = new Set(['1', '2', '3', '4', '5', '6', '7', '8']);




/** Nome, tipo e righe della scheda di un elemento della mappa toccato. */
export interface MapPointInfo {
  title?: string;
  kindLabel?: string;
  facts?: InspectFact[];
  /** Quota scritta nella mappa (cime, passi, rifugi...) */
  ele?: number;
  /** Tipo del punto toccato (bench, water, peak...): sulla mappa diventa una goccia grande */
  pinKind?: string;
  mapId?: number;
  /** true se l'elemento è già evidenziato sulla mappa (goccia, tratto rosso) */
  highlighted?: boolean;
}

/** Una riga della lista di scelta che compare quando il tocco prende più punti vicini. */
export interface TapChoice {
  key: string;
  kind: string;
  label: string;
  sub: string;
  pick: () => void;
}

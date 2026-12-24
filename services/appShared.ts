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
// Rilievo e rete sentieri rifatti il 24/12/2026 (docs/rilievo-quote.md): pubblicare questa release PRIMA dell'app
export const OUTDOOR_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-24';
// Mappa Montagna aggiornata il 22/12/2026 (itinerari di scialpinismo e fondo dalle relazioni, ciaspole, piste da zoom 10): release a parte
export const OUTDOOR_VECTOR_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-22';
// Dimensione dei file pubblicati: se il file sul telefono è diverso, c'è una versione nuova da scaricare.
// Va aggiornata insieme agli indirizzi quando si pubblica una mappa nuova.
export const OUTDOOR_LATEST_SIZES: Record<OfflineArchiveKind, number> = {
  vector: 319508931,
  terrain: 122351824,
  trails: 41492608,
};
export const OUTDOOR_UPDATE_DISMISSED_KEY = 'proexplorer_map_update_dismissed_v1';
export const outdoorStale = (kind: OfflineArchiveKind, info?: OfflineArchiveInfo) => !!info && (!!info.damaged || info.sizeBytes !== OUTDOOR_LATEST_SIZES[kind]);
export const OUTDOOR_DOWNLOAD_URLS: Record<OfflineArchiveKind, string> = {
  vector: `${OUTDOOR_VECTOR_RELEASE}/montagna-nordest.pmtiles`,
  terrain: `${OUTDOOR_RELEASE}/rilievo-nordest.pmtiles`,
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

// Novità dopo un aggiornamento e registro delle versioni (richiesta del 23/12/2026).
// Il testo sta in changelog.json, la versione più nuova in cima. Ogni pubblicazione ha la sua voce:
// senza, falliscono tests/novita.test.ts e scripts/publish-update.mjs (che usa la stessa voce come nota).
import log from './changelog.json';
import { compareVersions, currentWebVersion } from './appUpdater.ts';

export type ChangeKind = 'nuovo' | 'migliorato' | 'corretto';
export interface Release { version: string; date: string; changes: [ChangeKind, string][] }

export const CHANGELOG = log as unknown as Release[];
const SEEN_KEY = 'proexplorer_news_seen_v1';

/** Versioni da raccontare: quelle dopo l'ultima vista, fino a quella in uso. Chi aggiorna da un'app
 *  che non teneva il conto (prima della 1.6.3) vede le ultime tre. */
export const releasesSince = (seen: string | null, current: string, all: Release[] = CHANGELOG): Release[] => {
  const upToNow = all.filter(r => compareVersions(r.version, current) <= 0);
  return seen ? upToNow.filter(r => compareVersions(r.version, seen) > 0) : upToNow.slice(0, 3);
};

export const markNewsSeen = () => localStorage.setItem(SEEN_KEY, currentWebVersion());

/** All'avvio. Prima installazione: niente novità, c'è la guida; si comincia a contare da questa versione. */
export const pendingNews = (firstInstall: boolean): Release[] => {
  if (firstInstall) { markNewsSeen(); return []; }
  return releasesSince(localStorage.getItem(SEEN_KEY), currentWebVersion());
};

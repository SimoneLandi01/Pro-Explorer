import type { POI } from '../types';

/** Punti appena scaricati dentro quelli in memoria. I nuovi si aggiungono; quelli già noti restano com'erano (note comprese),
 *  ma quelli salvati da versioni vecchie ricevono i dati sull'acqua che non avevano (potabile dalla 1.9.21, tipo dalla 1.9.36). `changed` è da salvare in archivio. */
export function mergeDownloaded(known: POI[], fetched: POI[]): { all: POI[]; changed: POI[] } {
  const fresh = new Map(fetched.map(p => [p.id, p])), changed: POI[] = [];
  const all = known.map(p => {
    const news = fresh.get(p.id);
    fresh.delete(p.id);
    if (!news || (p.waterKind === news.waterKind && (p.drinkable !== undefined || news.drinkable === undefined))) return p;
    const updated = { ...p, drinkable: news.drinkable, waterKind: news.waterKind };
    changed.push(updated);
    return updated;
  });
  const added = [...fresh.values()];
  changed.push(...added);
  return changed.length ? { all: [...all, ...added], changed } : { all: known, changed };
}

// Quota ufficiale delle cime sulla traccia GPX (difetto 79). Si usa solo se la cima è stata raggiunta davvero:
// passare sotto una cima non deve alzare la traccia, e la correzione non deve creare denti nel profilo.

/** Oltre 60 m di distanza, o 40 m di dislivello (più di un normale errore del GPS), la cima non è stata raggiunta. */
const MAX_KM = 0.06;
const MAX_DIFF_M = 40;
/** Entro 10 m dal punto della cima la linea ci passa sopra: nei file scaricati le quote vengono da un rilievo, che sulle
 *  cime strette sta anche 110 m sotto (difetto 142). Nei giri registrati con un orologio mancano al massimo 25 m. */
const ON_TOP_KM = 0.01;
const ON_TOP_DIFF_M = 120;
/** La correzione sfuma in 400 m di percorso: anche nel caso peggiore cambia poco la pendenza. */
const BLEND_KM = 0.4;

export interface SummitUpdate { index: number; newEle: number }

export const summitReached = (distanceKm: number, officialEle: number, trackEle: number): boolean =>
  (distanceKm <= MAX_KM && Math.abs(officialEle - trackEle) <= MAX_DIFF_M) ||
  (distanceKm <= ON_TOP_KM && Math.abs(officialEle - trackEle) <= ON_TOP_DIFF_M);

/** Punti con le quote corrette (nuovi oggetti solo dove serve) e punto più alto. */
export const applySummits = <T extends { ele: number; dist: number }>(points: T[], updates: SummitUpdate[]): { points: T[]; maxIndex: number; max: number } => {
  const fixes = updates.filter(u => points[u.index]).map(u => ({ at: points[u.index].dist, delta: u.newEle - points[u.index].ele }));
  let maxIndex = 0, max = -Infinity;
  const out = points.map((p, i) => {
    let sum = 0, weight = 0, reach = 0;
    for (const f of fixes) {
      const far = Math.abs(p.dist - f.at) / BLEND_KM;
      if (far >= 1) continue;
      const near = (1 + Math.cos(Math.PI * far)) / 2, w = near / (1 - near + 1e-9); // sulla cima conta solo lei
      sum += f.delta * w;
      weight += w;
      reach = Math.max(reach, near);
    }
    const ele = sum ? Math.round((p.ele + (sum / weight) * reach) * 10) / 10 : p.ele;
    if (ele > max) { max = ele; maxIndex = i; }
    return ele === p.ele ? p : { ...p, ele };
  });
  return { points: out, maxIndex, max };
};

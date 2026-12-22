// Calcoli del profilo altimetrico. Unici per tutta l'app: visualizzatore GPX, disegno del percorso e
// pianificatore devono dare lo stesso colore alla stessa pendenza (il disegno è in components/RouteProfile.tsx).

export interface ProfilePoint { lat: number; lng: number; ele: number; dist: number; time?: number; hr?: number; temp?: number }

/** Classi di pendenza per i sentieri di montagna. max: limite in %, escluso. */
export const SLOPE_BANDS = [
  { max: 10, color: '#10b981', label: '<10%' },
  { max: 20, color: '#eab308', label: '10–20%' },
  { max: 30, color: '#f97316', label: '20–30%' },
  { max: Infinity, color: '#ef4444', label: '>30%' },
] as const;

/** Classe (indice di SLOPE_BANDS) di una pendenza in %, in salita o in discesa. */
export const slopeBand = (grade: number): number => SLOPE_BANDS.findIndex(b => Math.abs(grade) < b.max);

/** Pendenza in % in ogni punto, misurata su circa 100 m: tra punti vicini il rumore delle quote darebbe strisce a caso. */
const smoothGrades = (points: ProfilePoint[]): number[] => points.map((p, i) => {
  let j = i;
  while (j > 0 && p.dist - points[j].dist < 0.05) j--;
  let k = i;
  while (k < points.length - 1 && points[k].dist - p.dist < 0.05) k++;
  const dKm = points[k].dist - points[j].dist;
  return dKm > 0.01 ? ((points[k].ele - points[j].ele) / (dKm * 1000)) * 100 : 0;
});

/** Secondi dalla partenza: dalle ore registrate se ci sono, altrimenti DIN 33466 scalato sul totale. */
const secondsFromStart = (points: ProfilePoint[], totalSeconds: number): number[] => {
  const t0 = points[0].time;
  if (t0 && points.every(p => p.time)) return points.map(p => (p.time! - t0) / 1000);
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const d = points[i].ele - points[i - 1].ele;
    const h = (points[i].dist - points[i - 1].dist) * 900, v = d > 0 ? d * 12 : -d * 7.2;
    cum.push(cum[i - 1] + Math.max(h, v) + Math.min(h, v) / 2);
  }
  const k = totalSeconds / (cum[cum.length - 1] || 1);
  return cum.map(c => c * k);
};

export const profileData = (points: ProfilePoint[], totalSeconds: number) => {
  if (points.length < 2) return null;
  const total = points[points.length - 1].dist || 1;
  let min = Infinity, max = -Infinity;
  for (const p of points) { if (p.ele < min) min = p.ele; if (p.ele > max) max = p.ele; }
  const grades = smoothGrades(points);

  // Tratti consecutivi della stessa classe: un disegno per tratto, non uno per punto
  const runs: { band: number; from: number; to: number }[] = [];
  const km = SLOPE_BANDS.map(() => 0);
  for (let i = 1; i < points.length; i++) {
    const band = slopeBand(grades[i]);
    km[band] += Math.max(0, points[i].dist - points[i - 1].dist);
    const last = runs[runs.length - 1];
    if (last?.band === band) last.to = i;
    else runs.push({ band, from: i - 1, to: i });
  }
  const sum = km.reduce((a, b) => a + b, 0) || 1;
  const span = max - min;
  return {
    total, min, max, grades, runs,
    // Aria sopra e sotto: il profilo non sembra più ripido di com'è e resta posto per il riquadro dei dati
    lo: min - Math.max(span * 0.25, 80),
    hi: max + Math.max(span * 0.35, 110),
    secs: secondsFromStart(points, totalSeconds),
    pct: km.map(k => Math.round((k / sum) * 100)),
  };
};

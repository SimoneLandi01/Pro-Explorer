import type { LoadedTrack } from '../services/trackTypes';

/** Km in un grado di latitudine sulla sfera di raggio 6371 km: calcolo a mano, 2πR / 360. */
export const KM_PER_DEG = (2 * Math.PI * 6371) / 360;

export const track = (latlngs: [number, number][], eles?: number[], times?: number[]): LoadedTrack => ({
  id: 'x', name: 'prova', latlngs, eles, times, color: '#000',
  points: latlngs.map(([lat, lng], i) => ({ lat, lng, ele: eles?.[i] ?? 0, dist: 0, time: times?.[i] })),
  stats: { totalDistance: 0, elevationGain: 0, elevationLoss: 0, minElevation: 0, maxElevation: 0 },
});

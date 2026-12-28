import type { LoadedTrack } from '../services/trackTypes';
import { distsOf } from '../services/trackEdit';

/** Km in un grado di latitudine sulla sfera di raggio 6371 km: calcolo a mano, 2πR / 360. */
export const KM_PER_DEG = (2 * Math.PI * 6371) / 360;

export const track = (latlngs: [number, number][], eles?: number[], times?: number[]): LoadedTrack => ({
  id: 'x', name: 'prova', latlngs, eles, times, color: '#000',
  points: distsOf(latlngs.map(([lat, lng]) => ({ lat, lng }))).map((dist, i) => ({ lat: latlngs[i][0], lng: latlngs[i][1], ele: eles?.[i] ?? 0, dist, time: times?.[i] })),
  stats: { totalDistance: 0, elevationGain: 0, elevationLoss: 0, minElevation: 0, maxElevation: 0 },
});

type Edge = { a: number; b: number; len: number; up: number; down: number; attr: number; ref: number; mid?: [number, number][] };
/** Scrive un file della rete come descritto in maps-build/build-trails.mjs */
export const graphFile = (v: [number, number][], edges: Edge[], refs: string[]) => {
  const r = new TextEncoder().encode(JSON.stringify(refs));
  const e = edges.length, n = v.length, pts = edges.flatMap(x => x.mid ?? []);
  const buf = new ArrayBuffer(24 + n * 8 + e * 8 + (e + 1) * 4 + pts.length * 8 + e * 8 + e + r.length);
  const dv = new DataView(buf);
  [...'PXRN'].forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
  [1, n, e, pts.length, r.length].forEach((x, i) => dv.setUint32(4 + i * 4, x, true));
  let o = 24;
  const w32 = (x: number) => { dv.setInt32(o, x, true); o += 4; };
  const w16 = (x: number) => { dv.setUint16(o, x, true); o += 2; };
  v.forEach(p => w32(Math.round(p[0] * 1e6))); v.forEach(p => w32(Math.round(p[1] * 1e6)));
  edges.forEach(x => w32(x.a)); edges.forEach(x => w32(x.b)); for (let i = 0, k = 0; i <= e; i++) { w32(k); k += edges[i]?.mid?.length ?? 0; }
  pts.forEach(p => { w32(Math.round(p[0] * 1e6)); w32(Math.round(p[1] * 1e6)); });
  edges.forEach(x => w16(x.len)); edges.forEach(x => w16(x.up)); edges.forEach(x => w16(x.down)); edges.forEach(x => w16(x.ref));
  edges.forEach(x => dv.setUint8(o++, x.attr)); new Uint8Array(buf, o).set(r);
  return buf;
};

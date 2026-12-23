// Dati per la stima del segnale: antenne e boschi (dentro l'app), rilievo (telefono, altrimenti rete).
import { elevationsFromDem } from './demSample';
import { readGzip } from './gzip';
import { estimateSignal, isNearDataEdge, woodReader, type Antenna, type LatLng, type NetworkSignal } from './signalModel';

/** Zoom 11: 16 tessere bastano per 20 km. Con lo zoom 12 l'errore misurato è uguale. */
const DEM_ZOOM = 11;

export type SignalResult =
  | { status: 'ok'; networks: NetworkSignal[]; edge: boolean; date: string }
  | { status: 'fuori-zona' }
  | { status: 'senza-rilievo' };

const loadData = async () => {
  const [a, bits] = await Promise.all([fetch('/data/antenne.json'), readGzip('/data/bosco.dat')]);
  if (!a.ok) throw new Error('elenco delle antenne non letto');
  const list: { date: string; sites: Antenna[] } = await a.json();
  return { ...list, isWood: woodReader(bits) };
};
let data: ReturnType<typeof loadData> | null = null;

const recent = new Map<string, SignalResult>();

export async function signalAt(p: LatLng): Promise<SignalResult> {
  const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
  const known = recent.get(key);
  if (known) return known;
  data ||= loadData();
  const { sites, isWood, date } = await data.catch(e => { data = null; throw e; });
  const networks = await estimateSignal(p, sites, pts => elevationsFromDem(pts, DEM_ZOOM), isWood);
  if (networks === 'fuori-zona') return { status: 'fuori-zona' };
  if (!networks) return { status: 'senza-rilievo' };
  const result: SignalResult = { status: 'ok', networks, edge: isNearDataEdge(p, sites), date };
  if (recent.size > 50) recent.delete(recent.keys().next().value as string);
  recent.set(key, result);
  return result;
}

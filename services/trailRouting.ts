// Calcolo dei percorsi sui sentieri senza rete, per il pianificatore della mappa principale.
// La rete dei sentieri (file «trails» del Centro Mappe, ~70 MB) si carica nel worker solo al primo
// percorso: prima non occupa memoria. Se il file manca si torna ai router in rete o alla linea retta.
import { readTrailGraphFile } from './offlineVectorStore';
import type { TrailRouterRequest, TrailRouterResponse } from './trailRouter.worker';
import type { RouteResult, TrailProfile } from './trailGraph';
import type { MatchResult } from './trackMatch';
import { trailSegments, type ProfilePoint } from './elevationProfile';
import type { LoopAnswer, LoopRequest } from './loopGenerator';

type Req = TrailRouterRequest extends infer T ? (T extends unknown ? Omit<T, 'id'> : never) : never;

let worker: Worker | null = null;
let loading: Promise<boolean> | null = null;
let nextId = 1;
const pending = new Map<number, (r: TrailRouterResponse) => void>();

const call = (req: Req, transfer: Transferable[] = []) =>
  new Promise<TrailRouterResponse>(resolve => {
    const id = nextId++;
    pending.set(id, resolve);
    worker!.postMessage({ ...req, id }, transfer);
  });

/** Carica la rete dei sentieri nel worker (una volta). false se il file non è scaricato. */
export function ensureTrailRouter(): Promise<boolean> {
  if (!loading) {
    loading = (async () => {
      const buffer = await readTrailGraphFile().catch(() => null);
      if (!buffer) return false;
      if (!worker) {
        worker = new Worker(new URL('./trailRouter.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (ev: MessageEvent<TrailRouterResponse>) => {
          pending.get(ev.data.id)?.(ev.data);
          pending.delete(ev.data.id);
        };
      }
      const r = await call({ type: 'load', buffer, gzip: true }, [buffer]);
      if (!r.ok) console.warn('Rete dei sentieri non caricata:', (r as { error?: string }).error);
      return r.ok;
    })();
    // Se non c'è il file (o è rotto) si riprova la prossima volta: magari nel frattempo è stato scaricato
    loading.then(ok => { if (!ok) loading = null; });
  }
  return loading;
}

/** Da chiamare dopo aver scaricato o sostituito il file della rete dei sentieri. */
export function resetTrailRouter() {
  worker?.terminate();
  worker = null;
  loading = null;
  pending.clear();
}

export interface TrailGraphRoute {
  /** un elemento per tratto tra due tappe; null se una tappa è lontana dai sentieri */
  legs: (RouteResult | null)[];
  /** tappe agganciate al sentiero più vicino */
  snapped: ([number, number] | null)[];
}

/** Percorso sui sentieri tra le tappe ([lat, lng]); null se la rete non è disponibile. */
export async function routeOnTrailGraph(points: [number, number][], profile: TrailProfile = 'hike'): Promise<TrailGraphRoute | null> {
  if (points.length < 2 || !(await ensureTrailRouter())) return null;
  const r = await call({ type: 'route', points, profile });
  return r.ok && r.type === 'route' ? { legs: r.legs, snapped: r.snapped } : null;
}

/** Traccia riportata sui sentieri (services/trackMatch.ts). 'no-network': la rete dei sentieri non è scaricata. */
export async function matchOnTrailGraph(points: [number, number][]): Promise<MatchResult | null | 'no-network'> {
  if (!(await ensureTrailRouter())) return 'no-network';
  const r = await call({ type: 'match', points });
  if (!r.ok) throw new Error((r as { error: string }).error);
  return r.type === 'match' ? r.result : null;
}

/** Sentieri percorsi da una traccia, per i colori del fondo nel profilo; null se la rete non c'è o nessun sentiero corrisponde. */
export async function segmentsOnTrailGraph(points: ProfilePoint[]) {
  const m = await matchOnTrailGraph(points.map(p => [p.lat, p.lng]));
  return m && m !== 'no-network' && m.trails.length ? trailSegments(points, m.trails) : null;
}

/** Giri ad anello dalla partenza, di uno o più giorni (services/loopGenerator.ts, tripGenerator.ts). 'no-network': la rete dei
 *  sentieri non è scaricata. altitude: quota dal rilievo, serve solo con una quota massima; senza non si cerca, perché il
 *  limite non si potrebbe rispettare */
export async function generateLoopsOffline(req: LoopRequest, altitude: (at: { lat: number; lng: number }) => Promise<number | null>): Promise<LoopAnswer | 'no-network'> {
  if (!(await ensureTrailRouter())) return 'no-network';
  if (req.maxEle !== undefined) {
    const a = await call({ type: 'anchor', req });
    if (!a.ok) throw new Error((a as { error: string }).error);
    if (a.type === 'anchor' && a.at) {
      const [node, start] = await Promise.all(a.at.map(([lat, lng]) => altitude({ lat, lng }).catch(() => null)));
      if (typeof node !== 'number' || typeof start !== 'number') return { loops: [], why: 'no-ele', ms: 0 };
      req = { ...req, anchorEle: [node, start] };
    }
  }
  const r = await call({ type: 'loops', req });
  if (!r.ok) throw new Error((r as { error: string }).error);
  return r.type === 'loops' ? r.answer : { loops: [], why: 'nothing', ms: 0 };
}

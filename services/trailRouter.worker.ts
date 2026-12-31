// Worker del calcolo dei percorsi senza rete: tiene in memoria la rete dei sentieri e risponde
// alle richieste di percorso senza bloccare la mappa.
import { parseTrailGraph, routeStops, type RouteResult, type TrailGraph, type TrailProfile } from './trailGraph';
import { matchTrack, type MatchResult } from './trackMatch';
import { generateLoops, loopAnchor, type LoopAnswer, type LoopRequest } from './loopGenerator';
import { generateTrips } from './tripGenerator';

export type TrailRouterRequest =
  | { id: number; type: 'load'; url?: string; buffer?: ArrayBuffer; gzip: boolean }
  | { id: number; type: 'route'; points: [number, number][]; profile: TrailProfile }
  | { id: number; type: 'match'; points: [number, number][] }
  | { id: number; type: 'anchor'; req: LoopRequest }
  | { id: number; type: 'loops'; req: LoopRequest };

export type TrailRouterResponse =
  | { id: number; ok: true; type: 'load'; nodes: number; edges: number; ms: number }
  | { id: number; ok: true; type: 'route'; legs: (RouteResult | null)[]; snapped: ([number, number] | null)[]; ms: number }
  | { id: number; ok: true; type: 'match'; result: MatchResult | null; ms: number }
  | { id: number; ok: true; type: 'anchor'; at: ReturnType<typeof loopAnchor> }
  | { id: number; ok: true; type: 'loops'; answer: LoopAnswer }
  | { id: number; ok: false; error: string };

let graph: TrailGraph | null = null;

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

self.onmessage = async (ev: MessageEvent<TrailRouterRequest>) => {
  const req = ev.data;
  const t0 = performance.now();
  try {
    if (req.type === 'load') {
      let buf = req.buffer ?? await (await fetch(req.url!)).arrayBuffer();
      if (req.gzip) buf = await gunzip(buf);
      graph = parseTrailGraph(buf);
      const res: TrailRouterResponse = { id: req.id, ok: true, type: 'load', nodes: graph.n, edges: graph.e, ms: performance.now() - t0 };
      (self as any).postMessage(res);
      return;
    }
    if (!graph) throw new Error('Rete dei sentieri non caricata');
    if (req.type === 'match') {
      const res: TrailRouterResponse = { id: req.id, ok: true, type: 'match', result: matchTrack(graph, req.points), ms: performance.now() - t0 };
      (self as any).postMessage(res);
      return;
    }
    if (req.type === 'anchor') {
      const res: TrailRouterResponse = { id: req.id, ok: true, type: 'anchor', at: loopAnchor(graph, req.req) };
      (self as any).postMessage(res);
      return;
    }
    if (req.type === 'loops') {
      const res: TrailRouterResponse = { id: req.id, ok: true, type: 'loops', answer: ((req.req.days ?? 1) > 1 ? generateTrips : generateLoops)(graph, req.req) };
      (self as any).postMessage(res);
      return;
    }
    const { snaps, legs } = routeStops(graph, req.points, req.profile);
    const res: TrailRouterResponse = {
      id: req.id, ok: true, type: 'route', legs,
      snapped: snaps.map(s => (s ? [s.lat, s.lon] : null)), ms: performance.now() - t0,
    };
    (self as any).postMessage(res);
  } catch (e: any) {
    (self as any).postMessage({ id: req.id, ok: false, error: String(e?.message || e) } satisfies TrailRouterResponse);
  }
};

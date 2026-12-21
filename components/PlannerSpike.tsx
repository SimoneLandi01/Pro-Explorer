// Prova del nuovo planner sulla mappa MapLibre: si tocca la mappa per aggiungere tappe, le tappe si
// trascinano, il percorso segue i sentieri anche senza rete (rete dei sentieri nel worker).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as maplibregl from 'maplibre-gl';
import { readTrailGraphFile } from '../services/offlineVectorStore';
import type { TrailRouterRequest, TrailRouterResponse } from '../services/trailRouter.worker';
import { attrKind, attrSac, attrSurface, KIND_NAMES, SURFACE_NAMES, type RouteResult, type TrailProfile } from '../services/trailGraph';
import { fmtNum } from '../utils/poiText.ts';


type Req = TrailRouterRequest extends infer T ? (T extends unknown ? Omit<T, 'id'> : never) : never;
type Stats = { lengthM: number; upM: number; downM: number; seconds: number; ms: number; parts: RouteResult['parts']; missing: number };

function useRouter() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: TrailRouterResponse) => void>());
  const nextId = useRef(1);
  useEffect(() => {
    const w = new Worker(new URL('../services/trailRouter.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<TrailRouterResponse>) => { pending.current.get(ev.data.id)?.(ev.data); pending.current.delete(ev.data.id); };
    worker.current = w;
    return () => w.terminate();
  }, []);
  return (req: Req) => new Promise<TrailRouterResponse>(resolve => {
    const id = nextId.current++;
    pending.current.set(id, resolve);
    worker.current!.postMessage({ ...req, id });
  });
}

const fmtTime = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const fmtLen = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${fmtNum((m / 1000), 1)} km`);

export default function PlannerSpike({ map }: { map: maplibregl.Map }) {
  const call = useRouter();
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState<string>('');
  const [points, setPoints] = useState<[number, number][]>([]);
  const [history, setHistory] = useState<[number, number][][]>([]);
  const [profile, setProfile] = useState<TrailProfile>('hike');
  const [stats, setStats] = useState<Stats | null>(null);
  const [open, setOpen] = useState(false);
  const markers = useRef<maplibregl.Marker[]>([]);
  const activeRef = useRef(active);
  activeRef.current = active;

  // carica la rete al primo uso
  useEffect(() => {
    if (!active || ready) return;
    setReady('Carico la rete dei sentieri…');
    readTrailGraphFile().then(buffer => {
      if (!buffer) { setReady('Manca la rete dei sentieri: scaricala dal Centro Mappe Offline.'); return null; }
      return call({ type: 'load', buffer, gzip: true });
    }).then(r => {
      if (!r) return;
      setReady(r.ok && r.type === 'load' ? `Rete pronta: ${r.edges.toLocaleString('it')} tratti in ${Math.round(r.ms)} ms` : `Errore: ${(r as any).error}`);
    });
  }, [active]);

  // livello della linea
  useEffect(() => {
    if (map.getSource('plan')) return;
    map.addSource('plan', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'plan-casing', type: 'line', source: 'plan', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8 } });
    map.addLayer({ id: 'plan-line', type: 'line', source: 'plan', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1d4ed8', 'line-width': 4.5 } });
    map.addLayer({ id: 'plan-gap', type: 'line', source: 'plan', filter: ['==', ['get', 'gap'], true], paint: { 'line-color': '#dc2626', 'line-width': 3, 'line-dasharray': [2, 2] } });
  }, [map]);

  // tocco sulla mappa = nuova tappa
  useEffect(() => {
    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (!activeRef.current) return;
      setPoints(p => { setHistory(h => [...h, p]); return [...p, [e.lngLat.lat, e.lngLat.lng]]; });
    };
    map.on('click', onClick);
    return () => { map.off('click', onClick); };
  }, [map]);

  // tappe trascinabili
  useEffect(() => {
    markers.current.forEach(m => m.remove());
    markers.current = points.map(([la, lo], i) => {
      const el = document.createElement('div');
      const last = i === points.length - 1 && i > 0;
      el.style.cssText = `width:26px;height:26px;border-radius:13px;border:3px solid #fff;box-shadow:0 1px 4px #0006;display:flex;align-items:center;justify-content:center;color:#fff;font:700 12px sans-serif;background:${i === 0 ? '#16a34a' : last ? '#ea580c' : '#1d4ed8'}`;
      el.textContent = i === 0 ? 'A' : last ? 'B' : String(i);
      const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat([lo, la]).addTo(map);
      m.on('dragend', () => {
        const ll = m.getLngLat();
        setPoints(p => { setHistory(h => [...h, p]); const n = [...p]; n[i] = [ll.lat, ll.lng]; return n; });
      });
      return m;
    });
  }, [points, map]);

  // ricalcolo del percorso
  useEffect(() => {
    const src = map.getSource('plan') as maplibregl.GeoJSONSource | undefined;
    if (points.length < 2) { src?.setData({ type: 'FeatureCollection', features: [] }); setStats(null); return; }
    let cancelled = false;
    call({ type: 'route', points, profile }).then(r => {
      if (cancelled || !r.ok || r.type !== 'route') return;
      const features: GeoJSON.Feature[] = [];
      const s: Stats = { lengthM: 0, upM: 0, downM: 0, seconds: 0, ms: r.ms, parts: [], missing: 0 };
      r.legs.forEach((leg, i) => {
        if (leg) {
          features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: leg.coords.map(([la, lo]) => [lo, la]) } });
          s.lengthM += leg.lengthM; s.upM += leg.upM; s.downM += leg.downM; s.seconds += leg.seconds; s.parts.push(...leg.parts);
        } else {
          s.missing++;
          features.push({ type: 'Feature', properties: { gap: true }, geometry: { type: 'LineString', coordinates: [points[i], points[i + 1]].map(([la, lo]) => [lo, la]) } });
        }
      });
      src?.setData({ type: 'FeatureCollection', features });
      setStats(s);
    });
    return () => { cancelled = true; };
  }, [points, profile, ready]);

  const undo = () => { setHistory(h => { if (!h.length) return h; setPoints(h[h.length - 1]); return h.slice(0, -1); }); };

  const sum = (key: (a: number) => number, names: string[]) => {
    const tot = new Map<string, number>();
    for (const p of stats?.parts ?? []) { const k = names[key(p.attr)] ?? '?'; tot.set(k, (tot.get(k) ?? 0) + p.lengthM); }
    return [...tot].sort((a, b) => b[1] - a[1]);
  };
  const sacMax = Math.max(0, ...(stats?.parts ?? []).map(p => attrSac(p.attr)));
  const refsUsed = [...new Set((stats?.parts ?? []).map(p => p.ref).filter(Boolean))];

  const btn: CSSProperties = { padding: '10px 14px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700, border: 0 };
  if (!active) return <button onClick={() => setActive(true)} style={{ ...btn, position: 'absolute', left: 210, top: 12, zIndex: 5 }}>Pianifica</button>;

  return (
    <>
      <div style={{ position: 'absolute', left: 12, top: 64, zIndex: 5, display: 'flex', gap: 8, flexWrap: 'wrap', right: 70 }}>
        <button onClick={undo} style={btn}>Annulla</button>
        <button onClick={() => { setHistory(h => [...h, points]); setPoints([]); }} style={btn}>Cancella</button>
        <button onClick={() => setProfile(p => (p === 'hike' ? 'alpine' : 'hike'))} style={btn}>{profile === 'hike' ? 'Escursionismo' : 'Alpinismo'}</button>
        <button onClick={() => { setActive(false); setPoints([]); }} style={btn}>Chiudi</button>
      </div>
      <div onClick={() => setOpen(o => !o)} style={{ position: 'absolute', left: 8, right: 8, bottom: 8, zIndex: 6, background: '#18181bf2', color: '#fff', borderRadius: 16, padding: 12, font: '14px sans-serif' }}>
        {!stats ? (
          <div>{ready}<br />Tocca la mappa per mettere la partenza e le tappe.</div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 17 }}>
              <span>{fmtLen(stats.lengthM)}</span><span>{fmtTime(stats.seconds)}</span><span>↑ {Math.round(stats.upM)} m</span><span>↓ {Math.round(stats.downM)} m</span>
            </div>
            {stats.missing > 0 && <div style={{ color: '#fca5a5', marginTop: 6 }}>Un tratto è lontano dai sentieri: avvicina la tappa a un sentiero.</div>}
            {open && (
              <div style={{ marginTop: 8, lineHeight: 1.5 }}>
                <div><b>Tipo:</b> {sum(attrKind, KIND_NAMES).map(([k, v]) => `${k} ${fmtLen(v)}`).join(' · ')}</div>
                <div><b>Fondo:</b> {sum(attrSurface, SURFACE_NAMES).map(([k, v]) => `${k} ${fmtLen(v)}`).join(' · ')}</div>
                <div><b>Grado massimo:</b> {sacMax ? `T${sacMax}` : 'non indicato'}{refsUsed.length ? ` · Sentieri ${refsUsed.slice(0, 8).join(', ')}` : ''}</div>
                <div style={{ opacity: 0.6, fontSize: 12 }}>Calcolato nel telefono in {Math.round(stats.ms)} ms</div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

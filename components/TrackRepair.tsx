// «Ripara»: anteprima della traccia riportata sui sentieri, sulla mappa insieme all'originale. Si applica solo a conferma.
import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { LoadedTrack } from '../services/trackTypes.ts';
import type { MatchResult } from '../services/trackMatch.ts';
import { buildTrack, repairedPoints } from '../services/trackEdit.ts';
import { matchOnTrailGraph } from '../services/trailRouting.ts';
import { OVERLAY, featureCollection, lineFeature, setOverlayData } from '../services/mainMap.ts';
import { fmtNum } from '../utils/poiText.ts';

interface TrackRepairProps {
  track: LoadedTrack;
  /** solo una parte: indici in `latlngs` */
  range: [number, number] | null;
  speeds: { horizKmh: number; ascentMh: number };
  mapRef: { current: any };
  onReplace: (t: LoadedTrack, message: string) => void;
  onClose: () => void;
}

const BUTTON = 'min-h-11 flex-1 rounded-xl text-xs font-bold';

/** Pezzi continui di linea, sui sentieri o fuori, per la mappa. */
export function repairLines(m: MatchResult): { onTrail: boolean; line: [number, number][] }[] {
  const out: { onTrail: boolean; line: [number, number][] }[] = [];
  m.points.forEach((p, i) => {
    const prev = m.points[i - 1];
    if (!prev) return;
    const onTrail = prev.onTrail && p.onTrail, last = out[out.length - 1];
    if (last?.onTrail === onTrail) last.line.push([p.lat, p.lng]);
    else out.push({ onTrail, line: [[prev.lat, prev.lng], [p.lat, p.lng]] });
  });
  return out;
}

export default function TrackRepair({ track, range, speeds, mapRef, onReplace, onClose }: TrackRepairProps) {
  const [state, setState] = useState<MatchResult | 'work' | 'no-network' | 'error' | 'no-trails'>('work');
  const [from, to] = range ?? [0, track.latlngs.length - 1];
  const ready = typeof state === 'object' ? state : null;

  useEffect(() => {
    let stale = false;
    setState('work');
    matchOnTrailGraph(track.latlngs.slice(from, to + 1))
      .then(r => { if (!stale) setState(r === 'no-network' ? r : r && r.onM > 50 ? r : 'no-trails'); })
      .catch(() => { if (!stale) setState('error'); });
    return () => { stale = true; };
  }, [track.id, track.latlngs, from, to]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    setOverlayData(map, OVERLAY.repair, featureCollection(repairLines(ready).map(l => lineFeature(l.line, { onTrail: l.onTrail }))));
    return () => setOverlayData(map, OVERLAY.repair, featureCollection([]));
  }, [ready]);

  const apply = () => {
    if (!ready) return;
    const next = buildTrack(track, repairedPoints(track, ready, from, to), speeds);
    // L'originale vero, anche dopo più riparazioni
    onReplace({ ...next, beforeRepair: track.beforeRepair ?? track }, 'Traccia riportata sui sentieri');
    onClose();
  };
  const km = (m: number) => `${fmtNum(m / 1000, 1)} km`;

  return (
    <div data-track-repair={ready ? 'ready' : state} className="space-y-2 rounded-xl border border-zinc-700 bg-zinc-800/60 px-3 py-2 text-[13px] leading-snug text-zinc-200">
      {state === 'work' && <p className="flex items-center gap-2"><Loader2 size={16} className="shrink-0 animate-spin text-orange-400" /> Cerco i sentieri giusti…</p>}
      {state === 'no-network' && <p>Serve la rete dei sentieri: scarica «Rete sentieri» dal Centro Mappe, poi funziona anche senza rete.</p>}
      {state === 'no-trails' && <p>Vicino a {range ? 'questo tratto' : 'questa traccia'} non ci sono sentieri conosciuti: resta com'è.</p>}
      {state === 'error' && <p>Il calcolo non è riuscito. La traccia non è cambiata.</p>}
      {ready && (
        <p>{ready.medianShift < 1.5 && ready.maxShift < 12 ? 'Segue già bene i sentieri. ' : ''}
            <b className="text-emerald-400">Verde:</b> {km(ready.onM)} sui sentieri, spostati di solito di {Math.max(1, Math.round(ready.medianShift))} m, al massimo {Math.round(ready.maxShift)} m.
            {ready.offM > 50 && <> <b className="text-emerald-400">Tratteggiato:</b> {km(ready.offM)} come prima: lì la mappa non ha un sentiero vicino.</>}</p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className={`${BUTTON} border border-zinc-700 bg-zinc-800 text-zinc-100 active:bg-zinc-700`}>{ready ? 'Tieni l\'originale' : 'Chiudi'}</button>
        {ready && <button type="button" onClick={apply} className={`${BUTTON} bg-orange-600 text-white active:bg-orange-700`}>Usa quella verde</button>}
      </div>
    </div>
  );
}

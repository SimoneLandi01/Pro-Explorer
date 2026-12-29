// Modifica della traccia GPX scelta: ripara sui sentieri, inverti, taglia nel punto del profilo, unisci a un'altra, modifica i
// punti nel pianificatore.
import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Scissors, Link2, PenLine, Undo2, Footprints } from 'lucide-react';
import TrackRepair from './TrackRepair.tsx';
import { INFO_CORNER, InfoButton } from './PanelUi.tsx';
import type { LoadedTrack } from '../services/trackTypes.ts';
import { buildTrack, cutPoints, fullIndexOfPoint, joinedPoints, reversedPoints } from '../services/trackEdit.ts';
import { mergeWaypoints } from '../services/trackWaypoints.ts';
import { fmtNum } from '../utils/poiText.ts';

export type TrackEditMode = null | 'cut' | 'join' | 'repair';

export interface TrackEditBarProps {
  track: LoadedTrack;
  tracks: LoadedTrack[];
  hoveredIndex: number | null;
  speeds: { horizKmh: number; ascentMh: number };
  canUndo: boolean;
  onReplace: (t: LoadedTrack, message: string) => void;
  onUndo: () => void;
  onEditInPlanner: () => void;
  /** Taglia, unisci o ripara in corso: App nasconde gli altri pulsanti (A4.4) */
  onModeChange?: (mode: TrackEditMode) => void;
  mapRef: { current: any };
  /** I due punti a confronto sul profilo, se ci sono: «Ripara» vale solo per quel tratto */
  pair: [number, number] | null;
  /** Cambia valore per far uscire dal lavoro in corso (taglia/unisci) */
  exitKey?: number;
}

export default function TrackEditBar({ track, tracks, hoveredIndex, speeds, canUndo, onReplace, onUndo, onEditInPlanner, onModeChange, exitKey, mapRef, pair }: TrackEditBarProps) {
  const [mode, setMode] = useState<TrackEditMode>(null);
  const [repairRange, setRepairRange] = useState<[number, number] | null>(null);
  const [cutIndex, setCutIndex] = useState<number | null>(null);
  // Il punto del taglio è l'ultimo toccato sul profilo
  useEffect(() => { if (mode === 'cut' && hoveredIndex != null) setCutIndex(hoveredIndex); }, [mode, hoveredIndex]);
  useEffect(() => { setMode(null); setCutIndex(null); }, [track.id]);
  useEffect(() => { onModeChange?.(mode); }, [mode]);
  useEffect(() => () => onModeChange?.(null), []);
  useEffect(() => { if (exitKey) { setMode(null); setCutIndex(null); } }, [exitKey]);

  const others = tracks.filter(t => t.id !== track.id);
  const btn = 'flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg border text-[10px] font-bold';
  const idle = 'bg-zinc-900 border-zinc-700 text-zinc-300 active:bg-zinc-800';
  const on = 'bg-orange-500/15 border-orange-500/60 text-orange-300';
  const cell = 'relative flex flex-1';
  const cutKm = cutIndex != null ? track.points[cutIndex]?.dist : undefined;

  const cut = (keep: 'start' | 'end') => {
    if (cutIndex == null) return;
    const pts = cutPoints(track, cutIndex, keep);
    if (!pts) return;
    onReplace(buildTrack(track, pts, speeds), keep === 'start' ? 'Tenuto l\'inizio della traccia' : 'Tenuta la fine della traccia');
    setMode(null);
    setCutIndex(null);
  };

  const startRepair = () => {
    const ends = pair ? pair.map(i => fullIndexOfPoint(track, i)).sort((a, b) => a - b) : null;
    setRepairRange(ends && ends[1] > ends[0] ? [ends[0], ends[1]] : null);
    setMode('repair');
  };
  if (mode === 'repair') return <TrackRepair {...{ track, range: repairRange, speeds, mapRef, onReplace }} onClose={() => setMode(null)} />;

  return (
    <div data-tour="track-edit" className="space-y-1.5">
      {/* Due righe da tre: solo così accanto a «Ripara» e «Punti» c'è posto per la «i». Mentre si taglia o si unisce una riga
          sola senza «i»: a scheda ridotta il profilo da toccare deve restare in vista */}
      <div className={mode ? 'flex gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
        <div className={cell}>
          <button type="button" data-tour="track-repair" className={`${btn} ${idle}`} onClick={startRepair}>
            <Footprints size={15} /> Ripara
          </button>
          {!mode && <InfoButton id="repair" className={INFO_CORNER} />}
        </div>
        <button type="button" className={`${btn} ${idle}`}
          onClick={() => { setMode(null); onReplace(buildTrack(track, reversedPoints(track), speeds), 'Traccia invertita'); }}>
          <ArrowLeftRight size={15} /> Inverti
        </button>
        <button type="button" className={`${btn} ${mode === 'cut' ? on : idle}`} onClick={() => { setMode(m => (m === 'cut' ? null : 'cut')); setCutIndex(null); }}>
          <Scissors size={15} /> Taglia
        </button>
        <button type="button" className={`${btn} ${mode === 'join' ? on : idle} disabled:opacity-40`} disabled={!others.length}
          onClick={() => setMode(m => (m === 'join' ? null : 'join'))}>
          <Link2 size={15} /> Unisci
        </button>
        <div className={cell}>
          <button type="button" className={`${btn} ${idle}`} onClick={onEditInPlanner}>
            <PenLine size={15} /> Punti
          </button>
          {!mode && <InfoButton id="editPoints" className={INFO_CORNER} />}
        </div>
        <button type="button" className={`${btn} ${idle} disabled:opacity-40`} disabled={!canUndo} onClick={onUndo}>
          <Undo2 size={15} /> Annulla
        </button>
      </div>

      {mode === 'cut' && (
        <div className="rounded-lg border border-orange-500/40 bg-orange-950/30 px-2.5 py-2 text-[11px] text-orange-100 space-y-1.5">
          {cutKm == null ? (
            <div>Tocca il profilo qui sotto nel punto dove tagliare.</div>
          ) : (
            <>
              <div>Taglio a <b>{fmtNum(cutKm, 2)} km</b> (punto sul profilo e sulla mappa).</div>
              <div className="flex gap-1.5">
                <button type="button" className="flex-1 py-1.5 rounded-md bg-orange-600 text-white font-bold" onClick={() => cut('start')}>Tieni l'inizio</button>
                <button type="button" className="flex-1 py-1.5 rounded-md bg-orange-600 text-white font-bold" onClick={() => cut('end')}>Tieni la fine</button>
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'join' && (
        <div className="rounded-lg border border-orange-500/40 bg-orange-950/30 px-2.5 py-2 text-[11px] text-orange-100 space-y-1">
          <div>Scegli la traccia da mettere in coda (viene girata se serve):</div>
          {others.map(o => (
            <button key={o.id} type="button" className="w-full text-left px-2 py-1.5 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100 font-bold truncate"
              onClick={() => {
                const j = joinedPoints(track, o);
                const gap = j.gapKm > 0.05 ? ` (salto di ${Math.round(j.gapKm * 1000)} m in linea retta)` : '';
                onReplace({ ...buildTrack(track, j.points, speeds, `${track.name} + ${o.name}`), waypoints: mergeWaypoints(track.waypoints, o.waypoints) }, `Tracce unite${gap}`);
                setMode(null);
              }}>
              {o.name} · {fmtNum(o.stats.totalDistance, 1)} km
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

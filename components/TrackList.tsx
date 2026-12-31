// Elenco dei percorsi caricati: lo stesso nel menu Percorsi e in Impostazioni › I miei percorsi.
import { useEffect, useState } from 'react';
import { BarChart3, Eye, EyeOff, FileUp, Plus, Trash2 } from 'lucide-react';
import type { LoadedTrack } from '../services/trackTypes.ts';
import { elesUnknown } from '../services/trackEdit.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';

export interface TrackListProps {
  tracks: LoadedTrack[];
  /** Inquadra il percorso sulla mappa */
  onShow: (track: LoadedTrack) => void;
  /** Apre la scheda con profilo e statistiche */
  onStats: (track: LoadedTrack) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onLoad: () => void;
  /** Pagina intera: distanza, salita e tempo sotto il nome, pulsanti alti 44 con la scritta */
  roomy?: boolean;
}

/** Salita da mostrare: come nella scheda della traccia, un file senza quote non ha una salita di 0 metri */
export const climbText = (track: LoadedTrack): string =>
  track.stats.elevationUnknown || (!track.stats.elevationGain && elesUnknown(track)) ? '–' : `+${Math.round(track.stats.elevationGain)}`;

export default function TrackList({ tracks, onShow, onStats, onToggle, onRemove, onLoad, roomy }: TrackListProps) {
  // «Rimuovi» chiede un secondo tocco, come «Svuota Database Locale» (difetto 143)
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEffect(() => {
    if (!confirmId) return;
    const t = setTimeout(() => setConfirmId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmId]);
  if (tracks.length === 0) return (
    <div className="text-center p-4 border border-dashed border-zinc-700 rounded-xl bg-zinc-800/30">
      <p className="text-xs text-zinc-400 mb-3">Nessuna traccia caricata.</p>
      <button type="button" onClick={onLoad} className={`w-full ${roomy ? 'touch min-h-9' : 'py-2'} bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer`}>
        <FileUp size={14} /> Carica GPX
      </button>
    </div>
  );
  return (
    <div data-track-list className="space-y-2">
      {tracks.map(track => {
        const actions = [
          { title: track.hidden ? 'Mostra traccia sulla mappa' : 'Nascondi traccia dalla mappa', label: track.hidden ? 'Mostra' : 'Nascondi', Icon: track.hidden ? EyeOff : Eye, color: track.hidden ? 'text-zinc-500 hover:text-zinc-300' : 'text-emerald-400 hover:text-emerald-400', run: () => onToggle(track.id) },
          { title: 'Statistiche', label: 'Statistiche', Icon: BarChart3, color: 'text-zinc-400 hover:text-white', run: () => onStats(track) },
          { title: 'Rimuovi', label: 'Rimuovi', Icon: Trash2, color: 'text-zinc-400 hover:text-red-400', run: () => setConfirmId(track.id) },
        ];
        return (
          <div key={track.id} className={`bg-zinc-800 rounded-xl border transition-opacity ${roomy ? '' : 'flex items-center justify-between gap-2 p-2.5'} ${track.hidden ? 'border-zinc-800 opacity-60' : 'border-zinc-700'}`}>
            <button type="button" onClick={() => onShow(track)} className={`min-w-0 text-left flex items-center gap-2 group cursor-pointer hover:bg-zinc-700/50 rounded-md transition-colors ${roomy ? 'w-full min-h-14 px-3 py-2' : 'flex-1 p-1 -ml-1'}`}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: track.color }} />
              <span className="block min-w-0 w-full">
                <span className="block overflow-x-auto hide-scrollbar whitespace-nowrap mask-linear-fade">
                  <span className={`${roomy ? 'text-sm' : 'text-xs'} font-bold transition-colors ${track.hidden ? 'line-through text-zinc-500' : 'text-zinc-200 group-hover:text-white'}`}>{track.name}</span>
                </span>
                {roomy && (
                  <span className="block text-xs text-zinc-400">
                    {fmtNum(track.stats.totalDistance)} km · <span className="text-orange-400">{climbText(track)} m</span>
                    {!!track.stats.totalTimeSeconds && ` · ${fmtDuration(track.stats.totalTimeSeconds / 60)}`}
                  </span>
                )}
              </span>
            </button>
            {confirmId === track.id ? (
              <button type="button" onClick={() => { setConfirmId(null); onRemove(track.id); }} className={`flex min-h-11 items-center justify-center gap-1.5 bg-red-600 text-xs font-bold text-white active:bg-red-500 cursor-pointer ${roomy ? 'w-full rounded-b-xl' : '-my-2 shrink-0 rounded-xl px-2.5'}`}>
                <Trash2 size={16} /> {roomy ? 'Tocca di nuovo per rimuoverla' : 'Conferma'}
              </button>
            ) : (
            <div className={roomy ? 'grid grid-cols-3 divide-x divide-zinc-700 border-t border-zinc-700' : 'flex items-center gap-0.5'}>
              {actions.map(({ title, label, Icon, color, run }) => (
                <button key={label} type="button" title={title} onClick={run} className={`${color} transition-colors cursor-pointer ${roomy ? 'flex min-h-11 items-center justify-center gap-1.5 text-xs font-bold active:bg-zinc-700' : 'p-1.5 hover:bg-zinc-700 rounded-md shrink-0'}`}>
                  <Icon size={16} />{roomy && label}
                </button>
              ))}
            </div>
            )}
          </div>
        );
      })}
      <button type="button" onClick={onLoad} className={`w-full ${roomy ? 'touch min-h-9' : 'py-2'} border border-zinc-700 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer`}>
        <Plus size={12} /> Aggiungi traccia GPX ({tracks.length} {tracks.length === 1 ? 'caricata' : 'caricate'})
      </button>
    </div>
  );
}

// Velocità in piano, salita e discesa: le stesse nel profilo e nei preset sport.
import SafeRange from './SafeRange.tsx';
import { fmtNum } from '../utils/poiText.ts';
import type { SportPace } from '../services/sportPresets.ts';

type Speeds = Omit<SportPace, 'pacePreset'>;

export default function PaceSliders({ pace, onChange }: { pace: Speeds; onChange: (v: Partial<Speeds>) => void }) {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-zinc-400 font-medium">Velocità Orizzontale su Sentiero</span>
          <span className="font-mono font-bold text-orange-400">
            {fmtNum(pace.horizSpeedKmh)} km/h
          </span>
        </div>
        <SafeRange
          min="2.0"
          max="8.0"
          step="0.5"
          value={pace.horizSpeedKmh}
          onValueChange={v => onChange({ horizSpeedKmh: v })}
          className="w-full h-1.5 bg-zinc-800 rounded-xl appearance-none cursor-pointer accent-orange-500"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-zinc-400 font-medium">Velocità Verticale Salita (VAM)</span>
          <span className="font-mono font-bold text-orange-400">
            +{pace.ascentSpeedMh} m/h
          </span>
        </div>
        <SafeRange
          min="200"
          max="900"
          step="25"
          value={pace.ascentSpeedMh}
          onValueChange={v => onChange({ ascentSpeedMh: v })}
          className="w-full h-1.5 bg-zinc-800 rounded-xl appearance-none cursor-pointer accent-orange-500"
        />
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-zinc-400 font-medium">Velocità Verticale Discesa</span>
          <span className="font-mono font-bold text-sky-400">
            -{pace.descentSpeedMh} m/h
          </span>
        </div>
        <SafeRange
          min="300"
          max="1000"
          step="50"
          value={pace.descentSpeedMh}
          onValueChange={v => onChange({ descentSpeedMh: v })}
          className="w-full h-1.5 bg-zinc-800 rounded-xl appearance-none cursor-pointer accent-sky-500"
        />
      </div>
    </div>
  );
}

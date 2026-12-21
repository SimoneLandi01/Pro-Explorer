// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Navigation, X } from 'lucide-react';
import { toMapZoom, getAppZoom } from '../services/mainMap.ts';
import { computeCaiWalkingEstimate } from '../utils/geo.ts';
import { fmtNum } from '../utils/poiText.ts';

export interface TargetLockCardProps {
  currentStatsTrack: any;
  inspectedLocation: any;
  mapRef: any;
  mapViewState: any;
  setTargetLock: any;
  showToast: (msg: string) => void;
  targetLock: any;
  userHeading: any;
  userLocation: any;
  userSettings: any;
}

export default function TargetLockCard(props: TargetLockCardProps) {
  const { currentStatsTrack, inspectedLocation, mapRef, mapViewState, setTargetLock, showToast, targetLock, userHeading, userLocation, userSettings } = props;
  return (
    <>
      {targetLock && (() => {
            const hasCustomOrigin = targetLock.originLat !== undefined && targetLock.originLng !== undefined;
            const origin = hasCustomOrigin
              ? { lat: targetLock.originLat!, lng: targetLock.originLng! }
              : userLocation || mapViewState.current.center;
            const liveInspectedOriginAlt =
              hasCustomOrigin &&
              inspectedLocation &&
              inspectedLocation.lat === targetLock.originLat &&
              inspectedLocation.lng === targetLock.originLng
                ? inspectedLocation.altitude
                : null;
            const originAlt = hasCustomOrigin
              ? (targetLock.originAltitude ?? liveInspectedOriginAlt ?? (currentStatsTrack?.points?.[0]?.ele || 1200))
              : (currentStatsTrack?.points?.[0]?.ele || 1200);
            const cai = computeCaiWalkingEstimate(
              origin.lat,
              origin.lng,
              originAlt,
              targetLock.lat,
              targetLock.lng,
              targetLock.altitude || originAlt,
              userSettings
            );
            const relAngle = (cai.bearingDeg - userHeading + 360) % 360;
            return (
              <div className="relative z-[2900] pointer-events-auto mx-auto w-full max-w-md bg-zinc-950/95 backdrop-blur-md border border-cyan-500/50 rounded-2xl px-3 py-2 shadow-2xl flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2">
                <button
                  onClick={() => {
                    if (mapRef.current) {
                      mapRef.current.flyTo({ center: [targetLock.lng, targetLock.lat], zoom: toMapZoom(Math.max(getAppZoom(mapRef.current), 14)), duration: 800 });
                    }
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                  title="Centra mappa sulla destinazione bloccata"
                >
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                    <Navigation
                      size={15}
                      style={{ transform: `rotate(${relAngle}deg)` }}
                      className="transition-transform duration-200"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        TARGET
                      </span>
                      <span className="text-xs font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                        {targetLock.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-300 mt-0.5 flex-wrap">
                      <span className="text-cyan-400 font-bold">
                        {cai.linearDistKm < 1 ? `${Math.round(cai.linearDistKm * 1000)} m` : `${fmtNum(cai.linearDistKm, 1)} km`}
                      </span>
                      <span>•</span>
                      <span>{cai.bearingDeg}° {cai.bearingCardinal}</span>
                      {targetLock.altitude ? (
                        <>
                          <span>•</span>
                          <span className={cai.deltaH >= 0 ? 'text-emerald-400' : 'text-orange-400'}>
                            {cai.deltaH >= 0 ? `+${cai.deltaH} m` : `${cai.deltaH} m`}
                          </span>
                        </>
                      ) : null}
                      <span>•</span>
                      <span className="text-zinc-400">CAI ~{cai.caiTimeFormatted}</span>
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => {
                    setTargetLock(null);
                    showToast("Target Lock disattivato");
                  }}
                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 shrink-0 cursor-pointer"
                  title="Sblocca Target"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })()}
    </>
  );
}

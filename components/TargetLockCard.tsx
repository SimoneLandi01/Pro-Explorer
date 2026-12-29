// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { useEffect, useState } from 'react';
import { Navigation } from 'lucide-react';
import { fetchAltitudeForCoordinate } from '../services/osmService.ts';
import { CloseButton, InfoButton } from './PanelUi.tsx';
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
  const { inspectedLocation, mapRef, mapViewState, setTargetLock, showToast, targetLock, userHeading, userLocation, userSettings } = props;
  // Quota di partenza: dal rilievo nel punto vero (prima era l'inizio dell'ultima traccia, o 1200 m fissi)
  const from = !targetLock ? null : targetLock.originLat !== undefined && targetLock.originLng !== undefined
    ? { lat: targetLock.originLat, lng: targetLock.originLng } : userLocation || mapViewState.current.center;
  const fromKey = from ? `${from.lat.toFixed(4)},${from.lng.toFixed(4)}` : '';
  const [fromAlt, setFromAlt] = useState<{ lat: number; lng: number; alt: number | null } | null>(null);
  useEffect(() => {
    if (!from) return;
    let live = true;
    fetchAltitudeForCoordinate(from.lat, from.lng).then(alt => { if (live) setFromAlt({ lat: from.lat, lng: from.lng, alt }); }).catch(() => {});
    return () => { live = false; };
  }, [fromKey]);
  // Camminando si tiene la quota di pochi passi prima mentre arriva la nuova; da più lontano no
  const nearAlt = fromAlt && from && Math.hypot(fromAlt.lat - from.lat, fromAlt.lng - from.lng) < 0.001 ? fromAlt.alt : null;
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
            const knownOriginAlt: number | null = (hasCustomOrigin ? targetLock.originAltitude ?? liveInspectedOriginAlt : null) ?? nearAlt;
            // Senza le due quote niente dislivello: il tempo vale solo per la distanza
            const heights = knownOriginAlt !== null && !!targetLock.altitude;
            const originAlt = heights ? knownOriginAlt! : 0;
            const cai = computeCaiWalkingEstimate(
              origin.lat,
              origin.lng,
              originAlt,
              targetLock.lat,
              targetLock.lng,
              heights ? targetLock.altitude : originAlt,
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
                      <span className="text-base font-bold text-zinc-100 truncate group-hover:text-cyan-300 transition-colors">
                        {targetLock.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-300 mt-0.5 flex-wrap">
                      <span className="text-cyan-400 font-bold">
                        {cai.linearDistKm < 1 ? `${Math.round(cai.linearDistKm * 1000)} m` : `${fmtNum(cai.linearDistKm, 1)} km`}
                      </span>
                      <span>•</span>
                      <span>{cai.bearingDeg}° {cai.bearingCardinal}</span>
                      {heights ? (
                        <>
                          <span>•</span>
                          <span className={cai.deltaH >= 0 ? 'text-orange-400' : 'text-sky-400'}>
                            {cai.deltaH >= 0 ? `+${cai.deltaH} m` : `${cai.deltaH} m`}
                          </span>
                        </>
                      ) : null}
                      <span>•</span>
                      <span className="text-zinc-400">CAI ~{cai.caiTimeFormatted}</span>
                    </div>
                  </div>
                </button>
                <InfoButton id="target" className="-my-1 -mr-3" />
                <CloseButton label="Togli destinazione" className="-my-1 -mr-2" onClick={() => {
                  setTargetLock(null);
                  showToast('Destinazione tolta');
                }} />
              </div>
            );
          })()}
    </>
  );
}

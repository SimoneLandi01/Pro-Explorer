// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Loader2, X, Play, Pause } from 'lucide-react';

export interface WeatherMapStripProps {
  currentFrameIndex: any;
  isRadarLoading: any;
  isRadarPlaying: any;
  isTrackPanelOpen: any;
  radarFrames: any;
  setCurrentFrameIndex: any;
  setIsRadarPlaying: any;
  setWeatherOverlayActive: any;
  viewMode: any;
  weatherOverlayActive: any;
}

export default function WeatherMapStrip(props: WeatherMapStripProps) {
  const { currentFrameIndex, isRadarLoading, isRadarPlaying, isTrackPanelOpen, radarFrames, setCurrentFrameIndex, setIsRadarPlaying, setWeatherOverlayActive, viewMode, weatherOverlayActive } = props;
  return (
    <>
      {viewMode === 'map' && weatherOverlayActive && !isTrackPanelOpen && (
          <div className="absolute bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 z-[3400] pointer-events-auto flex flex-col gap-1.5 bg-zinc-900/95 backdrop-blur-md border border-zinc-700/80 rounded-2xl px-3.5 py-2.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 w-auto sm:min-w-[400px] max-w-lg">
            {isRadarLoading ? (
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-zinc-300 py-1 px-2">
                <Loader2 size={16} className="animate-spin text-blue-400" />
                <span>Caricamento radar (-6h)...</span>
              </div>
            ) : radarFrames.length > 0 ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => setIsRadarPlaying(!isRadarPlaying)}
                      className="w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white flex items-center justify-center transition-colors shrink-0 shadow-md cursor-pointer"
                      title={isRadarPlaying ? 'Pausa animazione' : 'Avvia animazione'}
                    >
                      {isRadarPlaying ? <Pause size={14} className="fill-white" /> : <Play size={14} className="fill-white ml-0.5" />}
                    </button>

                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-mono font-bold text-white">
                          {currentFrameIndex >= 0 && radarFrames[currentFrameIndex]
                            ? new Date(radarFrames[currentFrameIndex].time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '--:--'}
                        </span>
                        {currentFrameIndex === radarFrames.length - 1 ? (
                          <span className="text-[9px] uppercase font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.2 rounded">
                            Adesso (Live)
                          </span>
                        ) : currentFrameIndex >= 0 && radarFrames[currentFrameIndex] ? (
                          <span className="text-[9px] font-mono font-bold text-zinc-300 bg-zinc-800 border border-zinc-700 px-1.5 py-0.2 rounded">
                            {(() => {
                              const latestT = radarFrames[radarFrames.length - 1]?.time || radarFrames[currentFrameIndex].time;
                              const diffMins = Math.max(10, Math.round((latestT - radarFrames[currentFrameIndex].time) / 60));
                              const h = Math.floor(diffMins / 60);
                              const m = diffMins % 60;
                              if (h === 0) return `-${m}m`;
                              if (m === 0) return `-${h}h`;
                              return `-${h}h ${m}m`;
                            })()}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[9px] text-zinc-400 font-medium">Storico Radar (-6h → Adesso)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-zinc-400">
                      {currentFrameIndex + 1}/{radarFrames.length}
                    </span>
                    <button
                      onClick={() => setWeatherOverlayActive(false)}
                      className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Chiudi radar"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* Scroller Slider + Clickable dots (-6h to Adesso) */}
                <div className="flex flex-col gap-1 w-full pt-0.5">
                  <input
                    type="range"
                    min={0}
                    max={radarFrames.length - 1}
                    step={1}
                    value={currentFrameIndex >= 0 ? currentFrameIndex : 0}
                    onChange={(e) => {
                      setIsRadarPlaying(false);
                      setCurrentFrameIndex(Number(e.target.value));
                    }}
                    className="radar-slider w-full h-4"
                    title="Scorri il radar da 6 ore fa ad adesso"
                  />

                  {/* Interactive timeline step dots */}
                  <div className="flex items-center justify-between px-1 w-full">
                    {radarFrames.map((frame, idx) => (
                      <button
                        key={frame.time}
                        onClick={() => {
                          setIsRadarPlaying(false);
                          setCurrentFrameIndex(idx);
                        }}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === currentFrameIndex
                            ? 'w-3.5 bg-blue-500 ring-2 ring-blue-400/40'
                            : idx === radarFrames.length - 1
                            ? 'w-1.5 bg-emerald-500/80 hover:bg-emerald-400'
                            : 'w-1.5 bg-zinc-700 hover:bg-zinc-500'
                        }`}
                        title={`${new Date(frame.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      />
                    ))}
                  </div>

                  {/* -6h to Adesso timeline labels */}
                  <div className="flex items-center justify-between text-[9px] font-mono text-zinc-500 px-0.5 pt-0.5">
                    <span>-6h</span>
                    <span>-4h</span>
                    <span>-2h</span>
                    <span className="text-emerald-400/90 font-bold">● Adesso</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3 text-xs text-zinc-400 px-1 py-1">
                <span>Radar temporaneamente non disponibile</span>
                <button
                  onClick={() => setWeatherOverlayActive(false)}
                  className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        )}
    </>
  );
}

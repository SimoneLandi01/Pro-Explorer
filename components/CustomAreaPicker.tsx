// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { estimateOfflinePackageStats } from '../services/offlineMapService.ts';
import { Download, X } from 'lucide-react';

export interface CustomAreaPickerProps {
  activeDownloadProgress: any;
  cancelOfflinePackageDownload: any;
  currentViewportBounds: any;
  customAreaNameDraft: any;
  customAreaSelecting: any;
  downloadMapArea: () => Promise<void>;
  isDownloading: any;
  isOffline: any;
  offlineDownloadStyle: any;
  setCustomAreaNameDraft: any;
  setCustomAreaSelecting: any;
  setIsOfflineManagerOpen: any;
  setMapStyle: any;
  setOfflineDownloadStyle: any;
  viewMode: any;
}

export default function CustomAreaPicker(props: CustomAreaPickerProps) {
  const { activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, customAreaSelecting, downloadMapArea, isDownloading, isOffline, offlineDownloadStyle, setCustomAreaNameDraft, setCustomAreaSelecting, setIsOfflineManagerOpen, setMapStyle, setOfflineDownloadStyle, viewMode } = props;
  return (
    <>
      {customAreaSelecting && viewMode === 'map' && (
        <>
          {/* Cornice visiva mirino sull'area della mappa */}
          <div className="fixed inset-x-6 top-24 bottom-52 sm:inset-x-20 sm:top-24 sm:bottom-48 z-[3400] pointer-events-none border-2 border-dashed border-orange-500/80 rounded-3xl shadow-[0_0_0_9999px_rgba(9,9,11,0.45)] flex items-center justify-center">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-bold tracking-wide shadow">
              Muovi e zooma la mappa per inquadrare l'area
            </div>
            <div className="w-5 h-5 border-t-2 border-l-2 border-orange-400 absolute top-3 left-3 rounded-tl-md" />
            <div className="w-5 h-5 border-t-2 border-r-2 border-orange-400 absolute top-3 right-3 rounded-tr-md" />
            <div className="w-5 h-5 border-b-2 border-l-2 border-orange-400 absolute bottom-3 left-3 rounded-bl-md" />
            <div className="w-5 h-5 border-b-2 border-r-2 border-orange-400 absolute bottom-3 right-3 rounded-br-md" />
          </div>

          {/* Barra di controllo inferiore per scaricare il riquadro selezionato */}
          {(() => {
            const liveStats = estimateOfflinePackageStats(currentViewportBounds, offlineDownloadStyle);
            return (
              <div className="fixed bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[480px] z-[6200] bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-2xl p-4 shadow-2xl animate-in slide-in-from-bottom-4">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Download size={15} className="text-orange-500" />
                      Riquadro Mappa Personalizzato
                    </h4>
                    <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                      Area ~{liveStats.areaKm2} km² · {liveStats.tileCount} tasselli (Z{liveStats.minZoom}–Z{liveStats.maxNativeZoom} + Overzoom Z19) · ~{liveStats.sizeMB} MB
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setCustomAreaSelecting(false);
                      setIsOfflineManagerOpen(true);
                    }}
                    className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Torna al Centro Mappe Offline"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 mb-2.5">
                  <input
                    type="text"
                    value={customAreaNameDraft}
                    onChange={(e) => setCustomAreaNameDraft(e.target.value)}
                    placeholder="Nome pacchetto (es. Val di Fassa / Tofane)"
                    className="flex-1 h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 outline-none"
                  />
                  <div className="grid grid-cols-4 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 shrink-0">
                    {([
                      { id: 'outdoor', label: 'Montagna' },
                      { id: 'standard', label: 'OSM' },
                      { id: 'winter', label: 'Neve' },
                      { id: 'satellite', label: 'Sat' },
                      { id: 'hybrid', label: 'Ibrida' },
                    ] as const).map(st => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setOfflineDownloadStyle(st.id);
                          setMapStyle(st.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          offlineDownloadStyle === st.id
                            ? 'bg-orange-600 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeDownloadProgress ? (
                  <div className="space-y-2 bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-200 truncate">{activeDownloadProgress.phaseLabel}</span>
                      <span className="font-mono font-bold text-orange-400 tabular-nums">{activeDownloadProgress.percent}%</span>
                    </div>
                    <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-orange-500 transition-all duration-200"
                        style={{ width: `${activeDownloadProgress.percent}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={cancelOfflinePackageDownload}
                      className="w-full py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Annulla download
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAreaSelecting(false);
                        setIsOfflineManagerOpen(true);
                      }}
                      className="py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Catalogo Regioni
                    </button>
                    <button
                      type="button"
                      disabled={isOffline || isDownloading}
                      onClick={downloadMapArea}
                      className="flex-1 py-2.5 px-4 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
                    >
                      <Download size={15} />
                      Scarica Quest'Area ({liveStats.sizeMB} MB)
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}
    </>
  );
}

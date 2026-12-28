// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { formatDataDate } from '../services/poiBundle.ts';
import { getOfflineMapStyleMeta } from '../services/offlineMapService.ts';
import { Map as MapIcon, Mountain, Navigation, ChevronLeft, Loader2, Download, CheckCircle2, RefreshCw, Trash2 } from 'lucide-react';
import { formatBytes, isOpfsSupported } from '../services/offlineVectorStore.ts';
import { OUTDOOR_KIND_LABELS, OUTDOOR_LATEST_SIZES, outdoorDownloadBytes, outdoorFreeSpaceGB, outdoorStale, outdoorToDownload } from '../services/appShared.ts';
import { POI } from '../types.ts';
import { fmtNum } from '../utils/poiText.ts';

export interface OfflineManagerProps {
  activeDownloadProgress: any;
  cancelOfflinePackageDownload: any;
  currentViewportBounds: any;
  customAreaNameDraft: any;
  deleteOutdoorPackage: () => Promise<void>;
  downloadedTypeFilter: any;
  downloadMapArea: () => Promise<void>;
  downloadOutdoorPackage: () => Promise<void>;
  focusOfflinePackageOnMap: any;
  handleDeleteOfflinePackage: any;
  importOutdoorFiles: (files: FileList | null) => Promise<void>;
  isDownloading: any;
  isOffline: any;
  isOfflineManagerOpen: any;
  mapRef: any;
  mapStyle: any;
  offlineDownloadStyle: any;
  offlineManagerTab: any;
  outdoorAbortRef: any;
  outdoorBusy: any;
  outdoorFileInputRef: any;
  outdoorInfo: any;
  outdoorStaleKinds: ("vector" | "terrain" | "trails")[];
  regionSearchFilter: any;
  savedOfflinePackages: any;
  selectedMacroZone: any;
  setCustomAreaNameDraft: any;
  setCustomAreaSelecting: any;
  setDownloadedTypeFilter: any;
  setIsOfflineManagerOpen: any;
  setMapStyle: any;
  setOfflineManagerTab: any;
  setRegionSearchFilter: any;
  setSelectedMacroZone: any;
  setShowOfflineBoundsOnMap: any;
  setViewMode: any;
  showOfflineBoundsOnMap: any;
  showToast: (msg: string) => void;
  startOfflinePackageDownload: any;
  /** Dove torna la freccia */
  backLabel: string;
  /** Chiude questa pagina e le Impostazioni sotto, per guardare la mappa */
  goToMap: () => void;
}

export default function OfflineManager(props: OfflineManagerProps) {
  const { backLabel, goToMap, activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, deleteOutdoorPackage, downloadedTypeFilter, downloadMapArea, downloadOutdoorPackage, focusOfflinePackageOnMap, handleDeleteOfflinePackage, importOutdoorFiles, isDownloading, isOffline, isOfflineManagerOpen, mapRef, mapStyle, offlineDownloadStyle, offlineManagerTab, outdoorAbortRef, outdoorBusy, outdoorFileInputRef, outdoorInfo, outdoorStaleKinds, regionSearchFilter, savedOfflinePackages, selectedMacroZone, setCustomAreaNameDraft, setCustomAreaSelecting, setDownloadedTypeFilter, setIsOfflineManagerOpen, setMapStyle, setOfflineManagerTab, setRegionSearchFilter, setSelectedMacroZone, setShowOfflineBoundsOnMap, setViewMode, showOfflineBoundsOnMap, showToast, startOfflinePackageDownload } = props;
  const toDownload = outdoorToDownload(outdoorInfo);
  // Problema 25: i contatori devono contare anche la mappa OSM Montagna (file .pmtiles), non solo i vecchi pacchetti a tessere
  const outdoorBytes = (outdoorInfo.vector?.sizeBytes || 0) + (outdoorInfo.terrain?.sizeBytes || 0) + (outdoorInfo.trails?.sizeBytes || 0);
  const outdoorCount = outdoorInfo.vector ? 1 : 0;
  const totalMapsCount = savedOfflinePackages.length + outdoorCount;
  const totalMapsBytes = savedOfflinePackages.reduce((acc, p) => acc + (p.sizeBytes || 0), 0) + outdoorBytes;
  return (
    <>
      {isOfflineManagerOpen && (
        <div className="fixed inset-0 z-[7700] w-full h-full bg-zinc-950 flex flex-col overflow-hidden animate-in fade-in duration-150">
          {/* Top Navigation Bar a Pagina Intera */}
          <header className="border-b border-zinc-800 bg-zinc-900/90 backdrop-blur-md shrink-0">
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsOfflineManagerOpen(false)}
                  className="p-2 sm:px-3.5 sm:py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
                  title={backLabel}
                >
                  <ChevronLeft size={18} className="text-orange-400" />
                  <span className="hidden sm:inline">{backLabel}</span>
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-xl font-bold text-white truncate">
                      Mappe offline
                    </h1>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                        isOffline
                          ? 'bg-orange-950/60 border-orange-500/50 text-orange-300'
                          : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      {isOffline ? 'Modalità Offline Attiva' : 'Online'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 truncate hidden sm:block">
                    Cartografia Multi-Zoom (con Overzoom fino a Z19) · Bivacchi & Rifugi · Quote DEM · Rete Sentieri CAI
                  </p>
                </div>
              </div>

              {/* Metriche Storage e Contatori per Formato in Header */}
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums bg-zinc-950/90 border border-zinc-800 rounded-xl px-3.5 py-2">
                <span className="text-zinc-300">
                  Salvate: <strong className="text-white">{totalMapsCount}</strong>
                </span>
                <span className="text-zinc-700">|</span>
                <span className="text-zinc-300">
                  Spazio:{" "}
                  <strong className="text-emerald-400">
                    {formatBytes(totalMapsBytes)}
                  </strong>
                </span>
                <span className="text-zinc-700 hidden md:inline">|</span>
                <span className="hidden md:inline text-orange-400">
                  OSM: {savedOfflinePackages.filter(p => p.mapStyle === 'standard').length}
                </span>
                <span className="hidden md:inline text-cyan-300">
                  Neve: {savedOfflinePackages.filter(p => p.mapStyle === 'winter').length}
                </span>
                <span className="hidden md:inline text-sky-400">
                  Sat: {savedOfflinePackages.filter(p => p.mapStyle === 'satellite').length}
                </span>
                <span className="hidden md:inline text-emerald-400">
                  Ibrida: {savedOfflinePackages.filter(p => p.mapStyle === 'hybrid').length}
                </span>
              </div>
            </div>

            {/* Barra Progresso Download Attivo Integrata nell'Header Pagina */}
            {activeDownloadProgress && (
              <div className="border-t border-orange-500/40 bg-orange-950/30">
                <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Loader2 size={16} className="animate-spin text-orange-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white truncate">
                          Download in corso: {activeDownloadProgress.packageName}
                        </div>
                        <div className="text-[11px] text-orange-300 truncate">
                          {activeDownloadProgress.phaseLabel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-mono font-bold text-orange-400 tabular-nums">
                        {activeDownloadProgress.percent}%
                      </span>
                      <button
                        type="button"
                        onClick={cancelOfflinePackageDownload}
                        className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-orange-500 transition-all duration-150"
                      style={{ width: `${activeDownloadProgress.percent}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {savedOfflinePackages.length > 0 && (
            <div className="border-t border-zinc-800/80 bg-zinc-950/90">
              <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowOfflineBoundsOnMap(prev => !prev)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    showOfflineBoundsOnMap
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Mostra o nascondi il perimetro verde delle aree scaricate sulla mappa"
                >
                  <span>Perimetro aree su mappa: {showOfflineBoundsOnMap ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
            )}
          </header>

          {/* Corpo Principale Scorrevole a Pagina Intera */}
          <div className="flex-1 overflow-y-auto touch-scroll">
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 pb-24 space-y-5">
              {/* --- Pacchetto consigliato: OSM Montagna (file unico, funziona in modalità aereo) --- */}
              <section className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                      <Mountain size={16} className="text-emerald-400" />
                      Mappa OSM Montagna · Nord-Est
                      <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-emerald-900/70 text-emerald-300">consigliata</span>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1 max-w-2xl leading-relaxed">
                      Trentino, Alto Adige, Veneto e dintorni. Sentieri con difficoltà CAI, ferrate, impianti, cime,
                      curve di livello e rilievo. Si scarica una volta e funziona anche in modalità aereo.
                    </p>
                  </div>
                  {(outdoorInfo.vector || outdoorInfo.terrain) && (
                    <div className="text-right text-xs font-mono tabular-nums text-zinc-300">
                      Spazio usato:{' '}
                      <strong className="text-emerald-400">
                        {formatBytes((outdoorInfo.vector?.sizeBytes || 0) + (outdoorInfo.terrain?.sizeBytes || 0) + (outdoorInfo.trails?.sizeBytes || 0))}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-2 mt-3">
                  {(['vector', 'terrain', 'trails'] as const).map(kind => {
                    const info = outdoorInfo[kind];
                    return (
                      <div key={kind} className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-100">
                            {OUTDOOR_KIND_LABELS[kind]}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {info
                              ? `${formatBytes(info.sizeBytes)}${info.dataDate ? ` · dati del ${formatDataDate(info.dataDate)}` : ''}`
                              : 'Non presente sul telefono'}
                          </div>
                          {outdoorStale(kind, info) && (
                            <div className="text-[11px] font-bold text-orange-300">{info?.damaged ? 'File danneggiato: va scaricato di nuovo' : 'Aggiornamento disponibile'} ({formatBytes(OUTDOOR_LATEST_SIZES[kind])})</div>
                          )}
                        </div>
                        {outdoorStale(kind, info) ? (
                          <RefreshCw size={18} className="text-orange-300 shrink-0" />
                        ) : info ? (
                          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                        ) : (
                          <span className="w-4 h-4 rounded-full border-2 border-zinc-600 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {outdoorBusy && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-zinc-200 mb-1">
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        <Loader2 size={14} className="animate-spin text-emerald-400 shrink-0" />
                        {outdoorBusy.label}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatBytes(outdoorBusy.loaded)}
                        {outdoorBusy.total ? ` / ${formatBytes(outdoorBusy.total)}` : ''}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-150"
                        style={{ width: `${outdoorBusy.total ? Math.min(100, (outdoorBusy.loaded / outdoorBusy.total) * 100) : 5}%` }}
                      />
                    </div>
                  </div>
                )}

                {!isOpfsSupported() && (
                  <p className="mt-3 text-xs text-orange-300">Questo dispositivo non permette di salvare la mappa offline.</p>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  {outdoorBusy ? (
                    <button
                      type="button"
                      onClick={() => outdoorAbortRef.current?.abort()}
                      disabled={!outdoorAbortRef.current}
                      className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-bold text-zinc-100 cursor-pointer disabled:opacity-40"
                    >
                      Annulla
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={downloadOutdoorPackage}
                        disabled={isOffline || !isOpfsSupported() || (!!(outdoorInfo.vector && outdoorInfo.terrain && outdoorInfo.trails) && outdoorStaleKinds.length === 0)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Download size={14} />
                        {toDownload.length === 0 ? 'Tutto scaricato'
                          : `${outdoorStaleKinds.length > 0 ? 'Aggiorna' : outdoorInfo.vector ? 'Scarica quello che manca' : 'Scarica'} (${formatBytes(outdoorDownloadBytes(toDownload))}, meglio in Wi-Fi)`}
                      </button>
                      <button
                        type="button"
                        onClick={() => outdoorFileInputRef.current?.click()}
                        disabled={!isOpfsSupported()}
                        className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-bold text-zinc-100 cursor-pointer disabled:opacity-40"
                      >
                        Importa file .pmtiles
                      </button>
                      {outdoorInfo.vector && mapStyle !== 'outdoor' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMapStyle('outdoor');
                            goToMap();
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-900/50 hover:bg-emerald-900 border border-emerald-600/50 text-xs font-bold text-emerald-200 cursor-pointer"
                        >
                          Usa questa mappa
                        </button>
                      )}
                      {(outdoorInfo.vector || outdoorInfo.terrain) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Eliminare la mappa OSM Montagna dal telefono? Per riaverla dovrai scaricarla di nuovo.')) {
                              deleteOutdoorPackage();
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-800 text-xs font-bold text-zinc-300 hover:text-red-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 size={14} />
                          Elimina
                        </button>
                      )}
                      {toDownload.length > 0 && (
                        <p data-spazio-mappe className="basis-full text-[11.5px] leading-snug text-zinc-400">
                          Prima di scaricare tieni liberi almeno {String(outdoorFreeSpaceGB(toDownload)).replace('.', ',')} GB sul telefono: con meno spazio Android può cancellare le mappe salvate.
                        </p>
                      )}
                    </>
                  )}
                  <input
                    ref={outdoorFileInputRef}
                    type="file"
                    accept=".pmtiles,application/octet-stream"
                    multiple
                    className="hidden"
                    onChange={e => {
                      importOutdoorFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
              </section>

              {/* I vecchi pacchetti a tessere non si scaricano più (i server lo vietano): chi li ha può usarli o eliminarli */}
                <>
                  {savedOfflinePackages.length > 0 && (
                    <>
                      {/* Barra Filtro Rapido per Tipo di Mappa Scaricata */}
                      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs sm:text-sm font-medium text-zinc-300">
                          Filtra le mappe scaricate per formato cartografico:
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                          {([
                            { id: 'all', label: `Tutte (${savedOfflinePackages.length})` },
                            {
                              id: 'standard',
                              label: `OSM Standard (${savedOfflinePackages.filter(p => p.mapStyle === 'standard').length})`,
                            },
                            {
                              id: 'winter',
                              label: `Invernale / Neve (${savedOfflinePackages.filter(p => p.mapStyle === 'winter').length})`,
                            },
                            {
                              id: 'satellite',
                              label: `Satellite Puro (${savedOfflinePackages.filter(p => p.mapStyle === 'satellite').length})`,
                            },
                            {
                              id: 'hybrid',
                              label: `Ibrida + Sentieri (${savedOfflinePackages.filter(p => p.mapStyle === 'hybrid').length})`,
                            },
                          ] as const).map(f => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setDownloadedTypeFilter(f.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                downloadedTypeFilter === f.id
                                  ? 'bg-zinc-800 text-white border border-zinc-700'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {savedOfflinePackages
                          .filter(p => downloadedTypeFilter === 'all' || p.mapStyle === downloadedTypeFilter)
                          .map(pkg => {
                            const sizeMB = fmtNum(pkg.sizeBytes / (1024 * 1024));
                            const dateStr = new Date(pkg.downloadedAt).toLocaleDateString('it-IT', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            });
                            const styleMeta = getOfflineMapStyleMeta(pkg.mapStyle);
                            const baseRegId = pkg.baseRegionId || pkg.id.split('__')[0];
                            const otherStyles = (['standard', 'winter', 'satellite', 'hybrid'] as const).filter(
                              s => s !== pkg.mapStyle
                            );

                            return (
                              <div
                                key={pkg.id}
                                className="bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-colors"
                              >
                                <div>
                                  {/* Intestazione esplicita del Tipo di Mappa Scaricata */}
                                  <div
                                    className={`mb-3 px-3 py-2.5 rounded-xl border ${styleMeta.accentBg} ${styleMeta.accentBorder} flex items-center justify-between gap-2`}
                                  >
                                    <div className="min-w-0">
                                      <div className={`text-[11px] font-bold tracking-wide ${styleMeta.accentText}`}>
                                        {styleMeta.badgeTitle}
                                      </div>
                                      <div className="text-xs text-zinc-200 font-medium truncate">
                                        {styleMeta.fullLabel}
                                      </div>
                                    </div>
                                    <span className="text-xs font-mono font-bold text-white shrink-0 tabular-nums bg-zinc-950/60 px-2 py-1 rounded-lg border border-zinc-800">
                                      {sizeMB} MB
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-zinc-400 mb-0.5">
                                    {pkg.isCustomArea ? 'Riquadro Manuale Personalizzato' : `Zona Alpina · ${pkg.regionGroup}`}
                                  </div>
                                  <h4 className="text-base font-bold text-white leading-snug mb-1">
                                    {pkg.name}
                                  </h4>
                                  <p className="text-xs text-zinc-400 mb-3">{pkg.subtitle}</p>

                                  {/* Dettaglio strati inclusi nel pacchetto */}
                                  <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-3 mb-3 space-y-1 text-[11px] text-zinc-300">
                                    <div className="text-zinc-300 font-medium">{styleMeta.layersSummary}</div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-zinc-400 font-mono tabular-nums pt-0.5">
                                      <span>Area ~{pkg.areaKm2} km²</span>
                                      <span>·</span>
                                      <span>Z{pkg.minZoom}–Z{pkg.maxNativeZoom} (+Z19)</span>
                                      <span>·</span>
                                      <span>{pkg.tileCount} tile</span>
                                      <span>·</span>
                                      <span>{pkg.poiCount} POI</span>
                                      <span>·</span>
                                      <span>{dateStr}</span>
                                    </div>
                                  </div>

                                </div>

                                <div className="flex items-center gap-2 pt-2.5 border-t border-zinc-800/80">
                                  <button
                                    type="button"
                                    onClick={() => focusOfflinePackageOnMap(pkg)}
                                    className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <MapIcon size={14} /> Apri ({styleMeta.shortLabel})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOfflinePackage(pkg)}
                                    className="py-2.5 px-3 bg-zinc-800 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                                    title="Elimina questo pacchetto offline"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </>
                  )}
                </>

            </div>
          </div>
        </div>
      )}
    </>
  );
}

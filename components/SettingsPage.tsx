// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { UserPacePreset, PACE_PRESET_CONFIGS, formatCoordinatesDms, buildSosEmergencyReport, DEFAULT_MAP_CHOICES, defaultMapChoice } from '../services/settingsService.ts';
import { NETWORKS } from '../services/signalModel';
import { Map as MapIcon, Mountain, ChevronLeft, ChevronRight, Heart, Trash2, Info, BookOpen, WifiOff, Download, Settings, Shapes, ShieldAlert, User, Sliders, Upload, Copy, PhoneCall, BatteryCharging, Footprints, MountainSnow, CircleDot, Bell, Battery, LayoutGrid, KeyRound } from 'lucide-react';
import { TOUR_STEPS, TOUR_SECTION_LABELS, resetSectionTours, TourSection } from './AppTour.tsx';
import { POIType } from '../types.ts';
import HomePicker from './HomePicker.tsx';
import type { HomePlace } from '../services/homePlace.ts';
import { fmtMax, fmtNum } from '../utils/poiText.ts';
import NumberField from './NumberField.tsx';
import PaceSliders from './PaceSliders.tsx';
import SportPage from './SportPage.tsx';
import { PRACTICED, sportName, type PracticedId, type SportId, type SportState, type SportStore } from '../services/sportPresets.ts';
import { GRID, InfoButton, SECTION_TITLE, Tile } from './PanelUi.tsx';
import AlertSettings from './AlertSettings.tsx';
import { PermissionSettings } from './PermissionList.tsx';
import PowerSettings from './PowerSettings.tsx';
import RecordSettings from './RecordSettings.tsx';
import WidgetSettings from './WidgetSettings.tsx';
import TrackList from './TrackList.tsx';
import type { LoadedTrack } from '../services/trackTypes.ts';
import UpdateChecker, { PendingUpdate } from './UpdateChecker.tsx';
import { VersionHistory } from './WhatsNew.tsx';
import { getDistance, computeBearing } from '../utils/geo.ts';
import { savedTypeBytes } from './OfflineTypes.tsx';
import { dbService } from '../services/dbService.ts';
import { persistOverpassCellCache } from '../services/overpassCellCache.ts';

/** Sotto-pagine delle Impostazioni (approvate il 21/12/2026, vedi docs/mappa-menu.md) */
export type SettingsSubPage = 'profile' | 'tracks' | 'record' | 'sport' | 'sos' | 'alerts' | 'power' | 'widget' | 'permissions' | 'map' | 'data' | 'guide' | 'info';
type SettingsGroup = 'Tu' | 'Sicurezza' | 'App';
const GROUPS: SettingsGroup[] = ['Tu', 'Sicurezza', 'App'];
const SUB_PAGES: { id: SettingsSubPage | 'offline'; group: SettingsGroup; label: string; hint: string; Icon: any; color: string }[] = [
  { id: 'profile', group: 'Tu', label: 'Il mio profilo', hint: 'Sport che pratichi, emergenza, casa, passo, peso', Icon: User, color: 'text-orange-400' },
  { id: 'tracks', group: 'Tu', label: 'I miei percorsi', hint: 'Le tracce GPX che hai caricato', Icon: Footprints, color: 'text-orange-400' },
  { id: 'record', group: 'Tu', label: 'Registrazione', hint: 'Precisione, batteria, avviso fuori percorso, schermo bloccato', Icon: CircleDot, color: 'text-orange-400' },
  { id: 'sport', group: 'Tu', label: 'Preset sport', hint: 'Mappa, livelli, punti e passo di ogni sport', Icon: MountainSnow, color: 'text-orange-400' },
  { id: 'sos', group: 'Sicurezza', label: 'Sicurezza e SOS 112', hint: 'Coordinate, quota, rifugio vicino, chiama 112', Icon: ShieldAlert, color: 'text-red-400' },
  { id: 'alerts', group: 'Sicurezza', label: 'Avvisi meteo', hint: 'Quali pericoli, vicino a te e nei tuoi posti', Icon: Bell, color: 'text-red-400' },
  { id: 'power', group: 'Sicurezza', label: 'Bassi consumi', hint: 'Resta accesa solo la posizione', Icon: Battery, color: 'text-red-400' },
  { id: 'widget', group: 'App', label: 'Widget', hint: 'Meteo e uscita sulla schermata del telefono', Icon: LayoutGrid, color: 'text-orange-400' },
  { id: 'map', group: 'App', label: 'Mappa', hint: 'Mappa predefinita, coordinate, contrasto, vibrazione, cosa ricordare al riavvio', Icon: Sliders, color: 'text-sky-400' },
  { id: 'offline', group: 'App', label: 'Mappe offline', hint: 'Scarica, aggiorna o elimina le mappe sul telefono', Icon: Download, color: 'text-emerald-400' },
  { id: 'permissions', group: 'App', label: 'Permessi', hint: 'Posizione, notifiche, passi e batteria', Icon: KeyRound, color: 'text-orange-400' },
  { id: 'data', group: 'App', label: 'Dati e backup', hint: 'Offline forzato, backup, esporta preferiti, svuota database', Icon: BatteryCharging, color: 'text-amber-400' },
  { id: 'guide', group: 'App', label: "Guida dell'app", hint: 'Rivedi la guida e la legenda della mappa', Icon: BookOpen, color: 'text-emerald-400' },
  { id: 'info', group: 'App', label: 'Informazioni', hint: 'Versione, aggiornamenti e novità', Icon: Info, color: 'text-zinc-400' },
];

export interface SettingsPageProps {
  settingsPage: SettingsSubPage | null;
  setSettingsPage: (p: SettingsSubPage | null) => void;
  confirmClearDb: any;
  setConfirmClearDb: any;
  exportPoisToGpx: (mode: 'saved' | 'filtered' | 'single') => void;
  allPois: any;
  applyPacePreset: any;
  backupFileInputRef: any;
  favorites: any;
  handleExportFullBackupJson: any;
  isResolvingSosAltitude: any;
  isSettingsOpen: any;
  mapViewState: any;
  openSectionGuide: (sec: TourSection) => void;
  savedOfflinePackages: any;
  setIsSettingsOpen: any;
  setMapStyle: any;
  setTour: any;
  setViewMode: any;
  showToast: (msg: string) => void;
  sosResolvedAltitude: any;
  tracks: LoadedTrack[];
  /** Aperte dalla Lista: chiudendole si torna lì */
  fromList: boolean;
  showTrack: (track: LoadedTrack) => void;
  openTrackStats: (track: LoadedTrack) => void;
  toggleTrackVisibility: (id: string) => void;
  removeTrack: (id: string) => void;
  loadGpx: () => void;
  sport: SportStore;
  chooseSport: (id: SportId) => void;
  currentSportState: (id: SportId) => SportState;
  editSport: (id: SportId, change: (s: SportState) => SportState) => void;
  resetSport: (id: SportId) => void;
  renameSport: (name: string) => void;
  togglePracticed: (id: PracticedId) => void;
  /** Pagina a parte, sopra le Impostazioni */
  openOffline: () => void;
  openLegend: () => void;
  /** Mappa in arrivo: cosa e quanto manca */
  offlineBusy: string | null;
  /** Aggiornamento pronto ma rimandato con la X: pallino sulla voce Informazioni */
  pendingUpdate: PendingUpdate | null;
  updateUserSettings: any;
  userLocation: any;
  userSettings: any;
  /** Posizione GPS chiesta all'apertura della pagina SOS (problema 24) */
  sosGpsFix: { lat: number; lng: number; accuracy: number } | null;
  sosLocating: boolean;
  sosGpsError: string | null;
  outdoorInfo: any;
  home: HomePlace | null;
  setHome: (h: HomePlace | null) => void;
  pickHomeOnMap: (start: { lat: number; lng: number } | null) => void;
}

export default function SettingsPage(props: SettingsPageProps) {
  const { pendingUpdate, settingsPage, setSettingsPage, confirmClearDb, setConfirmClearDb, exportPoisToGpx, allPois, applyPacePreset, backupFileInputRef, favorites, handleExportFullBackupJson, isResolvingSosAltitude, isSettingsOpen, mapViewState, openSectionGuide, savedOfflinePackages, setIsSettingsOpen, setMapStyle, setTour, setViewMode, showToast, sosResolvedAltitude, tracks, updateUserSettings, userLocation, userSettings, sosGpsFix, sosLocating, sosGpsError, outdoorInfo, fromList } = props;
  return (
    <>
      {isSettingsOpen && (() => {
        // Problema 24: prima il GPS appena letto, poi l'ultima posizione GPS dell'app, il centro mappa solo come ultima scelta
        const refCoords = sosGpsFix || userLocation || mapViewState.current.center;
        const coordSourceLabel = sosGpsFix
          ? `GPS ±${sosGpsFix.accuracy} m`
          : userLocation
          ? 'ultima posizione GPS'
          : 'CENTRO MAPPA, non la tua posizione';
        const dmsCoords = formatCoordinatesDms(refCoords.lat, refCoords.lng);

        // Trova il Bivacco o Rifugio più vicino per il modulo SOS 112
        const shelters = allPois.filter(
          p => p.type === POIType.BIVOUAC || p.type === POIType.REFUGE
        );
        let nearestShelterInfo: {
          name: string;
          type: string;
          distanceKm: number;
          altitude: number;
          bearingCardinal: string;
        } | null = null;
        if (shelters.length > 0) {
          let bestPoi = shelters[0];
          let bestDist = getDistance(
            refCoords.lat,
            refCoords.lng,
            bestPoi.coordinates.lat,
            bestPoi.coordinates.lng
          );
          for (let i = 1; i < shelters.length; i++) {
            const d = getDistance(
              refCoords.lat,
              refCoords.lng,
              shelters[i].coordinates.lat,
              shelters[i].coordinates.lng
            );
            if (d < bestDist) {
              bestDist = d;
              bestPoi = shelters[i];
            }
          }
          const brg = computeBearing(
            refCoords.lat,
            refCoords.lng,
            bestPoi.coordinates.lat,
            bestPoi.coordinates.lng
          );
          nearestShelterInfo = {
            name: bestPoi.name,
            type: bestPoi.type,
            distanceKm: bestDist,
            altitude: bestPoi.altitude || 0,
            bearingCardinal: `${brg.deg}° ${brg.cardinal}`,
          };
        }

        const totalWeightKg = (userSettings.bodyWeightKg || 75) + (userSettings.backpackWeightKg || 8);
        const approxKcalPerHourAscent = Math.round(totalWeightKg * 6.2);
        const backLabel = fromList ? 'Torna alla Lista' : 'Torna alla Mappa';
        const currentPage = SUB_PAGES.find(sp => sp.id === settingsPage) || null;

        return (
          <div className="fixed inset-0 z-[7600] bg-zinc-950 flex flex-col animate-in fade-in duration-200">
            {/* Sticky Full-Page Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => (settingsPage ? setSettingsPage(null) : setIsSettingsOpen(false))}
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-800 transition-colors cursor-pointer shrink-0"
                  title={settingsPage ? 'Torna alle Impostazioni' : backLabel}
                >
                  <ChevronLeft size={20} />
                </button>
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
                  <Settings size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                    {currentPage ? currentPage.label : 'Impostazioni'}
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    {currentPage ? currentPage.hint : `Pro Explorer ${__WEB_VERSION__}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="hidden sm:flex px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-800 text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <MapIcon size={14} className="text-orange-400" />
                <span>{backLabel}</span>
              </button>
            </div>

            {/* Body Scrollable a Pagina Intera */}
            <div key={settingsPage ?? 'list'} className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="max-w-2xl mx-auto flex flex-col gap-5 pb-12">
                {/* Elenco delle sotto-pagine (come il menu Mappe) */}
                {!settingsPage && GROUPS.map(group => (
                  <section key={group}>
                    <h3 className={`${SECTION_TITLE} mb-1.5 px-1`}>{group}</h3>
                    <nav className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800 shadow-xl">
                      {SUB_PAGES.filter(sp => sp.group === group).map(sp => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => (sp.id === 'offline' ? props.openOffline() : setSettingsPage(sp.id))}
                          className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-zinc-800 cursor-pointer"
                        >
                          <sp.Icon size={20} className={`${sp.color} shrink-0`} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-white">{sp.label}</span>
                            <span className={`block text-[11px] truncate ${(sp.id === 'info' && pendingUpdate) || (sp.id === 'offline' && props.offlineBusy) ? 'text-emerald-400' : 'text-zinc-400'}`}>
                              {sp.id === 'info' && pendingUpdate ? `Aggiornamento ${pendingUpdate.version} pronto` : (sp.id === 'offline' && props.offlineBusy) || sp.hint}
                            </span>
                          </span>
                          {sp.id === 'info' && pendingUpdate && <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" aria-hidden="true" />}
                          <ChevronRight size={18} className="text-zinc-500 shrink-0" />
                        </button>
                      ))}
                    </nav>
                  </section>
                ))}

                {/* Lo stesso elenco del menu Percorsi, con più spazio (richiesta 5 del 27/12/2026) */}
                {settingsPage === 'tracks' && (
                  <TrackList roomy tracks={tracks} onShow={props.showTrack} onStats={props.openTrackStats} onToggle={props.toggleTrackVisibility} onRemove={props.removeTrack} onLoad={props.loadGpx} />
                )}

                {settingsPage === 'permissions' && <PermissionSettings />}
                {settingsPage === 'power' && <PowerSettings settings={userSettings} update={updateUserSettings} />}
                {settingsPage === 'widget' && <WidgetSettings settings={userSettings} update={updateUserSettings} />}
                {settingsPage === 'alerts' && <AlertSettings settings={userSettings} update={updateUserSettings} />}

                {settingsPage === 'record' && <RecordSettings settings={userSettings} update={updateUserSettings} />}

                {settingsPage === 'sport' && (
                  <SportPage sport={props.sport} choose={props.chooseSport} state={props.currentSportState(props.sport.current)} edit={change => props.editSport(props.sport.current, change)} reset={() => props.resetSport(props.sport.current)} rename={props.renameSport} openProfile={() => setSettingsPage('profile')} home={props.home} />
                )}

                {/* Guida dell'app: si può riaprire tutta o per un solo menu */}
                {settingsPage === 'guide' && (<section className="lg:col-span-2 bg-zinc-900 border border-orange-500/40 rounded-2xl p-4 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white">Guida dell'app</h3>
                      <p className="text-xs text-zinc-400">Hai dimenticato come funziona qualcosa? Riapri la guida.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setIsSettingsOpen(false); setViewMode('map'); resetSectionTours(); setTour({ steps: TOUR_STEPS, isNews: false }); }}
                      className="touch min-h-9 shrink-0 rounded-xl bg-orange-600 px-4 text-xs font-bold text-white active:bg-orange-500"
                    >
                      Guida completa
                    </button>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 mb-1.5">Solo un menu:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(TOUR_SECTION_LABELS) as TourSection[]).map(sec => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => openSectionGuide(sec)}
                          className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 active:bg-zinc-700"
                        >
                          {TOUR_SECTION_LABELS[sec]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="button" onClick={props.openLegend} className="flex touch min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-semibold text-zinc-100 active:bg-zinc-700">
                    <Shapes className="h-4 w-4 text-orange-400" /> Legenda: simboli, linee e colori
                  </button>
                </section>)}

                {/* 1. MODULO EMERGENZA SOS 112 CON QUOTA E POSIZIONE ESATTA */}
                {settingsPage === 'sos' && (<section className="bg-zinc-900 border border-red-500/40 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                        <ShieldAlert size={20} />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                          <span>Strumento Rapido Coordinate SOS 112</span>
                          <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40 text-xs font-mono">
                            Soccorso Alpino
                          </span>
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Posizione attiva ({coordSourceLabel}): pronta da dettare o copiare per il 112
                        </p>
                        {sosLocating && (
                          <p className="text-xs text-amber-300 mt-1">Cerco la posizione GPS…</p>
                        )}
                        {!sosLocating && !sosGpsFix && (
                          <p className="text-xs text-red-300 font-bold mt-1">
                            GPS non trovato{sosGpsError ? ` (${sosGpsError})` : ''}: {userLocation ? 'uso l\'ultima posizione nota.' : 'queste coordinate sono il centro della mappa, non dove sei.'} Controlla che la posizione del telefono sia accesa.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Riquadro Coordinate DD + DMS + Quota */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2.5">
                        <div className="text-xs font-bold text-zinc-500">
                          Gradi Decimali (WGS84 DD)
                        </div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-white mt-0.5 select-all">
                          {refCoords.lat.toFixed(6)}°N, {refCoords.lng.toFixed(6)}°E
                        </div>
                      </div>
                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2.5">
                        <div className="text-xs font-bold text-zinc-500">
                          Gradi Minuti Secondi (DMS Elicottero)
                        </div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-orange-400 mt-0.5 select-all">
                          {dmsCoords.combined}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="bg-zinc-900/70 border border-zinc-800/80 rounded-lg p-2.5 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-zinc-500">Quota Altimetrica</div>
                          <div className="text-sm font-mono font-bold text-emerald-400">
                            {isResolvingSosAltitude
                              ? 'Rilevamento...'
                              : sosResolvedAltitude !== null
                              ? `${sosResolvedAltitude} m s.l.m.`
                              : 'N/D'}
                          </div>
                        </div>
                        <Mountain size={18} className="text-emerald-500/60 shrink-0" />
                      </div>

                      <div className="bg-zinc-900/70 border border-zinc-800/80 rounded-lg p-2.5">
                        <div className="text-xs font-bold text-zinc-500">Punto d'Appoggio Vicino</div>
                        {nearestShelterInfo ? (
                          <div className="text-xs font-bold text-zinc-200 break-words" title={nearestShelterInfo.name}>
                            {nearestShelterInfo.name}{' '}
                            <span className="font-mono text-orange-400">
                              ({fmtNum(nearestShelterInfo.distanceKm, 2)} km · {nearestShelterInfo.bearingCardinal})
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-zinc-500">Nessun ricovero in memoria</div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Azioni Rapide SOS */}
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const report = buildSosEmergencyReport({
                          lat: refCoords.lat,
                          lng: refCoords.lng,
                          altitude: sosResolvedAltitude,
                          sourceLabel: coordSourceLabel,
                          nearestShelter: nearestShelterInfo,
                          settings: userSettings,
                        });
                        try {
                          await navigator.clipboard.writeText(report);
                          showToast(' Scheda coordinate SOS 112 copiata negli appunti!');
                        } catch {
                          showToast('Coordinate: ' + dmsCoords.combined);
                        }
                      }}
                      className="touch min-h-9 flex-1 py-1.5 px-4 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
                    >
                      <Copy size={15} />
                      <span>Copia Scheda Completa SOS 112</span>
                    </button>
                    <a
                      href="tel:112"
                      className="touch min-h-9 py-1.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-red-300 border border-red-500/50 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <PhoneCall size={15} />
                      <span>Chiama 112</span>
                    </a>
                  </div>
                </section>)}

                {settingsPage === 'profile' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 shadow-xl">
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2"><ShieldAlert size={16} className="text-red-400" /> Contatto di emergenza</h3>
                  <p className="text-xs text-zinc-400">Finisce nella scheda SOS 112 da copiare in emergenza.</p>
                  {/* Contatto ICE (In Case of Emergency) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                        Nome Contatto Emergenza (ICE)
                      </label>
                      <input
                        type="text"
                        value={userSettings.iceContactName}
                        onChange={e => updateUserSettings({ iceContactName: e.target.value })}
                        placeholder="Es. Mario Rossi (Familiare)"
                        className="w-full h-9 bg-zinc-950 border border-zinc-800 rounded-lg px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-red-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                        Telefono Contatto ICE
                      </label>
                      <input
                        type="tel"
                        value={userSettings.iceContactPhone}
                        onChange={e => updateUserSettings({ iceContactPhone: e.target.value })}
                        placeholder="Es. +39 333 1234567"
                        className="w-full h-9 bg-zinc-950 border border-zinc-800 rounded-lg px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-red-500 outline-none"
                      />
                    </div>
                  </div>

                </section>)}

                {settingsPage === 'profile' && (<section data-practiced className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 shadow-xl">
                  <h3 className="text-sm sm:text-base font-bold text-white">Sport che pratichi</h3>
                  <p className="text-xs leading-snug text-zinc-400">Compaiono nel menu dell'omino sulla mappa, insieme a Explorer e al tuo preset. Cosa cambia con ognuno si decide in Preset sport.</p>
                  <div className={GRID}>
                    {PRACTICED.map(({ id, name }) => <Tile key={id} label={name} on={props.sport.practiced.includes(id)} onToggle={() => props.togglePracticed(id)} />)}
                  </div>
                  <button type="button" onClick={() => setSettingsPage('sport')} className="flex min-h-11 w-full items-center justify-between border-t border-zinc-800 pt-3 text-left text-sm font-bold text-zinc-200 cursor-pointer">
                    Preset sport <ChevronRight size={18} className="shrink-0 text-zinc-500" />
                  </button>
                </section>)}

                {/* 2. PROFILO PASSO CAI & PARAMETRI FISICI (PESO E ZAINO) */}
                {settingsPage === 'profile' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
                      <User size={20} />
                    </div>
                    <div>
                      <h3 className="flex items-center text-sm sm:text-base font-bold text-white">
                        Profilo Passo CAI & Parametri Fisici
                        <InfoButton id="pace" className="-my-3" />
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Calibra i tempi di percorrenza (Formula Munter/CAI) per tracce GPX, bussola e percorsi pianificati
                      </p>
                    </div>
                  </div>

                  {props.sport.current !== 'explorer' && <p className="text-xs text-amber-200">È acceso {sportName(props.sport, props.sport.current)}: questo è il suo passo. Quello di Explorer torna quando torni a Explorer.</p>}
                  {/* Selettore Preset Passo */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['relaxed', 'standard', 'fast', 'trail_running'] as UserPacePreset[]).map(presetKey => {
                      const cfg = PACE_PRESET_CONFIGS[presetKey];
                      const isSelected = userSettings.pacePreset === presetKey;
                      return (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() => applyPacePreset(presetKey)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-orange-600/20 border-orange-500 text-white shadow'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          }`}
                        >
                          <div className="text-xs font-bold truncate">{cfg.label}</div>
                          <div className="text-[10px] font-mono text-orange-400 mt-0.5">
                            {fmtNum(cfg.horizSpeedKmh)} km/h · +{cfg.ascentSpeedMh} m/h
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <PaceSliders pace={userSettings} onChange={v => updateUserSettings({ pacePreset: 'custom', ...v })} />

                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                    <HomePicker home={props.home} setHome={props.setHome} mapCenter={() => mapViewState.current.center} pickOnMap={props.pickHomeOnMap} />
                  </div>

                  {/* Operatore del telefono: serve alla stima del segnale nella scheda di un punto */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                    <div className="text-sm font-bold text-zinc-200">Il mio operatore</div>
                    <div className="mt-0.5 text-xs text-zinc-400">Toccando un punto vedi per primo il segnale della tua rete.</div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {NETWORKS.map(n => {
                        const on = userSettings.mobileOperator === n.id;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => updateUserSettings({ mobileOperator: on ? '' : n.id })}
                            className={`touch min-h-9 rounded-xl border px-2 text-sm font-bold ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-900 text-zinc-300'}`}
                          >
                            {n.name}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 text-xs text-zinc-400">
                      Altri operatori usano una di queste reti: Fastweb e ho. Vodafone, Kena e CoopVoce TIM, Very WindTre.
                    </div>
                  </div>

                  {/* Peso Corporeo & Peso Zaino */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <label className="block text-xs font-bold text-zinc-500 mb-1">
                        Peso Corporeo (kg)
                      </label>
                      <NumberField
                        label="Peso Corporeo (kg)"
                        min={35}
                        max={160}
                        value={userSettings.bodyWeightKg}
                        onChange={v => updateUserSettings({ bodyWeightKg: v })}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-white outline-none focus:border-orange-500"
                      />
                    </div>

                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <label className="block text-xs font-bold text-zinc-500 mb-1">
                        Peso Zaino (kg)
                      </label>
                      <NumberField
                        label="Peso Zaino (kg)"
                        min={0}
                        max={45}
                        value={userSettings.backpackWeightKg}
                        onChange={v => updateUserSettings({ backpackWeightKg: v })}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-orange-400 outline-none focus:border-orange-500"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1 bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-col justify-center">
                      <div className="text-xs font-bold text-zinc-500">Dispendio Stimato</div>
                      <div className="text-sm font-mono font-bold text-emerald-400 mt-0.5">
                        ~{approxKcalPerHourAscent} kcal/h
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        Carico tot: {fmtMax(totalWeightKg)} kg
                      </div>
                    </div>
                  </div>
                </section>)}

                {/* 3. MODALITÀ OFFLINE FORZATA & BACKUP COMPLETO JSON */}
                {settingsPage === 'data' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                      <BatteryCharging size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        Modalità Offline Forzata & Backup Dati JSON
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Risparmia batteria in alta quota ed esporta/ripristina tutti i tuoi dati in un file .JSON
                      </p>
                    </div>
                  </div>

                  {/* Toggle Modalità Offline Forzata */}
                  <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !userSettings.forceOfflineMode;
                      updateUserSettings({ forceOfflineMode: next });
                      showToast(
                        next
                          ? 'Modalità Offline Forzata ATTIVA (0 richieste di rete)'
                          : 'Modalità Offline Forzata disattivata (Rete automatica)'
                      );
                    }}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      userSettings.forceOfflineMode
                        ? 'bg-amber-950/40 border-amber-500/60 text-white'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                        <WifiOff size={15} className={userSettings.forceOfflineMode ? 'text-amber-400' : 'text-zinc-500'} />
                        <span>Forza Modalità 100% Offline (Risparmio Batteria in Quota)</span>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Blocca i tentativi di connessione su segnale debole o assente, usando solo Mappe, DEM e Bivacchi già in memoria.
                      </p>
                    </div>
                    <div
                      className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${
                        userSettings.forceOfflineMode ? 'bg-amber-500' : 'bg-zinc-700'
                      }`}
                    >
                      <div
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                          userSettings.forceOfflineMode ? 'left-6' : 'left-1'
                        }`}
                      />
                    </div>
                  </button>
                  <InfoButton id="forceOffline" className="-mr-3" />
                  </div>

                  {/* Riepilogo Dati Salvati nel Dispositivo */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div>
                      <div className="text-xs font-bold text-zinc-500">Preferiti</div>
                      <div className="text-sm font-mono font-bold text-red-400">{favorites.size}</div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-zinc-500">Tracce GPX</div>
                      <div className="text-sm font-mono font-bold text-orange-400">{tracks.length}</div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-zinc-500">Mappe Offline</div>
                      <div className="text-sm font-mono font-bold text-emerald-400">
                        {savedOfflinePackages.length + savedTypeBytes(outdoorInfo).length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-zinc-500">Punti in DB</div>
                      <div className="text-sm font-mono font-bold text-sky-400">{allPois.length}</div>
                    </div>
                  </div>

                  {/* Pulsanti Esporta / Importa Backup JSON */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportFullBackupJson}
                      className="touch min-h-9 flex-1 py-1.5 px-4 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
                    >
                      <Download size={15} />
                      <span>Esporta Backup Completo (.JSON)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => backupFileInputRef.current?.click()}
                      className="touch min-h-9 flex-1 py-1.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload size={15} />
                      <span>Importa / Ripristina Backup (.JSON)</span>
                    </button>
                  </div>
                </section>)}

                {/* Dati: esporta preferiti in GPX e svuota il database (prima erano nel menu Filtri) */}
                {settingsPage === 'data' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-2.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => exportPoisToGpx('saved')}
                    className="touch min-h-9 w-full py-1.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                  >
                    <span className="flex items-center gap-2"><Heart size={14} className="text-red-400" /> Esporta Preferiti, Waypoint & Note (Garmin / Suunto)</span>
                    <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">.GPX</span>
                  </button>
                  <div className="flex items-center">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirmClearDb) {
                        setConfirmClearDb(true);
                        setTimeout(() => setConfirmClearDb(false), 4000);
                        return;
                      }
                      setConfirmClearDb(false);
                      try { await dbService.clearAll(); } catch (e) { console.warn('Database non svuotato:', e); showToast('Non tutto è stato cancellato: riprova'); return; }
                      persistOverpassCellCache({});
                      // L'app ha ancora in memoria tracce e percorso, e alla prima modifica li riscriverebbe: si riparte da capo
                      window.location.reload();
                    }}
                    className={`w-full py-2.5 border rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      confirmClearDb
                        ? 'bg-red-600 text-white border-red-500 animate-pulse'
                        : 'bg-red-900/20 hover:bg-red-900/40 border-red-800/60 text-red-400'
                    }`}
                  >
                    <Trash2 size={14} /> {confirmClearDb ? 'Tocca di nuovo: svuota e riavvia l\'app' : 'Svuota Database Locale'}
                  </button>
                  <InfoButton id="clearData" className="-mr-3" />
                  </div>
                </section>)}

                {/* 4. PREFERENZE AVVIO MAPPA, FILTRI & FORMATO COORDINATE */}
                {settingsPage === 'map' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                      <Sliders size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        Preferenze Mappa, Coordinate & Riavvio Automatico
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Personalizza il comportamento di avvio dell'applicazione e lo stile cartografico
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {/* Salva automaticamente ultima posizione mappa */}
                    <button
                      type="button"
                      onClick={() =>
                        updateUserSettings({ autoSaveMapPosition: !userSettings.autoSaveMapPosition })
                      }
                      className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-zinc-700 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          Ricorda ultima posizione mappa, zoom e livello al riavvio
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Riapre la mappa esattamente sull'ultima valle o cima consultata
                        </div>
                      </div>
                      <div
                        className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${
                          userSettings.autoSaveMapPosition ? 'bg-emerald-500' : 'bg-zinc-700'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                            userSettings.autoSaveMapPosition ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </div>
                    </button>

                    {/* Contrasto alto: colori in index.css, classe messa da App (23/12/2026) */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={userSettings.highContrast}
                      aria-label="Contrasto alto"
                      onClick={() => updateUserSettings({ highContrast: !userSettings.highContrast })}
                      className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">Contrasto alto</div>
                        <div className="text-[11px] text-zinc-400">Testi più chiari e bordi più netti, per leggere al sole</div>
                      </div>
                      <div className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${userSettings.highContrast ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${userSettings.highContrast ? 'left-5' : 'left-0.5'}`} />
                      </div>
                    </button>

                    {/* Vibrazione alla scelta di un punto (richiesta 36): una scelta sola per tutta l'app, services/vibration.ts */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={userSettings.vibrateOnPoint}
                      aria-label="Vibrazione sui punti"
                      onClick={() => updateUserSettings({ vibrateOnPoint: !userSettings.vibrateOnPoint })}
                      className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">Vibrazione sui punti</div>
                        <div className="text-[11px] text-zinc-400">Un colpetto quando scegli un punto sulla mappa</div>
                      </div>
                      <div className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${userSettings.vibrateOnPoint ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${userSettings.vibrateOnPoint ? 'left-5' : 'left-0.5'}`} />
                      </div>
                    </button>

                    {/* Salva automaticamente filtri preferiti */}
                    <button
                      type="button"
                      onClick={() =>
                        updateUserSettings({ autoSaveFilters: !userSettings.autoSaveFilters })
                      }
                      className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-zinc-700 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          Salva e mantieni i Filtri Bivacchi/Rifugi preferiti al riavvio
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Conserva automaticamente tipologie selezionate, quota, acqua e capienza
                        </div>
                      </div>
                      <div
                        className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${
                          userSettings.autoSaveFilters ? 'bg-emerald-500' : 'bg-zinc-700'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                            userSettings.autoSaveFilters ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </div>
                    </button>
                  </div>

                  {/* Stile Mappa Predefinito & Formato Coordinate */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                      <div className="text-xs font-bold text-zinc-500">
                        Livello Mappa Predefinito
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {DEFAULT_MAP_CHOICES.map(st => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              updateUserSettings({ defaultMapStyle: st.id });
                              setMapStyle(st.id);
                            }}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              defaultMapChoice(userSettings.defaultMapStyle) === st.id
                                ? 'bg-orange-600 border-orange-500 text-white'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                      <div className="text-xs font-bold text-zinc-500">
                        Formato Coordinate Preferito
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'dd', label: 'Decimali (DD)' },
                            { id: 'dms', label: 'Gradi Min Sec (DMS)' },
                          ] as const
                        ).map(cf => (
                          <button
                            key={cf.id}
                            type="button"
                            onClick={() => updateUserSettings({ coordinateFormat: cf.id })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              userSettings.coordinateFormat === cf.id
                                ? 'bg-orange-600 border-orange-500 text-white'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {cf.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>)}

                {/* Informazioni: versione (la prova della nuova mappa è stata tolta il 21/12/2026: il 3D ora è nella mappa principale) */}
                {settingsPage === 'info' && (<section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 shadow-xl">
                  <p className="text-sm text-zinc-200">Pro Explorer <span className="font-mono text-zinc-400">{__WEB_VERSION__}</span></p>
                  <UpdateChecker pending={pendingUpdate} />
                  {/* Richiesta 21: scaricati da soli solo con il Wi-Fi, services/appUpdater.ts */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={userSettings.updatesWifiOnly}
                    aria-label="Aggiornamenti solo con il Wi-Fi"
                    onClick={() => updateUserSettings({ updatesWifiOnly: !userSettings.updatesWifiOnly })}
                    className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">Aggiornamenti solo con il Wi-Fi</div>
                      <div className="text-[11px] text-zinc-400">Con i dati del telefono non si scaricano da soli</div>
                    </div>
                    <div className={`w-10 h-5 rounded-full relative transition-colors shrink-0 ${userSettings.updatesWifiOnly ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
                      <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${userSettings.updatesWifiOnly ? 'left-5' : 'left-0.5'}`} />
                    </div>
                  </button>
                  <VersionHistory />
                </section>)}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

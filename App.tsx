// --- MOUNTPRO EXPLORER - MAIN APP COMPONENT [LOCKED LOGIC] ---
// This file contains the core logic for Map, List, GPX, Weather, and UI.
// Modifications should be minimal to preserve established functionality.

import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback, useSyncExternalStore, startTransition } from 'react';
import Supercluster, { ClusterProperties, PointFeature } from 'supercluster';
import { fetchOsmPois, dropFarNamesakes, sameKindSamePlace, searchOsmPoisByName, resolvePoiLocality, enrichPoisWithAltitude, fetchAltitudeForCoordinate, analyzeGpxTrailAndPeaks, GpxTrailAnalysisResult, computeHikingTourRoute, TourWaypoint, ComputedTourRoute, preloadOfflineAreaTrailNetwork, seedElevationCacheFromPois, seedElevationCacheFromPoints } from './services/osmService.ts'; 
import { nameParts, nearestSettlement, normalizeName } from './services/nameIndex.ts';
import { kindRank, nearestOfKind, searchKindOf } from './services/searchKinds.ts';
import { isServiceWord, serviceOf } from './services/publicServices.ts';
import { enrichPoiWithOsmAndMeta, matchesSearchCategory, normalizeSearchText, searchLocalPois, warmLocalSearch } from './services/localSearch.ts';
import { loadPoiBundle,getLoadedBundlePois, isGridCellInBundle, formatDataDate, PoiBundleMeta } from './services/poiBundle.ts';
import { dbService } from './services/dbService.ts';
import { analyzeLocationPhysics, GeoAnalysis, savedForecastAt } from './services/analysisService.ts';
import {
  PREDEFINED_ALPINE_REGIONS,
  OfflineMapPackage,
  PredefinedAlpineRegion,
  OfflineDownloadProgress,
  OfflineMapStyle,
  AlpineMacroZone,
  getOfflineMapStyleMeta,
  buildRegionPackageId,
  estimateOfflinePackageStats,
  getSavedOfflinePackages,
  deleteOfflinePackage,
  downloadCompleteOfflinePackage,
  TILE_CACHE_NAME,
} from './services/offlineMapService.ts';
import {
  UserAppSettings,
  UserPacePreset,
  PACE_PRESET_CONFIGS,
  DEFAULT_USER_SETTINGS,
  loadUserSettings,
  saveUserSettings,
  loadSavedMapStartupState,
  saveMapStartupState,
  loadSavedFiltersStartupState,
  saveFiltersStartupState,
  formatCoordinatesDms,
  formatCoordinatesByPreference,
  parseGpsCoordinatesInput,
  buildSosEmergencyReport,
  triggerFullBackupDownload,
  MountProFullBackupPayload,
  SavedStartupFiltersState,
  withLowPower,
} from './services/settingsService.ts';
import { 
  Map as MapIcon, 
  List, 
  Mountain, 
  Droplets, 
  Signal, 
  Sun, 
  Navigation, 
  ChevronLeft, 
  Info,
  Wind,
  CloudRain,
  Loader2,
  Compass,
  ImageIcon,
  Zap,
  Smartphone,
  CloudOff,
  Download,
  CheckCircle2,
  AlertCircle,
  Wifi,
  Plus,
  Crosshair,
  Minus,
  Globe,
  RefreshCw,
  Thermometer,
  Sunrise,
  Sunset,
  ArrowRight,
  Database,
  Heart, 
  Star,
  Key,
  Euro,
  Save,
  Unlock,
  Coins,
  Route,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Flag,
  ChevronRight,
  Snowflake, 
  Cloud, 
  CloudLightning,
  CloudFog,
  Clock,
  ThermometerSun, 
  Gauge, 
  Umbrella, 
  Calendar,
  Locate,
  ChevronUp,
  ChevronDown,
  Timer,
  TrendingUp,
  HeartPulse,
  ScanEye,
  Waves,
  BookOpen,
  CloudSun,
  Settings,
  ShieldAlert,
  AlertTriangle,
  User,
  Sliders,
  Upload,
  Copy,
  PhoneCall,
  BatteryCharging,
  Undo2,
  ArrowLeftRight,
  ArrowUpDown,
  Repeat,
  PenLine,
  Check,
  CircleDot,
} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { Capacitor } from '@capacitor/core';
import { exportTextFile, safeFileName } from './services/fileExport';
import { setLocalDemSource } from './services/contourLayer.ts';
import { registerLocalProtocols } from './services/maplibreProtocols.ts';
import { deleteSavedSnow, latestSnow, saveSnow } from './services/snowData.ts';
import {
  ProMarker,
  MarkerGroup,
  divIcon,
  toMapZoom,
  getAppZoom,
  OVERLAY,
  setHighlight,
  setOverlayData,
  featureCollection,
  lineFeature,
  boxFeature,
  ensureOverlayLayers,
  featureAt,
  TAPPABLE_LAYERS,
  HUT_LAYERS,
  hidePickedIcons,
  markerTappedRecently,
  buildMainStyle,
  applyBaseVisibility,
  replaceBaseStyle,
  SAVED_PHOTO,
  SAVED_DETAIL,
  savedPhotoTiles,
  reloadOnlineTiles,
} from './services/mainMap.ts';
import type { TrailProfile } from './services/trailGraph';
import { setDemSampleZoom } from './services/demSample';
import { ONLINE_DEM_MAX_ZOOM } from './services/demOnline';
import { applySummits } from './services/summitCalibration';
import { generateLoopsOffline, resetTrailRouter, routeOnTrailGraph } from './services/trailRouting';
import type { LoopProposal } from './services/loopGenerator.ts';
import LoopFinder, { type ShownLoop } from './components/LoopFinder.tsx';
import { asPlanned, bedsFrom, loopRequest, loopStops, loopVia, searchLoops } from './utils/loopForm.ts';
import AvalancheButton from './components/AvalancheButton.tsx';
import ScaleBar from './components/ScaleBar.tsx';
import { useColumnSlide } from './hooks/useColumnSlide.ts';
import { cleanLayout, placeTop, shown, TOP_BUTTONS, type TopButton, type ScalePlace } from './services/layoutChoices.ts';
import { buttonIcon, MAP_BUTTONS, RemovedButtons, type MapButtonId } from './components/mapButtons.tsx';
import ArrangeScreens, { type ArrangeScreen } from './components/ArrangeScreens.tsx';
import AppTour, { newsTourSteps, TOURS, TOUR_STEPS, TOUR_SECTION_LABELS, forgetTourSection, pendingTourSteps, resetSectionTours, saveSeen as saveSeenTourSteps, TourSection, TourStep } from './components/AppTour.tsx';
import { describeFeature, describeTrails, traceLine, formatLength, pointsAt, linesAt, metersBetween, InspectFact, InspectItem, TracedLine } from './services/mapInspect.ts';
import { attachMapImages, prepareMapImages } from './services/mapImages.ts';
import type { MapTheme } from './services/mapThemes.ts';
import { loadMapsPrefs, loadSatelliteContent, loadWinterContent, mapIdOf, saveMapsPrefs, saveSatelliteContent, saveWinterContent, type MapContent, type WinterContent } from './services/mapContent.ts';
import AvalanchePage, { type BulletinSpot } from './components/AvalanchePage.tsx';
import SosSheet from './components/SosSheet.tsx';
import { ensureLocationEnabled } from './services/locationEnabler.ts';
import { fmtMax } from './utils/poiText.ts';
import WhatsNew from './components/WhatsNew.tsx';
import { PermissionWelcome } from './components/PermissionList.tsx';
import { markPermissionsSeen, shouldAskAtStart } from './services/appPermissions.ts';
import InfoSheet from './components/InfoSheet.tsx';
import { closeInfo, currentInfo, subscribeInfo } from './services/infoTexts.ts';
import { markNewsSeen, pendingNews, type Release } from './services/whatsNew.ts';
import { ApkUpdateInfo, applyWebUpdateNow, checkForUpdates, downloadAndInstallApk, isApkQueued, isUpdateLater, updateLater } from './services/appUpdater.ts';
import { type AvalancheData, findMicroRegionId, bulletinsNeedRefresh, isBulletinExpired, isBulletinLater, BulletinSet, DANGER_COLORS, DANGER_EXPIRED, DANGER_LABELS, DangerLevel, MicroRegionFeature, currentBulletinFor, fetchAvalancheBulletins, loadCachedBulletins, loadMicroRegions } from './services/avalancheService.ts';
import {
  cleanPartialArchives,
  queueArchives,
  type ProgressFn,
  openOfflineArchive,
  getOfflineArchiveInfo,
  downloadOfflineArchive,
  importOfflineArchiveFile,
  deleteOfflineArchive,
  formatBytes,
  isOpfsSupported,
  OfflineArchiveInfo,
  OfflineArchiveKind,
} from './services/offlineVectorStore.ts';
import type { PMTiles } from 'pmtiles';

import { UpdateDot, type PendingUpdate } from './components/UpdateChecker.tsx';
import SettingsPage, { SettingsSubPage } from './components/SettingsPage.tsx';
import TrackList from './components/TrackList.tsx';
import OfflineManager from './components/OfflineManager.tsx';
import CustomAreaPicker from './components/CustomAreaPicker.tsx';
import WeatherPanel from './components/WeatherPanel.tsx';
import { listenOpenedGpx } from './services/gpxOpen.ts';
import { setPointVibration, vibrateOnPoint } from './services/vibration.ts';
import { loadPlaces, parsePlaces, PLACES_CHANGED, savePlaces, type WeatherTarget } from './services/weatherPlaces.ts';
import { forgetHere, noteHere, syncAlerts } from './services/weatherAlerts.ts';
import { onWidgetTap, syncWidget, widgetPlace as widgetPlaceOf, type WidgetTap } from './services/homeWidget.ts';
import PoiDetailPanel from './components/PoiDetailPanel.tsx';
import TrackPanel from './components/TrackPanel.tsx';
import { CloseButton, PANEL_TITLE, Tile } from './components/PanelUi.tsx';
import TrackEditBar, { type TrackEditMode } from './components/TrackEditBar.tsx';
import { KindIcon } from './components/KindIcon.tsx';
import { distsOf, elesUnknown, fullPoints, refreshClimb, trackToWaypoints, withEles, withPace, withSummits } from './services/trackEdit.ts';
import { boxAround, correctedEles } from './services/trackElevation.ts';
import { elevationsFromDem, profileDemZoom } from './services/demSample';
import { namesInBox } from './services/nameIndex.ts';
import PoiList from './components/PoiList.tsx';
import { mapView } from './utils/mapView.ts';
import { canSleepAt, hutAt, legMarks, MAX_NIGHTS, MORNING, nightsAt, sameLine, setNight, trackMarks, trackNights, tripChecks, tripDays, walkClock } from './utils/tripPlan.ts';
import { freezingLevel, raiseTop, weatherAlerts, weatherAlong } from './services/routeWeather.ts';
import type { ProfilePlace } from './services/profilePlaces.ts';
import { forecastIsOld, hourMin, isoDay, plannedDeparture, tripSeconds } from './services/departure.ts';
import { MAX_STOPS, followTrails, moveStop, placeStop, removeStop, nameStops, outAndBack, reverseStops } from './utils/tourStops.ts';
import { kmMarks, legsAround, lineKey } from './utils/routeMarks.ts';
import { buildGpx, MAX_WAYPOINTS, poiToGpxPoint, readGpxInfo, readWaypoints, trackToGpx, waypointSummits } from './services/gpxFile.ts';
import { cardPointToPoi, cleanGpxExtras, findWaypoint, isNearTrack, withAltitude } from './services/trackWaypoints.ts';
import { ascentSeconds, climbAlong } from './utils/climb.ts';
import SideMenu from './components/SideMenu.tsx';
import type { SheetSize } from './hooks/useSheetDrag.ts';
import { useFoundOnMap, viewBox } from './hooks/useFoundOnMap.ts';
import { searchOrigin } from './services/kindPlaces.ts';
import FoundChip from './components/FoundChip.tsx';
import { trackSheetHeight } from './utils/sheetHeight.ts';
import PlannerBar, { PlannerPill, isPlannerSheet, type PlannerView } from './components/PlannerBar.tsx';
import OfflineTag from './components/OfflineTag.tsx';
import { agoText } from './components/SavedWeatherNote.tsx';
import WeatherMapStrip from './components/WeatherMapStrip.tsx';
// Menu Mappe con neve e scialpinismo: si carica a parte, serve solo nella vista mappa
const MapsSheet = React.lazy(() => import('./components/MapsSheet.tsx'));
const LegendPage = React.lazy(() => import('./components/LegendPage.tsx'));
import InspectedPointCard from './components/InspectedPointCard.tsx';
import TargetLockCard from './components/TargetLockCard.tsx';
import SearchOverlay from './components/SearchOverlay.tsx';
import { OUTDOOR_KIND_LABELS, OUTDOOR_RELEASE, OUTDOOR_VECTOR_RELEASE, OUTDOOR_LATEST_SIZES, OUTDOOR_UPDATE_DISMISSED_KEY, freeSpaceGB, outdoorStale, outdoorToDownload, OFFLINE_TYPE_FILES, type OfflineMapType, LEGACY_MOCK_POI_IDS, MapPointInfo, TapChoice } from './services/appShared.ts';
import { POI, POIType, Exposure, SignalStrength } from './types.ts';
import { HomeBar } from './components/HomePicker.tsx';
import { loadHome, saveHome, withinHome, type HomePlace } from './services/homePlace.ts';
import { holdHeightUnderKeyboard } from './services/keyboardHeight.ts';
import { getDistance, lineDistancePx, getDistanceFromPointToSegment, isPointNearPolyline, computeBearing, computeSolarTimes, isNightAt, computeCaiWalkingEstimate } from './utils/geo.ts';
import { withPoi } from './utils/poiList.ts';
import { matchesPoiFilter, otherFilterCount } from './utils/poiFilter';
import { drinkableWaterNear } from './utils/nearWater.ts';
import { findAspects } from './services/aspectService.ts';
import { mergeDownloaded } from './utils/poiMerge.ts';
import { isOnline, setForcedOffline } from './services/network.ts';
import { openOnlineArchive, trimOnlineStore } from './services/onlineArchive.ts';
import { deleteZoneFiles, downloadZoneFile, mapFilesBytes, mapFileSpec, MAP_ZONES, montagnaToDownload, openZoneArchive, queuedMapFiles, savedZoneFiles, zonesInfo, type MapFileId, type MapZone, type OutdoorInfo, type ZonePick } from './services/mapZones.ts';
import { pauseDownloads, queueStatus, removeDownload, type DownloadPhase } from './services/downloads.ts';
import { useOnline } from './hooks/useOnline.ts';
import { fixFoodLabel, KIND_OF_TYPE, listKind, placeKind } from './utils/placeKind.ts';
import { kindText, nameText } from './utils/water.ts';
import { equipmentText } from './utils/pointInfo.ts';
import { useRadar } from './hooks/useRadar.ts';
import { linesOf, useRecorder } from './hooks/useRecorder.ts';
import RecordCard from './components/RecordCard.tsx';
import { useOnClickOutside } from './hooks/useOnClickOutside.ts';
import { loadSport, saveSport, sportFromBackup, sportName, sportStart, sportState, startState, switchSport, type PracticedId, type SportId, type SportState, type SportStore } from './services/sportPresets.ts';
import SportChoice from './components/SportChoice.tsx';
import type { MapsView, SkiTour } from './components/MapsSheet.tsx';
import type { Webcam } from './services/webcams.ts';
import { escapeHtml, jsArgAttr, safeCssColor } from './utils/html.ts';
import { OVERPASS_MIN_ZOOM, OVERPASS_CELL_DEG, OVERPASS_CELL_TTL_MS, OVERPASS_CELL_CACHE_KEY, loadOverpassCellCache, persistOverpassCellCache } from './services/overpassCellCache.ts';
import { createCustomIcon, createClusterIcon, createSelectedPin, countByType, groupZoom, type TypeCounts } from './services/mapIcons.ts';
import { cardWeather, mapIdsOf, poiIdOf, poiToPoint, type CardPoint } from './utils/mapPoint.ts';
import { getWeatherIcon } from './components/weatherIcons.tsx';
import { TrackPoint, TrackStats, LoadedTrack, GpxWeatherWatchData, TargetLockPoint, TRACK_COLORS } from './services/trackTypes.ts';

// --- [LOCKED FEATURE] UTILS & GEOMETRY ---
// DO NOT MODIFY GEOMETRY FUNCTIONS WITHOUT PERMISSION




/** Tracce salvate prima del 27/12/2026: il dislivello vecchio era troppo alto, si rifà quando si rileggono. */
const withFreshClimb = (t: LoadedTrack): LoadedTrack => {
  try {
    const s = loadUserSettings();
    return refreshClimb(cleanGpxExtras(t), { horizKmh: s.horizSpeedKmh || 4, ascentMh: s.ascentSpeedMh || 350 });
  } catch (err) { // una traccia rovinata non deve impedire di rileggere le altre
    console.warn('Dislivello non ricalcolato:', err);
    return t;
  }
};

export default function App() {
  // --- [MODULAR FEATURE 6] STATO IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP ---
  const [userSettings, setUserSettings] = useState<UserAppSettings>(() => loadUserSettings());
  const { lowPower } = userSettings;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Preset sport (services/sportPresets.ts): di partenza «Explorer», le scelte di sempre
  const [sport, setSport] = useState<SportStore>(loadSport);
  const [sportAtStart] = useState(() => startState(sport));
  const [isSportMenuOpen, setIsSportMenuOpen] = useState(false);
  const [mapsPrefsEpoch, setMapsPrefsEpoch] = useState(0);
  // A4.4: pulsanti nascosti con un tocco su un punto vuoto della mappa (come Mapy)
  const [trackEditActive, setTrackEditActive] = useState<TrackEditMode>(null);
  // Fa uscire la barra taglia/unisci dal lavoro in corso (Indietro, pannello chiuso)
  const [trackEditExitKey, setTrackEditExitKey] = useState(0);
  const [profileTouching, setProfileTouching] = useState(false);
  // Sotto-pagina aperta nelle Impostazioni (null = elenco); si azzera quando le Impostazioni si chiudono
  const [settingsPage, setSettingsPage] = useState<SettingsSubPage | null>(null);
  useEffect(() => { if (!isSettingsOpen) setSettingsPage(null); }, [isSettingsOpen]);
  const [sosResolvedAltitude, setSosResolvedAltitude] = useState<number | null>(null);
  const [isResolvingSosAltitude, setIsResolvingSosAltitude] = useState(false);
  const [sosGpsFix, setSosGpsFix] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [sosLocating, setSosLocating] = useState(false);
  const [sosGpsError, setSosGpsError] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false); 
  const [selectedPoi, setSelectedPoi] = useState<POI | null>(null);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);
  const [analysisTry, setAnalysisTry] = useState(0); // «Riprova» del meteo nella scheda completa
  const [viewMode, setViewMode] = useState<'list' | 'map'>(() => userSettings.layout.start); 
  const [geoAnalysis, setGeoAnalysis] = useState<GeoAnalysis | null>(null); 
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState(false);
  const isOffline = !useOnline();
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<'idle' | 'fetching' | 'saving' | 'done'>('idle');
  const [downloadCount, setDownloadCount] = useState(0);

  // New state for highlighting selected search result
  const [highlightedPoiId, setHighlightedPoiId] = useState<string | null>(null);

  // Weather Widget State
  const [centerWeather, setCenterWeather] = useState<{ temp: number; code: number; humidity: number } | null>(null);
  const [weatherOverlayActive, setWeatherOverlayActive] = useState(false);
  
  // Area Weather Panel State
  const [isWeatherPanelOpen, setIsWeatherPanelOpen] = useState(false);
  const [areaWeatherInfo, setAreaWeatherInfo] = useState<GeoAnalysis | null>(null);
  const [isLoadingAreaWeather, setIsLoadingAreaWeather] = useState(false);
  const [weatherTarget, setWeatherTarget] = useState<WeatherTarget | null>(null);
  const [weatherSearching, setWeatherSearching] = useState(false);
  const weatherRequestRef = useRef(0);
  // Remove unused Ref for weather panel since we are full screen now
  const weatherPanelRef = useRef<HTMLDivElement>(null); 


  // Location State
  const [isLocating, setIsLocating] = useState(false);
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
  const [userHeading, setUserHeading] = useState<number>(0);
  const userHeadingRef = useRef<number>(0);
  // La bussola ascolta sempre gli eventi; dove il browser richiede un permesso (iOS) lo si chiede al tap su
  // "La mia posizione" e, se concesso, l'ascolto viene riagganciato (vedi ensureCompassPermission)
  const [compassListenerKey, setCompassListenerKey] = useState(0);
  const compassPermissionAskedRef = useRef(false);
  const locationWatchId = useRef<number | null>(null);
  const shouldCenterRef = useRef<boolean>(false);

  // Note Draft State
  const [userNoteDraft, setUserNoteDraft] = useState('');
  const [allPois, setAllPois] = useState<POI[]>([]);

  // GPX & Trails State (inizializzato in testa al componente per garantire disponibilità in tutti gli hook)
  const [isTrailsMenuOpen, setIsTrailsMenuOpen] = useState(false);
  const [tracks, setTracks] = useState<LoadedTrack[]>([]);
  const [focusedTrackId, setFocusedTrackId] = useState<string | null>(null);
  const [hoveredTrackIndex, setHoveredTrackIndex] = useState<number | null>(null);
  const [pairTrackIndex, setPairTrackIndex] = useState<number | null>(null); // secondo punto del profilo («Confronta due punti»)
  const [isTrackPanelOpen, setIsTrackPanelOpen] = useState(false);
  /** Aperta e sulla mappa: nella Lista resta in attesa e torna con la mappa */
  const isTrackSheetVisible = isTrackPanelOpen && viewMode === 'map';
  /** Scheda della traccia: solo il nome, un terzo, due terzi, tutto schermo (richiesta 55) */
  const [trackSize, setTrackSize] = useState<SheetSize>('third');
  const isTrackPanelExpanded = trackSize === 'mid' || trackSize === 'full';
  const hoveredTrackPoint = useMemo(() => {
    // A pannello chiuso il pallino del profilo non deve restare sulla mappa
    if (hoveredTrackIndex === null || !focusedTrackId || !isTrackPanelOpen) return null;
    const track = tracks.find(t => t.id === focusedTrackId) || tracks[0];
    if (!track || !track.points) return null;
    return track.points[hoveredTrackIndex];
  }, [hoveredTrackIndex, focusedTrackId, tracks, isTrackPanelOpen]);
  const [filterByTrack, setFilterByTrack] = useState(false);
  const [trackBuffer, setTrackBuffer] = useState(2);
  
  // Favorites State
  const [routePinIds, setRoutePinIds] = useState<Set<string>>(() => new Set()); // punti con la goccia lungo la traccia
  const [favorites, setFavorites] = useState<Set<string>>(() => {
     try {
       const saved = localStorage.getItem('mountpro_favorites');
       const ids: string[] = saved ? JSON.parse(saved) : [];
       const cleaned = ids.filter(id => !LEGACY_MOCK_POI_IDS.has(id));
       if (cleaned.length !== ids.length) localStorage.setItem('mountpro_favorites', JSON.stringify(cleaned));
       return new Set(cleaned);
     } catch (e) {
       return new Set();
     }
  });
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(() => {
    const initSettings = loadUserSettings();
    if (initSettings.autoSaveFilters) {
      const savedF = loadSavedFiltersStartupState();
      if (savedF) return Boolean(savedF.showFavoritesOnly);
    }
    return Boolean(sportAtStart?.filters.showFavoritesOnly);
  });
  const [home, setHomeState] = useState<HomePlace | null>(loadHome);
  const [homeMaxKm, setHomeMaxKm] = useState<number>(() => (loadUserSettings().autoSaveFilters ? loadSavedFiltersStartupState() : home && sportAtStart?.filters)?.homeMaxKm || 0);
  const setHome = (h: HomePlace | null) => { saveHome(h); setHomeState(h); if (!h) setHomeMaxKm(0); };
  const mapViewState = useRef((() => {
    const initSettings = loadUserSettings();
    if (initSettings.autoSaveMapPosition) {
      const savedM = loadSavedMapStartupState();
      if (savedM) {
        return { center: { lat: savedM.lat, lng: savedM.lng }, zoom: savedM.zoom };
      }
    }
    return { center: { lat: 46.2, lng: 11.4 }, zoom: 9 };
  })());
  
  const [isMapReady, setIsMapReady] = useState(false);
  // Tracce e percorso dell'ultima volta riletti: prima di allora una traccia nuova verrebbe sostituita da quelle salvate
  const [isSessionRestored, setIsSessionRestored] = useState(false);

  // SCROLL REF FOR DETAIL PANEL
  const detailScrollRef = useRef<HTMLDivElement>(null);

  // SEARCH AUTOCOMPLETE STATE (MODALITÀ PAGINA INTERA STILE OSMAND CON ORDINAMENTO, CATEGORIE E RICERCHE RECENTI)
  const [searchSuggestions, setSearchSuggestions] = useState<POI[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchCategoryFilter, setSearchCategoryFilter] = useState<'all' | 'bivouac' | 'refuge' | 'water' | 'peaks' | 'nearby'>('all');
  const [searchOsmSubkindFilter, setSearchOsmSubkindFilter] = useState<string>('all');
  const [searchSortMode, setSearchSortMode] = useState<'relevance' | 'distance'>('relevance');
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState<number>(-1);
  const [isRemoteAutocompleteLoading, setIsRemoteAutocompleteLoading] = useState(false);
  const [recentSearchPois, setRecentSearchPois] = useState<POI[]>(() => {
    try {
      const raw = localStorage.getItem('mountpro_recent_searches_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(p => p?.id && p.coordinates).slice(0, 12).map(fixFoodLabel) : [];
    } catch {
      return [];
    }
  });
  const searchTimeoutRef = useRef<any>(null);
  // Ricerca online in corso o già fatta: riparte solo se cambiano parola o categoria,
  // non a ogni posizione GPS o cambio della lista dei punti (prima i risultati tardavano 4+ s)
  const remoteSearchRef = useRef<{ key: string; results: POI[] | null; pending: boolean; started: boolean }>({
    key: '', results: null, pending: false, started: false,
  });
  const latestShowRemoteRef = useRef<(r: POI[]) => void>(() => {});
  const fullScreenSearchInputRef = useRef<HTMLInputElement>(null);

  const savePoiToRecentSearches = useCallback((poi: POI) => {
    setRecentSearchPois(prev => {
      const next = [poi, ...prev.filter(item => item.id !== poi.id)].slice(0, 8);
      try {
        localStorage.setItem('mountpro_recent_searches_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearchPois([]);
    try {
      localStorage.removeItem('mountpro_recent_searches_v1');
    } catch {}
  }, []);
  
  // PENDING FOCUS REF (For robust List->Map transition)
  const pendingFocusRef = useRef<POI | null>(null);

  // Toast feedback state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // Pulsante facoltativo nell'avviso (es. «Scarica»): in quel caso resta più a lungo
  const [toastAction, setToastAction] = useState<{ label: string; run: () => void } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string, action?: { label: string; run: () => void }) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    setToastAction(action ?? null);
    toastTimerRef.current = setTimeout(() => { setToastMessage(null); setToastAction(null); }, action ? 7000 : 3000);
  };

  // PWA Install State

  // Fullscreen State & Handler
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        } else if ((document.documentElement as any).webkitRequestFullscreen) {
          await (document.documentElement as any).webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        }
      }
    } catch (err) {
      console.warn("Fullscreen toggle error:", err);
    }
  };

  // All'avvio: archivio POI della zona (OpenStreetMap, incluso nell'app) + POI salvati nel DB locale
  useEffect(() => {
    const loadData = async () => {
      try {
        const [rawStoredPois, bundle] = await Promise.all([dbService.getAllPois(), loadPoiBundle()]);
        if (bundle) poiBundleMetaRef.current = bundle.meta;
        // Rimuove dal DB i vecchi POI dimostrativi inventati e il vecchio catalogo regionale scritto a mano
        // (sostituito dall'archivio OpenStreetMap); si tengono solo i punti del catalogo con una nota personale.
        const isObsolete = (p: POI) => LEGACY_MOCK_POI_IDS.has(p.id) || (p.id.startsWith('reg-') && !p.userNote);
        const obsoleteIds = rawStoredPois.filter(isObsolete).map(p => p.id);
        if (obsoleteIds.length > 0) {
          await dbService.deletePois(obsoleteIds).catch(() => {});
        }
        const storedPois = rawStoredPois.filter(p => !isObsolete(p));
        const baseMap = new Map<string, POI>();

        bundle?.pois.forEach(p => baseMap.set(p.id, p));

        // POI salvati nel DB locale (scaricati fuori zona, creati dall'utente, con note):
        // per i punti presenti nell'archivio vale il dato dell'archivio, più la nota personale
        storedPois.forEach(p => {
          const existing = baseMap.get(p.id);
          if (existing) {
            if (p.userNote) baseMap.set(p.id, { ...existing, userNote: p.userNote });
          } else {
            baseMap.set(p.id, fixFoodLabel(p));
          }
        });
        
        // Ripristina anche il backup locale delle note personali da localStorage
        try {
          const notesBackupRaw = localStorage.getItem('mountpro_notes_backup');
          if (notesBackupRaw) {
            const notesMap: Record<string, string> = JSON.parse(notesBackupRaw);
            if (Object.keys(notesMap).some(id => LEGACY_MOCK_POI_IDS.has(id))) {
              LEGACY_MOCK_POI_IDS.forEach(id => delete notesMap[id]);
              localStorage.setItem('mountpro_notes_backup', JSON.stringify(notesMap));
            }
            Object.entries(notesMap).forEach(([poiId, noteText]) => {
              const ex = baseMap.get(poiId);
              if (ex && noteText) {
                baseMap.set(poiId, { ...ex, userNote: noteText });
              }
            });
          }
        } catch (err) {}

        const combined = Array.from(baseMap.values());
        setAllPois(combined);
        seedElevationCacheFromPois(combined);

        // --- [MODULAR OFFLINE PERSISTENCE] Ripristino sessione offline (Tracce GPX, Analisi, Meteo, Tour) ---
        try {
          const savedTracks = await dbService.getOfflineItem<LoadedTrack[]>('active_gpx_tracks_v1');
          if (savedTracks && Array.isArray(savedTracks) && savedTracks.length > 0) {
            setTracks(savedTracks.map(withFreshClimb));
            setFocusedTrackId(savedTracks[0].id);
            savedTracks.forEach(t => seedElevationCacheFromPoints(t.points));
          }
          const savedTrailAnalysis = await dbService.getOfflineItem<Record<string, GpxTrailAnalysisResult>>('gpx_trail_analysis_v1');
          if (savedTrailAnalysis && typeof savedTrailAnalysis === 'object') {
            setGpxTrailAnalysis(savedTrailAnalysis);
          }
          const savedWeatherWatch = await dbService.getOfflineItem<Record<string, any>>('gpx_weather_watch_v1');
          if (savedWeatherWatch && typeof savedWeatherWatch === 'object') {
            setGpxWeatherWatch(savedWeatherWatch);
          }
          const savedTourWps = await dbService.getOfflineItem<TourWaypoint[]>('tour_waypoints_v1').catch(() => null);
          if (savedTourWps && Array.isArray(savedTourWps) && savedTourWps.length > 0) {
            setTourWaypoints(savedTourWps);
            setTourLoopBack(await dbService.getOfflineItem<boolean>('tour_loop_v1').catch(() => null) === true);
          }
          tourLoadedRef.current = true;
          const cachedCenterWeather = localStorage.getItem('mountpro_center_weather_v1');
          if (cachedCenterWeather) {
            const parsedCw = JSON.parse(cachedCenterWeather);
            if (parsedCw && typeof parsedCw.temp === 'number') {
              setCenterWeather(parsedCw);
            }
          }
          // Carica i pacchetti Mappe Offline salvati in IndexedDB
          const savedOfflinePkgs = await getSavedOfflinePackages();
          if (savedOfflinePkgs.length > 0) {
            setSavedOfflinePackages(savedOfflinePkgs);
            setOfflineManagerTab('downloaded');
          }
        } catch (offlineRestoreErr) {
          console.warn("Offline state restore error:", offlineRestoreErr);
        } finally {
          tourLoadedRef.current = true;
        }
      } catch (e) {
        tourLoadedRef.current = true;
        console.error("Failed to load from DB", e);
        const bundle = await loadPoiBundle();
        if (bundle) poiBundleMetaRef.current = bundle.meta;
        const fallbackPois = bundle ? [...bundle.pois] : [];
        setAllPois(fallbackPois);
        seedElevationCacheFromPois(fallbackPois);
      }
    };
    void loadData().then(() => setIsSessionRestored(true));
  }, []);

  useEffect(() => {
    if (highlightedPoiId) {
      const timer = setTimeout(() => {
        setHighlightedPoiId(null);
      }, 2500); 
      return () => clearTimeout(timer);
    }
  }, [highlightedPoiId]);

  useEffect(() => {
    if (selectedPoi) {
      setUserNoteDraft(selectedPoi.userNote || '');
    }
  }, [selectedPoi]);

  useEffect(() => {
      if (isDetailPanelOpen && detailScrollRef.current) {
          detailScrollRef.current.scrollTop = 0;
      }
  }, [selectedPoi, isDetailPanelOpen]);
  
  // --- BUSSOLA: la direzione aggiorna direttamente il DOM del marker (nessun re-render a 60 Hz);
  // lo stato React viene aggiornato al massimo ~4 volte al secondo e solo per variazioni >= 3°.
  useEffect(() => {
      if (typeof window === 'undefined' || !window.DeviceOrientationEvent || lowPower) return;
      const hasAbsoluteEvent = 'ondeviceorientationabsolute' in window;
      const eventName = hasAbsoluteEvent ? 'deviceorientationabsolute' : 'deviceorientation';
      let lastStateUpdate = 0;
      let lastStateHeading = userHeadingRef.current;

      const handleOrientation = (event: DeviceOrientationEvent) => {
          let heading: number | null = null;
          const webkitHeading = (event as any).webkitCompassHeading;
          if (typeof webkitHeading === 'number' && !Number.isNaN(webkitHeading)) {
              heading = webkitHeading; // iOS: già riferito al nord magnetico
          } else if (event.alpha !== null && (hasAbsoluteEvent || event.absolute)) {
              heading = (360 - event.alpha) % 360; // Android: solo se l'orientamento è assoluto (riferito al nord)
          }
          if (heading === null) return;

          userHeadingRef.current = heading;
          const arrow = userLocationMarkerRef.current?.getElement()?.querySelector<HTMLElement>('.user-heading-arrow');
          if (arrow) arrow.style.transform = `rotate(${heading}deg)`;

          const now = performance.now();
          const delta = Math.abs(((heading - lastStateHeading + 540) % 360) - 180);
          if (now - lastStateUpdate >= 250 && delta >= 3) {
              lastStateUpdate = now;
              lastStateHeading = heading;
              setUserHeading(Math.round(heading));
          }
      };
      window.addEventListener(eventName, handleOrientation as EventListener);
      return () => window.removeEventListener(eventName, handleOrientation as EventListener);
  }, [compassListenerKey, lowPower]);

  // iOS 13+ richiede un permesso esplicito, concedibile solo da un gesto dell'utente (es. tasto Localizzami)
  const ensureCompassPermission = useCallback(async () => {
      const DOE = (window as any).DeviceOrientationEvent;
      if (compassPermissionAskedRef.current || !DOE || typeof DOE.requestPermission !== 'function') return;
      compassPermissionAskedRef.current = true;
      try {
          const result = await DOE.requestPermission();
          if (result === 'granted') setCompassListenerKey(k => k + 1);
          else compassPermissionAskedRef.current = false; // permetti un nuovo tentativo al prossimo tap
      } catch {
          compassPermissionAskedRef.current = false;
      }
  }, []);

  // La ricerca si apre ora come vista dedicata a tutto schermo stile OsmAnd (si chiude con freccia Indietro, ESC o selezione risultato)

  /** Punti appena trovati o scaricati: si aggiungono e si salvano solo quelli nuovi o completati, mai l'elenco intero (difetto 189).
   *  Note e preferiti dei punti già presenti restano */
  const addPois = (found: POI[]) => {
     const { changed } = mergeDownloaded(allPoisRef.current, found);
     if (changed.length === 0) return;
     setAllPois(prev => mergeDownloaded(prev, found).all);
     dbService.savePois(changed).catch(err => console.warn('Salvataggio POI fallito:', err));
  };

  const toggleFavorite = async (e: React.MouseEvent, poi: POI) => {
     e.stopPropagation();
     const newFavs = new Set(favorites);
     const added = !newFavs.has(poi.id);
     if (added) newFavs.add(poi.id); else newFavs.delete(poi.id);
     setFavorites(newFavs);
     // Prima l'elenco, poi il punto: dbService copia al sicuro solo i punti che risultano preferiti
     try {
       localStorage.setItem('mountpro_favorites', JSON.stringify([...newFavs]));
     } catch (e) { }
     if (added) setAllPois(prev => withPoi(prev, poi));
     if (added) await dbService.savePois([poi]).catch(err => console.warn('Preferito non salvato in archivio:', err));
  };

  const saveUserNote = async () => {
    if (!selectedPoi) return;
    const updatedPoi = { ...selectedPoi, userNote: userNoteDraft };
    setAllPois(prev => withPoi(prev, updatedPoi, true));
    setSelectedPoi(updatedPoi);
    // Prima le note in localStorage, poi l'archivio: a telefono pieno la nota resta comunque
    try {
      const notesBackupRaw = localStorage.getItem('mountpro_notes_backup');
      const notesMap: Record<string, string> = notesBackupRaw ? JSON.parse(notesBackupRaw) : {};
      if (userNoteDraft.trim()) {
        notesMap[updatedPoi.id] = userNoteDraft.trim();
      } else {
        delete notesMap[updatedPoi.id];
      }
      localStorage.setItem('mountpro_notes_backup', JSON.stringify(notesMap));
    } catch (e) {}
    await dbService.savePois([updatedPoi]).catch(err => console.warn('Nota non salvata in archivio:', err));
    showToast('Nota salvata');
  };

  // --- [MODULAR FEATURE 3] GPX WAYPOINT EXPORTER ---
  const exportPoisToGpx = (mode: 'saved' | 'filtered' | 'single', singlePoi?: POI) => {
    let listToExport: POI[] = [];
    if (mode === 'single' && singlePoi) {
      listToExport = [singlePoi];
    } else if (mode === 'saved') {
      listToExport = allPois.filter(
        p => favorites.has(p.id) || (p.userNote && p.userNote.trim().length > 0) || p.id.startsWith('custom-')
      );
    } else {
      listToExport = shownPois; // quelli contati nei Filtri: nella Lista senza tipi sono tutti (difetto 186)
    }

    if (listToExport.length === 0) {
      showToast("Nessun punto da esportare. Aggiungi preferiti, note o seleziona filtri.");
      return;
    }

    const title = mode === 'saved' ? 'Preferiti e Note' : mode === 'single' ? singlePoi?.name : 'Punti Filtrati';
    const gpxContent = buildGpx({ name: `Pro Explorer Waypoints (${title})`, points: listToExport.map(poiToGpxPoint) });

    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = mode === 'single' && singlePoi
      ? `proexplorer_${safeFileName(singlePoi.name)}.gpx`
      : `proexplorer_waypoints_${mode}_${dateStr}.gpx`;
    exportTextFile(fileName, gpxContent, 'application/gpx+xml')
      .then(r => { if (r !== 'cancelled') showToast(`Esportati ${listToExport.length} waypoint in formato .GPX`); })
      .catch(() => showToast('Esportazione GPX non riuscita'));
  };

  // --- [MODULAR FEATURE 4] TARGET LOCK & COMPASS STATE ---
  const [targetLock, setTargetLock] = useState<TargetLockPoint | null>(null);
  const targetLockRef = useRef<TargetLockPoint | null>(null);
  useEffect(() => {
    targetLockRef.current = targetLock;
  }, [targetLock]);
  const targetLockLayerGroupRef = useRef<MarkerGroup | null>(null);
  const [pickingTargetOrigin, setPickingTargetOrigin] = useState<{
    lat: number;
    lng: number;
    altitude: number | null;
    name: string;
  } | null>(null);
  const pickingTargetOriginRef = useRef<typeof pickingTargetOrigin>(null);
  useEffect(() => {
    pickingTargetOriginRef.current = pickingTargetOrigin;
  }, [pickingTargetOrigin]);
  const [isInspectedExpanded, setIsInspectedExpanded] = useState(false);
  const inspectedSwipeRef = useRef<number | null>(null);

  // --- [MODULAR FEATURE 1] GPX WEATHER WATCH STATE (CON DATA E ORA PARTENZA + INPUT TASTIERA MOBILE) ---
  const [gpxWeatherWatch, setGpxWeatherWatch] = useState<Record<string, GpxWeatherWatchData>>({});
  const [isLoadingGpxWeather, setIsLoadingGpxWeather] = useState(false);
  /** Perché manca il meteo per la partenza scelta */
  const [gpxWeatherError, setGpxWeatherError] = useState<string | null>(null);
  const [gpxWeatherDepartureDate, setGpxWeatherDepartureDate] = useState(() => isoDay(new Date()));
  const [gpxWeatherDepartureTime, setGpxWeatherDepartureTime] = useState(() => hourMin(new Date()));

  // --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] GPX TRAIL SURFACES, WAYTYPES, SAC & OSM PEAK STATE ---
  const [gpxTrailAnalysis, setGpxTrailAnalysis] = useState<Record<string, GpxTrailAnalysisResult>>({});
  const [isLoadingTrailAnalysis, setIsLoadingTrailAnalysis] = useState(false);

  // --- [MODULAR FEATURE 1.3] PIANIFICATORE RAPIDO "AGGIUNGI AL TOUR" (MULTI-WAYPOINT ROUTE BUILDER) ---
  const [rawTourWaypoints, setRawTourWaypoints] = useState<TourWaypoint[]>([]);
  const setTourWaypoints = useCallback((next: TourWaypoint[] | ((prev: TourWaypoint[]) => TourWaypoint[])) =>
    setRawTourWaypoints(prev => followTrails(typeof next === 'function' ? next(prev) : next)), []);
  const tourLoadedRef = useRef(false);
  const [tourLoopBack, setTourLoopBack] = useState(false);
  /** Le tappe con i nomi giusti per l'ordine di adesso: «Partenza», «Punto 2»… (utils/tourStops.ts) */
  const tourWaypoints = useMemo(() => nameStops(rawTourWaypoints, tourLoopBack), [rawTourWaypoints, tourLoopBack]);
  const [isComputingTour, setIsComputingTour] = useState(false);
  const [computedTourRoute, setComputedTourRoute] = useState<ComputedTourRoute | null>(null);
  const tourPlannerLayerGroupRef = useRef<MarkerGroup | null>(null);
  // Disegno del percorso sulla mappa (come Komoot): ogni tocco è una tappa agganciata ai sentieri
  const [isDrawingTour, setIsDrawingTour] = useState(false);
  const drawingTourRef = useRef(false);
  /** Categoria cercata mostrata sulla mappa (hooks/useFoundOnMap.ts) */
  const foundRef = useRef<ReturnType<typeof useFoundOnMap> | null>(null);
  const openFoundRef = useRef<(poi: POI, held: boolean) => void>(() => {});
  const tapPlannerRef = useRef<(point: { x: number; y: number }) => boolean>(() => false);
  drawingTourRef.current = isDrawingTour;
  // Il pianificatore è un ambiente a sé: barra, menu ⋮ oppure pannello con tappe e profilo (components/PlannerBar.tsx)
  const [plannerView, setPlannerView] = useState<PlannerView>('bar');
  /** Tappa toccata sulla mappa (id): la barra chiede cosa farne */
  const [pickedStop, setPickedStop] = useState<string | null>(null);
  const [pickingHome, setPickingHome] = useState(false);
  const pickingHomeRef = useRef(pickingHome);
  /** Menu aperto, o chiuso proprio da questo tocco */
  const menuJustClosedRef = useRef(() => false);
  pickingHomeRef.current = pickingHome;
  /** Sulla mappa c'è il mirino: disegno del percorso o scelta della casa */
  const mapWork = isDrawingTour || pickingHome;
  const [tourProfile, setTourProfile] = useState<TrailProfile>(() =>
    localStorage.getItem('proexplorer_tour_profile_v1') === 'alpine' ? 'alpine' : 'hike'
  );
  useEffect(() => { localStorage.setItem('proexplorer_tour_profile_v1', tourProfile); }, [tourProfile]);
  // «Annulla»: stati precedenti delle tappe (qualsiasi modifica: tocco, trascinamento, inverti...)
  const tourHistoryRef = useRef<{ wps: TourWaypoint[]; loop: boolean; profile: TrailProfile }[]>([]);
  const tourPrevRef = useRef<{ wps: TourWaypoint[]; loop: boolean; profile: TrailProfile } | null>(null);
  const tourUndoingRef = useRef(false);
  const [tourHistoryLen, setTourHistoryLen] = useState(0);
  // Disegno: i prossimi tratti seguono i sentieri o vanno in linea retta (fuori sentiero, scialpinismo)
  const [drawStraight, setDrawStraight] = useState(false);
  // Andatura del pianificatore: 1.25 lenta, 1 normale (DIN/CAI), 0.8 veloce
  const [tourPace, setTourPace] = useState<number>(() => {
    const v = Number(localStorage.getItem('proexplorer_tour_pace_v1'));
    return v === 1.25 || v === 0.8 ? v : 1;
  });
  useEffect(() => { localStorage.setItem('proexplorer_tour_pace_v1', String(tourPace)); }, [tourPace]);
  // Partenza del percorso che si disegna: di solito è per domani mattina, non per adesso
  const [planDeparture, setPlanDeparture] = useState(() => ({ ...plannedDeparture(new Date()), chosen: false }));
  useEffect(() => {
    // Riaperto dopo ore: una partenza mai scelta, o di un giorno passato, si rifà
    if (isDrawingTour) setPlanDeparture(d => (d.chosen && d.date >= isoDay(new Date()) ? d : { ...plannedDeparture(new Date()), chosen: false }));
  }, [isDrawingTour]);
  const drawStraightRef = useRef(false);
  drawStraightRef.current = drawStraight;

  const toggleWaypointInTour = useCallback((wp: TourWaypoint) => {
    setTourWaypoints(prev => {
      const exists = prev.some(item => item.id === wp.id);
      if (exists) {
        const next = removeStop(prev, prev.findIndex(item => item.id === wp.id));
        showToast(`Tolto dal percorso: ${wp.name}`);
        if (next.length === 0) setComputedTourRoute(null);
        return next;
      }
      if (prev.length >= MAX_STOPS) {
        showToast(`Massimo ${MAX_STOPS} tappe per percorso`);
        return prev;
      }
      const next = [...prev, wp];
      showToast(`Tappa ${next.length} aggiunta al percorso: ${wp.name}`);
      return next;
    });
  }, []);

  const moveTourWaypoint = useCallback((from: number, to: number) => setTourWaypoints(prev => moveStop(prev, from, to)), []);

  const reverseTourWaypoints = useCallback(() => {
    setTourWaypoints(prev => reverseStops(prev, tourLoopBack));
    showToast(tourLoopBack ? 'Anello nell\'altro verso, stessa partenza' : 'Percorso invertito');
  }, [tourLoopBack]);

  const clearTourPlanner = useCallback(() => {
    setTourWaypoints([]);
    setComputedTourRoute(null);
    setTourLoopBack(false);
    showToast('Percorso svuotato', { label: 'Annulla', run: undoTourEdit });
  }, []);
  useEffect(() => {
    const cur = { wps: tourWaypoints, loop: tourLoopBack, profile: tourProfile };
    const prev = tourPrevRef.current;
    tourPrevRef.current = cur;
    if (!prev || tourUndoingRef.current) {
      tourUndoingRef.current = false;
      return;
    }
    tourHistoryRef.current = [...tourHistoryRef.current.slice(-49), prev];
    setTourHistoryLen(tourHistoryRef.current.length);
  }, [tourWaypoints, tourLoopBack, tourProfile]);
  const undoTourEdit = useCallback(() => {
    const last = tourHistoryRef.current.pop();
    setTourHistoryLen(tourHistoryRef.current.length);
    if (!last) return;
    tourUndoingRef.current = true;
    setTourWaypoints(last.wps);
    setTourLoopBack(last.loop);
    setTourProfile(last.profile);
  }, []);
  /** Andata e ritorno: si torna indietro per le stesse tappe */
  const outAndBackTour = useCallback(() => {
    const next = outAndBack(tourWaypoints);
    if (!next) { showToast(`Troppe tappe: con il ritorno sarebbero più di ${MAX_STOPS}`); return; }
    setTourLoopBack(false);
    setTourWaypoints(next);
    showToast('Andata e ritorno: aggiunto il rientro per la stessa via');
  }, [tourWaypoints]);
  /** Cime e rifugi attorno alla partenza, da preferire in un giro */
  const loopWishes = async (from: { lat: number; lng: number }, peaks: boolean, huts: boolean, days: number) => {
    const wide = Math.max(1, days / 2), box = { south: from.lat - 0.09 * wide, north: from.lat + 0.09 * wide, west: from.lng - 0.13 * wide, east: from.lng + 0.13 * wide };
    const tops = peaks ? (await namesInBox(['peak'], box)).map(h => ({ lat: h.lat, lon: h.lng, name: h.name, kind: 'peak' as const })) : [];
    const beds = huts ? allPois.filter(p => p.type === POIType.REFUGE && p.coordinates.lat > box.south && p.coordinates.lat < box.north && p.coordinates.lng > box.west && p.coordinates.lng < box.east)
      .map(p => ({ lat: p.coordinates.lat, lon: p.coordinates.lng, name: p.name, kind: 'hut' as const })) : [];
    return [...tops, ...beds];
  };
  const newTapId = () => `tap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const moveTourWaypointTo = useCallback((index: number, lat: number, lng: number) => {
    setTourWaypoints(prev => placeStop(prev, index, lat, lng, newTapId()));
  }, []);
  /** Dito sul profilo: pallino rosso nel punto corrispondente della mappa */
  const showProfilePointOnMap = useCallback((pt: { lat: number; lng: number } | null, second?: { lat: number; lng: number } | null, held = !!pt) => {
    setProfileTouching(held);
    const map = mapRef.current;
    if (!map) return;
    // Due punti a confronto: blu e bianco, come sul profilo
    const spot = (q: { lat: number; lng: number }, look = {}) => ({ type: 'Feature' as const, properties: { spot: true, ...look }, geometry: { type: 'Point' as const, coordinates: [q.lng, q.lat] } });
    setHighlight(map, !pt ? [] : second ? [spot(pt, { fill: '#3b82f6', ring: '#ffffff' }), spot(second, { fill: '#ffffff', ring: '#3b82f6' })] : [spot(pt)]);
  }, []);
  /** Il tratto che arriva alla tappa index passa da sentiero a linea retta e viceversa */
  const toggleLegStraight = useCallback((index: number) => {
    setTourWaypoints(prev => prev.map((w, i) => (i === index ? { ...w, straight: !w.straight } : w)));
  }, []);
  const removeTourWaypointAt = useCallback((index: number) => {
    setPickedStop(null);
    setTourWaypoints(prev => removeStop(prev, index));
    showToast('Tappa tolta · «Annulla» per rimetterla');
  }, []);
  const startDrawingTour = () => {
    clearInspectedLocation();
    setSelectedPoi(null);
    setWebcams(null);
    setSkiTour(null);
    setIsTrailsMenuOpen(false);
    setIsLayersMenuOpen(false);
    setIsTrackPanelOpen(false);
    setPlannerView('bar');
    setPickedStop(null);
    setViewMode('map');
    setIsDrawingTour(true);
  };
  /** Le tappe restano: la riga verde in alto riapre il pianificatore */
  const closePlanner = () => { setIsDrawingTour(false); setPlannerView('bar'); setPickedStop(null); };
  /** Partenza dalla mia posizione, prima delle altre tappe */
  const startTourHere = async () => {
    if (!userLocation) return;
    const { lat, lng } = userLocation;
    const altitude = await fetchAltitudeForCoordinate(lat, lng).catch(() => null);
    setTourWaypoints(prev => [{ id: 'gps-origin', name: 'La mia posizione', lat, lng, altitude, category: 'GPS' }, ...prev]);
  };
  // Altezza del pannello del pianificatore (hooks/useSheetDrag.ts). Coi giri trovati può restare ridotto: la mappa è libera
  const [plannerSize, setPlannerSize] = useState<SheetSize>('mid');
  const loopFolded = plannerView === 'loop' && plannerSize === 'low';
  const plannerSheet = isPlannerSheet(plannerView) && !loopFolded;
  useEffect(() => { if (plannerView === 'bar') setPlannerSize('mid'); }, [plannerView]);
  const startDrawingTourRef = useRef(startDrawingTour);
  startDrawingTourRef.current = startDrawingTour;
  // Posizione del mirino: al centro della mappa che si vede, tra il riquadro del tour in alto e la barra in basso
  // Luogo cercato durante il disegno: la mappa lo porta sotto il mirino e la barra propone di aggiungerlo
  const [drawPlace, setDrawPlace] = useState<{ name: string; lat: number; lng: number; altitude: number | null } | null>(null);
  const [crossPos, setCrossPos] = useState<{ x: number; y: number; barTop: number } | null>(null);
  useEffect(() => {
    if (!mapWork) { setCrossPos(null); return; }
    if (plannerSheet || loopFolded) return; // pannello su: il mirino è nascosto e torna dov'era
    const measure = () => {
      const r = mapRef.current?.getContainer().getBoundingClientRect();
      if (!r) return;
      const bar = document.querySelector('[data-cross-bar]')?.getBoundingClientRect();
      const top = r.top + (pickingHome ? 24 : 64);
      // Telefono in orizzontale: la barra sta a sinistra (index.css), il mirino al centro della mappa che resta
      const beside = !!bar && bar.right < r.left + r.width * 0.7;
      const left = beside ? bar.right : r.left;
      const bottom = beside ? r.bottom : Math.min(r.bottom, bar?.top ?? r.bottom);
      const next = { x: Math.round((left + r.right) / 2), y: Math.round((top + bottom) / 2), barTop: Math.round(bottom) };
      setCrossPos(p => (p && p.x === next.x && p.y === next.y && p.barTop === next.barTop ? p : next));
    };
    measure();
    const t = window.setInterval(measure, 500);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(t); window.removeEventListener('resize', measure); };
  }, [mapWork, pickingHome, plannerSheet, loopFolded]);
  // «Proponi un giro»: parte dalla prima tappa, o dal punto sotto il mirino; i giri si vedono sulla mappa prima di sceglierne uno
  const [loopStart, setLoopStart] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [loopShown, setLoopShown] = useState<{ loops: LoopProposal[]; selected: number }>({ loops: [], selected: 0 });
  const openLoopFinder = () => {
    const map = mapRef.current, r = map?.getContainer().getBoundingClientRect(), first = tourWaypoints[0];
    if (!map || !r || (!first && !crossPos)) return;
    if (first) setLoopStart(first);
    else { const at = map.unproject([crossPos!.x - r.left, crossPos!.y - r.top]); setLoopStart({ lat: at.lat, lng: at.lng, name: '' }); }
    setPickedStop(null); setPlannerView('loop'); setPlannerSize('full');
  };
  // Un giro alla volta in evidenza, tutti dentro la mappa che resta sopra il pannello
  const [loopTapped, setLoopTapped] = useState<{ index: number } | null>(null);
  const fitLoops = () => {
    const map = mapRef.current, bar = document.querySelector('[data-cross-bar]')?.getBoundingClientRect();
    if (!map || !bar || !loopShown.loops.length) return;
    const r = map.getContainer().getBoundingClientRect(), beside = bar.right < r.left + r.width * 0.7;
    if (!beside && bar.top - r.top < 150) return;
    viewBeforeSheetRef.current ??= { center: map.getCenter(), zoom: map.getZoom() };
    const box = loopShown.loops.flatMap(l => l.coords).reduce((b, [la, ln]) => b.extend([ln, la]), new maplibregl.LngLatBounds());
    map.fitBounds(box, { padding: { top: 72, right: 28, bottom: beside ? 24 : r.bottom - bar.top + 16, left: beside ? bar.right - r.left + 24 : 28 }, duration: 300 });
  };
  // Dopo che il pannello ha finito di alzarsi o abbassarsi
  useEffect(() => { if (!loopShown.loops.length) return; const t = setTimeout(fitLoops, 230); return () => clearTimeout(t); }, [loopShown.loops, plannerSize]);
  /** Un tocco sulla mappa vicino a un giro lo sceglie */
  const pickLoopAt = (point: { x: number; y: number }) => {
    const map = mapRef.current;
    if (!map) return;
    const far = loopShown.loops.map(l => lineDistancePx(l.coords.map(([la, ln]) => map.project([ln, la])), point));
    const best = far.indexOf(Math.min(...far));
    if (best >= 0 && far[best] <= 24) setLoopTapped({ index: best });
  };
  /** Giro scelto: chiuso il pannello, lo si inquadra tra l'avviso in alto e la barra bassa */
  const fitUsedLoop = (coords: [number, number][]) => setTimeout(() => {
    const map = mapRef.current, bar = document.querySelector('[data-cross-bar]')?.getBoundingClientRect();
    if (!map || !bar) return;
    const r = map.getContainer().getBoundingClientRect(), beside = bar.right < r.left + r.width * 0.7;
    const box = coords.reduce((b, [la, ln]) => b.extend([ln, la]), new maplibregl.LngLatBounds());
    map.fitBounds(box, { padding: { top: r.height < 480 ? 72 : 170, right: mirrored ? 28 : 64, bottom: beside ? 24 : r.bottom - bar.top + 24, left: beside ? bar.right - r.left + (mirrored ? 72 : 24) : mirrored ? 64 : 28 }, duration: 300 });
  }, 350); // il pannello finisce prima di abbassarsi
  // Pannello con tappe e profilo aperto: il percorso si inquadra nella mappa che resta sopra; chiudendolo si torna dov'era
  const viewBeforeSheetRef = useRef<{ center: maplibregl.LngLat; zoom: number } | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isDrawingTour) { viewBeforeSheetRef.current = null; return; }
    if (loopFolded) return; // i giri restano inquadrati
    if (!plannerSheet) {
      if (viewBeforeSheetRef.current) map.easeTo({ ...viewBeforeSheetRef.current, duration: 300 });
      viewBeforeSheetRef.current = null;
      return;
    }
    const line = computedTourRouteRef.current?.latlngs, r = map.getContainer().getBoundingClientRect(), bar = document.querySelector('[data-cross-bar]')?.getBoundingClientRect();
    const beside = !!bar && bar.right < r.left + r.width * 0.7; // telefono in orizzontale: pannello a sinistra
    if (!line?.length || !bar || (!beside && bar.top - r.top < 150)) return;
    viewBeforeSheetRef.current = { center: map.getCenter(), zoom: map.getZoom() };
    const box = line.reduce((b, [la, ln]) => b.extend([ln, la]), new maplibregl.LngLatBounds());
    map.fitBounds(box, { padding: { top: 72, right: 28, bottom: beside ? 24 : r.bottom - bar.top + 16, left: beside ? bar.right - r.left + 24 : 28 }, maxZoom: map.getZoom(), duration: 300 });
  }, [plannerSheet, loopFolded, isDrawingTour]);
  /** #root ha contain:layout: gli elementi «fixed» si misurano da lì (sotto la barra di stato), non dallo schermo. Difetto 83 */
  const rootRect = () => document.getElementById('root')!.getBoundingClientRect();
  /** Distanza del mirino dal centro della mappa: 0 se il mirino non c'è */
  const crossOffset = (): [number, number] => {
    const r = mapRef.current?.getContainer().getBoundingClientRect();
    return r && crossPos ? [crossPos.x - r.left - r.width / 2, crossPos.y - r.top - r.height / 2] : [0, 0];
  };
  const crossOffsetRef = useRef(crossOffset);
  crossOffsetRef.current = crossOffset;
  const centerAtCrossRef = useRef<(lat: number, lng: number, minZoom?: number) => void>(() => {});
  centerAtCrossRef.current = (lat, lng, minZoom = 0) => {
    const map = mapRef.current;
    map?.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), minZoom), offset: crossOffset(), duration: 500 });
  };
  useEffect(() => { if (!isDrawingTour) setDrawPlace(null); }, [isDrawingTour]);
  const addDrawPlace = () => {
    if (!drawPlace) return;
    appendTapStop({ id: newTapId(), ...drawPlace }, drawPlace);
    setDrawPlace(null);
  };
  // Casa: si sceglie il punto preciso sulla mappa (docs/regole-interazione.md)
  const pickHomeOnMap = (start: { lat: number; lng: number } | null) => {
    clearInspectedLocation(); setSelectedPoi(null); setWebcams(null); setSkiTour(null);
    setIsTrailsMenuOpen(false); setIsLayersMenuOpen(false); setIsTrackPanelOpen(false);
    setIsSettingsOpen(false); setViewMode('map'); setPickingHome(true);
    if (start) window.setTimeout(() => centerAtCrossRef.current(start.lat, start.lng, toMapZoom(17)), 600);
  };
  const confirmHome = async () => {
    const map = mapRef.current;
    if (!map || !crossPos) return;
    const r = map.getContainer().getBoundingClientRect();
    const { lat, lng } = map.unproject([crossPos.x - r.left, crossPos.y - r.top]);
    const town = await nearestSettlement(lat, lng).catch(() => '');
    setHome({ name: town || 'Punto scelto sulla mappa', lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
    setPickingHome(false);
    showToast('Casa salvata, solo su questo telefono');
  };
  /** Distanza massima tra dito e simbolo perché la tappa prenda quel luogo: la scritta accanto non conta */
  const STOP_ON_PLACE_PX = 18;
  /** Rifugio, cima o fonte sotto il dito, come tappa */
  const stopFromHits = (tap: maplibregl.LngLat, hits: maplibregl.MapGeoJSONFeature[]): TourWaypoint | null => {
    for (const f of hits) {
      if (f.layer.id === 'ov-huts') {
        const poi = allPoisRef.current.find(p => p.id === f.properties?.id);
        if (poi) return { id: newTapId(), name: poi.name || poi.type, lat: poi.coordinates.lat, lng: poi.coordinates.lng, altitude: poi.altitude > 0 ? poi.altitude : null };
        continue;
      }
      const it = describeFeature(f, tap);
      if (it && !it.line && it.title) return { id: newTapId(), name: it.title, lat: it.lat, lng: it.lng, altitude: null };
    }
    return null;
  };
  // Tocco sulla mappa nel pianificatore: sulla linea la tappa va in mezzo a quel tratto (anche se lì c'è un luogo con nome:
  // prima finiva in fondo e il percorso si allungava), altrove è la prossima
  const addStopAtRef = useRef<(point: maplibregl.Point, onLine: boolean) => void>(() => {});
  addStopAtRef.current = (point, onLine) => {
    const map = mapRef.current;
    if (!map) return;
    const tap = map.unproject(point), named = stopFromHits(tap, pointsAt(map, point, STOP_ON_PLACE_PX));
    if (onLine && featureAt(map, point, [...TAPPABLE_LAYERS.tour], 10) && insertTapOnLineRef.current(tap, named)) return;
    appendTapStop(named, tap);
  };
  const appendTapStop = (named: TourWaypoint | null, tap: { lat: number; lng: number }) => {
    setTourWaypoints(prev => {
      if (prev.length >= MAX_STOPS) {
        showToast(`Massimo ${MAX_STOPS} tappe per percorso`);
        return prev;
      }
      const wp = named ?? { id: newTapId(), name: prev.length === 0 ? 'Partenza' : `Punto ${prev.length + 1}`, lat: tap.lat, lng: tap.lng, altitude: null };
      return [...prev, prev.length && drawStraightRef.current ? { ...wp, straight: true } : wp];
    });
  };

  // Tappa in mezzo: trova il tratto del percorso più vicino al tocco e inserisce lì la tappa
  const computedTourRouteRef = useRef(computedTourRoute);
  computedTourRouteRef.current = computedTourRoute;
  const insertTapOnLineRef = useRef<(tap: maplibregl.LngLat, named: TourWaypoint | null) => boolean>(() => false);
  insertTapOnLineRef.current = (tap, named) => {
    const r = computedTourRouteRef.current;
    const br = r?.legBreaks;
    if (!r || !br || br.length < 2) return false;
    let best = -1;
    let bestD = Infinity;
    r.latlngs.forEach(([la, ln], i) => {
      const d = (la - tap.lat) ** 2 + ((ln - tap.lng) * Math.cos((tap.lat * Math.PI) / 180)) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    });
    let leg = br.length - 2;
    for (let i = 0; i < br.length - 1; i++) if (best < br[i + 1]) { leg = i; break; }
    putStopOnLeg(leg, named ?? { id: newTapId(), name: 'Tappa in mezzo', lat: tap.lat, lng: tap.lng, altitude: null });
    return true;
  };
  /** Tappa nuova in mezzo al tratto `leg` del percorso */
  const putStopOnLeg = (leg: number, at: TourWaypoint) => {
    setTourWaypoints(prev => {
      if (prev.length >= MAX_STOPS) { showToast(`Massimo ${MAX_STOPS} tappe per percorso`); return prev; }
      if (leg >= prev.length - 1) {
        // tratto di rientro dell'anello: la tappa va in fondo
        return [...prev, { ...at, straight: prev[0].straight }];
      }
      const next = prev[leg + 1];
      const wp: TourWaypoint = { ...at, straight: next.straight };
      if (next.via?.length) {
        // Tratto da traccia GPX: i punti intermedi si dividono nel punto più vicino al tocco
        let cut = 0, cutD = Infinity;
        next.via.forEach(([la, ln], k) => {
          const d = (la - at.lat) ** 2 + ((ln - at.lng) * Math.cos((at.lat * Math.PI) / 180)) ** 2;
          if (d < cutD) { cutD = d; cut = k; }
        });
        wp.via = next.via.slice(0, cut + 1);
        return [...prev.slice(0, leg + 1), wp, { ...next, via: next.via.slice(cut) }, ...prev.slice(leg + 2)];
      }
      return [...prev.slice(0, leg + 1), wp, ...prev.slice(leg + 1)];
    });
  };
  // Notti nei rifugi o bivacchi (utils/tripPlan.ts). Quello lungo il percorso che non è ancora una tappa lo diventa
  const setMorning = (index: number, morning: string | null) => setTourWaypoints(prev => setNight(prev, tourLoopBack, index, morning));
  /** Ora proposta per una notte nuova: quella delle altre. null: i giorni sono già cinque, e lo si dice */
  const newMorning = (): string | null => {
    const nights = nightsAt(tourWaypoints, tourLoopBack);
    if (nights.length >= MAX_NIGHTS) { showToast(`Al massimo ${MAX_NIGHTS + 1} giorni: togli prima un'altra notte`); return null; }
    return nights.length ? tourWaypoints[nights[0]].night! : MORNING;
  };
  const sleepAtStop = (index: number, on: boolean) => { const m = on ? newMorning() : null; if (!on || m) setMorning(index, m); };
  const sleepAtHut = (hut: ProfilePlace) => {
    const at = tourWaypoints.findIndex((s, i) => canSleepAt(tourWaypoints.length, tourLoopBack, i) && !!hutAt(s, [hut.poi]));
    if (at > 0) { sleepAtStop(at, true); return; }
    const r = computedTourRouteRef.current, br = r?.legBreaks;
    if (!r || !br || tourWaypoints.length >= MAX_STOPS) { showToast(`Massimo ${MAX_STOPS} tappe per percorso`); return; }
    let leg = 0;
    while (leg < br.length - 2 && r.points[br[leg + 1]].dist < hut.dist) leg++;
    const morning = newMorning();
    if (!morning) return;
    const { lat, lng } = hut.poi.coordinates;
    putStopOnLeg(leg, { id: newTapId(), name: hut.name, lat, lng, altitude: hut.poi.altitude > 0 ? hut.poi.altitude : null, night: morning });
    showToast(`Notte a ${hut.name}: aggiunta come tappa`);
  };

  /** «Punta» su un punto dell'elenco: direzione e distanza dalla mia posizione. Un altro tocco la toglie. */
  const toggleTarget = (p: POI) => {
    if (targetLock?.id === p.id) { setTargetLock(null); showToast('Destinazione tolta'); return; }
    setTargetLock({ id: p.id, name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng, altitude: p.altitude || null });
    showToast(`Destinazione: ${p.name}`);
  };

  const [confirmClearDb, setConfirmClearDb] = useState(false); 

  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isGlobalSearching, setIsGlobalSearching] = useState(false);
  const [mapStyle, setMapStyle] = useState<'standard' | 'outdoor' | 'winter' | 'topo' | 'satellite' | 'hybrid'>(() => {
    const initSettings = loadUserSettings();
    // Lo stile separato "topo" (OpenTopoMap) è stato sostituito dalle Curve di Livello integrate in OSM Standard
    const normalize = (s: any) => (s === 'topo' || !s ? 'standard' : s === 'hybrid' ? 'satellite' : s); // «Ibrida» unita al Satellite (21/12/2026)
    if (initSettings.autoSaveMapPosition) {
      const savedM = loadSavedMapStartupState();
      if (savedM?.mapStyle) return normalize(savedM.mapStyle);
    }
    return normalize(sportAtStart?.mapStyle ?? initSettings.defaultMapStyle);
  });
  // --- [MODULAR FEATURE 7 & 8] Curve di livello + Strati Invernali & Scialpinismo ---
  const [satelliteContent, setSatelliteContent] = useState<MapContent>(loadSatelliteContent);
  useEffect(() => saveSatelliteContent(satelliteContent), [satelliteContent]);
  const [winterContent, setWinterContent] = useState<WinterContent>(loadWinterContent);
  useEffect(() => saveWinterContent(winterContent), [winterContent]);
  // Da MapsSheet: scelte di Montagna e Neve satellite, itinerario di scialpinismo toccato
  const [mapsView, setMapsView] = useState<MapsView | null>(null);
  const [skiTour, setSkiTour] = useState<SkiTour | null>(null);
  const [webcams, setWebcams] = useState<Webcam[] | null>(null);
  const webcamTapRef = useRef<(pt: { x: number; y: number }) => 'scheda' | 'gruppo' | null>(() => null);
  const tapBulletinRef = useRef<(lat: number, lng: number) => boolean>(() => false); // riempito più sotto
  const tapWebcamRef = useRef<(pt: { x: number; y: number }) => boolean>(() => false); // riempito più sotto
  const [showContours, setShowContours] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mountpro_contours_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [showSlopeAngles, setShowSlopeAngles] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mountpro_slopes_v1') === '1';
    } catch {
      return false;
    }
  });
  const [showAspect, setShowAspect] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mountpro_aspect_v1') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try { localStorage.setItem('mountpro_contours_v1', showContours ? '1' : '0'); } catch {}
  }, [showContours]);
  useEffect(() => {
    try { localStorage.setItem('mountpro_slopes_v1', showSlopeAngles ? '1' : '0'); } catch {}
  }, [showSlopeAngles]);
  useEffect(() => {
    try { localStorage.setItem('mountpro_aspect_v1', showAspect ? '1' : '0'); } catch {}
  }, [showAspect]);

  // --- BOLLETTINI VALANGHE (EAWS) E MICROZONE: vedi services/avalancheService.ts ---
  const [showAvalancheLayer, setShowAvalancheLayer] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mountpro_avalanche_layer_v1') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try { localStorage.setItem('mountpro_avalanche_layer_v1', showAvalancheLayer ? '1' : '0'); } catch {}
  }, [showAvalancheLayer]);
  const [avalancheSet, setAvalancheSet] = useState<BulletinSet | null>(() => loadCachedBulletins());
  const [avalancheLoading, setAvalancheLoading] = useState(false);
  const [avalancheError, setAvalancheError] = useState<string | null>(null);
  const [microRegions, setMicroRegions] = useState<MicroRegionFeature[] | null>(null);
  const [isSosOpen, setIsSosOpen] = useState(false);

  // --- AGGIORNAMENTI AUTOMATICI (solo APK): vedi services/appUpdater.ts ---
  const [apkUpdate, setApkUpdate] = useState<ApkUpdateInfo | null>(null);
  const [apkUpdateProgress, setApkUpdateProgress] = useState<number | null | undefined>(undefined);
  const [apkUpdateDismissed, setApkUpdateDismissed] = useState(false);
  // Parte web nuova già scaricata: si può attivare subito con «Riavvia ora» (21/12/2026)
  const [webUpdateReady, setWebUpdateReady] = useState<{ version: string; id: string } | null>(null);
  // Rimandato con la X: niente avviso, resta un pallino su Profilo e impostazioni (richiesta del 27/12/2026)
  const [webUpdateLater, setWebUpdateLater] = useState(false);
  const pendingUpdate: PendingUpdate | null =
    apkUpdate && apkUpdateDismissed ? { kind: 'apk', version: apkUpdate.versionName, url: apkUpdate.url }
      : webUpdateReady && webUpdateLater ? { kind: 'web', ...webUpdateReady } : null;
  const installingApkRef = useRef(false);
  const installApk = async (url: string) => {
    if (installingApkRef.current) return;
    installingApkRef.current = true;
    setApkUpdateProgress(null);
    try {
      await downloadAndInstallApk(url, setApkUpdateProgress);
    } catch (err) {
      console.warn('Aggiornamento APK:', err);
      if ((err as Error)?.name !== 'AbortError') showToast('Aggiornamento non riuscito: riprova con una connessione migliore.');
    } finally {
      installingApkRef.current = false;
      setApkUpdateProgress(undefined);
    }
  };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const run = () =>
      checkForUpdates()
        .then(async r => {
          if (r.apk && !r.waitsWifi) setApkUpdate(r.apk);
          // Già in coda da prima che l'app si chiudesse: si continua, e a fine scaricamento si apre l'installatore
          if (r.checked && await isApkQueued(r.apk?.url) && r.apk) {
            setApkUpdate(r.apk);
            void installApk(r.apk.url);
          }
          if (r.webReady && r.webBundleId) {
            setWebUpdateReady({ version: r.webReady, id: r.webBundleId });
            setWebUpdateLater(isUpdateLater(r.webReady));
          }
        })
        .catch(err => console.warn('Controllo aggiornamenti:', err));
    // A ogni apertura (decisione del proprietario, 21/12/2026): poco dopo l'avvio e al ritorno in primo piano
    const first = setTimeout(run, 2500);
    // Arriva il Wi-Fi mentre l'app è aperta: l'aggiornamento che lo aspettava parte subito (richiesta 21)
    const connection = (navigator as { connection?: EventTarget }).connection;
    connection?.addEventListener('change', run);
    let sub: { remove: () => void } | null = null;
    import('@capacitor/app').then(({ App: NativeApp }) =>
      NativeApp.addListener('resume', run).then(h => {
        sub = h;
      }),
    );
    return () => {
      clearTimeout(first);
      connection?.removeEventListener('change', run);
      sub?.remove();
    };
  }, []);

  const refreshAvalanche = useCallback(async () => {
    setAvalancheLoading(true);
    setAvalancheError(null);
    try {
      setAvalancheSet(await fetchAvalancheBulletins());
    } catch (err) {
      setAvalancheError(err instanceof Error ? err.message : 'errore di rete');
    } finally {
      setAvalancheLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMicroRegions().then(setMicroRegions).catch(err => console.warn('Microzone valanghe:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Si riscaricano all'apertura, quando torna la rete e quando si rientra nell'app, se mancano o hanno più
  // di 3 ore (i bollettini escono alle 17 e a volte si aggiornano al mattino). Così l'ultimo resta salvato.
  /** Pagina del bollettino aperta, con il posto da cui si è partiti */
  const [bulletinSpot, setBulletinSpot] = useState<BulletinSpot | null>(null);
  const avalanche = useMemo<AvalancheData>(() => ({ set: avalancheSet, regions: microRegions, loading: avalancheLoading, error: avalancheError, refresh: refreshAvalanche, open: setBulletinSpot }),
    [avalancheSet, microRegions, avalancheLoading, avalancheError, refreshAvalanche]);
  const avalancheSetRef = useRef(avalancheSet);
  avalancheSetRef.current = avalancheSet;
  const [avalancheClock, setAvalancheClock] = useState(0); // ridisegna la mappa se nel frattempo sono scaduti
  useEffect(() => {
    let lastTry = 0;
    /** wait: minuti da lasciar passare tra due scaricamenti */
    const check = (wait: number) => {
      if (document.visibilityState === 'hidden') return;
      setAvalancheClock(n => n + 1);
      if (!isOnline() || Date.now() - lastTry < wait * 60_000 || !bulletinsNeedRefresh(avalancheSetRef.current)) return;
      lastTry = Date.now();
      refreshAvalanche();
    };
    const again = () => check(5);
    again();
    // Anche a schermo fermo: il grado sulla mappa scade all'ora scritta nel bollettino. La rete si riprova al massimo ogni ora:
    // d'estate i bollettini non ci sono e ogni minuto consumerebbe batteria per niente
    const minute = window.setInterval(() => check(60), 60_000);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(minute);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [refreshAvalanche]);
  const [isLayersMenuOpen, setIsLayersMenuOpen] = useState(false);

  // --- [MODULAR FEATURE 5] CENTRO MAPPE OFFLINE (STILE KOMOOT / MAPY.CZ / OSMAND) ---
  // Stati modulari per gestione pacchetti regionali, selezione riquadro personalizzato e stato download
  const [isOfflineManagerOpen, setIsOfflineManagerOpen] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [offlineManagerTab, setOfflineManagerTab] = useState<'downloaded' | 'regions' | 'custom'>('regions');
  const [savedOfflinePackages, setSavedOfflinePackages] = useState<OfflineMapPackage[]>([]);
  const [activeDownloadProgress, setActiveDownloadProgress] = useState<OfflineDownloadProgress | null>(null);
  const [customAreaSelecting, setCustomAreaSelecting] = useState(false);
  const [customAreaNameDraft, setCustomAreaNameDraft] = useState('');
  const [offlineDownloadStyle, setOfflineDownloadStyle] = useState<OfflineMapStyle>('standard');
  const [selectedMacroZone, setSelectedMacroZone] = useState<AlpineMacroZone>('Tutte');
  const [regionSearchFilter, setRegionSearchFilter] = useState('');
  const [downloadedTypeFilter, setDownloadedTypeFilter] = useState<'all' | OfflineMapStyle>('all');
  const [showOfflineBoundsOnMap, setShowOfflineBoundsOnMap] = useState(true);

  // --- Pacchetto offline "OSM Montagna" (mappa vettoriale + rilievo in file PMTiles) ---
  const [outdoorArchive, setOutdoorArchive] = useState<PMTiles | null>(null);
  // false finché all'avvio non si è controllato se il file "OSM Montagna" c'è: intanto non si mostra
  // la mappa online di ripiego, che altrimenti compare per un attimo e poi viene sostituita
  const [outdoorChecked, setOutdoorChecked] = useState(false);
  /** Da dove si legge il rilievo quando non c'è il file intero: 'online', le zone salvate, o '' */
  const [terrainPartKey, setTerrainPartKey] = useState('');
  const [outdoorInfo, setOutdoorInfo] = useState<OutdoorInfo>({});
  const [outdoorBusy, setOutdoorBusy] = useState<{ label: string; loaded: number; total: number | null; phase?: DownloadPhase } | null>(null);
  const outdoorAbortRef = useRef<AbortController | null>(null);
  const outdoorFileInputRef = useRef<HTMLInputElement | null>(null);
  // File mappa sul telefono più vecchi di quelli pubblicati (avviso «mappa aggiornata disponibile»)
  const outdoorStaleKinds = (['vector', 'terrain', 'trails', 'satellite', 'detail'] as const).filter(k => outdoorStale(k, outdoorInfo[k]));
  const outdoorDamaged = outdoorStaleKinds.some(k => outdoorInfo[k]?.damaged);
  // Con un file intero le zone sono resti: si aggiorna quello (montagnaToDownload)
  const outdoorStaleZones = outdoorInfo.vector || outdoorInfo.terrain ? [] : MAP_ZONES.flatMap(z => (outdoorInfo.zones?.[z.id]?.stale ? outdoorInfo.zones[z.id]!.todo : []));
  const outdoorUpdateBytes = mapFilesBytes([...outdoorStaleKinds, ...outdoorStaleZones]);
  const outdoorUpdateSignature = [...outdoorStaleKinds.map(k => `${k}:${outdoorInfo[k]?.damaged ? 'danneggiata' : OUTDOOR_LATEST_SIZES[k]}`), ...outdoorStaleZones.map(id => `${id}:${mapFileSpec(id).total}`)].join(',');
  const [outdoorUpdateDismissed, setOutdoorUpdateDismissed] = useState(() => localStorage.getItem(OUTDOOR_UPDATE_DISMISSED_KEY) || '');
  const showOutdoorUpdateBanner = outdoorStaleKinds.length + outdoorStaleZones.length > 0 && outdoorUpdateDismissed !== outdoorUpdateSignature;
  const dismissOutdoorUpdate = () => {
    localStorage.setItem(OUTDOOR_UPDATE_DISMISSED_KEY, outdoorUpdateSignature);
    setOutdoorUpdateDismissed(outdoorUpdateSignature);
  };

  // Zoom massimo del rilievo: quello del file salvato, altrimenti 13 dalla rete
  const demMaxZoomRef = useRef(ONLINE_DEM_MAX_ZOOM);
  const mapThemeRef = useRef<MapTheme>((localStorage.getItem('pro_map_theme') as MapTheme) || 'classica');
  const trailsSigRef = useRef<string | undefined>(undefined);
  const refreshOutdoorArchives = useCallback(async () => {
    const [vectorInfo, terrainInfo, trailsInfo, satelliteInfo, detailInfo] = await Promise.all([
      getOfflineArchiveInfo('vector'),
      getOfflineArchiveInfo('terrain'),
      getOfflineArchiveInfo('trails'),
      getOfflineArchiveInfo('satellite'),
      getOfflineArchiveInfo('detail'),
    ]);
    // Rete dei sentieri cambiata (scaricata, importata, eliminata): il pianificatore la ricarica
    const trailsSig = trailsInfo ? `${trailsInfo.sizeBytes}-${trailsInfo.savedAt}` : '';
    if (trailsSigRef.current !== undefined && trailsSigRef.current !== trailsSig) resetTrailRouter();
    trailsSigRef.current = trailsSig;
    const [savedVector, savedTerrain, satellite, detail] = await Promise.all([
      // Un file tagliato o rovinato non si usa: buchi nella mappa senza spiegazione
      vectorInfo && !vectorInfo.damaged ? openOfflineArchive('vector') : Promise.resolve(null),
      terrainInfo && !terrainInfo.damaged ? openOfflineArchive('terrain') : Promise.resolve(null),
      satelliteInfo && !satelliteInfo.damaged ? openOfflineArchive('satellite') : Promise.resolve(null),
      detailInfo && !detailInfo.damaged ? openOfflineArchive('detail') : Promise.resolve(null),
    ]);
    // C'è il file intero: le zone non servono più (richiesta 47)
    if (savedVector || savedTerrain) await deleteZoneFiles(kind => !!(kind === 'vector' ? savedVector : savedTerrain));
    const zones = await savedZoneFiles(), vectorZones = openZoneArchive('vector', zones), terrainZones = openZoneArchive('terrain', zones);
    // Quello che non è sul telefono si legge dalla rete, dallo stesso file (richiesta 46)
    const late = () => void refreshOutdoorArchives().catch(() => {});
    const [vector, terrain] = await Promise.all([savedVector ?? vectorZones?.archive ?? openOnlineArchive('vector', late), savedTerrain ?? terrainZones?.archive ?? openOnlineArchive('terrain', late)]);
    const terrainZooms = !terrain ? null : savedTerrain ? terrainInfo : await terrain.getHeader();
    // Prima il rilievo locale, poi la mappa: così rilievo e curve nascono già dal file salvato
    registerLocalProtocols(vector, terrain, satellite, detail);
    demMaxZoomRef.current = terrainZooms ? terrainZooms.maxZoom ?? 12 : ONLINE_DEM_MAX_ZOOM;
    setDemSampleZoom(terrainZooms?.maxZoom ?? 12);
    setLocalDemSource(
      terrain && terrainZooms
        ? {
            minZoom: terrainZooms.minZoom ?? 8,
            maxZoom: terrainZooms.maxZoom ?? 12,
            getTile: async (z, x, y) => (await terrain.getZxy(z, x, y))?.data ?? null,
          }
        : null,
    );
    setTerrainPartKey(savedTerrain || !terrain ? '' : terrainZones?.key ?? 'online');
    setOutdoorInfo({
      ...(vectorInfo ? { vector: vectorInfo } : {}),
      ...(terrainInfo ? { terrain: terrainInfo } : {}),
      ...(trailsInfo ? { trails: trailsInfo } : {}),
      ...(satelliteInfo ? { satellite: satelliteInfo } : {}),
      ...(detailInfo ? { detail: detailInfo } : {}),
      zones: zonesInfo(zones),
    });
    setOutdoorArchive(vector);
    setOutdoorChecked(true);
  }, []);

  useEffect(() => {
    cleanPartialArchives(); // resti di scaricamenti interrotti
    void trimOnlineStore();
    refreshOutdoorArchives().catch(() => {}).finally(() => setOutdoorChecked(true));
  }, [refreshOutdoorArchives]);

  const runOutdoorTask = async (label: string, task: (onProgress: ProgressFn) => Promise<unknown>) => {
    setOutdoorBusy({ label, loaded: 0, total: null });
    try {
      await task((loaded, total, phase) => setOutdoorBusy({ label, loaded, total, phase }));
      await refreshOutdoorArchives();
      return true;
    } catch (e: any) {
      if (e?.name !== 'AbortError') showToast(e?.message || 'Operazione non riuscita');
      return false;
    } finally {
      setOutdoorBusy(null);
    }
  };

  /** Scarica, uno dopo l'altro, i tipi scelti in Mappe offline: solo i file che mancano o sono più vecchi di quelli pubblicati. */
  const downloadOfflineTypes = async (types: OfflineMapType[], fine: boolean, zones: ZonePick) => {
    const ctrl = new AbortController();
    outdoorAbortRef.current = ctrl;
    // Prima la neve, piccola: la scarica la pagina, le mappe continuano anche fuori dall'app
    const snow = latestSnow();
    if (snow && types.includes('neve')) {
      await runOutdoorTask('Neve di oggi', onProgress =>
        saveSnow(part => onProgress(part * snow.neve.byte, snow.neve.byte), ctrl.signal));
    }
    if (!ctrl.signal.aborted) await downloadArchives([...new Set(types.flatMap<MapFileId>(t => (t === 'montagna' ? montagnaToDownload(outdoorInfo, zones) : outdoorToDownload(outdoorInfo, t, fine))))], ctrl);
    outdoorAbortRef.current = null;
  };

  /** queue: mette in coda e fa partire; senza, segue soltanto quello che c'è già (download in pausa) */
  const downloadArchives = async (files: MapFileId[], ctrl: AbortController, queue = true) => {
    try {
      if (queue) await queueArchives(files.map(mapFileSpec));
    } catch (e: any) { showToast(e?.message || 'Download non riuscito'); return; }
    for (const id of files) {
      const { url, label, total, ranges } = mapFileSpec(id);
      const ok = await runOutdoorTask(label, onProgress =>
        ranges ? downloadZoneFile(id, onProgress, ctrl.signal) : downloadOfflineArchive(id as OfflineArchiveKind, url, total, onProgress, ctrl.signal),
      );
      if (ok) continue;
      // Annullata una, si annullano anche quelle in coda dopo di lei
      if (ctrl.signal.aborted) for (const next of files) await removeDownload(next).catch(() => {});
      break;
    }
  };

  // App chiusa a metà: il servizio di Android ha continuato, o riprende adesso da dov'era. In pausa resta in pausa
  useEffect(() => {
    if (!outdoorChecked) return;
    void (async () => {
      const files = await queuedMapFiles().catch(() => []);
      if (!files.length || outdoorAbortRef.current) return;
      const ctrl = outdoorAbortRef.current = new AbortController();
      await downloadArchives(files, ctrl, !(await queueStatus())?.paused);
      outdoorAbortRef.current = null;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outdoorChecked]);

  const importOutdoorFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const ok = await runOutdoorTask(`Importo ${file.name}`, onProgress => importOfflineArchiveFile(file, onProgress));
      if (ok) showToast(`${file.name} salvato sul telefono`);
    }
  };

  const deleteOfflineType = async (type: OfflineMapType) => {
    if (type === 'neve') await deleteSavedSnow();
    for (const kind of OFFLINE_TYPE_FILES[type]) await deleteOfflineArchive(kind);
    if (type === 'montagna') await deleteZoneFiles();
    await refreshOutdoorArchives();
    showToast({ montagna: 'Mappa Montagna eliminata', neve: 'Neve eliminata', satellite: 'Satellite eliminato' }[type] + ' dal telefono');
  };
  const deleteMapZone = async (zone: MapZone) => {
    await deleteZoneFiles((_, id) => id === zone);
    // Tolta l'ultima, la rete per i percorsi non serve più a nessuno
    if (!outdoorInfo.vector && Object.keys(outdoorInfo.zones ?? {}).every(id => id === zone)) await deleteOfflineArchive('trails');
    await refreshOutdoorArchives();
    showToast(`${MAP_ZONES.find(z => z.id === zone)!.name}: mappa eliminata dal telefono`);
  };
  const [currentViewportBounds, setCurrentViewportBounds] = useState<{
    south: number;
    west: number;
    north: number;
    east: number;
  }>({ south: 46.32, west: 11.65, north: 46.68, east: 12.35 });
  const offlineDownloadAbortRef = useRef<AbortController | null>(null);
  
  // Filters (con ripristino automatico dei filtri preferiti al riavvio se abilitato in userSettings)
  const initialSavedFilters = useMemo(() => {
    const initSettings = loadUserSettings();
    return initSettings.autoSaveFilters ? loadSavedFiltersStartupState() : sportAtStart?.filters ?? null;
  }, []);
  const [selectedTypes, setSelectedTypes] = useState<POIType[]>(() => initialSavedFilters?.selectedTypes || []);
  // Punto scelto dalla ricerca: resta visibile anche se i filtri lo escludono (difetto 40)
  const [searchPinnedPoiId, setSearchPinnedPoiId] = useState<string | null>(null);
  // Chiusa la sua scheda (o aperta un'altra) il punto cercato se ne va: restando sembrava un filtro acceso
  useEffect(() => {
    if (searchPinnedPoiId && selectedPoi?.id !== searchPinnedPoiId) setSearchPinnedPoiId(null);
  }, [searchPinnedPoiId, selectedPoi?.id]);
  const toggleType = (t: POIType) => {
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(item => item !== t) : [...prev, t]);
  };
  const [minAltitude, setMinAltitude] = useState<number>(() => initialSavedFilters?.minAltitude ?? 0);
  const [maxAltitude, setMaxAltitude] = useState<number>(() => initialSavedFilters?.maxAltitude ?? 4810);
  const [selectedExposures, setSelectedExposures] = useState<Exposure[]>(() => initialSavedFilters?.selectedExposures || []); 
  const [filterWater, setFilterWater] = useState<boolean>(() => Boolean(initialSavedFilters?.filterWater));
  const [filterDrinkable, setFilterDrinkable] = useState<boolean>(() => Boolean(initialSavedFilters?.filterDrinkable));
  const [filterRoof, setFilterRoof] = useState<boolean>(() => Boolean(initialSavedFilters?.filterRoof));
  const [minCapacity, setMinCapacity] = useState<number>(() => initialSavedFilters?.minCapacity ?? 0);
  const [filterFireplace, setFilterFireplace] = useState<boolean>(() => Boolean(initialSavedFilters?.filterFireplace));
  const [filterFee, setFilterFee] = useState<boolean>(() => Boolean(initialSavedFilters?.filterFee)); 
  const [filterOpen, setFilterOpen] = useState<boolean>(() => Boolean(initialSavedFilters?.filterOpen)); 

  // --- [MODULAR FEATURE 6] PERSISTENZA AUTOMATICA IMPOSTAZIONI UTENTE, FILTRI & STILE MAPPA ---
  const userSettingsRef = useRef(userSettings);
  useEffect(() => {
    userSettingsRef.current = userSettings;
    saveUserSettings(userSettings);
    setForcedOffline(withLowPower(userSettings).forceOfflineMode);
    if (withLowPower(userSettings).forceOfflineMode) void pauseDownloads().catch(() => {}); // il servizio di Android non passa dal blocco della pagina
  }, [userSettings]);

  useEffect(() => {
    if (!userSettings.autoSaveFilters) return;
    saveFiltersStartupState({
      selectedTypes,
      minAltitude,
      maxAltitude,
      selectedExposures,
      filterWater,
      filterDrinkable,
      filterRoof,
      minCapacity,
      filterFireplace,
      filterFee,
      filterOpen,
      showFavoritesOnly,
      homeMaxKm,
    });
  }, [
    homeMaxKm,
    userSettings.autoSaveFilters,
    selectedTypes,
    minAltitude,
    maxAltitude,
    selectedExposures,
    filterWater,
    filterDrinkable,
    filterRoof,
    minCapacity,
    filterFireplace,
    filterFee,
    filterOpen,
    showFavoritesOnly,
  ]);

  useEffect(() => {
    if (!userSettings.autoSaveMapPosition) return;
    saveMapStartupState({
      lat: mapViewState.current.center.lat,
      lng: mapViewState.current.center.lng,
      zoom: mapViewState.current.zoom,
      mapStyle,
    });
  }, [mapStyle, userSettings.autoSaveMapPosition]);

  // Pagina «Sicurezza e SOS 112»: chiede subito una posizione GPS nuova (problema 24: prima usava
  // il centro della mappa se il GPS dell'app era spento). Il centro mappa resta solo come ultima scelta.
  useEffect(() => {
    if (!isSettingsOpen || settingsPage !== 'sos') return;
    if (!navigator.geolocation) { setSosGpsError('GPS non disponibile'); return; }
    let alive = true;
    setSosLocating(true);
    setSosGpsError(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        if (!alive) return;
        setSosGpsFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
        setSosLocating(false);
      },
      err => {
        if (!alive) return;
        setSosLocating(false);
        setSosGpsError(err.code === err.PERMISSION_DENIED ? 'permesso posizione negato' : 'segnale GPS non trovato');
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 },
    );
    return () => { alive = false; };
  }, [isSettingsOpen, settingsPage]);

  // Risoluzione quota DEM puntuale quando si apre la pagina Impostazioni (per il modulo SOS 112)
  useEffect(() => {
    if (!isSettingsOpen) return;
    const coords = sosGpsFix || userLocation || mapViewState.current.center;
    setIsResolvingSosAltitude(true);
    fetchAltitudeForCoordinate(coords.lat, coords.lng)
      .then(alt => {
        setSosResolvedAltitude(alt);
        setIsResolvingSosAltitude(false);
      })
      .catch(() => setIsResolvingSosAltitude(false));
  }, [isSettingsOpen, userLocation, sosGpsFix]);

  const updateUserSettings = useCallback((patch: Partial<UserAppSettings>) => {
    setUserSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const applyPacePreset = useCallback((preset: UserPacePreset) => {
    if (preset === 'custom') {
      setUserSettings(prev => ({ ...prev, pacePreset: 'custom' }));
      return;
    }
    const cfg = PACE_PRESET_CONFIGS[preset];
    setUserSettings(prev => ({
      ...prev,
      pacePreset: preset,
      horizSpeedKmh: cfg.horizSpeedKmh,
      ascentSpeedMh: cfg.ascentSpeedMh,
      descentSpeedMh: cfg.descentSpeedMh,
    }));
    showToast(`Profilo passo impostato: ${cfg.label}`);
  }, []);

  const applyFilters = (f: SavedStartupFiltersState) => {
    if (Array.isArray(f.selectedTypes)) setSelectedTypes(f.selectedTypes);
    if (typeof f.minAltitude === 'number') setMinAltitude(f.minAltitude);
    if (typeof f.maxAltitude === 'number') setMaxAltitude(f.maxAltitude);
    if (Array.isArray(f.selectedExposures)) setSelectedExposures(f.selectedExposures);
    setFilterWater(Boolean(f.filterWater));
    setFilterDrinkable(Boolean(f.filterDrinkable));
    setFilterRoof(Boolean(f.filterRoof));
    if (typeof f.minCapacity === 'number') setMinCapacity(f.minCapacity);
    setFilterFireplace(Boolean(f.filterFireplace));
    setFilterFee(Boolean(f.filterFee));
    setFilterOpen(Boolean(f.filterOpen));
    setShowFavoritesOnly(Boolean(f.showFavoritesOnly));
    setHomeMaxKm(home ? Number(f.homeMaxKm) || 0 : 0);
  };

  // --- PRESET SPORT: le scelte di adesso, come si mettono da parte e come si rimettono ---
  const captureSport = (): SportState => ({
    mapStyle, maps: loadMapsPrefs(), satellite: satelliteContent, winter: winterContent,
    contours: showContours, slopes: showSlopeAngles, aspect: showAspect, avalanche: showAvalancheLayer,
    filters: { selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterDrinkable, filterRoof, minCapacity, filterFireplace, filterFee, filterOpen, showFavoritesOnly, homeMaxKm },
    pace: { pacePreset: userSettings.pacePreset, horizSpeedKmh: userSettings.horizSpeedKmh, ascentSpeedMh: userSettings.ascentSpeedMh, descentSpeedMh: userSettings.descentSpeedMh },
  });
  /** Mette in uso le scelte s; con from solo le parti cambiate, così un cursore del passo non rifà i filtri. */
  const applySport = (s: SportState, from?: Partial<SportState>) => {
    if (s.maps !== from?.maps) {
      // Intensità della neve e rete del telefono non dipendono dallo sport
      const { opacity, coverageNet } = loadMapsPrefs();
      saveMapsPrefs({ ...s.maps, opacity, coverageNet });
      setMapsPrefsEpoch(n => n + 1);
    }
    setMapStyle(s.mapStyle === 'hybrid' ? 'satellite' : s.mapStyle);
    setSatelliteContent(s.satellite); setWinterContent(s.winter);
    setShowContours(s.contours); setShowSlopeAngles(s.slopes); setShowAspect(s.aspect); setShowAvalancheLayer(s.avalanche);
    if (s.filters !== from?.filters) applyFilters(s.filters);
    if (s.pace !== from?.pace) updateUserSettings(s.pace);
  };
  const storeSport = (next: SportStore) => { saveSport(next); setSport(next); };
  const chooseSport = (id: SportId) => {
    setIsSportMenuOpen(false);
    if (id === sport.current) return;
    const next = switchSport(sport, id, captureSport());
    storeSport(next);
    applySport(sportState(next, id));
    showToast(id === 'explorer' ? 'Explorer: rimesse le tue scelte di prima'
      : id === 'custom' && !sport.saved.custom ? `${sportName(next, id)}: parte dalle scelte di Explorer. Lo configuri in Impostazioni › Preset sport`
      : `${sportName(next, id)}: cambiati mappa, livelli, filtri e passo`);
  };
  const currentSportState = (id: SportId) => (id === sport.current ? captureSport() : sportState(sport, id));
  /** Dalla pagina «Preset sport»: se lo sport è acceso cambia anche quello che si vede adesso */
  const editSport = (id: SportId, change: (s: SportState) => SportState) => {
    const from = currentSportState(id), state = change(from);
    if (id === sport.current) applySport(state, from);
    storeSport({ ...sport, saved: { ...sport.saved, [id]: state } });
  };
  const editSportRef = useRef(editSport); editSportRef.current = editSport;
  const resetSport = (id: SportId) => {
    const before = currentSportState(id);
    editSport(id, () => sportStart(sport, id));
    showToast(`${sportName(sport, id)}: ${id === 'custom' ? 'copiate le scelte di Explorer' : 'rimessi i valori di partenza'}`, { label: 'Annulla', run: () => editSportRef.current(id, () => before) });
  };
  const renameSport = (customName: string) => storeSport({ ...sport, customName });
  /** Dal profilo: togliere uno sport lo toglie dal menu, le sue scelte restano se lo si rimette. Se è acceso si torna a Explorer. */
  const togglePracticed = (id: PracticedId) => {
    if (!sport.practiced.includes(id)) return storeSport({ ...sport, practiced: [...sport.practiced, id] });
    const wasOn = sport.current === id, next = wasOn ? switchSport(sport, 'explorer', captureSport()) : sport;
    storeSport({ ...next, practiced: next.practiced.filter(x => x !== id) });
    if (!wasOn) return;
    applySport(sportState(next, 'explorer'));
    showToast(`${sportName(sport, id)} tolto: rimesse le scelte di Explorer`);
  };
  /** Backup: gli sport salvati nel file. Un file vecchio non li ha e contiene le scelte di Explorer. */
  const restoreSport = (raw: unknown) => {
    if (raw) {
      const next = sportFromBackup(raw, { ...sport, saved: { ...sport.saved, [sport.current]: captureSport() } });
      storeSport(next);
      if (next.saved[next.current]) applySport(sportState(next, next.current));
    } else if (sport.current !== 'explorer') {
      storeSport(switchSport(sport, 'explorer', captureSport()));
      // Filtri e passo arrivano dal file: qui solo mappa e livelli
      const s = sportState(sport, 'explorer');
      applySport(s, { filters: s.filters, pace: s.pace });
    }
  };
  const restoreFiltersRef = useRef(applyFilters); restoreFiltersRef.current = applyFilters;
  const restoreSportRef = useRef(restoreSport); restoreSportRef.current = restoreSport;

  // Esporta Backup Completo JSON di tutti i dati utente
  const handleExportFullBackupJson = useCallback(() => {
    const customWaypoints = allPois.filter(
      p => p.id.startsWith('custom-') || p.source === 'local'
    );
    const userNotesMap: Record<string, string> = {};
    allPois.forEach(p => {
      if (p.userNote && p.userNote.trim()) {
        userNotesMap[p.id] = p.userNote.trim();
      }
    });
    try {
      const rawNotes = localStorage.getItem('mountpro_notes_backup');
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes);
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim()) userNotesMap[k] = v.trim();
        });
      }
    } catch {}

    const payload: MountProFullBackupPayload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      app: 'Pro Explorer',
      userSettings,
      sport: { ...sport, saved: { ...sport.saved, [sport.current]: captureSport() } },
      favorites: Array.from(favorites),
      weatherPlaces: loadPlaces(),
      userNotes: userNotesMap,
      customWaypoints,
      gpxTracks: tracks,
      tourWaypoints,
      mapStartup: {
        lat: mapViewState.current.center.lat,
        lng: mapViewState.current.center.lng,
        zoom: mapViewState.current.zoom,
        mapStyle,
      },
      filtersStartup: {
        selectedTypes,
        minAltitude,
        maxAltitude,
        selectedExposures,
        filterWater,
        filterDrinkable,
        filterRoof,
        minCapacity,
        filterFireplace,
        filterFee,
        filterOpen,
        showFavoritesOnly,
        homeMaxKm,
      },
    };
    triggerFullBackupDownload(payload);
    showToast('Backup completo .JSON esportato con successo!');
  }, [
    allPois,
    userSettings,
    favorites,
    tracks,
    tourWaypoints,
    mapStyle,
    selectedTypes,
    minAltitude,
    maxAltitude,
    selectedExposures,
    filterWater,
    filterDrinkable,
    filterRoof,
    minCapacity,
    filterFireplace,
    filterFee,
    filterOpen,
    showFavoritesOnly,
    homeMaxKm,
    sport,
    satelliteContent,
    winterContent,
    showContours,
    showSlopeAngles,
    showAspect,
    showAvalancheLayer,
  ]);

  // Importa Backup Completo JSON e ripristina impostazioni, preferiti, note, tracce GPX e tour
  const handleImportFullBackupJson = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async e => {
        try {
          const text = e.target?.result as string;
          const parsed = JSON.parse(text) as Partial<MountProFullBackupPayload>;
          if (!parsed || typeof parsed !== 'object') {
            showToast('File di backup JSON non valido.');
            return;
          }

          if (parsed.userSettings) {
            setUserSettings(prev => ({ ...prev, ...parsed.userSettings, layout: cleanLayout(parsed.userSettings!.layout ?? prev.layout) }));
          }
          if (Array.isArray(parsed.favorites)) {
            const favSet = new Set(parsed.favorites);
            setFavorites(favSet);
            localStorage.setItem('mountpro_favorites', JSON.stringify(parsed.favorites));
          }
          let placesLost = false;
          if (Array.isArray(parsed.weatherPlaces)) {
            // Un elenco pieno di voci illeggibili non deve cancellare quello che c'è
            const places = parsePlaces(parsed.weatherPlaces);
            placesLost = places.length || !parsed.weatherPlaces.length ? !savePlaces(places) : true;
          }
          if (parsed.userNotes && typeof parsed.userNotes === 'object') {
            localStorage.setItem('mountpro_notes_backup', JSON.stringify(parsed.userNotes));
          }
          if (Array.isArray(parsed.customWaypoints) || parsed.userNotes) {
            setAllPois(prev => {
              const map = new Map<string, POI>();
              prev.forEach(p => map.set(p.id, p));
              if (Array.isArray(parsed.customWaypoints)) {
                parsed.customWaypoints.forEach((cw: POI) => {
                  if (cw && cw.id) map.set(cw.id, cw);
                });
              }
              if (parsed.userNotes) {
                Object.entries(parsed.userNotes).forEach(([id, note]) => {
                  const ex = map.get(id);
                  if (ex && typeof note === 'string') {
                    map.set(id, { ...ex, userNote: note });
                  }
                });
              }
              const merged = Array.from(map.values());
              dbService.savePois(merged).catch(err => console.warn('Salvataggio POI fallito:', err));
              return merged;
            });
          }
          if (Array.isArray(parsed.gpxTracks)) {
            setTracks(parsed.gpxTracks.map(withFreshClimb));
            if (parsed.gpxTracks.length > 0) {
              setFocusedTrackId(parsed.gpxTracks[0].id);
            }
          }
          if (Array.isArray(parsed.tourWaypoints)) {
            setTourWaypoints(parsed.tourWaypoints);
          }
          if (parsed.filtersStartup) {
            restoreFiltersRef.current(parsed.filtersStartup);
          }
          restoreSportRef.current(parsed.sport);
          showToast(placesLost ? 'Backup ripristinato, tranne i posti del meteo: elenco illeggibile o memoria piena.' : 'Backup JSON ripristinato con successo!');
        } catch (err) {
          console.error('Backup JSON import error:', err);
          showToast('Errore nella lettura del file di backup JSON.');
        }
      };
      reader.readAsText(file);
      event.target.value = '';
    },
    []
  );
  
  // --- [MODULAR OFFLINE SYNC] Persistenza automatica in IndexedDB per utilizzo in quota senza rete ---
  useEffect(() => {
    // Non salvare prima di aver letto le tracce salvate: la lista vuota iniziale le cancellava a ogni avvio
    if (!tourLoadedRef.current) return;
    dbService.setOfflineItem('active_gpx_tracks_v1', tracks);
    tracks.forEach(t => seedElevationCacheFromPoints(t.points));
  }, [tracks]);

  useEffect(() => {
    if (Object.keys(gpxTrailAnalysis).length > 0) {
      dbService.setOfflineItem('gpx_trail_analysis_v1', gpxTrailAnalysis);
    }
  }, [gpxTrailAnalysis]);

  useEffect(() => {
    if (Object.keys(gpxWeatherWatch).length > 0) {
      dbService.setOfflineItem('gpx_weather_watch_v1', gpxWeatherWatch);
    }
  }, [gpxWeatherWatch]);

  useEffect(() => {
    // Prima di aver letto il tour salvato non si scrive: si cancellerebbe con la lista vuota iniziale
    if (!tourLoadedRef.current) return;
    dbService.setOfflineItem('tour_waypoints_v1', tourWaypoints);
    dbService.setOfflineItem('tour_loop_v1', tourLoopBack);
  }, [tourWaypoints, tourLoopBack]);

  useEffect(() => {
    if (allPois.length > 0) {
      seedElevationCacheFromPois(allPois);
    }
  }, [allPois]);

  // Inspected arbitrary map point state
  const [inspectedLocation, setInspectedLocation] = useState<CardPoint | null>(null);
  const inspectedMarkerRef = useRef<ProMarker | null>(null);
  const inspectedLocationRef = useRef<typeof inspectedLocation>(null);
  useEffect(() => {
    inspectedLocationRef.current = inspectedLocation;
  }, [inspectedLocation]);
  const handleSelectMapPointRef = useRef<(lat: number, lng: number, info?: MapPointInfo) => void>(() => {});
  const longPressTimerRef = useRef<any>(null);
  const isLongPressTriggeredRef = useRef<boolean>(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapOuterWrapperRef = useRef<HTMLDivElement>(null);
  const appRootRef = useRef<HTMLDivElement>(null);
  const compassNeedleRef = useRef<HTMLDivElement>(null);
  const compassDegTextRef = useRef<HTMLSpanElement>(null);

  // Map Rotation State (0° = Nord in alto)
  const [mapBearing, setMapBearing] = useState<number>(0);
  const mapBearingRef = useRef<number>(0);
  const bearingRafRef = useRef<number | null>(null);

  // La rotazione la gestisce MapLibre: qui si aggiornano bussola e stato React.
  // mapBearingRef = rotazione della mappa in senso orario (0° = Nord in alto); MapLibre usa il segno opposto.
  const visualBearingRef = useRef(0);
  const syncCompass = useCallback((mapLibreBearing: number, syncReactState: boolean) => {
    const normalized = ((-mapLibreBearing % 360) + 360) % 360;
    const prevNormalized = mapBearingRef.current;
    mapBearingRef.current = normalized;
    visualBearingRef.current = -mapLibreBearing;
    if (compassNeedleRef.current) {
      compassNeedleRef.current.style.transform = `rotate(${(-mapLibreBearing).toFixed(2)}deg)`;
    }
    if (compassDegTextRef.current) {
      compassDegTextRef.current.textContent = `${Math.round(normalized)}°`;
    }
    // Lo stato React (pulsante bussola) solo a fine gesto o quando la bussola deve comparire/sparire
    const wasVisible = prevNormalized > 0.5 && prevNormalized < 359.5;
    const isNowVisible = normalized > 0.5 && normalized < 359.5;
    if (syncReactState || wasVisible !== isNowVisible) {
      if (bearingRafRef.current !== null) cancelAnimationFrame(bearingRafRef.current);
      bearingRafRef.current = requestAnimationFrame(() => {
        setMapBearing(normalized);
        bearingRafRef.current = null;
      });
    }
  }, []);

  const resetMapNorth = useCallback(() => {
    mapRef.current?.rotateTo(0, { duration: 280 });
  }, []);

  // Ricerca svuotata con la X: via i punti dei risultati disegnati dal pulsante mappa della ricerca
  // (stesso livello dei punti toccati: se c'è un punto ispezionato aperto, non si tocca)
  useEffect(() => {
    if (searchQuery !== '' || inspectedLocation) return;
    if (mapRef.current) setHighlight(mapRef.current);
  }, [searchQuery]);

  const clearInspectedLocation = useCallback(() => {
    setInspectedLocation(null);
    if (mapRef.current) setHighlight(mapRef.current);
    if (lineIdleRef.current) { mapRef.current?.off('idle', lineIdleRef.current); lineIdleRef.current = null; }
  }, []);
  const markersRef = useRef<Map<string, ProMarker>>(new Map());
  const superclusterRef = useRef<Supercluster<{ poi: POI }, TypeCounts> | null>(null);
  const updateMapClustersRef = useRef<() => void>(() => {});
  const userLocationMarkerRef = useRef<ProMarker | null>(null);
  const hoverMarkerRef = useRef<ProMarker | null>(null);
  const gpxLayerGroupRef = useRef<MarkerGroup | null>(null);
  // Tocco su una traccia o sul percorso del planner (impostato a ogni render, usa lo stato corrente)
  const overlayTapRef = useRef<(f: maplibregl.MapGeoJSONFeature) => void>(() => {});
  const hutTapRef = useRef<(id: string) => void>(() => {});
  const mapPoiTapRef = useRef<(hits: maplibregl.MapGeoJSONFeature[], tap: maplibregl.LngLat) => boolean>(() => false);
  const openMapItemRef = useRef<(item: InspectItem) => void>(() => {});
  // Ascolto che allunga il tratto colorato quando si sposta la mappa (finché la scheda è aperta)
  const lineIdleRef = useRef<(() => void) | null>(null);
  // Lista di scelta quando il tocco prende più punti vicini (come Mapy)
  const [tapChoices, setTapChoices] = useState<TapChoice[] | null>(null);
  // Guida dell'app: tutta alla prima apertura, poi solo i passi nuovi dopo un aggiornamento
  // Cosa è cambiato con l'aggiornamento: una volta sola, prima degli eventuali passi nuovi della guida
  const [whatsNew, setWhatsNew] = useState<Release[] | null>(null);
  const [tour, setTour] = useState<{ steps: TourStep[]; isNews: boolean; section?: TourSection } | null>(null);
  // Crediti delle mappe (obbligatori per OpenStreetMap e gli altri fornitori), mostrati sotto la scala
  const attributionSlotRef = useRef<HTMLDivElement | null>(null);
  const attributionElRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const layersMenuRef = useRef<HTMLDivElement>(null);
  const trailsMenuRef = useRef<HTMLDivElement>(null);
  const sportMenuRef = useRef<HTMLDivElement>(null);
  const sidebarContentRef = useRef<HTMLDivElement>(null);
  const detailPanelRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<any>(null);
  const fetchDebounceRef = useRef<any>(null);
  const isOfflineRef = useRef(isOffline);
  const selectedTypesRef = useRef(selectedTypes);
  const overpassAbortRef = useRef<AbortController | null>(null);
  const overpassCellCacheRef = useRef<Record<string, number>>(loadOverpassCellCache());
  const allPoisRef = useRef<POI[]>([]);
  // Zona coperta dall'archivio POI incluso nell'app: lì non si interroga Overpass
  const poiBundleMetaRef = useRef<PoiBundleMeta | null>(null);
  useEffect(() => { allPoisRef.current = allPois; }, [allPois]);
  const weatherAbortController = useRef<AbortController | null>(null);

  useEffect(() => { isOfflineRef.current = isOffline; }, [isOffline]);
  useEffect(() => { selectedTypesRef.current = selectedTypes; }, [selectedTypes]);
  useOnClickOutside(layersMenuRef, e => { if (!(e.target as Element | null)?.closest?.('[data-maps-sheet],[data-legend-page]')) setIsLayersMenuOpen(false); });
  useOnClickOutside(trailsMenuRef, () => setIsTrailsMenuOpen(false));
  useOnClickOutside(sportMenuRef, () => setIsSportMenuOpen(false));
  useOnClickOutside(sidebarContentRef, () => setIsSidebarOpen(false));
  // Removed click outside for DetailPanel since it's full screen

  useEffect(() => {
    const handleOnline = () => {
      if (!isOnline() || !mapRef.current) return;
      reloadOnlineTiles(mapRef.current);
      void refreshOutdoorArchives().catch(() => {}); // avviata senza rete: adesso la mappa Montagna si può leggere online
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(() => {
    if (selectedPoi) {
      let current = true; // passati a un altro punto, la risposta lenta di questo non vale più (difetto 172)
      setGeoAnalysis(null);
      setIsLoadingAnalysis(true);
      // Supporta sia modalità online che fallback cache/stima offline (analyzeLocationPhysics)
      analyzeLocationPhysics(selectedPoi.coordinates.lat, selectedPoi.coordinates.lng)
        .then(data => {
            if (!current) return;
            setGeoAnalysis(data);
            setIsLoadingAnalysis(false);
        })
        .catch(() => { if (current) setIsLoadingAnalysis(false); });

      // Auto-risoluzione altitudine dal rilievo se non indicata
      if (!selectedPoi.altitude || selectedPoi.altitude === 0) {
        fetchAltitudeForCoordinate(selectedPoi.coordinates.lat, selectedPoi.coordinates.lng)
          .then(ele => {
            if (ele && ele > 0) {
              const updated = { ...selectedPoi, altitude: ele };
              setSelectedPoi(prev => prev?.id === updated.id ? updated : prev);
              // Un punto che sta solo dentro un GPX resta lì: non diventa un punto dell'app
              if (updated.id.startsWith('wpt-') && !allPois.some(p => p.id === updated.id)) return;
              setAllPois(prev => prev.map(p => p.id === updated.id ? updated : p));
              dbService.savePois([updated]).catch(err => console.warn('Salvataggio POI fallito:', err));
            }
          })
          .catch(err => console.warn("Altitude auto-resolve error:", err));
      }
      return () => { current = false; };
    }
    setGeoAnalysis(null);
    setIsLoadingAnalysis(false);
  }, [selectedPoi?.id, isOffline, analysisTry]);

  // Prepara i testi della ricerca appena si apre il pannello, così le prime lettere non aspettano
  useEffect(() => (showSuggestions ? warmLocalSearch(allPois) : undefined), [showSuggestions, allPois]);
  // Da dove cercano le parole generiche: fermo finché la ricerca è aperta, se no ogni passo col GPS rifarebbe tutto
  const located = !!userLocation;
  const searchFrom = useMemo(() => searchOrigin(userLocation, mapViewState.current.center, viewBox(mapRef.current)), [showSuggestions, located]);

  // Calcola suggerimenti intelligenti: multi-token, insensibile agli accenti, ordinato per rilevanza o distanza dal centro mappa/GPS
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    // Ricerca online programmata ma mai partita (timer appena annullato): va rifatta
    if (remoteSearchRef.current.pending && !remoteSearchRef.current.started) remoteSearchRef.current.key = '';
    setActiveSuggestionIndex(-1);

    const rawTrimmed = searchQuery.trim(), genericWord = searchKindOf(rawTrimmed);
    // Parola generica: i più vicini a quello che si guarda (services/kindPlaces.ts). A ricerca chiusa l'elenco non serve: si rifà riaprendola
    if (genericWord && !showSuggestions) return;
    const refOrigin = genericWord ? searchFrom : userLocation || mapViewState.current.center;

    // Se la barra è vuota (< 2 caratteri), mostra i punti più vicini quando il pannello ricerca è aperto
    if (rawTrimmed.length < 2) {
      setIsRemoteAutocompleteLoading(false);
      const nearbyPool = allPois
        .filter(p => matchesSearchCategory(p, searchCategoryFilter))
        .map(p => ({
          poi: enrichPoiWithOsmAndMeta(p),
          dist: getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng),
          isFav: favorites.has(p.id) ? 1 : 0,
        }))
        .sort((a, b) => {
          if (searchSortMode === 'distance' || searchCategoryFilter === 'nearby') return a.dist - b.dist;
          if (a.isFav !== b.isFav) return b.isFav - a.isFav;
          return a.dist - b.dist;
        })
        .slice(0, 15)
        .map(x => x.poi);

      setSearchSuggestions(nearbyPool);
      return;
    }

    // 1. Riconoscimento istantaneo di Coordinate GPS in stile OsmAnd (DD, DMS Elicottero, DDM Garmin - anche offline!)
    const parsedCoords = parseGpsCoordinatesInput(rawTrimmed);
    let syntheticCoordPoi: POI | null = null;
    if (parsedCoords) {
      const { lat: cLat, lng: cLng, formatDetected } = parsedCoords;
      const loc = resolvePoiLocality({}, {}, cLat, cLng);
      const dmsInfo = formatCoordinatesDms(cLat, cLng);
      syntheticCoordPoi = {
        id: `coord-${cLat.toFixed(6)}-${cLng.toFixed(6)}`,
        name: `${cLat.toFixed(5)}°N, ${cLng.toFixed(5)}°E`,
        type: POIType.VIEWPOINT,
        altitude: 0,
        coordinates: { lat: cLat, lng: cLng },
        signal: SignalStrength.NONE,
        hasRoof: false,
        hasElectricity: false,
        description: `Coordinate GPS dirette (${formatDetected}) · WGS84: ${cLat.toFixed(6)}, ${cLng.toFixed(6)} · DMS Elicottero: ${dmsInfo.combined}`,
        imageUrl: '',
        categoryLabel: `Coordinate GPS (${dmsInfo.combined})`,
        locality: loc ? `${loc} • Vai al punto sulla mappa` : 'Vai al punto sulla mappa',
        osmSubkind: 'place',
      };
    }

    // 2. Ricerca locale multi-token e insensibile agli accenti su tutti i POI in memoria
    const scoredLocal = searchLocalPois(allPois, rawTrimmed, {
      category: searchCategoryFilter,
      sortMode: searchSortMode,
      favorites,
      distanceKm: p => getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng),
      distanceBetweenKm: (a, b) => getDistance(a.coordinates.lat, a.coordinates.lng, b.coordinates.lat, b.coordinates.lng),
    });

    const initialList = syntheticCoordPoi ? [syntheticCoordPoi, ...scoredLocal] : scoredLocal;

    // Coordinate scritte a mano: niente ricerca online (dava lo stesso punto due volte)
    if (syntheticCoordPoi) {
      setIsRemoteAutocompleteLoading(false);
      setSearchSuggestions(initialList);
      return;
    }

    const remoteKey = `${normalizeSearchText(rawTrimmed)}|${searchCategoryFilter}|${isOffline ? 'offline' : 'online'}|${genericWord ? `${refOrigin.lat.toFixed(3)},${refOrigin.lng.toFixed(3)}` : ''}`;
      const wantedKind = genericWord;
      const showRemote = (remoteResults: POI[]) => {
        const filteredRemote = dropFarNamesakes(remoteResults, initialList, refOrigin)
          .filter(p => matchesSearchCategory(p, searchCategoryFilter));
        const mergedList: POI[] = [...initialList];
        const refreshedLocal = new Set<number>();
        filteredRemote.forEach(p => {
          // Copia salvata da una ricerca vecchia (etichetta o comune forse superati): vince quella online
          // (solo voci della lista locale, ognuna una volta sola)
          const staleIdx = mergedList.findIndex((ex, idx) =>
            idx < initialList.length && !refreshedLocal.has(idx) &&
            /^(osm|nom|pho|nam)-/.test(ex.id) && !favorites.has(ex.id) && !ex.userNote &&
            normalizeSearchText(ex.name) === normalizeSearchText(p.name) &&
            (ex.osmSubkind || 'place') === (p.osmSubkind || 'place') &&
            getDistance(ex.coordinates.lat, ex.coordinates.lng, p.coordinates.lat, p.coordinates.lng) < 0.5);
          if (staleIdx !== -1) {
            refreshedLocal.add(staleIdx);
            mergedList[staleIdx] = { ...p, altitude: p.altitude || mergedList[staleIdx].altitude };
            return;
          }
          // Senza nome («Tavolo da picnic»): due vicini sono due posti
          const isDuplicateOfLocal = p.id.startsWith('srv-') ? mergedList.some(ex => ex.id === p.id) : mergedList.some(ex => {
            const sameKind = (ex.osmSubkind || 'place') === (p.osmSubkind || 'place');
            const bothHuts = [ex, p].every(x => ['refuge', 'bivouac', 'shelter'].includes(x.osmSubkind || '')); // stesso ricovero, tipo diverso nelle due fonti
            const km = getDistance(ex.coordinates.lat, ex.coordinates.lng, p.coordinates.lat, p.coordinates.lng);
            // stesso nome vicino, oppure stesso tipo a pochi metri (nome in un'altra lingua)
            const sameName = normalizeSearchText(ex.name) === normalizeSearchText(p.name) && km < 0.35;
            if ((sameName && (sameKind || bothHuts)) || sameKindSamePlace(ex, p)) return true;
            // Parola generica: la «Baita La Zondra» rifugio e ristorante è una riga sola
            return !!wantedKind && sameName && km < 0.15 && kindRank(wantedKind, ex) <= kindRank(wantedKind, p);
          });
          if (!isDuplicateOfLocal) {
            mergedList.push(p);
          }
        });
        // Prima chi si chiama così, poi chi ha le parole nel nome, in fondo chi è solo in quel comune
        // (es. «Canazei»: il paese prima delle fontane di Canazei)
        if (searchSortMode !== 'distance' && searchCategoryFilter !== 'nearby' && !wantedKind) {
          const q = normalizeName(rawTrimmed);
          const words = q.split(/\s+/);
          const tierOf = (p: POI) => {
            const n = normalizeName(p.name);
            if (n === q || nameParts(n).includes(q)) return 0;
            return words.every(w => n.includes(w)) ? 1 : 2;
          };
          const tiers = new Map(mergedList.map(p => [p, tierOf(p)] as const));
          mergedList.sort((a, b) => tiers.get(a)! - tiers.get(b)!);
        }
        // Parola generica («rifugio»): i più vicini di quel tipo
        setSearchSuggestions(wantedKind
          ? nearestOfKind(wantedKind, mergedList, p => getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng))
          : mergedList.slice(0, 22));
      };
    latestShowRemoteRef.current = showRemote;

    // Stessa parola e categoria: riusa i risultati online già arrivati (o attende quelli in arrivo)
    const rs = remoteSearchRef.current;
    if (rs.key === remoteKey) {
      if (rs.results) showRemote(rs.results);
      else setSearchSuggestions(initialList);
      setIsRemoteAutocompleteLoading(rs.pending);
      return;
    }

    remoteSearchRef.current = { key: remoteKey, results: null, pending: true, started: false };
    setSearchSuggestions(initialList);
    setIsRemoteAutocompleteLoading(true);
    searchTimeoutRef.current = setTimeout(async () => {
      const isCurrent = () => remoteSearchRef.current.key === remoteKey;
      if (!isCurrent()) return;
      remoteSearchRef.current.started = true;
      const onResults = (r: POI[]) => {
        if (!isCurrent()) return; // parola già cambiata
        remoteSearchRef.current.results = r;
        latestShowRemoteRef.current(r);
      };
      try {
        // Difetto 37: i risultati parziali compaiono appena arriva il primo servizio online
        onResults(await searchOsmPoisByName(rawTrimmed, true, refOrigin, onResults, isOffline));
      } finally {
        if (isCurrent()) {
          remoteSearchRef.current.pending = false;
          setIsRemoteAutocompleteLoading(false);
        }
      }
    }, 240);
  }, [searchQuery, searchCategoryFilter, searchSortMode, isOffline, allPois, favorites, userLocation, showSuggestions, searchFrom]);

  const ensureMarkerVisible = (poi: Pick<POI, 'coordinates'>, map: maplibregl.Map, isRemote: boolean = false) => {
      const target: [number, number] = [poi.coordinates.lng, poi.coordinates.lat];
      const container = map.getContainer();
      const mapW = container.clientWidth;
      const mapH = container.clientHeight;
      if (!mapW || !mapH) return;

      // Il segnaposto scelto deve restare visibile sopra la scheda in basso
      const cardWidth = 44;
      const cardHeight = 44;

      // Margini di sicurezza rigorosi e dinamici in base ai pannelli attivi:
      const extraTop = (tourWaypoints.length > 0 ? 52 : 0) + (targetLock ? 48 : 0);
      const safeTop = 135 + extraTop;
      const safeBottom = weatherOverlayActive ? 380 : 260;
      const safeLeft = 24;
      const safeRight = 84;

      const computeAndPan = (pt: { x: number; y: number }) => {
          let dx = 0;
          let dy = 0;

          const cardTop = pt.y - cardHeight;
          const cardBottom = pt.y;
          const cardLeft = pt.x - (cardWidth / 2);
          const cardRight = pt.x + (cardWidth / 2);

          if (cardTop < safeTop) {
              dy = cardTop - safeTop;
          } else if (cardBottom > (mapH - safeBottom)) {
              dy = cardBottom - (mapH - safeBottom);
          }

          if (cardLeft < safeLeft) {
              dx = cardLeft - safeLeft;
          } else if (cardRight > (mapW - safeRight)) {
              dx = cardRight - (mapW - safeRight);
          }

          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
              map.panBy([dx, dy], { duration: 350 });
          }
      };

      if (isRemote || !map.getBounds().contains(target)) {
          // Vola al punto target e, non appena concluso il volo, riallinea con l'offset sicuro
          map.flyTo({ center: target, zoom: Math.max(map.getZoom(), toMapZoom(14)), duration: 1200 });
          map.once('moveend', () => {
              if (mapRef.current !== map) return;
              computeAndPan(map.project(target));
          });
      } else {
          computeAndPan(map.project(target));
      }
  };

  /** Quota dal rilievo per un punto che non ce l'ha, nella scheda e in memoria */
  const fillAltitude = async (poi: POI): Promise<POI | null> => {
    try {
      const [full] = await enrichPoisWithAltitude([poi]);
      if (!full) return null;
      setAllPois(prev => prev.map(p => p.id === full.id ? full : p));
      setSelectedPoi(prev => prev && prev.id === full.id ? full : prev);
      dbService.savePois([full]).catch(err => console.warn('Salvataggio POI fallito:', err));
      return full;
    } catch (e) { console.error("Enrichment failed", e); return null; }
  };
  const handleSuggestionClick = async (poi: POI, openFullSheet: boolean = false) => {
      setShowSuggestions(false);
      setActiveSuggestionIndex(-1);
      // Il nome scelto va nella casella senza far partire un'altra ricerca online (la rotellina restava accesa)
      remoteSearchRef.current = {
        key: `${normalizeSearchText(poi.name.trim())}|${searchCategoryFilter}`,
        results: [], pending: false, started: true,
      };
      setIsRemoteAutocompleteLoading(false);
      setSearchQuery(drawingTourRef.current ? '' : poi.name); 
      savePoiToRecentSearches(poi);
      if (drawingTourRef.current) {
        const { lat, lng } = poi.coordinates;
        setPlannerView('bar'); setPickedStop(null);
        setDrawPlace({ name: poi.name || poi.type, lat, lng, altitude: poi.altitude > 0 ? poi.altitude : null });
        window.setTimeout(() => centerAtCrossRef.current(lat, lng, toMapZoom(15)), 450); // dopo che la tastiera si è chiusa
        return;
      }
      
      addPois([poi]);

      // Difetto 40: il punto cercato resta visibile anche se i filtri lo escluderebbero,
      // senza accendere da soli tutto il suo tipo (prima si attivavano i punti panoramici)
      setSearchPinnedPoiId(poi.id);
      
      clearInspectedLocation();
      setSelectedPoi(poi);
      setIsDetailPanelOpen(openFullSheet); 
      
      if (viewMode === 'list' && !openFullSheet) {
          putFirstInList(poi);
      } else if (mapRef.current) {
          ensureMarkerVisible(poi, mapRef.current, true);
      }

      if (poi.altitude === 0) {
          const full = await fillAltitude(poi);
          if (full) savePoiToRecentSearches(full);
      }
  };

  // Tocco su un rifugio o bivacco disegnato nella mappa: si apre come il segnaposto
  hutTapRef.current = (id) => {
    const map = mapRef.current;
    const poi = allPoisRef.current.find(p => p.id === id);
    if (!map || !poi) return;
    openPoiCard(poi, map, true);
  };
  /** Tocco su un segnaposto: scheda in basso, uguale per tutti i punti. Mentre si disegna mette una tappa; tenendo premuto (held) apre la scheda. */
  const openPoiCard = (poi: POI, map: maplibregl.Map, held = false) => {
    if (pickingHomeRef.current) return;
    if (drawingTourRef.current && !held) {
      const { lat, lng } = poi.coordinates;
      appendTapStop({ id: newTapId(), name: poi.name || poi.type, lat, lng, altitude: poi.altitude > 0 ? poi.altitude : null }, poi.coordinates);
      return;
    }
    vibrateOnPoint();
    clearInspectedLocation();
    setSelectedPoi(poi);
    setIsDetailPanelOpen(false);
    setIsTrackPanelOpen(false); // anche ritoccando il punto già scelto: con la scheda GPX aperta la sua non si vede
    ensureMarkerVisible(poi, map);
  };
  const openPoiCardRef = useRef(openPoiCard);
  openPoiCardRef.current = openPoiCard;
  // Un posto della categoria cercata: la scheda di sempre, con la quota dal rilievo
  openFoundRef.current = (poi, held) => {
    const map = mapRef.current;
    if (!map) return;
    const known = allPoisRef.current.find(p => p.id === poi.id) ?? poi;
    openPoiCard(known, map, held);
    if (drawingTourRef.current && !held) return;
    addPois([known]);
    if (!known.altitude) void fillAltitude(known);
  };
  useEffect(() => { setIsInspectedExpanded(false); }, [selectedPoi?.id]);
  // Come per i punti della mappa: la scheda del punto prende il posto di quella della traccia
  useEffect(() => { if (selectedPoi && !isDetailPanelOpen) setIsTrackPanelOpen(false); }, [selectedPoi?.id, isDetailPanelOpen]);
  // Riaperta, o con un'altra traccia, la scheda non resta ridotta al nome. Non mentre si chiude: si alzerebbe prima di scendere
  useLayoutEffect(() => { if (isTrackPanelOpen) setTrackSize(size => (size === 'low' ? 'third' : size)); }, [isTrackPanelOpen, focusedTrackId]);

  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const startNews = () => {
    const pending = pendingTourSteps();
    const news = pendingNews(!pending.isNews);
    if (news.length) setWhatsNew(news); else if (pending.steps.length) { setViewMode('map'); setTour(pending); }
  };
  const closePermissions = () => { markPermissionsSeen(); setPermissionsOpen(false); startNews(); };

  // Avvio della guida: a mappa pronta, una volta per apertura, se ci sono passi da vedere
  const tourCheckedRef = useRef(false);
  useEffect(() => {
    if (!isMapReady || tourCheckedRef.current) return;
    tourCheckedRef.current = true;
    // Prima i permessi (una volta sola), poi novità e guida: una finestra per volta
    let t = 0;
    void shouldAskAtStart().then(ask => { t = window.setTimeout(() => { if (ask) setPermissionsOpen(true); else startNews(); }, 1500); });
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady]);

  // «Fammi vedere come funziona»: un menu alla volta, coi soli passi delle versioni nuove
  const [newsTour, setNewsTour] = useState<ReturnType<typeof newsTourSteps>>([]);
  const showNextNews = (queue: ReturnType<typeof newsTourSteps>) => {
    const [now, ...rest] = queue;
    setNewsTour(rest);
    if (!now) return;
    const opened = now.section !== 'main' && openTourSection(now.section);
    // Menu che ha bisogno di un punto o di un percorso: la spiegazione si legge lo stesso, al centro
    window.setTimeout(() => {
      tourOpenRef.current = true; // la guida automatica del menu appena aperto non deve sostituirsi a questa
      setTour({ steps: now.steps, isNews: true, section: opened ? now.section : undefined });
    }, opened ? 600 : 0);
  };

  const closeWhatsNew = (then: 'all' | 'guide' | null = null) => {
    markNewsSeen();
    const news = whatsNew ?? [];
    setWhatsNew(null);
    if (then === 'all') { setIsSettingsOpen(true); setSettingsPage('info'); return; }
    if (then === 'guide') { showNextNews(newsTourSteps(news.map(r => r.version))); return; }
    const pending = pendingTourSteps();
    if (pending.steps.length) { setViewMode('map'); setTour(pending); }
  };

  // Guide dei menu: la prima volta che si apre un menu parte la sua guida (dopo la guida principale)
  const tourOpenRef = useRef(false);
  tourOpenRef.current = !!tour || !!whatsNew || permissionsOpen;
  const sectionOpen: Partial<Record<TourSection, boolean>> = {
    filters: isSidebarOpen,
    list: viewMode === 'list',
    layers: isLayersMenuOpen && !isLegendOpen,
    trails: isTrailsMenuOpen,
    offline: isOfflineManagerOpen,
    planner: isDrawingTour && plannerSheet,
    draw: isDrawingTour && !plannerSheet,
    track: isTrackSheetVisible && isTrackPanelExpanded && tracks.length > 0, // i suoi passi spiegano i pulsanti di modifica
    card: !!inspectedLocation,
    detail: isDetailPanelOpen,
    weather: isWeatherPanelOpen,
    settings: isSettingsOpen && !settingsPage && !isOfflineManagerOpen, // i suoi passi indicano le voci dell'elenco
  };
  const sectionKey = (Object.keys(sectionOpen) as TourSection[]).filter(k => sectionOpen[k]).join(',');
  useEffect(() => {
    if (!sectionKey || isSosOpen) return;
    const t = window.setTimeout(() => {
      if (tourOpenRef.current || !pendingTourSteps('main').isNews) return; // prima la guida principale
      for (const sec of sectionKey.split(',') as TourSection[]) {
        const pending = pendingTourSteps(sec);
        if (pending.steps.length) { setTour({ ...pending, section: sec }); return; }
      }
    }, 700); // il menu deve aver finito di aprirsi
    return () => window.clearTimeout(t);
  }, [sectionKey, isSosOpen]);
  // Menu chiuso mentre la sua guida è aperta: la guida si chiude (i passi non visti ripartono la prossima volta)
  useEffect(() => {
    if (tour?.section && !sectionOpen[tour.section]) { setTour(null); setNewsTour([]); }
  }, [sectionKey, tour]);

  /** Apre un menu per la sua guida, chiudendo gli altri. false: serve prima un punto, un percorso o una traccia. */
  function openTourSection(sec: TourSection): boolean {
    setIsSettingsOpen(false); setIsSidebarOpen(false); setIsLayersMenuOpen(false); setIsTrailsMenuOpen(false); setIsSportMenuOpen(false);
    setIsOfflineManagerOpen(false); setIsLegendOpen(false); setIsWeatherPanelOpen(false); setIsTrackPanelOpen(false);
    setViewMode(sec === 'list' ? 'list' : 'map');
    switch (sec) {
      case 'filters': setIsSidebarOpen(true); return true;
      case 'layers': setIsLayersMenuOpen(true); return true;
      case 'trails': setIsTrailsMenuOpen(true); return true;
      case 'offline': setIsOfflineManagerOpen(true); return true;
      case 'list': return true;
      case 'weather': handleOpenWeatherPanel(); return true;
      case 'settings': setSettingsPage(null); setIsSettingsOpen(true); return true;
      case 'track':
        if (!tracks.length) return false;
        setViewMode('map'); setIsTrackPanelOpen(true); setTrackSize('mid'); return true;
      default: return false;
    }
  }

  /** Dalle Impostazioni: apre il menu e la sua guida. Le schede (punto, pianificatore...) servono un punto:
   *  la loro guida riparte la prossima volta che si aprono. */
  const openSectionGuide = (sec: TourSection) => {
    setIsSettingsOpen(false);
    forgetTourSection(sec);
    if (sec === 'draw') startDrawingTour();
    else if (!openTourSection(sec)) {
      showToast('La guida partirà quando apri ' + TOUR_SECTION_LABELS[sec].toLowerCase());
      return;
    }
    window.setTimeout(() => setTour({ steps: TOURS[sec], isNews: false, section: sec }), 700);
  };

  // Tocco su punti e linee della mappa (come Mapy): uno solo si apre subito, più di uno mostra la lista
  mapPoiTapRef.current = (hits, tap) => {
    const seen = new Set<string>();
    const choices: TapChoice[] = [];
    const add = (item: InspectItem) => {
      // Stessa linea in più pezzi o stesso punto in due livelli (icona e nome): una riga sola
      const dedupe = item.line ? `${item.kind}|${item.title}|${item.facts.map(x => x.value).join('|')}` : item.key;
      if (seen.has(dedupe)) return;
      seen.add(dedupe);
      const sub = [item.kindLabel, item.ele ? `${item.ele} m` : item.facts[0]?.value].filter(x => x && x !== item.title).join(' · ');
      choices.push({ key: dedupe, kind: item.line && item.kind === 'lift' ? 'aerialway' : item.kind, label: item.title, sub, pick: () => openMapItemRef.current(item) });
    };
    const trails = describeTrails(hits, tap);
    trails.items.forEach(add);
    const addPoi = (poi: POI) => {
      if (seen.has(poi.id)) return;
      seen.add(poi.id);
      const label = nameText(poi), kind = kindText(poi);
      choices.push({
        key: poi.id, kind: listKind(poi), label,
        sub: [kind !== label && kind, poi.altitude > 0 && `${Math.round(poi.altitude)} m`].filter(Boolean).join(' · '),
        pick: () => hutTapRef.current(poi.id),
      });
    };
    for (const f of hits) {
      if (f.layer.id === 'ov-huts') {
        const poi = allPoisRef.current.find(p => p.id === f.properties?.id);
        if (poi) addPoi(poi);
        continue;
      }
      const item = trails.covered.has(f) ? null : describeFeature(f, tap);
      // Acqua che sta anche nell'archivio: la stessa scheda dei Filtri e della Lista (potabile o no, quota, preferito, nota)
      const poiId = item?.mapId && ['drinking', 'fountain', 'water', 'spring'].includes(item.kind) ? poiIdOf(item.mapId) : null;
      const known = poiId && allPoisRef.current.find(p => p.id === poiId && p.waterKind);
      if (known) addPoi(known);
      else if (item) add(item);
    }
    if (choices.length === 0) return false;
    if (choices.length === 1) choices[0].pick();
    else setTapChoices(choices.slice(0, 6));
    return true;
  };

  // Apre la scheda di un elemento della mappa; per le linee colora il tratto intero e ne calcola la lunghezza
  openMapItemRef.current = (item) => {
    const map = mapRef.current;
    if (lineIdleRef.current && map) { map.off('idle', lineIdleRef.current); lineIdleRef.current = null; }
    if (item.trailId && map) {
      setHighlight(map, [], item.trailId);
      handleSelectMapPointRef.current(item.lat, item.lng, { title: item.title, kindLabel: item.kindLabel, facts: item.facts, trail: item.trail, highlighted: true });
      return;
    }
    if (!item.line || !map) {
      // Punto scelto: diventa una goccia grande, come rifugi e bivacchi (effetto su inspectedLocation)
      if (map) setHighlight(map);
      handleSelectMapPointRef.current(item.lat, item.lng, {
        title: item.title, kindLabel: item.title === item.kindLabel ? undefined : item.kindLabel, facts: item.facts, ele: item.ele, highlighted: true, pinKind: item.kind, mapId: item.mapId,
      });
      if (map && !drawingTourRef.current) ensureMarkerVisible({ coordinates: { lat: item.lat, lng: item.lng } }, map);
      return;
    }
    const line = item.line;
    // Ricostruisce il tratto con le tessere caricate; ritorna le righe della scheda
    const trace = () => {
      const traced = traceLine(map, line);
      setHighlight(map, traced.lines.map(l => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l } })));
      const facts = [...item.facts];
      if (traced.lengthM > 0) {
        facts.push({ label: 'Lunghezza', value: `${traced.partial ? 'oltre ' : ''}${formatLength(traced.lengthM)}` });
      }
      const title = item.title === item.kindLabel && traced.name ? traced.name : item.title;
      return { traced, facts, title };
    };
    const first = trace();
    handleSelectMapPointRef.current(item.lat, item.lng, {
      title: first.title, kindLabel: first.title === item.kindLabel ? undefined : item.kindLabel, facts: first.facts, highlighted: true,
    });
    // Impianti: dislivello tra le due stazioni dalla quota del rilievo
    let liftDone = false;
    const addLiftHeights = (traced: TracedLine) => {
      if (liftDone || item.kind !== 'lift' || !traced.ends || traced.partial) return;
      liftDone = true;
      const [a, b] = traced.ends;
      Promise.all([fetchAltitudeForCoordinate(a[1], a[0]), fetchAltitudeForCoordinate(b[1], b[0])]).then(([za, zb]) => {
        if (za === null || zb === null) return;
        const lo = Math.min(za, zb), hi = Math.max(za, zb);
        const extra: InspectFact[] = [{ label: 'Dislivello', value: `${Math.round(hi - lo)} m (${Math.round(lo)} → ${Math.round(hi)} m)` }];
        const run = metersBetween(a, b);
        if (run > 0) extra.push({ label: 'Pendenza media', value: `${Math.round(((hi - lo) / run) * 100)}%` });
        setInspectedLocation(prev => (prev && prev.lat === item.lat && prev.lng === item.lng
          ? { ...prev, facts: [...(prev.facts || []).filter(f => !['Dislivello', 'Pendenza media'].includes(f.label)), ...extra] } : prev));
      }).catch(() => {});
    };
    addLiftHeights(first.traced);
    // Se il tratto esce dallo schermo: quando si sposta la mappa si allunga con le nuove tessere
    if (first.traced.partial) {
      const onIdle = () => {
        const again = trace();
        setInspectedLocation(prev => (prev && prev.lat === item.lat && prev.lng === item.lng
          ? { ...prev, facts: [...again.facts, ...(prev.facts || []).filter(f => ['Dislivello', 'Pendenza media'].includes(f.label))] } : prev));
        addLiftHeights(again.traced);
        if (!again.traced.partial) { map.off('idle', onIdle); lineIdleRef.current = null; }
      };
      lineIdleRef.current = onIdle;
      map.on('idle', onIdle);
    }
  };

  // --- [LOCKED FEATURE] MAP LAYERS & GPX ---
  // DO NOT MODIFY TRACK RENDERING LOGIC WITHOUT PERMISSION
  overlayTapRef.current = (f) => {
    if (f.layer.id === TAPPABLE_LAYERS.gpx) {
      const track = tracks.find(t => t.id === f.properties?.id);
      if (!track) return;
      setFocusedTrackId(track.id);
      setIsTrackPanelOpen(true);
      setTrackSize('third');
      setIsDetailPanelOpen(false);
      centerOnTrack(track, true);
    } else {
      startDrawingTour();
    }
  };

  useEffect(() => {
     const map = mapRef.current;
     if (!map || !isMapReady) return;
     if (!gpxLayerGroupRef.current) gpxLayerGroupRef.current = new MarkerGroup();
     const group = gpxLayerGroupRef.current;
     group.clear();
     const visible = tracks.filter(t => !t.hidden && t.latlngs.length > 0);
     // Linee: un livello MapLibre colorato per traccia (il tocco si gestisce nel click della mappa)
     setOverlayData(map, OVERLAY.gpx, featureCollection(visible.map(t => lineFeature(t.latlngs, { id: t.id, color: safeCssColor(t.color) }))));

     visible.forEach(track => {
            const startPoint = track.latlngs[0];
            const startIcon = divIcon({ className: '', html: `<div class="w-8 h-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center transform -translate-x-1/2 -translate-y-1/2" style="background-color: ${safeCssColor(track.color)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg></div>`, iconSize: [0, 0] });
            group.add(new ProMarker(map, startPoint, startIcon, { interactive: false }));

            const endPoint = track.latlngs[track.latlngs.length - 1];
            const endIcon = divIcon({ className: '', html: `<div class="w-8 h-8 bg-red-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center transform -translate-x-1/2 -translate-y-1/2"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg></div>`, iconSize: [0, 0] });
            group.add(new ProMarker(map, endPoint, endIcon, { interactive: false }));

            let distAccumulator = 0;
            let nextMilestone = 1.0;
            const totalEstimatedDist = track.stats.totalDistance;
            const forceMiddleArrow = totalEstimatedDist < 1.5;

            for (let i = 0; i < track.latlngs.length - 1; i++) {
                const p1 = track.latlngs[i];
                const p2 = track.latlngs[i + 1];
                const d = getDistance(p1[0], p1[1], p2[0], p2[1]);
                distAccumulator += d;
                const isMilestone = distAccumulator >= nextMilestone;
                const isMiddle = forceMiddleArrow && i === Math.floor(track.latlngs.length / 2);

                if (isMilestone || isMiddle) {
                    const lat1 = p1[0], lon1 = p1[1];
                    const lat2 = p2[0], lon2 = p2[1];
                    const dLon = (lon2 - lon1) * Math.PI / 180;
                    const lat1Rad = lat1 * Math.PI / 180;
                    const lat2Rad = lat2 * Math.PI / 180;
                    const y = Math.sin(dLon) * Math.cos(lat2Rad);
                    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
                    const bearing = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;

                    // La freccia gira con la mappa: indica sempre la direzione di marcia sulla traccia
                    const arrowIcon = divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div style="width:22px;height:22px;display:flex;align-items:center;justify-content:center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6" stroke="#1c1917" stroke-width="6"/><path d="m18 15-6-6-6 6" stroke="#ffffff" stroke-width="3"/></svg></div>` });
                    group.add(new ProMarker(map, p1, arrowIcon, { interactive: false, rotationAlignment: 'map' }).setRotation(bearing));
                    if (isMilestone) nextMilestone += 1.0;
                }
            }
     });
  }, [tracks, viewMode, isMapReady]);

  // Icona della casa, su tutte le mappe. Non prende il tocco: sotto si può sempre tenere premuto
  const homeMarkerRef = useRef<MarkerGroup | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (!homeMarkerRef.current) homeMarkerRef.current = new MarkerGroup();
    homeMarkerRef.current.clear();
    if (!home || pickingHome) return;
    const icon = divIcon({
      className: 'custom-poi-marker',
      html: `<div data-home-marker role="img" aria-label="Casa" style="width:34px;height:34px;border-radius:12px;background:#fff;border:3px solid #ea580c;box-shadow:0 2px 6px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="#ea580c" stroke="#ea580c" stroke-width="1.5" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg></div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
    homeMarkerRef.current.add(new ProMarker(map, [home.lat, home.lng], icon, { interactive: false, zIndex: 8000 }));
  }, [home, isMapReady, pickingHome]);

  useEffect(() => {
      const map = mapRef.current;
      if (!map || !isMapReady) return;
      if (hoveredTrackPoint) {
          if (!hoverMarkerRef.current) {
              const icon = divIcon({ className: 'hover-marker', html: `<div class="w-4 h-4 bg-blue-500 border-2 border-white rounded-full shadow-lg pulse-animation"></div>`, iconSize: [16, 16], iconAnchor: [8, 8] });
              hoverMarkerRef.current = new ProMarker(map, [hoveredTrackPoint.lat, hoveredTrackPoint.lng], icon, { zIndex: 2000, interactive: false });
          } else {
              hoverMarkerRef.current.setLatLng([hoveredTrackPoint.lat, hoveredTrackPoint.lng]);
          }
      } else if (hoverMarkerRef.current) {
          hoverMarkerRef.current.remove();
          hoverMarkerRef.current = null;
      }
  }, [hoveredTrackPoint, isMapReady]);

  // --- [MODULAR FEATURE 4] TARGET LOCK MAP BEARING LINE RENDERING ---
  const updateTargetLockLine = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (!targetLockLayerGroupRef.current) targetLockLayerGroupRef.current = new MarkerGroup();
    const group = targetLockLayerGroupRef.current;
    group.clear();
    setOverlayData(map, OVERLAY.target, featureCollection([]));

    if (!targetLock) return;

    const origin =
      targetLock.originLat !== undefined && targetLock.originLng !== undefined
        ? { lat: targetLock.originLat, lng: targetLock.originLng }
        : userLocation || map.getCenter();
    const targetLatLng: [number, number] = [targetLock.lat, targetLock.lng];
    const originLatLng: [number, number] = [origin.lat, origin.lng];

    // Linea tattica tratteggiata dal punto selezionato/utente/centro al Target bloccato
    setOverlayData(map, OVERLAY.target, featureCollection([lineFeature([originLatLng, targetLatLng])]));

    if (targetLock.originLat !== undefined && targetLock.originLng !== undefined && !inspectedLocation) {
      const originCrossIcon = divIcon({
        className: 'custom-poi-marker',
        html: `
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" style="display:block;pointer-events:none;">
            <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" stroke="#000000" stroke-width="4.5" />
            <circle cx="12" cy="12" r="3" fill="#000000" />
            <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" stroke="#f97316" stroke-width="2.3" />
            <circle cx="12" cy="12" r="1.8" fill="#f97316" />
          </svg>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      group.add(new ProMarker(map, originLatLng, originCrossIcon, { interactive: false, zIndex: 9000 }));
    }

    // Mirino azzurro con contorno nero sul Target bloccato
    const targetCrossIcon = divIcon({
      className: 'custom-poi-marker',
      html: `
        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke-linecap="round" style="display:block;pointer-events:none;">
          <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" stroke="#000000" stroke-width="4.5" />
          <circle cx="12" cy="12" r="3" fill="#000000" />
          <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" stroke="#06b6d4" stroke-width="2.3" />
          <circle cx="12" cy="12" r="1.8" fill="#06b6d4" />
        </svg>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    group.add(new ProMarker(map, targetLatLng, targetCrossIcon, { interactive: false, zIndex: 9000 }));
  }, [targetLock, userLocation, isMapReady, inspectedLocation]);

  useEffect(() => {
    updateTargetLockLine();
  }, [updateTargetLockLine, viewMode]);

  // Tappa che si trascina: subito il percorso nuovo in verde, con quello di prima in grigio sotto
  type RouteLine = ReturnType<typeof lineFeature>;
  /** Linee dell'anteprima, dal primo spostamento fino al percorso ricalcolato */
  const dragLinesRef = useRef<RouteLine[] | null>(null);
  const dragRef = useRef<{ busy: boolean; next: [number, number, number] | null; turn: number }>({ busy: false, next: null, turn: 0 });
  const previewDragRef = useRef<(i: number, lat: number, lng: number) => Promise<void>>(async () => {});
  previewDragRef.current = async (i, lat, lng) => {
    const d = dragRef.current, route = computedTourRouteRef.current, br = route?.legBreaks;
    if (d.busy) { d.next = [i, lat, lng]; return; }
    if (!route || !br) return;
    d.busy = true;
    const turn = d.turn, at: [number, number] = [lat, lng], legs = legsAround(tourWaypoints.length, tourLoopBack, i);
    const spot = (k: number): [number, number] => (k === i ? at : [tourWaypoints[k].lat, tourWaypoints[k].lng]);
    const onTrails = legs.filter(l => !tourWaypoints[l.to].straight || tourWaypoints[l.to].via?.length);
    const found = await Promise.all(onTrails.map(l => routeOnTrailGraph([spot(l.from), spot(l.to)], tourProfile).catch(() => null)));
    d.busy = false;
    const map = mapRef.current;
    if (turn !== d.turn || !map) return; // già lasciata
    const changed = new Set(legs.map(l => l.leg)), lines = [lineFeature(route.latlngs, { kind: 'old' })];
    for (let k = 0; k < br.length - 1; k++) if (!changed.has(k)) lines.push(lineFeature(route.latlngs.slice(br[k], br[k + 1] + 1), { kind: 'route', dashed: false }));
    for (const l of legs) {
      const got = found[onTrails.indexOf(l)]?.legs[0];
      lines.push(lineFeature(got ? got.coords : [spot(l.from), spot(l.to)], { kind: 'route', dashed: !got }));
    }
    dragLinesRef.current = lines;
    setOverlayData(map, OVERLAY.tour, featureCollection(lines));
    if (d.next) { const n = d.next; d.next = null; void previewDragRef.current(...n); }
  };

  // --- [MODULAR FEATURE 1.3] CALCOLO AUTOMATICO PERCORSO MULTI-TAPPA & RENDERING MAPPA ---
  // Scegliere dove si dorme non cambia la linea: niente ricalcolo
  const routeStopsRef = useRef(tourWaypoints);
  if (!sameLine(routeStopsRef.current, tourWaypoints)) routeStopsRef.current = tourWaypoints;
  const routeStops = routeStopsRef.current;
  useEffect(() => {
    if (routeStops.length < 2) {
      dragLinesRef.current = null;
      setComputedTourRoute(null);
      setIsComputingTour(false);
      return;
    }

    let cancelled = false;
    setIsComputingTour(true);

    computeHikingTourRoute(routeStops, tourLoopBack, tourProfile, tourPace)
      .then(res => {
        if (cancelled) return;
        setComputedTourRoute(res);
      })
      .catch(err => {
        console.warn("Tour routing error:", err);
      })
      .finally(() => {
        if (cancelled) return;
        dragLinesRef.current = null;
        setIsComputingTour(false);
      });

    return () => {
      cancelled = true;
    };
  }, [routeStops, tourLoopBack, tourProfile, tourPace]);

  const updateTourPlannerLayer = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (!tourPlannerLayerGroupRef.current) tourPlannerLayerGroupRef.current = new MarkerGroup();
    const group = tourPlannerLayerGroupRef.current;
    group.clear();

    // 1. Percorso calcolato sui sentieri (bordo scuro + linea verde; tratteggiata se in linea retta),
    //    oppure linea provvisoria leggera durante il calcolo
    const lines = [];
    if (loopShown.loops.length) {
      loopShown.loops.forEach((l, i) => { if (i !== loopShown.selected) lines.push(lineFeature(l.coords, { kind: 'old' })); });
      lines.push(lineFeature(loopShown.loops[loopShown.selected].coords, { kind: 'route', dashed: false }));
    } else if (dragLinesRef.current && tourWaypoints.length >= 2) lines.push(...dragLinesRef.current);
    else if (tourWaypoints.length > 0 && computedTourRoute && computedTourRoute.latlngs.length >= 2) {
      const { drawn, latlngs, routingSource } = computedTourRoute;
      for (const l of drawn ?? [{ coords: latlngs, dashed: routingSource === 'direct_trail' }]) lines.push(lineFeature(l.coords, { kind: 'route', dashed: l.dashed }));
    } else if (tourWaypoints.length >= 2 && isComputingTour) {
      const directLatLngs: [number, number][] = tourWaypoints.map(w => [w.lat, w.lng]);
      if (tourLoopBack) directLatLngs.push([tourWaypoints[0].lat, tourWaypoints[0].lng]);
      lines.push(lineFeature(directLatLngs, { kind: 'draft' }));
    }
    // Senza tappe la partenza del giro non ha un segnaposto: la si scrive
    if (plannerView === 'loop' && loopStart && !tourWaypoints.length) lines.push({ type: 'Feature' as const, properties: { kind: 'km', label: '● Partenza' }, geometry: { type: 'Point' as const, coordinates: [loopStart.lng, loopStart.lat] } });
    const marks = !loopShown.loops.length && tourWaypoints.length >= 2 && computedTourRoute && !dragLinesRef.current ? kmMarks(computedTourRoute.points) : [];
    setOverlayData(map, OVERLAY.tour, featureCollection([...lines, ...marks.map(m => ({ type: 'Feature' as const, properties: { kind: 'km', label: `${m.km} km` }, geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] } }))]));

    // 2. Marker numerati per ciascuna tappa (1, 2, 3...)
    const nights = nightsAt(tourWaypoints, tourLoopBack);
    tourWaypoints.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === tourWaypoints.length - 1 && tourWaypoints.length > 1 && !tourLoopBack;
      const badgeBg = isStart
        ? 'bg-emerald-600 border-white text-white'
        : isEnd
        ? 'bg-orange-600 border-white text-white'
        : 'bg-zinc-900 border-emerald-500 text-emerald-400';
      // «Punto 4» ripete il numero nel cerchio: un giro di più giorni ne ha una ventina
      const label = nights.includes(idx) ? `Notte · ${escapeHtml(wp.name)}` : /^Punto \d+$/.test(wp.name) ? '' : escapeHtml(wp.name);

      const wpIcon = divIcon({
        className: 'tour-waypoint-marker',
        html: `
          <div class="relative flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-pointer group">
            <div class="w-7 h-7 rounded-full border-2 shadow-xl flex items-center justify-center font-mono text-xs font-black ${badgeBg} transition-transform group-hover:scale-110">
              ${idx + 1}
            </div>
            ${label ? `<div class="mt-0.5 px-1.5 py-0.2 rounded-md bg-zinc-950/90 border border-zinc-700 text-2xs font-bold text-white whitespace-nowrap shadow-md max-w-[110px] truncate">${label}</div>` : ''}
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      group.add(new ProMarker(map, [wp.lat, wp.lng], wpIcon, {
        zIndex: 12000 + idx * 10,
        onClick: () => {
          if (!drawingTourRef.current) startDrawingTourRef.current();
          else if (menuJustClosedRef.current()) return; // il tocco che chiude un menu non fa altro
          setPlannerView('bar');
          setPickedStop(wp.id);
        },
        onDrag: (lat, lng) => void previewDragRef.current(idx, lat, lng),
        onDragEnd: (lat, lng) => { dragRef.current.turn++; dragRef.current.next = null; moveTourWaypointTo(idx, lat, lng); },
      }));
    });
  }, [tourWaypoints, computedTourRoute, tourLoopBack, isMapReady, isComputingTour, moveTourWaypointTo, loopShown, loopStart, plannerView]);

  useEffect(() => {
    updateTourPlannerLayer();
  }, [updateTourPlannerLayer, viewMode]);

  // Promuove il percorso pianificato in una traccia GPX attiva completa (con Profilo 1.1, Analisi Fondo/SAC 1.2 e Meteo Orario)
  const promoteTourToActiveTrack = useCallback(() => {
    if (!computedTourRoute || tourWaypoints.length < 2) {
      showToast("Aggiungi almeno 2 tappe per generare la traccia completa.");
      return;
    }

    const firstWp = tourWaypoints[0];
    const lastWp = tourLoopBack ? tourWaypoints[0] : tourWaypoints[tourWaypoints.length - 1];
    const tourName =
      tourLoopBack
        ? `Anello: ${firstWp.name} (${tourWaypoints.length} tappe)`
        : `Percorso: ${firstWp.name} → ${lastWp.name}`;

    const newTrack: LoadedTrack = {
      id: `tour-${Date.now()}`,
      name: tourName,
      latlngs: computedTourRoute.latlngs,
      points: computedTourRoute.points,
      stats: { ...computedTourRoute.stats, profileUnknown: computedTourRoute.profileUnknown },
      color: TRACK_COLORS[tracks.length % TRACK_COLORS.length],
      plan: { stops: tourWaypoints, loop: tourLoopBack, key: lineKey(computedTourRoute.latlngs), marks: legMarks(computedTourRoute.points, computedTourRoute.legBreaks, computedTourRoute.legs) ?? undefined, segments: computedTourRoute.segments },
    };

    setTracks(prev => [...prev, newTrack]);
    setFocusedTrackId(newTrack.id);
    // Stessa partenza scelta nel pianificatore: meteo e tramonto restano quelli
    if (planDeparture.chosen) { setGpxWeatherDepartureDate(planDeparture.date); setGpxWeatherDepartureTime(planDeparture.time); }
    // Le tappe sono salvate con la traccia («Modifica i punti» le riapre): il pianificatore torna vuoto
    closePlanner();
    setTourWaypoints([]);
    setTourLoopBack(false);
    setFilterByTrack(true);
    setIsTrackPanelOpen(true);
    setTrackSize('third');
    setIsDetailPanelOpen(false);
    centerOnTrack(newTrack, true);
    showToast('Salvato in «I miei percorsi»');
  }, [computedTourRoute, tourWaypoints, tourLoopBack, tracks.length, planDeparture]);

  // Esporta il percorso pianificato (Tappe + Tracciato completo sui sentieri con quote DEM) in un file .GPX standard
  const exportPlannedTourToGpx = useCallback(() => {
    if (!computedTourRoute || tourWaypoints.length < 2) {
      showToast('Aggiungi almeno 2 tappe per esportare il percorso in GPX');
      return;
    }

    const firstWp = tourWaypoints[0];
    const lastWp = tourLoopBack ? tourWaypoints[0] : tourWaypoints[tourWaypoints.length - 1];
    const gpxContent = buildGpx({
      name: `Percorso: ${firstWp.name} - ${lastWp.name}`,
      points: tourWaypoints.map((w, i) => ({ lat: w.lat, lng: w.lng, name: `${i + 1}. ${w.name}`, altitude: w.altitude, type: w.category || 'Tappa' })),
      line: computedTourRoute.points.map(p => ({ lat: p.lat, lng: p.lng, ele: computedTourRoute.profileUnknown ? undefined : p.ele })),
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    exportTextFile(`proexplorer_percorso_${dateStr}.gpx`, gpxContent, 'application/gpx+xml')
      .then(r => { if (r !== 'cancelled') showToast('Percorso esportato in GPX'); })
      .catch(() => showToast('Esportazione GPX non riuscita'));
  }, [computedTourRoute, tourWaypoints, tourLoopBack]);

  // --- [MODULAR FEATURE 5] GESTORI DOWNLOAD PACCHETTI MAPPE OFFLINE & RIQUADRO PERSONALIZZATO ---
  // Si aggancia a fetchOsmPois, dbService, seedElevationCacheFromPois e preloadOfflineAreaTrailNetwork
  // mantenendo intatta anche la funzione rapida downloadMapArea pre-esistente.
  const startOfflinePackageDownload = useCallback(
    async (params: {
      id: string;
      baseRegionId?: string;
      name: string;
      subtitle: string;
      regionGroup: string;
      bounds: { south: number; west: number; north: number; east: number };
      style?: OfflineMapStyle;
      isCustomArea?: boolean;
    }) => {
      if (isOffline) {
        showToast("Connettiti a Internet per scaricare nuove mappe offline.");
        return;
      }
      if (activeDownloadProgress && activeDownloadProgress.phase !== 'done' && activeDownloadProgress.phase !== 'error') {
        showToast("Un download offline è già in corso.");
        return;
      }

      if (offlineDownloadAbortRef.current) {
        offlineDownloadAbortRef.current.abort();
      }
      const controller = new AbortController();
      offlineDownloadAbortRef.current = controller;

      setIsDownloading(true);
      setDownloadProgress('fetching');

      const targetStyle = params.style || offlineDownloadStyle || mapStyle;

      try {
        const { pkg, pois } = await downloadCompleteOfflinePackage({
          id: params.id,
          baseRegionId: params.baseRegionId || params.id,
          name: params.name,
          subtitle: params.subtitle,
          regionGroup: params.regionGroup,
          bounds: params.bounds,
          mapStyle: targetStyle,
          isCustomArea: params.isCustomArea,
          signal: controller.signal,
          onProgress: (prog) => {
            setActiveDownloadProgress(prog);
            if (prog.phase === 'pois' || prog.phase === 'trails_dem') {
              setDownloadProgress('saving');
              setDownloadCount(prog.poisSaved || 0);
            }
          },
        });

        if (pois.length > 0) {
          setAllPois(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            const added = pois.filter(p => !existingIds.has(p.id));
            return added.length > 0 ? [...prev, ...added] : prev;
          });
        }

        const updatedList = await getSavedOfflinePackages();
        setSavedOfflinePackages(updatedList);
        setDownloadProgress('done');
        setCustomAreaSelecting(false);
        const stMeta = getOfflineMapStyleMeta(pkg.mapStyle);
        showToast(`Mappa ${stMeta.shortLabel} "${pkg.name}" salvata (${pkg.tileCount} tile, ${pkg.poiCount} POI)`);

        setTimeout(() => {
          setIsDownloading(false);
          setDownloadProgress('idle');
          setActiveDownloadProgress(null);
        }, 1200);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          showToast("Download mappa offline annullato.");
        } else {
          console.error("Offline package download error:", err);
          showToast("Errore durante il download del pacchetto offline.");
        }
        setIsDownloading(false);
        setDownloadProgress('idle');
        setActiveDownloadProgress(null);
      } finally {
        if (offlineDownloadAbortRef.current === controller) {
          offlineDownloadAbortRef.current = null;
        }
      }
    },
    [isOffline, activeDownloadProgress, offlineDownloadStyle, mapStyle]
  );

  const cancelOfflinePackageDownload = useCallback(() => {
    if (offlineDownloadAbortRef.current) {
      offlineDownloadAbortRef.current.abort();
      offlineDownloadAbortRef.current = null;
    }
    setIsDownloading(false);
    setDownloadProgress('idle');
    setActiveDownloadProgress(null);
  }, []);

  const handleDeleteOfflinePackage = useCallback(async (pkg: OfflineMapPackage) => {
    const remaining = await deleteOfflinePackage(pkg.id);
    setSavedOfflinePackages(remaining);
    const stMeta = getOfflineMapStyleMeta(pkg.mapStyle);
    showToast(`Mappa ${stMeta.shortLabel} "${pkg.name}" rimossa.`);
  }, []);

  const focusOfflinePackageOnMap = useCallback(
    (pkg: OfflineMapPackage) => {
      setIsOfflineManagerOpen(false); setIsSettingsOpen(false);
      setCustomAreaSelecting(false);
      if (viewMode !== 'map') {
        setViewMode('map');
      }
      const pkgStyle = pkg.mapStyle === 'hybrid' ? 'satellite' : pkg.mapStyle;
      if (pkgStyle && pkgStyle !== mapStyle) {
        setMapStyle(pkgStyle);
      }
      const stMeta = getOfflineMapStyleMeta(pkg.mapStyle);
      setTimeout(() => {
        if (!mapRef.current) return;
        mapRef.current.fitBounds(
          [[pkg.bounds.west, pkg.bounds.south], [pkg.bounds.east, pkg.bounds.north]],
          { padding: 40, maxZoom: toMapZoom(14) }
        );
        showToast(`Attivata ${stMeta.shortLabel}: ${pkg.name}`);
      }, 80);
    },
    [viewMode, mapStyle]
  );

  // Renderizza i perimetri tratteggiati delle aree scaricate offline sulla mappa
  const updateOfflineBoundsLayer = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    const boxes = showOfflineBoundsOnMap ? savedOfflinePackages.map(pkg => boxFeature(pkg.bounds)) : [];
    setOverlayData(map, OVERLAY.offline, featureCollection(boxes));
  }, [savedOfflinePackages, showOfflineBoundsOnMap, isMapReady]);

  useEffect(() => {
    updateOfflineBoundsLayer();
  }, [updateOfflineBoundsLayer, viewMode]);

  const downloadMapArea = async () => {
    if (!mapRef.current || isOffline) return;
    const b = mapRef.current.getBounds();
    const center = mapRef.current.getCenter();
    const boundsObj = {
      south: Number(b.getSouth().toFixed(4)),
      west: Number(b.getWest().toFixed(4)),
      north: Number(b.getNorth().toFixed(4)),
      east: Number(b.getEast().toFixed(4)),
    };
    await startOfflinePackageDownload({
      id: `custom-view-${Date.now()}`,
      name: customAreaNameDraft.trim() || `Area Mappa (${center.lat.toFixed(2)}°N, ${center.lng.toFixed(2)}°E)`,
      subtitle: `Quadrante personalizzato Z9–Z16 + Sentieri & POI`,
      regionGroup: 'Area Personalizzata',
      bounds: boundsObj,
      style: mapStyle,
      isCustomArea: true,
    });
    setCustomAreaNameDraft('');
  };
  
  // --- [LOCKED FEATURE] GLOBAL SEARCH (POTENZIATA CON SUGGERIMENTI, COORDINATE E BIAS GEOGRAFICO) ---
  // DO NOT MODIFY SEARCH LOGIC WITHOUT PERMISSION
  const handleGlobalSearch = async (e: React.FormEvent) => { 
      e.preventDefault(); 
      const query = searchQuery.trim(); 
      if (!query) return; 

      // Se l'utente ha inserito coordinate GPS dirette (DD, DMS, DDM) o selezionato il primo suggerimento coordinate, vola subito al punto
      if (searchSuggestions.length > 0 && searchSuggestions[0].id.startsWith('coord-')) {
          handleSuggestionClick(searchSuggestions[0]);
          return;
      }
      const directCoords = parseGpsCoordinatesInput(query);
      if (directCoords) {
          const { lat: cLat, lng: cLng, formatDetected } = directCoords;
          const dmsInfo = formatCoordinatesDms(cLat, cLng);
          const loc = resolvePoiLocality({}, {}, cLat, cLng);
          handleSuggestionClick({
              id: `coord-${cLat.toFixed(6)}-${cLng.toFixed(6)}`,
              name: `${cLat.toFixed(5)}°N, ${cLng.toFixed(5)}°E`,
              type: POIType.VIEWPOINT,
              altitude: 0,
              coordinates: { lat: cLat, lng: cLng },
              signal: SignalStrength.NONE,
              hasRoof: false,
              hasElectricity: false,
              description: `Coordinate GPS dirette (${formatDetected}) · WGS84: ${cLat.toFixed(6)}, ${cLng.toFixed(6)} · DMS Elicottero: ${dmsInfo.combined}`,
              imageUrl: '',
              categoryLabel: `Coordinate GPS (${dmsInfo.combined})`,
              locality: loc ? `${loc} • Vai al punto sulla mappa` : 'Vai al punto sulla mappa',
              osmSubkind: 'place',
          });
          return;
      }
      // Se l'utente ha selezionato con le frecce o se abbiamo già un match esatto in cima ai suggerimenti, aprilo subito
      if (activeSuggestionIndex >= 0 && activeSuggestionIndex < searchSuggestions.length) {
          handleSuggestionClick(searchSuggestions[activeSuggestionIndex]);
          return;
      }
      // Parola generica: l'elenco dei più vicini è già la risposta. Prima «rifugio» apriva una frazione lontana (difetto 185)
      if (serviceOf(query) ? isServiceWord(query) : searchSuggestions.length > 0 && searchKindOf(query)) {
          fullScreenSearchInputRef.current?.blur();
          return;
      }
      if (searchSuggestions.length > 0 && normalizeSearchText(searchSuggestions[0].name) === normalizeSearchText(query)) {
          handleSuggestionClick(searchSuggestions[0]);
          return;
      }

      setShowSuggestions(false);

      // Se la lista ha già un punto con esattamente il nome cercato, aprilo subito
      // invece di rifare tutta la ricerca online (prima ~9 s per «Passo Pordoi»)
      const exactSuggestion = searchSuggestions.find(
        s => normalizeSearchText(s.name) === normalizeSearchText(query)
      );
      if (exactSuggestion) {
          handleSuggestionClick(exactSuggestion);
          return;
      }

      if (isOffline && searchSuggestions.length > 0) {
          handleSuggestionClick(searchSuggestions[0]);
          return;
      }
      
      setIsGlobalSearching(true); 
      const refOrigin = userLocation || mapViewState.current.center;
      const results = await searchOsmPoisByName(searchQuery, false, refOrigin, undefined, isOffline); 
      setIsGlobalSearching(false); 
      
      if (results.length > 0) { 
          const target = results[0]; 
          savePoiToRecentSearches(target);
          addPois(results);
          setSearchPinnedPoiId(target.id); // difetto 40: niente filtri accesi da soli
          clearInspectedLocation();
          setSelectedPoi(target); 
          setIsDetailPanelOpen(false); 
          
          if (viewMode === 'list') {
              putFirstInList(target);
          } else if (mapRef.current) {
              ensureMarkerVisible(target, mapRef.current, true); 
          }
      } else if (searchSuggestions.length > 0) {
          handleSuggestionClick(searchSuggestions[0]);
      } else { 
          showToast("Nessun risultato trovato."); 
      } 
  };
  
  // --- [LOCKED FEATURE] GPX PARSER (CON SUPPORTO MULTI-TRACCIA ILLIMITATO E CALIBRAZIONE PASSO UTENTE) ---
  // DO NOT MODIFY WITHOUT PERMISSION
  // File rovinati (22/12/2026, col permesso del proprietario): se l'XML si interrompe si scarta l'ultimo punto, che può essere a metà;
  // i punti senza posizione si saltano; una quota mancante o non numerica prende quella del punto prima. L'utente viene avvisato.
  const loadGpxFile = (file: File) => { const reader = new FileReader(); reader.onload = (e) => { try { const text = e.target?.result as string; const parser = new DOMParser(); const xmlDoc = parser.parseFromString(text, "text/xml"); const isTruncated = xmlDoc.getElementsByTagName("parsererror").length > 0; const allPts = Array.from(xmlDoc.getElementsByTagName("trkpt")); if (isTruncated) allPts.pop(); const trkpts = allPts.filter(p => { const la = parseFloat(p.getAttribute("lat") || ""), lo = parseFloat(p.getAttribute("lon") || ""); return Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la !== 0 || lo !== 0); }); const skippedPts = allPts.length - trkpts.length; let badEles = 0; const rawEles = trkpts.map(p => { const txt = p.getElementsByTagName("ele")[0]?.textContent?.trim(); if (!txt) return undefined; const v = parseFloat(txt.replace(',', '.')); if (Number.isFinite(v)) return v; badEles++; return undefined; }); let lastEle = rawEles.find(v => v !== undefined) ?? 0; const fixedEles = rawEles.map(v => (lastEle = v ?? lastEle)); if (trkpts.length === 0) { showToast("Nessuna traccia valida trovata."); return; } const points: TrackPoint[] = []; const latlngs: [number, number][] = []; let totalDist = 0, gain = 0, loss = 0, minEle = Infinity, maxEle = -Infinity, minEleIdx = 0, maxEleIdx = 0; let maxGrade = 0; let gradeAccumulator = 0; let totalTime = 0; let hasTime = false; let sumHr = 0, maxHr = 0, hrCount = 0; let sumTemp = 0, tempCount = 0; let ascentTimeSeconds = 0; for (let i = 0; i < trkpts.length; i++) { const lat = parseFloat(trkpts[i].getAttribute("lat") || "0"); const lng = parseFloat(trkpts[i].getAttribute("lon") || "0"); const ele = fixedEles[i]; const timeNode = trkpts[i].getElementsByTagName("time")[0]; let timeTs: number | undefined = undefined; if (timeNode) { const ts = new Date(timeNode.textContent || "").getTime(); if (Number.isFinite(ts)) { hasTime = true; timeTs = ts; } } let hr = undefined, temp = undefined, cadence = undefined; const extensions = trkpts[i].getElementsByTagName("extensions")[0]; if (extensions) { const hrNode = extensions.querySelector("hr, heartrate, *[nodeName='gpxtpx:hr'], *[nodeName='gpxtpx:heartrate']"); if (hrNode && Number.isFinite(parseFloat(hrNode.textContent || ""))) { hr = parseFloat(hrNode.textContent); sumHr += hr; if (hr > maxHr) maxHr = hr; hrCount++; } const tempNode = extensions.querySelector("atemp, temp, temperature, *[nodeName='gpxtpx:atemp'], *[nodeName='gpxtpx:temp']"); if (tempNode && Number.isFinite(parseFloat(tempNode.textContent || ""))) { temp = parseFloat(tempNode.textContent); sumTemp += temp; tempCount++; } const cadNode = extensions.querySelector("cad, cadence, *[nodeName='gpxtpx:cad'], *[nodeName='gpxtpx:cadence']"); if (cadNode && cadNode.textContent) { cadence = parseFloat(cadNode.textContent); } } latlngs.push([lat, lng]); let distStep = 0; if (i > 0) { const prev = points[i-1]; distStep = getDistance(prev.lat, prev.lng, lat, lng); totalDist += distStep; const eleDiff = ele - prev.ele; if (distStep > 0.01) { const grade = Math.abs((eleDiff / (distStep * 1000)) * 100); if (grade < 100) { if (grade > maxGrade) maxGrade = grade; gradeAccumulator += grade; } } if (hasTime && timeTs && prev.time) { totalTime += (timeTs - prev.time) / 1000; } } if (ele < minEle) { minEle = ele; minEleIdx = i; } if (ele > maxEle) { maxEle = ele; maxEleIdx = i; } points.push({ lat, lng, ele, dist: totalDist, time: timeTs, hr, temp, cadence }); } const fileWpts = readWaypoints(xmlDoc); const summits = waypointSummits(points, fileWpts); if (summits.length) { const fixed = applySummits(points, summits); points.splice(0, points.length, ...fixed.points); maxEle = fixed.max; maxEleIdx = fixed.maxIndex; } const waypoints = fileWpts.slice(0, MAX_WAYPOINTS); const ptEles = points.map(p => p.ele), ptDists = points.map(p => p.dist); const climb = climbAlong(ptEles, ptDists); gain = climb.up; loss = climb.down; if (hasTime) ascentTimeSeconds = ascentSeconds(ptEles, ptDists, points.map(p => p.time)); const step = Math.ceil(points.length / 400); const simplifiedPoints = points.filter((_, i) => i === 0 || i === points.length - 1 || i === maxEleIdx || i === minEleIdx || i % step === 0); let estimatedTime = 0; let isEstimated = false; const hSpd = Math.max(1.5, userSettingsRef.current.horizSpeedKmh || 4.0); const upSpd = Math.max(150, userSettingsRef.current.ascentSpeedMh || 350.0); if (!hasTime || totalTime === 0) { isEstimated = true; estimatedTime = (totalDist / hSpd) * 3600 + (gain / upSpd) * 3600; totalTime = estimatedTime; ascentTimeSeconds = (gain / upSpd) * 3600; } const avgSpeed = totalTime > 0 ? (totalDist / (totalTime / 3600)) : 0; const avgGrade = points.length > 1 ? gradeAccumulator / points.length : 0; let vam = 0; if (!isEstimated && ascentTimeSeconds > 600 && gain > 50) { vam = (gain / (ascentTimeSeconds / 3600)); } const newTrack: LoadedTrack = { id: crypto.randomUUID(), name: file.name.replace(/\.gpx$/i, ''), latlngs: latlngs, points: simplifiedPoints, stats: { totalDistance: totalDist, elevationGain: gain, elevationLoss: loss, minElevation: minEle === Infinity ? 0 : minEle, maxElevation: maxEle === -Infinity ? 0 : maxEle, totalTimeSeconds: totalTime, avgSpeedKmh: avgSpeed, maxGrade: maxGrade, avgGrade: avgGrade, isEstimatedTime: isEstimated, vam: vam > 0 ? Math.round(vam) : undefined, avgHr: hrCount > 0 ? Math.round(sumHr / hrCount) : undefined, maxHr: maxHr > 0 ? Math.round(maxHr) : undefined, avgTemp: tempCount > 0 ? Math.round(sumTemp / tempCount) : undefined }, color: TRACK_COLORS[tracks.length % TRACK_COLORS.length], hidden: false, eles: points.map(p => p.ele), times: hasTime ? points.map(p => p.time) : undefined, waypoints: waypoints.length ? waypoints : undefined, info: readGpxInfo(xmlDoc) }; setTracks(prev => [...prev, newTrack]); setFocusedTrackId(newTrack.id); setFilterByTrack(true); setIsTrackPanelOpen(true); setTrackSize('third'); setIsTrailsMenuOpen(false); setIsSettingsOpen(false); setIsSidebarOpen(false); setIsDetailPanelOpen(false); centerOnTrack(newTrack, true); if (isTruncated) showToast(`File GPX incompleto o danneggiato: caricati solo i primi ${points.length} punti.`); else if (skippedPts || badEles) showToast(`File GPX in parte danneggiato: ${[skippedPts && `punti senza posizione saltati: ${skippedPts}`, badEles && `quote sbagliate corrette: ${badEles}`].filter(Boolean).join(", ")}.`); else if (fileWpts.length > MAX_WAYPOINTS) showToast(`Il file ha ${fileWpts.length} punti: caricati i primi ${MAX_WAYPOINTS}.`); } catch (err) { console.error("GPX Parse Error", err); showToast("Errore nel caricamento del file GPX."); } }; reader.readAsText(file); };
  const handleGpxUpload = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) loadGpxFile(file); event.target.value = ''; };
  // GPX aperto da un'altra app, come Esplora file (richiesta 33): può arrivare con qualsiasi pannello aperto, quindi prima si chiudono
  const openGpxFromOutsideRef = useRef<(file: File) => void>(() => {});
  const closeAllForMap = () => {
    if (trackEditActive) setTrackEditExitKey(k => k + 1);
    setIsExitConfirmOpen(false); setIsSosOpen(false); setIsSportMenuOpen(false); setIsListOrderOpen(false); setIsLegendOpen(false);
    setIsOfflineManagerOpen(false); setShowSuggestions(false); setIsWeatherPanelOpen(false); setIsLayersMenuOpen(false);
    setWebcams(null); setSkiTour(null); clearInspectedLocation(); setSelectedPoi(null);
    setArranging(null); setPickingHome(false); closePlanner(); setOfflineOpen(false); // le tappe restano salvate
  };
  // Schermata che si sta sistemando da Impostazioni › Aspetto, sopra la mappa: alla fine si torna lì
  const [arranging, setArranging] = useState<ArrangeScreen | null>(null);
  const arrangedFrom = useRef<'map' | 'list'>('map');
  const startArranging = (screen: ArrangeScreen) => { arrangedFrom.current = viewMode; closeAllForMap(); setIsTrackPanelOpen(false); setIsTrailsMenuOpen(false); setIsSidebarOpen(false); recorder.setOpen(false); setIsSettingsOpen(false); setViewMode('map'); setArranging(screen); };
  const stopArranging = () => { setArranging(null); setViewMode(arrangedFrom.current); setSettingsPage('look'); setIsSettingsOpen(true); };
  openGpxFromOutsideRef.current = file => { closeAllForMap(); loadGpxFile(file); };
  useEffect(() => {
    if (!isSessionRestored || !isMapReady) return;
    return listenOpenedGpx(file => openGpxFromOutsideRef.current(file), showToast);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionRestored, isMapReady]);
  // Uscita in registrazione (richieste 17, 25 e 26): a fine uscita diventa una traccia come le altre
  const recorder = useRecorder({ settings: userSettings, showToast, loadGpx: file => openGpxFromOutsideRef.current(file) });
  useEffect(() => {
    if (mapRef.current && isMapReady) setOverlayData(mapRef.current, OVERLAY.record, featureCollection(linesOf(recorder.points).map(l => lineFeature(l, {}))));
  }, [recorder.points, isMapReady]);
  // Avvisi meteo e widget (richieste 18 e 30): Android riceve posti e pericoli ogni volta che cambiano. Vicino a te: l'ultima posizione vista
  const { weatherAlertKinds, weatherAlertHere, weatherAlertAvalanche, widgetPlace, forceOfflineMode } = withLowPower(userSettings);
  const usesHere = weatherAlertHere || widgetPlace === 'qui';
  const alertSpot = usesHere && userLocation ? `${userLocation.lat.toFixed(2)},${userLocation.lng.toFixed(2)}` : '';
  useEffect(() => {
    if (!usesHere) forgetHere();
    if (alertSpot && userLocation) noteHere(userLocation);
    const sync = () => {
      syncAlerts(loadPlaces(), { weatherAlertKinds, weatherAlertHere, weatherAlertAvalanche, forceOfflineMode }).catch(e => console.warn('Avvisi meteo:', e));
      syncWidget(loadPlaces(), { widgetPlace, weatherAlertKinds, forceOfflineMode }).catch(e => console.warn('Widget:', e));
    };
    sync();
    window.addEventListener(PLACES_CHANGED, sync);
    return () => window.removeEventListener(PLACES_CHANGED, sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherAlertKinds, weatherAlertHere, weatherAlertAvalanche, widgetPlace, forceOfflineMode, alertSpot]);
  // Tocchi sul widget: anche questi possono arrivare con qualsiasi pannello aperto
  const widgetTapRef = useRef<(what: WidgetTap) => void>(() => {});
  widgetTapRef.current = what => {
    if (what === 'mappa' && (trackEditActive || isDrawingTour)) return; // un disegno aperto è già sulla mappa
    closeAllForMap();
    setIsTrailsMenuOpen(false); setIsSettingsOpen(what === 'posto');
    if (what === 'posto') { setSettingsPage('widget'); return; }
    setViewMode('map');
    if (what === 'registra') void recorder.start();
    if (what === 'uscita') recorder.setOpen(true);
    if (what === 'meteo') { const place = widgetPlaceOf(loadPlaces(), widgetPlace); if (place) void handleOpenWeatherPanel(place); }
  };
  useEffect(() => {
    if (!isSessionRestored || !isMapReady) return;
    return onWidgetTap(what => widgetTapRef.current(what));
  }, [isSessionRestored, isMapReady]);
  const removeTrack = (id: string) => { setTracks(prev => { const newTracks = prev.filter(t => t.id !== id); if (newTracks.length === 0) setFilterByTrack(false); return newTracks.map((t, idx) => ({...t, color: TRACK_COLORS[idx % TRACK_COLORS.length]})); }); if (focusedTrackId === id) setFocusedTrackId(null); setHoveredTrackIndex(null); };
  const toggleTrackVisibility = (id: string) => {
    setTracks(prev => prev.map(t => (t.id === id ? { ...t, hidden: !t.hidden } : t)));
  };
  const centerOnTrack = (track: LoadedTrack, withOffset = false, retry = true) => {
    const map = mapRef.current;
    if (!map || track.latlngs.length === 0) return;
    // Dalla Lista la mappa è nascosta e senza misure: prima la si mostra, poi si inquadra
    if (!map.getContainer().clientHeight && retry) {
      setViewMode('map');
      requestAnimationFrame(() => requestAnimationFrame(() => { map.resize(); centerOnTrack(track, withOffset, false); }));
      return;
    }
    const lats = track.latlngs.map(p => p[0]);
    const lngs = track.latlngs.map(p => p[1]);
    const vh = map.getContainer().clientHeight || window.innerHeight;
    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: { top: 50, left: 50, right: 50, bottom: 50 + (withOffset ? trackSheetHeight(vh) : 0) } }
    );
  };
  // Elenco dei percorsi (menu Percorsi e Impostazioni › I miei percorsi)
  const showTrack = (track: LoadedTrack) => {
    setIsSettingsOpen(false);
    if (track.hidden) toggleTrackVisibility(track.id);
    // Con una scheda già aperta (nella Lista è solo nascosta) deve mostrare questo percorso, non quello di prima
    if (isTrackPanelOpen) setFocusedTrackId(track.id);
    centerOnTrack(track, isTrackPanelOpen);
  };
  const openTrackStats = (track: LoadedTrack) => {
    setIsSettingsOpen(false); setIsTrailsMenuOpen(false);
    setFocusedTrackId(track.id); setIsTrackPanelOpen(true); clearInspectedLocation();
    centerOnTrack(track, true);
  };
  // Punto da mettere in cima alla Lista: vale finché si resta lì
  const [isListOrderOpen, setIsListOrderOpen] = useState(false);
  const [listRequest, setListRequest] = useState<{ poi: POI; at: number } | null>(null);
  useEffect(() => { if (viewMode !== 'list') { setListRequest(null); setIsListOrderOpen(false); } }, [viewMode]);

  // «Filtra vicino al percorso»: per ogni traccia un riquadro (allargato del raggio) e una linea semplificata
  // (un punto ogni decimo del raggio). Prima ogni punto d'interesse veniva confrontato con tutti i segmenti
  // della traccia: con migliaia di punti la pagina restava bloccata anche 30 secondi.
  const trackFilterShapes = useMemo(() => {
    if (!filterByTrack || tracks.length === 0) return [];
    const visibleTracks = tracks.filter(t => !t.hidden);
    const spacingKm = Math.max(0.05, trackBuffer / 10);
    return (visibleTracks.length > 0 ? visibleTracks : tracks).map(t => {
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      const line: [number, number][] = [];
      t.latlngs.forEach((pt, i) => {
        minLat = Math.min(minLat, pt[0]); maxLat = Math.max(maxLat, pt[0]);
        minLng = Math.min(minLng, pt[1]); maxLng = Math.max(maxLng, pt[1]);
        const last = line[line.length - 1];
        if (!last || i === t.latlngs.length - 1 || getDistance(last[0], last[1], pt[0], pt[1]) >= spacingKm) line.push(pt);
      });
      const dLat = trackBuffer / 111;
      const dLng = trackBuffer / (111 * Math.max(0.2, Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)));
      return { line, minLat: minLat - dLat, maxLat: maxLat + dLat, minLng: minLng - dLng, maxLng: maxLng + dLng };
    });
  }, [filterByTrack, tracks, trackBuffer]);

  const waterNear = useMemo(() => (filterWater ? drinkableWaterNear(allPois) : null), [filterWater, allPois]);

  // Versante dei punti fuori dall'archivio (salvati, cercati, scaricati): dal rilievo, solo quando il filtro serve
  // (si riprova quando torna la rete o il rilievo salvato è pronto)
  const [aspects, setAspects] = useState<ReadonlyMap<string, Exposure>>(new Map());
  useEffect(() => {
    if (!selectedExposures.length) return;
    findAspects(allPois).then(all => { if (all) setAspects(all); }).catch(err => console.warn('Versante dei punti:', err));
  }, [selectedExposures, allPois, isOffline, outdoorInfo]);

  const passesFilters = useCallback((p: POI, types: POIType[]) => {
    if (!withinHome(p.coordinates, home, homeMaxKm)) return false;
    if (filterByTrack && tracks.length > 0) { 
      const { lat, lng } = p.coordinates;
      const isNearAny = trackFilterShapes.some(sh =>
        lat >= sh.minLat && lat <= sh.maxLat && lng >= sh.minLng && lng <= sh.maxLng &&
        isPointNearPolyline(p.coordinates, sh.line, trackBuffer));
      if (!isNearAny) return false; 
    } 
    return matchesPoiFilter(p, {
      types, minAltitude, maxAltitude, exposures: selectedExposures, aspects,
      water: waterNear, drinkable: filterDrinkable, roof: filterRoof, minCapacity, fireplace: filterFireplace, fee: filterFee, open: filterOpen, onlyFavorites: showFavoritesOnly,
    }, favorites.has(p.id));
  }, [home, homeMaxKm, minAltitude, maxAltitude, selectedExposures, aspects, waterNear, filterDrinkable, filterRoof, showFavoritesOnly, favorites, minCapacity, filterFireplace, filterFee, filterOpen, filterByTrack, tracks, trackBuffer, trackFilterShapes]);
  // Il punto scelto dalla ricerca si vede anche fuori dai filtri
  const filteredPois = useMemo(() => allPois.filter(p => p.id === searchPinnedPoiId || passesFilters(p, selectedTypes)), [allPois, searchPinnedPoiId, selectedTypes, passesFilters]);
  // Lista: senza nessun tipo scelto la mappa resta senza segnaposto, ma qui servono comunque i punti vicini (richiesta 44)
  const listPois = useMemo(() => {
    if (viewMode !== 'list') return [];
    const types = selectedTypes.length ? selectedTypes : Object.values(POIType);
    return allPois.filter(p => passesFilters(p, types));
  }, [viewMode, allPois, selectedTypes, passesFilters]);
  // Punti contati ed esportati dai Filtri: il punto cercato che non passa i filtri non conta
  const shownPois = useMemo(() => viewMode === 'list' ? listPois : filteredPois.filter(p => p.id !== searchPinnedPoiId || passesFilters(p, selectedTypes)), [viewMode, listPois, filteredPois, searchPinnedPoiId, passesFilters, selectedTypes]);
  // Sempre la copia aggiornata: con quella di quando è stato scelto, la nota scritta dopo sembrava persa e si poteva sovrascrivere
  const listFirst = useMemo(() => listRequest && (allPois.find(p => p.id === listRequest.poi.id) ?? listRequest.poi), [listRequest, allPois]);

  // --- CARICAMENTO POI DA OVERPASS PER L'AREA VISIBILE ---
  // - nessuna query sotto lo zoom minimo (evita richieste su intere catene montuose)
  // - la richiesta precedente ancora in corso viene annullata
  // - cache per celle di griglia (0.25°) e per tipo: le zone già scaricate nelle ultime 24h non vengono richieste di nuovo
  const executeFetch = async () => {
    const map = mapRef.current;
    if (!map || isOfflineRef.current) return;
    const types = selectedTypesRef.current;
    if (types.length === 0) return;
    if (map.getZoom() < OVERPASS_MIN_ZOOM) return;

    const b = map.getBounds();
    const now = Date.now();
    const fetchedCells = overpassCellCacheRef.current;
    const cellKeys: { key: string; latIdx: number; lngIdx: number }[] = [];
    const latStart = Math.floor(b.getSouth() / OVERPASS_CELL_DEG);
    const latEnd = Math.floor(b.getNorth() / OVERPASS_CELL_DEG);
    const lngStart = Math.floor(b.getWest() / OVERPASS_CELL_DEG);
    const lngEnd = Math.floor(b.getEast() / OVERPASS_CELL_DEG);
    for (let la = latStart; la <= latEnd; la++) {
      for (let ln = lngStart; ln <= lngEnd; ln++) {
        cellKeys.push({ key: `${la}:${ln}`, latIdx: la, lngIdx: ln });
      }
    }

    const isFresh = (cellKey: string, t: POIType) => {
      const [laIdx, lnIdx] = cellKey.split(':').map(Number);
      if (isGridCellInBundle(poiBundleMetaRef.current, laIdx, lnIdx, OVERPASS_CELL_DEG)) return true;
      const ts = fetchedCells[`${cellKey}|${t}`];
      return typeof ts === 'number' && now - ts < OVERPASS_CELL_TTL_MS;
    };
    const missingTypes = types.filter(t => cellKeys.some(c => !isFresh(c.key, t)));
    if (missingTypes.length === 0) return;
    const missingCells = cellKeys.filter(c => missingTypes.some(t => !isFresh(c.key, t)));

    // Riquadro allineato alla griglia che copre solo le celle mancanti
    const queryBounds = {
      south: Math.min(...missingCells.map(c => c.latIdx)) * OVERPASS_CELL_DEG,
      north: (Math.max(...missingCells.map(c => c.latIdx)) + 1) * OVERPASS_CELL_DEG,
      west: Math.min(...missingCells.map(c => c.lngIdx)) * OVERPASS_CELL_DEG,
      east: (Math.max(...missingCells.map(c => c.lngIdx)) + 1) * OVERPASS_CELL_DEG,
    };

    overpassAbortRef.current?.abort();
    const controller = new AbortController();
    overpassAbortRef.current = controller;
    setIsSearchingArea(true);
    try {
      const newPois = await fetchOsmPois(queryBounds, missingTypes, controller.signal, { throwOnError: true });
      if (controller.signal.aborted) return;

      // Segna le celle come scaricate (solo a richiesta riuscita)
      const stamp = Date.now();
      missingCells.forEach(c => missingTypes.forEach(t => { fetchedCells[`${c.key}|${t}`] = stamp; }));
      persistOverpassCellCache(fetchedCells);

      addPois(newPois);
    } catch (err: any) {
      if (err?.name !== 'AbortError') console.warn('Caricamento POI Overpass fallito:', err);
    } finally {
      if (overpassAbortRef.current === controller) {
        overpassAbortRef.current = null;
        setIsSearchingArea(false);
      }
    }
  };
  const isNightAtCenter = () => { const c = mapRef.current?.getCenter(); return !!c && isNightAt(c.lat, c.lng, new Date()); };
  const updateCenterWeather = async () => { if (!mapRef.current || isOfflineRef.current) return; if (weatherAbortController.current) { weatherAbortController.current.abort(); } const controller = new AbortController(); weatherAbortController.current = controller; const center = mapRef.current.getCenter(); try { const res = await fetch( `https://api.open-meteo.com/v1/forecast?latitude=${center.lat.toFixed(4)}&longitude=${center.lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,weather_code`, { signal: controller.signal } ); if (!res.ok) { return; } const data = await res.json(); if (data.current) { const cw = { temp: data.current.temperature_2m, code: data.current.weather_code, humidity: data.current.relative_humidity_2m }; setCenterWeather(cw); try { localStorage.setItem('mountpro_center_weather_v1', JSON.stringify(cw)); } catch {} } } catch (e: any) { if (e.name === 'AbortError') return; } finally { if (weatherAbortController.current === controller) { weatherAbortController.current = null; } } };
  
  const loadPanelWeather = async ({ lat, lng }: { lat: number; lng: number }) => {
    // Passando in fretta da un posto all'altro vale solo l'ultimo: una risposta lenta non deve finire sotto un altro nome
    const request = ++weatherRequestRef.current;
    const data = await analyzeLocationPhysics(lat, lng).catch(() => null);
    if (request !== weatherRequestRef.current) return;
    setAreaWeatherInfo(data);
    setIsLoadingAreaWeather(false);
  };
  const handleOpenWeatherPanel = async (place?: WeatherTarget) => {
    const { lat, lng } = place ?? mapRef.current?.getCenter() ?? { lat: 46.2, lng: 11.4 };
    setIsWeatherPanelOpen(true);
    setWeatherSearching(false);
    setWeatherTarget({ lat, lng, name: place?.name, unnamed: place?.unnamed, onMap: !place });
    setAreaWeatherInfo(null); // mai il meteo del punto di prima sotto il nome nuovo
    setIsLoadingAreaWeather(true);
    await loadPanelWeather({ lat, lng });
  };
  // Pannello rimasto aperto: tornando all'app, quando torna la rete e ogni mezz'ora si rifà la previsione.
  // Senza, il meteo del mattino resterebbe lì come se fosse quello di adesso (difetto 166)
  const reloadWeatherRef = useRef(() => {});
  reloadWeatherRef.current = () => {
    if (!weatherTarget || document.visibilityState !== 'visible') return;
    if (!areaWeatherInfo?.weather) setIsLoadingAreaWeather(true); // tornata la rete: «Cerco il meteo…», non «il servizio non risponde»
    loadPanelWeather(weatherTarget);
  };
  useEffect(() => {
    if (!isWeatherPanelOpen) return;
    const reload = () => reloadWeatherRef.current();
    document.addEventListener('visibilitychange', reload);
    window.addEventListener('online', reload);
    const timer = setInterval(reload, 30 * 60_000);
    return () => { document.removeEventListener('visibilitychange', reload); window.removeEventListener('online', reload); clearInterval(timer); };
  }, [isWeatherPanelOpen]);

  const handleSelectMapPoint = useCallback((lat: number, lng: number, info?: MapPointInfo) => {
    setSelectedPoi(null);
    setIsDetailPanelOpen(false);
    setIsTrackPanelOpen(false);
    setIsWeatherPanelOpen(false);
    setIsLayersMenuOpen(false);
    setIsTrailsMenuOpen(false);
    setIsInspectedExpanded(false);

    setInspectedLocation({
      lat,
      lng,
      title: info?.title,
      kindLabel: info?.kindLabel,
      facts: info?.facts,
      trail: info?.trail,
      pinKind: info?.pinKind,
      mapId: info?.mapId,
      altitude: info?.ele ?? null,
      isLoadingAltitude: !info?.ele,
      weather: null,
      isLoadingWeather: true,
    });

    // Niente mirino: l'elemento toccato (icona, sentiero, impianto...) è già evidenziato da chi chiama;
    // per un punto vuoto della mappa basta un piccolo cerchio (livello ov-highlight-point)
    if (mapRef.current) {
      if (!info?.highlighted) setHighlight(mapRef.current, [{ type: 'Feature', properties: { spot: true }, geometry: { type: 'Point', coordinates: [lng, lat] } }]);
    }

    // Risoluzione altimetrica DEM puntuale + sincronizzazione automatica con Punta / Target Lock.
    // Non serve se la mappa scrive già la quota: su torri e pareti il rilievo sbaglia anche di 300 m (difetto 92)
    if (!info?.ele) fetchAltitudeForCoordinate(lat, lng)
      .then(alt => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return { ...prev, altitude: alt, isLoadingAltitude: false };
        });
        if (alt !== null) {
          setPickingTargetOrigin(prev =>
            prev && prev.lat === lat && prev.lng === lng
              ? { ...prev, altitude: alt, name: `Quota ${alt} m` }
              : prev
          );
          setTargetLock(prev =>
            prev && prev.originLat === lat && prev.originLng === lng && !prev.originAltitude
              ? { ...prev, originAltitude: alt, originName: `Quota ${alt} m` }
              : prev
          );
        }
      })
      .catch(() => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return { ...prev, isLoadingAltitude: false };
        });
      });

    // Meteo del punto
    analyzeLocationPhysics(lat, lng)
      .then(analysis => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return {
            ...prev,
            isLoadingWeather: false,
            weather: cardWeather(analysis) ?? prev.weather,
          };
        });
      })
      .catch(() => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return { ...prev, isLoadingWeather: false };
        });
      });
  }, []);

  useEffect(() => {
    handleSelectMapPointRef.current = handleSelectMapPoint;
  }, [handleSelectMapPoint]);

  const handleSaveWaypointFromPoint = async () => {
    if (!inspectedLocation) return;
    const newWaypoint: POI = {
      id: `custom-${Date.now()}`,
      name: inspectedLocation.title || `Punto ${inspectedLocation.altitude ? `${inspectedLocation.altitude} m` : 'sulla mappa'}`,
      type: POIType.VIEWPOINT,
      coordinates: { lat: inspectedLocation.lat, lng: inspectedLocation.lng },
      altitude: inspectedLocation.altitude || 0,
      signal: SignalStrength.NONE,
      capacity: 0,
      hasRoof: false,
      hasElectricity: false,
      isFree: true,
      isOpen: true,
      source: 'local',
      description: `Punto selezionato su mappa (${inspectedLocation.lat.toFixed(5)}, ${inspectedLocation.lng.toFixed(5)}).`,
      imageUrl: '',
    };
    const stored = await dbService.savePois([newWaypoint]).then(() => true, () => false);
    setAllPois(prev => [newWaypoint, ...prev]);
    showToast(stored ? 'Punto salvato' : 'Memoria del telefono piena: il punto resta solo fino alla chiusura dell\'app');
    setSelectedPoi(newWaypoint);
    clearInspectedLocation();
  };

  useEffect(() => { setPointVibration(userSettings.vibrateOnPoint); }, [userSettings.vibrateOnPoint]);
  useEffect(() => {
    const c = document.documentElement.classList;
    c.toggle('alto-contrasto', userSettings.highContrast);
    c.toggle('testi-medi', userSettings.textSize === 'medium');
    c.toggle('testi-grandi', userSettings.textSize === 'large');
    c.toggle('pulsanti-a-sinistra', userSettings.layout.hand === 'left');
  }, [userSettings.highContrast, userSettings.textSize, userSettings.layout.hand]);

  useEffect(() => { if (!isSidebarOpen && !isOfflineRef.current && viewMode === 'map') executeFetch(); }, [isSidebarOpen, viewMode]);
  
  // Con la tastiera aperta la mappa resta alta: alla chiusura si vedeva mezzo schermo nero (difetto 111)
  useEffect(() => {
    const outer = mapOuterWrapperRef.current, inner = mapContainerRef.current;
    return outer && inner ? holdHeightUnderKeyboard(outer, inner) : undefined;
  }, []);

  // Tornando dalla lista la mappa era nascosta (dimensione 0): ricalcola le dimensioni
  useEffect(() => {
    if (viewMode !== 'map' || !mapRef.current) return;
    const map = mapRef.current;
    const frame = requestAnimationFrame(() => map.resize());
    return () => cancelAnimationFrame(frame);
  }, [viewMode]);

  // --- RILIEVO 3D (21/12/2026, portato dalla mappa di prova; interruttore in Mappa e Livelli) ---
  // Terreno alzato dal file del rilievo (dem), vista inclinata, cielo e foschia all'orizzonte.
  // Con il 3D acceso due dita inclinano la mappa; in 2D no. Dopo un cambio di stile si riapplica.
  const [is3dTerrain, setIs3dTerrain] = useState(false);
  useEffect(() => { if (lowPower) setIs3dTerrain(false); }, [lowPower]);
  // Anche a zone o letto dalla rete: è lo stesso rilievo
  const hasTerrainFile = !!outdoorInfo.terrain || !!terrainPartKey;
  useEffect(() => {
    const map = mapRef.current as maplibregl.Map | null;
    if (!map || !isMapReady) return;
    const apply = () => {
      if (!map.getSource('dem')) return;
      if (is3dTerrain && hasTerrainFile) {
        map.setTerrain({ source: 'dem', exaggeration: 1.3 });
        (map as any).setSky?.({
          'sky-color': '#9cc3e6', 'horizon-color': '#e8eef3', 'fog-color': '#eef1f2',
          'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.85,
        });
        map.touchPitch.enable();
        if (map.getPitch() < 30) map.easeTo({ pitch: 60, duration: 800 });
      } else {
        if (map.getTerrain()) map.setTerrain(null);
        map.touchPitch.disable();
        if (map.getPitch() > 0) map.easeTo({ pitch: 0, duration: 600 });
      }
    };
    apply();
    map.on('style.load', apply);
    return () => { map.off('style.load', apply); };
  }, [is3dTerrain, hasTerrainFile, isMapReady]);

  // --- MAPPA PRINCIPALE (MapLibre GL) ---
  // Spostamento, zoom con due dita o con un dito (doppio tocco e trascina), rotazione e inclinazione sono
  // gesti nativi di MapLibre. Si crea quando si sa se c'è il file "OSM Montagna", per non mostrare
  // per un attimo un'altra mappa.
  useEffect(() => {
      if (!mapContainerRef.current || mapRef.current || !outdoorChecked) return;
      let disposed = false;
      let dispose = () => {};
      (async () => {
          await prepareMapImages().catch(() => {});
          if (disposed || !mapContainerRef.current) return;
          const { center, zoom } = mapViewState.current;
          const map = new maplibregl.Map({
            container: mapContainerRef.current,
            style: buildMainStyle({ demMaxZoom: demMaxZoomRef.current, theme: mapThemeRef.current }),
            center: [center.lng, center.lat],
            zoom: toMapZoom(zoom),
            maxZoom: toMapZoom(19.5),
            maxPitch: 75,
            attributionControl: false,
            pitchWithRotate: false,
          });
          // Inclinazione solo in 3D: in 2D due dita che salgono insieme non devono inclinare la mappa
          map.touchPitch.disable();
          attachMapImages(map);
          mapRef.current = map;
          (window as any).__mlMap = map;
          map.on('error', e => console.warn('MapLibre:', e.error?.message));

          // Scala: componente ScaleBar nell'HUD in basso a sinistra (stile Mapy, 21/12/2026), non più ScaleControl
          // Crediti OSM non più sulla mappa: sono in fondo a «Mappa e Livelli» (richiesta del proprietario, 21/12/2026)
          const attributionEl: HTMLElement | undefined = undefined;

          // Bussola: segue la rotazione; vicino al Nord a fine gesto si allinea da sola
          let lastRotateEnd = 0;
          map.on('rotate', () => syncCompass(map.getBearing(), false));
          map.on('rotateend', () => {
            lastRotateEnd = Date.now();
            const b = map.getBearing();
            if (b !== 0 && Math.abs(b) < 3.5) map.rotateTo(0, { duration: 200 });
            syncCompass(b, true);
          });

          // Pressione prolungata (500 ms): info di quello che c'è sotto il dito (scelta del proprietario, 21/12/2026:
          // il tocco singolo resta libero per nascondere/mostrare i pulsanti). Ordine: punti con nome, tracce e
          // percorso, linee (sentieri, ferrate, impianti); se non c'è niente, scheda del punto (quota, meteo...).
          const inspectAt = (xy: [number, number], lat: number, lng: number) => {
            const ll = { lat, lng } as any;
            const pt = { x: xy[0], y: xy[1] };
            // Itinerari di scialpinismo (solo in prova): prima delle cime, ma solo con il dito proprio sulla linea
            if (!drawingTourRef.current && tapWebcamRef.current(pt)) return;
            const ski = !drawingTourRef.current ? featureAt(map, pt as any, ['ov-scialp-line', 'ov-scialp-giu'], 8) : null;
            if (ski) { clearInspectedLocation(); setSelectedPoi(null); setSkiTour(ski.properties as SkiTour); return; }
            const place = foundRef.current?.at(pt);
            if (place) { openFoundRef.current(place, true); return; }
            const hits = pointsAt(map, pt as any);
            if (hits.length && mapPoiTapRef.current(hits, ll)) return;
            const hit = featureAt(map, pt as any, [TAPPABLE_LAYERS.gpx, ...TAPPABLE_LAYERS.tour]);
            if (hit) { overlayTapRef.current(hit); return; }
            const lines = linesAt(map, pt as any);
            if (lines.length && mapPoiTapRef.current(lines, ll)) return;
            handleSelectMapPointRef.current(lat, lng);
          };
          let lastLongPressAt = 0;
          const cancelLongPress = () => {
            if (longPressTimerRef.current) {
              clearTimeout(longPressTimerRef.current);
              longPressTimerRef.current = null;
            }
            touchStartPosRef.current = null;
          };
          const startLongPress = (clientX: number, clientY: number, target: EventTarget | null) => {
            cancelLongPress();
            if ((target as HTMLElement | null)?.closest?.('.maplibregl-marker, .maplibregl-ctrl')) return;
            touchStartPosRef.current = { x: clientX, y: clientY };
            longPressTimerRef.current = setTimeout(() => {
              const rect = map.getContainer().getBoundingClientRect();
              const ll = map.unproject([clientX - rect.left, clientY - rect.top]);
              isLongPressTriggeredRef.current = true;
              lastLongPressAt = Date.now();
              vibrateOnPoint();
              inspectAt([clientX - rect.left, clientY - rect.top], ll.lat, ll.lng);
              cancelLongPress();
            }, 500);
          };
          const movedTooFar = (x: number, y: number) => {
            const s = touchStartPosRef.current;
            return !!s && Math.hypot(x - s.x, y - s.y) > 8;
          };
          const mapEl = map.getContainer();
          const onTouchStart = (ev: TouchEvent) => {
            if (ev.touches.length !== 1) { cancelLongPress(); return; }
            startLongPress(ev.touches[0].clientX, ev.touches[0].clientY, ev.target);
          };
          const onTouchMove = (ev: TouchEvent) => {
            const t = ev.touches[0];
            if (ev.touches.length !== 1 || (t && movedTooFar(t.clientX, t.clientY))) cancelLongPress();
          };
          const onMouseDown = (ev: MouseEvent) => {
            if (ev.button !== 0 || ev.altKey) return;
            startLongPress(ev.clientX, ev.clientY, ev.target);
          };
          const onMouseMove = (ev: MouseEvent) => {
            if (movedTooFar(ev.clientX, ev.clientY)) cancelLongPress();
          };
          mapEl.addEventListener('touchstart', onTouchStart, { passive: true });
          mapEl.addEventListener('touchmove', onTouchMove, { passive: true });
          mapEl.addEventListener('touchend', cancelLongPress, { passive: true });
          mapEl.addEventListener('touchcancel', cancelLongPress, { passive: true });
          mapEl.addEventListener('mousedown', onMouseDown);
          mapEl.addEventListener('mousemove', onMouseMove);
          mapEl.addEventListener('mouseup', cancelLongPress);
          map.on('zoomstart', cancelLongPress);
          map.on('rotatestart', cancelLongPress);

          // Tasto destro (computer) o pressione prolungata del sistema: scheda del punto
          map.on('contextmenu', e => {
            e.preventDefault();
            cancelLongPress();
            if (Date.now() - lastLongPressAt < 1500 || Date.now() - lastRotateEnd < 400) return;
            isLongPressTriggeredRef.current = true;
            lastLongPressAt = Date.now();
            vibrateOnPoint();
            inspectAt([e.point.x, e.point.y], e.lngLat.lat, e.lngLat.lng);
          });

          map.on('click', e => {
            if (markerTappedRecently()) return;
            // Il click che arriva subito dopo una pressione prolungata è lo stesso gesto: si ignora.
            // Su touch spesso non arriva affatto, quindi il segnale vale solo per poco tempo.
            if (isLongPressTriggeredRef.current) {
              isLongPressTriggeredRef.current = false;
              if (Date.now() - lastLongPressAt < 800) return;
            }
            // Durante il disegno e la scelta della casa: il tocco che chiude un menu non fa altro
            if ((drawingTourRef.current || pickingHomeRef.current) && menuJustClosedRef.current()) return;
            // Scelta della casa: il mirino va sul punto toccato
            if (pickingHomeRef.current) { centerAtCrossRef.current(e.lngLat.lat, e.lngLat.lng); return; }
            // Disegno del percorso: il tocco mette una tappa
            if (drawingTourRef.current) {
              // Menu, pannello o tappa scelta: il primo tocco li chiude e basta
              if (tapPlannerRef.current(e.point)) return;
              const place = foundRef.current?.at(e.point);
              if (place) { openFoundRef.current(place, false); return; }
              addStopAtRef.current(e.point, true);
              return;
            }
            // Webcam (solo in prova): basta un tocco, l'icona è un pulsante
            // (non se il tocco serve a chiudere un menu)
            if (!pickingTargetOriginRef.current && !menuOpenRef.current && Date.now() - lastMenuClosedAtRef.current >= 600 && tapWebcamRef.current(e.point)) return;
            // La categoria cercata è lì per essere toccata, come i segnaposto dei Filtri
            const place = pickingTargetOriginRef.current ? null : foundRef.current?.at(e.point);
            if (place) { openFoundRef.current(place, false); return; }
            // Punti, sentieri, tracce: si aprono tenendo premuto (vedi inspectAt), non con il tocco singolo
            // Se l'utente ha premuto "Punta" dal punto selezionato, il tocco successivo sceglie la destinazione sulla mappa
            if (pickingTargetOriginRef.current) {
              const orig = pickingTargetOriginRef.current;
              const tLat = e.lngLat.lat;
              const tLng = e.lngLat.lng;
              const lockId = `point-${tLat.toFixed(4)}-${tLng.toFixed(4)}`;
              setPickingTargetOrigin(null);
              setTargetLock({
                id: lockId,
                name: `${tLat.toFixed(4)}°, ${tLng.toFixed(4)}°`,
                lat: tLat,
                lng: tLng,
                altitude: null,
                originLat: orig.lat,
                originLng: orig.lng,
                originAltitude: orig.altitude,
                originName: orig.name,
              });
              showToast("Destinazione bloccata dal punto selezionato!");
              fetchAltitudeForCoordinate(tLat, tLng)
                .then(alt => {
                  setTargetLock(prev =>
                    prev && prev.id === lockId
                      ? {
                          ...prev,
                          altitude: alt,
                          name: alt ? `Quota ${alt} m` : prev.name,
                        }
                      : prev
                  );
                })
                .catch(() => {});
              return;
            }
            if (!menuOpenRef.current && Date.now() - lastMenuClosedAtRef.current >= 600 && tapBulletinRef.current(e.lngLat.lat, e.lngLat.lng)) return;
            // Regole in docs/regole-interazione.md: il tocco chiude solo i menu (lo fa il tocco fuori);
            // le schede si chiudono solo con la X o con Indietro, i pulsanti restano
          });

          // Fine movimento: il lavoro pesante (punti, interfaccia, rete) parte dopo il primo fotogramma,
          // non dentro l'evento del dito che si alza, così la mappa non si blocca a fine gesto
          let moveEndFrame: number | null = null;
          const onMoveEndDeferred = () => {
            if (mapRef.current !== map) return;
            const c = map.getCenter();
            const z = getAppZoom(map);
            if (userSettingsRef.current.autoSaveMapPosition) {
              saveMapStartupState({ lat: c.lat, lng: c.lng, zoom: z });
            }
            updateMapClustersRef.current();
            const b = map.getBounds();
            // Usato solo dal Centro Mappe Offline: aggiornamento a bassa priorità, interrompibile dai gesti
            startTransition(() => {
              setCurrentViewportBounds({
                south: Number(b.getSouth().toFixed(4)),
                west: Number(b.getWest().toFixed(4)),
                north: Number(b.getNorth().toFixed(4)),
                east: Number(b.getEast().toFixed(4)),
              });
            });
            if (!isOfflineRef.current) {
              if (fetchDebounceRef.current) clearTimeout(fetchDebounceRef.current);
              fetchDebounceRef.current = setTimeout(executeFetch, 400);
              if (debounceRef.current) clearTimeout(debounceRef.current);
              debounceRef.current = setTimeout(updateCenterWeather, 1000);
            }
          };
          map.on('moveend', () => {
            const c = map.getCenter();
            mapViewState.current = { center: { lat: c.lat, lng: c.lng }, zoom: getAppZoom(map) };
            if (moveEndFrame !== null) cancelAnimationFrame(moveEndFrame);
            moveEndFrame = requestAnimationFrame(() => {
              moveEndFrame = null;
              setTimeout(onMoveEndDeferred, 0);
            });
          });

          map.once('load', () => {
            if (mapRef.current !== map) return;
            ensureOverlayLayers(map);
            const initB = map.getBounds();
            setCurrentViewportBounds({
              south: Number(initB.getSouth().toFixed(4)),
              west: Number(initB.getWest().toFixed(4)),
              north: Number(initB.getNorth().toFixed(4)),
              east: Number(initB.getEast().toFixed(4)),
            });
            setIsMapReady(true);
            if (pendingFocusRef.current) {
              ensureMarkerVisible(pendingFocusRef.current, map, true);
              pendingFocusRef.current = null;
            }
            if (!isOfflineRef.current) { executeFetch(); updateCenterWeather(); }
          });

          dispose = () => {
            mapEl.removeEventListener('touchstart', onTouchStart);
            mapEl.removeEventListener('touchmove', onTouchMove);
            mapEl.removeEventListener('touchend', cancelLongPress);
            mapEl.removeEventListener('touchcancel', cancelLongPress);
            mapEl.removeEventListener('mousedown', onMouseDown);
            mapEl.removeEventListener('mousemove', onMouseMove);
            mapEl.removeEventListener('mouseup', cancelLongPress);
            if (moveEndFrame !== null) cancelAnimationFrame(moveEndFrame);
            attributionEl?.parentNode?.removeChild(attributionEl);
            // Dimentica gli elementi della mappa smontata: altrimenti l'HUD li riaggancia e scala/crediti compaiono doppi
            if (attributionElRef.current === attributionEl) attributionElRef.current = null;
            try {
              const c = map.getCenter();
              mapViewState.current = { center: { lat: c.lat, lng: c.lng }, zoom: getAppZoom(map) };
            } catch {}
            setIsMapReady(false);
            cancelLongPress();
            inspectedMarkerRef.current?.remove();
            inspectedMarkerRef.current = null;
            markersRef.current.forEach(m => m.remove());
            markersRef.current.clear();
            userLocationMarkerRef.current = null;
            hoverMarkerRef.current = null;
            gpxLayerGroupRef.current = null;
            targetLockLayerGroupRef.current = null;
            tourPlannerLayerGroupRef.current = null;
            try { map.remove(); } catch {}
            if (mapRef.current === map) mapRef.current = null;
          };
      })().catch(err => console.error('Mappa:', err));
      return () => {
        disposed = true;
        dispose();
      };
  }, [outdoorChecked]);

  
  // Marker posizione utente: creato una volta e poi solo spostato (la direzione bussola è applicata via DOM)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    const existing = userLocationMarkerRef.current;
    if (!userLocation) {
      if (existing) { existing.remove(); userLocationMarkerRef.current = null; }
      return;
    }
    if (existing) {
      existing.setLatLng([userLocation.lat, userLocation.lng]);
      return;
    }
    const userIcon = divIcon({
      className: 'user-location-icon',
      html: `<div class="relative flex items-center justify-center w-6 h-6"><div style="transform: rotate(${userHeadingRef.current}deg); transform-origin: center;" class="user-heading-arrow absolute w-12 h-12 flex items-start justify-center -top-3 transition-transform duration-200 ease-linear pointer-events-none"><div class="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[8px] border-b-blue-500/80 filter drop-shadow-sm"></div></div><div class="relative w-4 h-4 bg-blue-500 border-2 border-white rounded-full shadow-md z-10"></div></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    // Gira con la mappa: la freccia indica la direzione reale (bussola) anche a mappa ruotata
    userLocationMarkerRef.current = new ProMarker(map, [userLocation.lat, userLocation.lng], userIcon, { zIndex: 1000, interactive: false, rotationAlignment: 'map' });
  }, [userLocation, viewMode, isMapReady]);
  const radar = useRadar({ mapRef, isMapReady, active: weatherOverlayActive, showToast });
  // Il file "OSM Montagna" o il rilievo sono cambiati (scaricati o cancellati): si ricarica lo stile,
  // tenendo tracce, percorsi e radar
  const [styleEpoch, setStyleEpoch] = useState(0);
  const foundOnMap = useFoundOnMap(mapRef, isMapReady, styleEpoch);
  foundRef.current = foundOnMap;
  const loadedArchiveRef = useRef<PMTiles | null | undefined>(undefined);
  // Anche il solo rilievo: isolinee, ombre e pendenze passano subito al dettaglio nuovo (difetto 102)
  const terrainKey = outdoorInfo.terrain && !outdoorInfo.terrain.damaged ? `${outdoorInfo.terrain.sizeBytes}-${outdoorInfo.terrain.savedAt}` : terrainPartKey;
  const loadedTerrainRef = useRef('');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (loadedArchiveRef.current === undefined) {
      loadedArchiveRef.current = outdoorArchive;
      loadedTerrainRef.current = terrainKey;
      return;
    }
    if (loadedArchiveRef.current === outdoorArchive && loadedTerrainRef.current === terrainKey) return;
    loadedArchiveRef.current = outdoorArchive;
    loadedTerrainRef.current = terrainKey;
    replaceBaseStyle(map, buildMainStyle({ demMaxZoom: demMaxZoomRef.current, theme: mapThemeRef.current }), () => {
      ensureOverlayLayers(map);
      setStyleEpoch(e => e + 1);
    });
  }, [outdoorArchive, terrainKey, isMapReady]);

  // Foto salvata scaricata o eliminata: i tasselli già letti (anche vuoti) si rileggono
  const photoKey = (f?: OfflineArchiveInfo) => (f && !f.damaged ? `${f.sizeBytes}-${f.savedAt}` : '');
  const savedPhotoKey = photoKey(outdoorInfo.satellite), savedDetailKey = photoKey(outdoorInfo.detail);
  useEffect(() => {
    if (!isMapReady) return;
    const reload = (id: string, tiles: string) => (mapRef.current?.getSource(id) as maplibregl.RasterTileSource | undefined)?.setTiles([tiles]);
    reload(SAVED_PHOTO, savedPhotoTiles(savedPhotoKey));
    reload(SAVED_DETAIL, savedPhotoTiles(savedDetailKey, 'detail'));
  }, [savedPhotoKey, savedDetailKey, isMapReady, styleEpoch]);

  // Montagna non scaricata e rete assente: chi ha salvato delle zone rivede quelle, gli altri le parti già viste online
  const [hasSavedAreas, setHasSavedAreas] = useState(false);
  useEffect(() => {
    if (isOffline) void caches.open(TILE_CACHE_NAME).then(c => c.keys()).then(k => setHasSavedAreas(k.length > 0), () => {});
  }, [isOffline]);
  const [mapMissing, setMapMissing] = useState(false);
  /** Pannello della targhetta «Senza rete» */
  const [offlineOpen, setOfflineOpen] = useState(false);
  useEffect(() => { if (!isOffline) setOfflineOpen(false); }, [isOffline]);
  /** Senza rete: quando è stata scaricata la previsione più vicina al centro della mappa */
  const [savedWeatherAt, setSavedWeatherAt] = useState<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !isOffline) return;
    const check = () => { const c = map.getCenter(); setSavedWeatherAt(savedForecastAt(c.lat, c.lng)); };
    check();
    map.on('moveend', check);
    return () => { map.off('moveend', check); };
  }, [isOffline, isMapReady]);
  const hasOldAreas = isOffline && hasSavedAreas && !(outdoorInfo.vector && !outdoorInfo.vector.damaged), hasZones = !!outdoorInfo.zones;
  const useSavedAreas = hasOldAreas && (!hasZones || mapMissing);

  // Senza rete, fuori dalle zone salvate e dalle parti già viste: la mappa resta sgranata, e va detto (richiesta 47)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !isOffline || !outdoorArchive || (hasOldAreas && !hasZones)) { setMapMissing(false); return; }
    let last = 0;
    const check = async () => {
      const turn = ++last, c = map.getCenter(), z = Math.max(0, Math.min(14, Math.floor(map.getZoom()))), n = 2 ** z;
      const x = Math.floor((c.lng + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(c.lat * Math.PI / 180)) / Math.PI) / 2 * n);
      const there = await outdoorArchive.getZxy(z, x, y).then(() => true, () => false);
      if (turn === last) setMapMissing(!there);
    };
    void check();
    map.on('moveend', check);
    return () => { last = -1; map.off('moveend', check); };
  }, [isOffline, outdoorArchive, isMapReady, hasOldAreas, hasZones]);

  // Mappa di base e livelli invernali: sono tutti nello stile, qui si sceglie cosa mostrare
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    applyBaseVisibility(map, {
      style: mapStyle,
      hasOutdoor: !!outdoorArchive && !mapsView?.outOfZone && !useSavedAreas,
      hasSavedPhoto: !!savedPhotoKey && !mapsView?.outOfZone,
      hasSavedDetail: !!savedDetailKey && !mapsView?.outOfZone,
      offline: isOffline,
      contours: showContours,
      slope: showSlopeAngles,
      aspect: showAspect,
      satellite: satelliteContent,
      // Gli itinerari di scialpinismo li disegna MapsSheet, con salite e discese
      winter: mapsView ? { ...winterContent, skitour: false } : winterContent,
      outdoor: mapsView?.outdoor,
      snowSat: mapsView?.snowSat ? { ...mapsView.snowSat, skitour: false } : undefined,
      snowOnPhoto: mapsView?.snowOnPhoto,
    });
  }, [mapStyle, isMapReady, showContours, showSlopeAngles, showAspect, satelliteContent, winterContent, outdoorArchive, savedPhotoKey, savedDetailKey, isOffline, styleEpoch, mapsView, useSavedAreas]);

  // Mappa del pericolo valanghe: microzone colorate con il grado massimo del bollettino in vigore.
  // Non intercetta i tocchi: per il dettaglio si tiene premuto su un punto (scheda del punto).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (!showAvalancheLayer || !microRegions) {
      setOverlayData(map, OVERLAY.avalanche, featureCollection([]));
      return;
    }
    // Riempimento leggero: la mappa sotto resta leggibile. Il grado 1 (verde chiaro) ha il bordo
    // verde scuro perché altrimenti si confonde con i prati.
    const features = (microRegions as any[]).map(feature => {
      const b = currentBulletinFor(avalancheSet, feature?.properties?.id);
      const level = (b?.maxDanger ?? 0) as DangerLevel;
      const isLow = level === 1;
      // Scaduto o non ancora in vigore: grigio, mai il colore di un pericolo che adesso può essere un altro
      const expired = !!b && (isBulletinExpired(b) || isBulletinLater(b));
      return {
        type: 'Feature' as const,
        geometry: feature.geometry,
        properties: {
          stroke: isLow ? '#3f6212' : '#27272a',
          weight: isLow ? 1.2 : 0.8,
          strokeOpacity: isLow ? 0.7 : 0.6,
          fill: expired ? DANGER_EXPIRED : DANGER_COLORS[level],
          fillOpacity: expired ? 0.3 : b && level > 0 ? (isLow ? 0.3 : 0.26) : 0,
        },
      };
    });
    setOverlayData(map, OVERLAY.avalanche, featureCollection(features));
  }, [isMapReady, showAvalancheLayer, microRegions, avalancheSet, avalancheClock, styleEpoch]);
  
  // I ricoveri che l'app disegna come rifugio o bivacco non mostrano anche l'ombrello della mappa (difetto 113)
  const hutMapIds = useMemo(() => allPois.filter(p => p.type === POIType.REFUGE || p.type === POIType.BIVOUAC).flatMap(p => mapIdsOf(p.id)).join(), [allPois]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !hutMapIds) return;
    return hidePickedIcons(map, hutMapIds.split(',').map(Number), 'hut');
  }, [isMapReady, hutMapIds, styleEpoch]);

  // Rifugi e bivacchi sempre visibili nella mappa. Quelli già mostrati come segnaposto (filtro attivo)
  // o il punto scelto non si ripetono.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    const shown = new Set(filteredPois.map(p => p.id));
    if (selectedPoi) shown.add(selectedPoi.id);
    const features = allPois
      .filter(p => (p.type === POIType.REFUGE || p.type === POIType.BIVOUAC) 
        && !shown.has(p.id) && (!placeKind(p) || favorites.has(p.id) || !!p.userNote))
      .map(p => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
        properties: {
          id: p.id,
          kind: p.type === POIType.REFUGE ? 'rifugio' : 'bivacco',
          name: p.name || '',
          ele: Math.round(p.altitude || 0),
        },
      }));
    setOverlayData(map, OVERLAY.huts, featureCollection(features));
  }, [isMapReady, allPois, filteredPois, favorites, selectedPoi?.id, styleEpoch]);

  const updateMapClusters = useCallback(() => {
    if (!mapRef.current || !isMapReady || viewMode !== 'map') return;
    const map = mapRef.current;
    const sc = superclusterRef.current;
    const markers = markersRef.current;

    if (!sc) return;

    // Si disegnano solo i punti nella parte visibile (con la mappa ruotata o inclinata getBounds la
    // contiene tutta), più un margine: molte meno icone = mappa fluida.
    const bounds = map.getBounds();
    const padLng = (bounds.getEast() - bounds.getWest()) * 0.125;
    const padLat = (bounds.getNorth() - bounds.getSouth()) * 0.125;
    const bbox: [number, number, number, number] = [
      bounds.getWest() - padLng,
      Math.max(-85, bounds.getSouth() - padLat),
      bounds.getEast() + padLng,
      Math.min(85, bounds.getNorth() + padLat),
    ];
    const appZoom = Math.floor(getAppZoom(map));
    const zoom = groupZoom(appZoom, new Set(filteredPois.map(p => p.type)).size);

    const clustersAndPoints = sc.getClusters(bbox, zoom);
    const activeMarkerKeys = new Set<string>();

    // 1. Render/Aggiorna i cluster e i singoli POI visibili nell'area corrente
    clustersAndPoints.forEach(item => {
      const [lng, lat] = item.geometry.coordinates;
      const isCluster = item.properties && 'cluster' in item.properties && (item.properties as any).cluster;

      if (isCluster) {
        const clusterProps = item.properties as ClusterProperties & TypeCounts;
        const clusterId = clusterProps.cluster_id;
        const icon = createClusterIcon(clusterProps); // un pallino per ogni tipo di punto del gruppo
        const key = `cluster-${clusterId}`;
        activeMarkerKeys.add(key);

        if (markers.has(key)) {
          const m = markers.get(key)!;
          if ((m as any)._clusterHtml !== icon.html) {
            m.setIcon(icon);
            (m as any)._clusterHtml = icon.html;
          }
          m.setLatLng([lat, lng]);
        } else {
          const m = new ProMarker(map, [lat, lng], icon, {
            zIndex: 500,
            onClick: () => {
              if (!mapRef.current || !superclusterRef.current) return;
              const curZoom = getAppZoom(mapRef.current);
              let expansionZoom = superclusterRef.current.getClusterExpansionZoom(clusterId) + (appZoom - zoom);
              if (expansionZoom <= curZoom) {
                expansionZoom = curZoom + 2;
              }
              mapRef.current.flyTo({ center: m.marker.getLngLat(), zoom: toMapZoom(Math.min(expansionZoom, 17)), duration: 450 });
            },
          });

          (m as any)._clusterHtml = icon.html;

          markers.set(key, m);
        }
      } else {
        const poi = (item.properties as { poi: POI }).poi;
        const key = `poi-${poi.id}`;
        activeMarkerKeys.add(key);

        const isSelected = selectedPoi?.id === poi.id;
        const isFav = favorites.has(poi.id);

        if (markers.has(key)) {
          const m = markers.get(key)!;
          const prevState = (m as any)._customState || {};
          if (prevState.isSelected !== isSelected || prevState.isFav !== isFav) {
            m.setIcon(createCustomIcon(poi, isSelected, isFav));
            m.setZIndex(isSelected ? 100000 : (isFav ? 500 : 0));
            (m as any)._customState = { isSelected, isFav };
          }
          m.setLatLng([poi.coordinates.lat, poi.coordinates.lng]);
        } else {
          const m = new ProMarker(map, [poi.coordinates.lat, poi.coordinates.lng], createCustomIcon(poi, isSelected, isFav), {
            zIndex: isSelected ? 100000 : (isFav ? 500 : 0),
            onClick: () => openPoiCardRef.current(poi, map),
          });
          (m as any)._customState = { isSelected, isFav };

          markers.set(key, m);
        }
      }
    });

    // 2. Se un POI è selezionato (es. da ricerca globale/offline o click), disegnalo sempre, fuori dai gruppi, con il segnaposto grande
    if (selectedPoi) {
      const isPoiRendered = true;
      if (isPoiRendered) {
        const key = `poi-${selectedPoi.id}`;
        activeMarkerKeys.add(key);
        const isFav = favorites.has(selectedPoi.id);

        if (markers.has(key)) {
          const m = markers.get(key)!;
          m.setIcon(createCustomIcon(selectedPoi, true, isFav));
          m.setZIndex(100000);
          (m as any)._customState = { isSelected: true, isFav };
          m.setLatLng([selectedPoi.coordinates.lat, selectedPoi.coordinates.lng]);
        } else {
          const m = new ProMarker(map, [selectedPoi.coordinates.lat, selectedPoi.coordinates.lng], createCustomIcon(selectedPoi, true, isFav), {
            zIndex: 100000,
            onClick: () => openPoiCardRef.current(selectedPoi, map),
          });

          (m as any)._customState = { isSelected: true, isFav };

          markers.set(key, m);
        }
      }
    }

    // 3. Rimuovi i marker che non sono più visibili nel viewport corrente
    markers.forEach((marker, key) => {
      if (!activeMarkerKeys.has(key)) {
        marker.remove();
        markers.delete(key);
      }
    });
  }, [isMapReady, viewMode, selectedPoi, favorites, filteredPois]);

  useEffect(() => {
    updateMapClustersRef.current = updateMapClusters;
  }, [updateMapClusters]);

  // Dopo una rotazione cambia la parte di mappa visibile: ricalcola le icone da mostrare
  useEffect(() => {
    updateMapClustersRef.current();
  }, [mapBearing]);

  // Indicizzazione spaziale dei POI con Supercluster
  // L'indice si ricostruisce solo quando cambiano i punti (non a ogni passaggio lista/mappa:
  // con decine di migliaia di punti costa centinaia di millisecondi)
  useEffect(() => {
    // Se un POI è selezionato, lo escludiamo dall'indice così da mostrarlo singolarmente e aperto
    // Quelli lungo la traccia hanno già la loro goccia (TrackPanel): con il filtro acceso sarebbero doppi
    const pointsToIndex = selectedPoi || routePinIds.size
      ? filteredPois.filter(p => p.id !== selectedPoi?.id && !routePinIds.has(p.id))
      : filteredPois;

    const features: PointFeature<{ poi: POI }>[] = pointsToIndex.map(poi => ({
      type: 'Feature',
      properties: { poi },
      geometry: {
        type: 'Point',
        coordinates: [poi.coordinates.lng, poi.coordinates.lat],
      },
    }));

    const sc = new Supercluster<{ poi: POI }, TypeCounts>({
      ...countByType,
      radius: 72, // Raggio raggruppamento in pixel (con l'archivio della zona ci sono migliaia di punti: meno icone = mappa fluida)
      maxZoom: 15, // A zoom >= 16 tutti i punti sono sempre visibili singolarmente
      minPoints: 2, // Almeno 2 punti per formare un cluster
    });
    sc.load(features);
    superclusterRef.current = sc;

    updateMapClustersRef.current();
  }, [filteredPois, selectedPoi?.id, routePinIds]);

  useEffect(() => {
    updateMapClusters();
  }, [updateMapClusters]);

  // --- GPS: watch unico; gli errori temporanei (timeout / segnale assente) non cancellano l'ultima posizione nota.
  // Il watch viene sospeso quando l'app va in background e ripreso al ritorno, per risparmiare batteria.
  const wantsLocationRef = useRef(false);
  const startLocationWatch = useCallback(() => {
    if (!navigator.geolocation || locationWatchId.current !== null) return;
    locationWatchId.current = navigator.geolocation.watchPosition(
      position => {
        const { latitude, longitude } = position.coords;
        setUserLocation({ lat: latitude, lng: longitude });
        if (shouldCenterRef.current && mapRef.current) {
          mapRef.current.flyTo({ center: [longitude, latitude], zoom: toMapZoom(pickingHomeRef.current ? 18 : 16), offset: crossOffsetRef.current(), duration: 1000 });
          shouldCenterRef.current = false;
        }
        setIsLocating(false);
      },
      error => {
        console.warn(`Geolocation error: ${error.message} (Code: ${error.code})`);
        if (error.code === 1) {
          // Permesso negato: posizione non più valida, si ferma il watch
          setUserLocation(null);
          wantsLocationRef.current = false;
          if (locationWatchId.current !== null) {
            navigator.geolocation.clearWatch(locationWatchId.current);
            locationWatchId.current = null;
          }
        }
        if (shouldCenterRef.current) {
          let msg = "Impossibile recuperare la posizione.";
          if (error.code === 1) msg = "Permesso di localizzazione negato.";
          else if (error.code === 2) msg = "Posizione non disponibile. Verifica il GPS.";
          else if (error.code === 3) msg = "Timeout: segnale GPS debole.";
          showToast(msg);
          shouldCenterRef.current = false;
        }
        setIsLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
  }, []);
  const stopLocationWatch = useCallback(() => {
    if (locationWatchId.current !== null) {
      navigator.geolocation.clearWatch(locationWatchId.current);
      locationWatchId.current = null;
    }
  }, []);
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) stopLocationWatch();
      else if (wantsLocationRef.current) startLocationWatch();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopLocationWatch();
    };
  }, [startLocationWatch, stopLocationWatch]);
  const handleZoomIn = () => { mapRef.current?.zoomIn(); };
  const handleZoomOut = () => { mapRef.current?.zoomOut(); };
  const handleLocateUser = async () => {
    if (!navigator.geolocation) { showToast("Geolocalizzazione non supportata."); return; }
    ensureCompassPermission();
    // Posizione del telefono spenta: Android chiede «Attivare la posizione?» (21/12/2026)
    if (!(await ensureLocationEnabled())) {
      showToast('Posizione del telefono spenta: attivala per vedere dove sei.');
      return;
    }
    wantsLocationRef.current = true;
    if (userLocation && mapRef.current) {
      mapRef.current.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: toMapZoom(pickingHomeRef.current ? 18 : 16), offset: crossOffsetRef.current(), duration: 1000 });
      shouldCenterRef.current = false;
      setIsLocating(false);
    } else {
      shouldCenterRef.current = true;
      setIsLocating(true);
    }
    startLocationWatch();
  };
  const handleShowOnMap = () => { 
    if (!selectedPoi) return; 
    mapViewState.current = { center: { lat: selectedPoi.coordinates.lat, lng: selectedPoi.coordinates.lng }, zoom: 14 }; 
    if (viewMode === 'list') {
      pendingFocusRef.current = selectedPoi;
      setViewMode('map'); 
    } else if (mapRef.current) {
      ensureMarkerVisible(selectedPoi, mapRef.current, true);
    }
    setIsDetailPanelOpen(false); 
  };
  /** Mette il punto in cima alla Lista e lo evidenzia per poco */
  const putFirstInList = (poi: POI) => { setListRequest({ poi, at: Date.now() }); setHighlightedPoiId(poi.id); };
  const handleShowInList = () => {
    if (selectedPoi) putFirstInList(selectedPoi);
    setViewMode('list'); setIsDetailPanelOpen(false);
  };

  // --- [MODULAR FEATURE 1.1] KOMOOT-STYLE SLOPE-COLORED ELEVATION PROFILE ---


  const nearestWaterSources = useMemo(() => {
      if (!selectedPoi) return [];
      const candidates = allPois
        .filter(p => p.id !== selectedPoi.id && (p.type === POIType.FOUNTAIN || p.hasWater))
        .map(p => ({
          ...p,
          distance: getDistance(selectedPoi.coordinates.lat, selectedPoi.coordinates.lng, p.coordinates.lat, p.coordinates.lng)
        }))
        // Esclude nodi coincidenti (<20m) con il POI stesso
        .filter(p => p.distance >= 0.02)
        .sort((a, b) => a.distance - b.distance);

      // Deduplica nodi fontana quasi coincidenti (<25m l'uno dall'altro)
      const deduped: typeof candidates = [];
      for (const c of candidates) {
        const isDup = deduped.some(
          ex => getDistance(ex.coordinates.lat, ex.coordinates.lng, c.coordinates.lat, c.coordinates.lng) < 0.025
        );
        if (!isDup) {
          deduped.push(c);
          if (deduped.length >= 3) break;
        }
      }
      return deduped;
  }, [selectedPoi, allPois]);

  // Cronologia navigazione nella schermata Dettagli (es. Bivacco -> Fonte d'acqua -> Freccia Indietro -> Bivacco)
  const [poiDetailHistory, setPoiDetailHistory] = useState<POI[]>([]);
  const waterAltRequestedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isDetailPanelOpen) {
      setPoiDetailHistory([]);
    }
  }, [isDetailPanelOpen]);

  // Auto-risoluzione altitudine DEM per le fonti d'acqua vicine prive di quota OSM (evita "0m")
  useEffect(() => {
    if (!isDetailPanelOpen || nearestWaterSources.length === 0) return;
    const missing = nearestWaterSources.filter(
      w => (!w.altitude || w.altitude <= 0) && !waterAltRequestedIdsRef.current.has(w.id)
    );
    if (missing.length === 0) return;
    missing.forEach(w => waterAltRequestedIdsRef.current.add(w.id));

    enrichPoisWithAltitude(missing)
      .then(enriched => {
        const updates = new Map<string, number>();
        enriched.forEach(p => {
          if (p.altitude && p.altitude > 0) updates.set(p.id, p.altitude);
        });
        if (updates.size === 0) return;
        const toPersist: POI[] = [];
        setAllPois(prev =>
          prev.map(p => {
            const newAlt = updates.get(p.id);
            if (newAlt !== undefined && (!p.altitude || p.altitude <= 0)) {
              const updated = { ...p, altitude: newAlt };
              toPersist.push(updated);
              return updated;
            }
            return p;
          })
        );
        if (toPersist.length > 0) {
          dbService.savePois(toPersist).catch(() => {});
        }
      })
      .catch(() => {
        missing.forEach(w => waterAltRequestedIdsRef.current.delete(w.id));
      });
  }, [isDetailPanelOpen, nearestWaterSources]);

  const currentStatsTrack = useMemo(() => {
      if (tracks.length === 0) return null;
      if (focusedTrackId) return tracks.find(t => t.id === focusedTrackId) || tracks[0];
      return tracks[0];
  }, [tracks, focusedTrackId]);

  // Confronto tra due punti: vale per una traccia, a scheda aperta, e non mentre si taglia o unisce. Alla fine si toglie
  // anche il primo punto: lo aveva messo il confronto, e «Taglia» lo prenderebbe per il punto scelto dall'utente
  const endCompare = () => { if (pairTrackIndex != null) { setPairTrackIndex(null); setHoveredTrackIndex(null); } };
  useEffect(endCompare, [currentStatsTrack?.id, currentStatsTrack?.latlngs, isTrackPanelOpen, trackEditActive]);
  const pairMarkerRef = useRef<ProMarker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const pt = pairTrackIndex != null ? currentStatsTrack?.points[pairTrackIndex] : null;
    if (map && isMapReady && pt) {
      if (pairMarkerRef.current) pairMarkerRef.current.setLatLng([pt.lat, pt.lng]);
      else pairMarkerRef.current = new ProMarker(map, [pt.lat, pt.lng], divIcon({ className: 'pair-marker', html: '<div class="w-4 h-4 bg-white border-2 border-blue-500 rounded-full shadow-lg"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), { zIndex: 2000, interactive: false });
    } else { pairMarkerRef.current?.remove(); pairMarkerRef.current = null; }
  }, [pairTrackIndex, currentStatsTrack, isMapReady]);

  // Passo cambiato (profilo o sport): i tempi stimati delle tracce seguono. Con calma, mentre si trascina il cursore
  useEffect(() => {
    const speeds = { horizKmh: userSettings.horizSpeedKmh || 4, ascentMh: userSettings.ascentSpeedMh || 350 };
    if (withPace(tracks, speeds) === tracks) return;
    const t = setTimeout(() => setTracks(prev => withPace(prev, speeds)), 300);
    return () => clearTimeout(t);
  }, [tracks, userSettings.horizSpeedKmh, userSettings.ascentSpeedMh]);
  const walkSpeeds = { horizKmh: userSettings.horizSpeedKmh || 4, ascentMh: userSettings.ascentSpeedMh || 350 };
  const trackTripSec = currentStatsTrack ? Math.round(tripSeconds(currentStatsTrack.stats, walkSpeeds)) : 0;
  const trackNightsNow = currentStatsTrack ? trackNights(currentStatsTrack, trackTripSec) : [];
  const nightKey = trackNightsNow.map(n => `${n.km.toFixed(2)} ${n.morning}`).join(' · ') || undefined;
  // App rimasta aperta da ieri: la partenza scelta è passata, si torna ad adesso
  useEffect(() => {
    const now = new Date();
    if (isTrackPanelOpen && gpxWeatherDepartureDate < isoDay(now)) { setGpxWeatherDepartureDate(isoDay(now)); setGpxWeatherDepartureTime(hourMin(now)); }
  }, [isTrackPanelOpen, currentStatsTrack?.id]);

  // --- [MODULAR FEATURE 1] GPX WEATHER WATCH AUTOMATIC SAMPLING (CON DATA/ORA PARTENZA E CRONOPROGRAMMA PASSAGGIO) ---
  useEffect(() => {
    setGpxWeatherError(null);
    if (!currentStatsTrack || isOffline || currentStatsTrack.points.length < 2) return;
    const existing = gpxWeatherWatch[currentStatsTrack.id];
    if (
      existing &&
      existing.departureDate === gpxWeatherDepartureDate &&
      existing.departureTime === gpxWeatherDepartureTime &&
      existing.tripSeconds === trackTripSec &&
      existing.night === nightKey &&
      !forecastIsOld(existing.savedAt, Date.now())
    ) {
      return;
    }

    const noEle = elesUnknown(currentStatsTrack), pts = noEle ? currentStatsTrack.points.map(p => ({ ...p, ele: NaN })) : currentStatsTrack.points;
    // Ore di passaggio: lo stesso calcolo del pianificatore, notti comprese
    const clock = walkClock(pts, trackMarks(currentStatsTrack, trackTripSec));
    const checks = tripChecks(pts, clock, tripDays(pts[pts.length - 1].dist, trackTripSec, trackNightsNow, gpxWeatherDepartureDate, gpxWeatherDepartureTime));

    let cancelled = false;
    setIsLoadingGpxWeather(true);

    weatherAlong(pts, checks)
      .then(({ checks: checkpoints, savedAt, missing }) => {
        if (cancelled) return;
        setGpxWeatherWatch(prev => ({
          ...prev,
          [currentStatsTrack.id]: {
            trackId: currentStatsTrack.id,
            freezingLevel: freezingLevel(checkpoints),
            departureDate: gpxWeatherDepartureDate,
            departureTime: gpxWeatherDepartureTime,
            tripSeconds: trackTripSec,
            night: nightKey,
            savedAt,
            checkpoints,
            alerts: weatherAlerts(checkpoints, missing),
          },
        }));
      })
      .catch(err => {
        console.warn('GPX Weather Watch error:', err);
        if (!cancelled) setGpxWeatherError('Meteo non disponibile per questa partenza. Riprova più tardi o scegli un altro giorno.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingGpxWeather(false);
      });

    return () => {
      cancelled = true;
      setIsLoadingGpxWeather(false); // tornando a una partenza già calcolata restava «Calcolo meteo…»
    };
    // isTrackPanelOpen: riaprendo la traccia una previsione vecchia si rifà
  }, [currentStatsTrack?.id, isTrackPanelOpen, isOffline, gpxWeatherDepartureDate, gpxWeatherDepartureTime, trackTripSec, nightKey]);

  // --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI AUTOMATICA SENTIERO, FONDO, DIFFICOLTÀ SAC & QUOTA CIMA OSM ---
  const elesTriedRef = useRef(new Set<string>());
  const elesSettledRef = useRef(new Set<string>());
  const elesBusyRef = useRef(false);
  const [elesTick, setElesTick] = useState(0);
  const runGpxTrailAnalysis = useCallback(async (track: LoadedTrack) => {
    if (!track || track.points.length < 2) return;
    setIsLoadingTrailAnalysis(true);

    try {
      const result = await analyzeGpxTrailAndPeaks(
        track.id,
        track.points,
        track.stats.maxElevation
      );
      if (!result) return;

      setGpxTrailAnalysis(prev => ({
        ...prev,
        [track.id]: result,
      }));

      // Cime raggiunte: quota ufficiale nel profilo, sfumata sui punti vicini
      const needsMaxUpdate =
        result.calibratedMaxElevation > 0 &&
        result.calibratedMaxElevation !== Math.round(track.stats.maxElevation);

      if (needsMaxUpdate || result.calibratedPointUpdates.length > 0) {
        setTracks(prevTracks =>
          prevTracks.map(tr => {
            if (tr.id !== track.id || tr.points !== track.points) return tr; // quote cambiate nel frattempo
            // Cima che manca di molto (zone senza elenco delle cime nel telefono): anche salita e discesa
            const raised = withSummits(tr, result.calibratedPointUpdates, { horizKmh: userSettingsRef.current.horizSpeedKmh || 4, ascentMh: userSettingsRef.current.ascentSpeedMh || 350 });
            if (raised) return raised;
            const { points: updatedPts, max } = applySummits(tr.points, result.calibratedPointUpdates);
            const actualMax = Math.round(Math.max(max, result.calibratedMaxElevation));

            return {
              ...tr,
              points: updatedPts,
              stats: {
                ...tr.stats,
                maxElevation: actualMax,
              },
            };
          })
        );

        // Allinea anche il checkpoint "Quota Max" nel GPX Weather Watch se già presente
        setGpxWeatherWatch(prevWatch => {
          const existing = prevWatch[track.id];
          if (!existing) return prevWatch;
          return {
            ...prevWatch,
            [track.id]: {
              ...existing,
              checkpoints: raiseTop(existing.checkpoints, track.points, result.calibratedMaxElevation),
            },
          };
        });
      }
    } catch (err) {
      console.warn('GPX Trail Analysis error:', err);
    } finally {
      setIsLoadingTrailAnalysis(false);
    }
  }, []);

  useEffect(() => {
    if (!currentStatsTrack || currentStatsTrack.points.length < 2) return;
    if (gpxTrailAnalysis[currentStatsTrack.id]) return;
    // Prima si sistemano le quote del file, poi si cercano cime e fondo su quelle giuste
    if (!currentStatsTrack.elesChecked && !elesUnknown(currentStatsTrack) && !elesSettledRef.current.has(currentStatsTrack.id)) return;
    runGpxTrailAnalysis(currentStatsTrack);
  }, [currentStatsTrack?.id, isOffline, gpxTrailAnalysis, runGpxTrailAnalysis, elesTick]);

  // Quote dei file corrette una volta sola con rilievo e cime (difetti 141 e 142). Senza rilievo si riprova quando torna la rete.
  useEffect(() => {
    if (elesBusyRef.current) return;
    const key = (t: LoadedTrack) => `${t.id}|${t.latlngs.length}|${isOffline}|${Math.round(t.stats.elevationGain)}`;
    const waiting = tracks.filter(t => !t.elesChecked && t.latlngs?.length > 1 && !elesUnknown(t) && !elesTriedRef.current.has(key(t)));
    const track = waiting.find(t => t.id === focusedTrackId) ?? waiting[0]; // prima quella che si sta guardando
    if (!track) return;
    elesBusyRef.current = true;
    elesTriedRef.current.add(key(track));
    (async () => {
      const full = fullPoints(track), dists = distsOf(full);
      const line = full.map((p, i) => ({ lat: p.lat, lng: p.lng, ele: p.ele, dist: dists[i] }));
      const peaks = await namesInBox(['peak'], boxAround(line));
      const { eles, done } = await correctedEles(line, pts => elevationsFromDem(pts, profileDemZoom()), peaks);
      const changed = eles.some((e, i) => Math.abs(e - full[i].ele) > 0.05);
      if (!changed && !done) return;
      const speeds = { horizKmh: userSettingsRef.current.horizSpeedKmh || 4, ascentMh: userSettingsRef.current.ascentSpeedMh || 350 };
      // Modificata nel frattempo: si rifà al giro dopo
      setTracks(prev => prev.map(t => t.id !== track.id || t.latlngs !== track.latlngs || t.eles !== track.eles ? t
        : { ...(changed ? withEles(t, eles, speeds) : t), elesChecked: done || undefined }));
      if (changed) setGpxTrailAnalysis(prev => { const { [track.id]: _drop, ...rest } = prev; return rest; });
    })()
      .catch(err => console.warn('Quote della traccia non controllate:', err))
      .finally(() => { elesBusyRef.current = false; elesSettledRef.current.add(track.id); setElesTick(n => n + 1); });
  }, [tracks, isOffline, elesTick, focusedTrackId]);

  // --- Modifica delle tracce GPX: ogni modifica salva la versione precedente per «Annulla» ---
  const trackUndoRef = useRef<Record<string, LoadedTrack[]>>({});
  const [trackUndoTick, setTrackUndoTick] = useState(0);
  const replaceTrack = (next: LoadedTrack, message: string) => {
    const old = tracks.find(t => t.id === next.id);
    if (old) (trackUndoRef.current[next.id] ||= []).push(old);
    setTracks(prev => prev.map(t => (t.id === next.id ? next : t)));
    setGpxTrailAnalysis(prev => { const { [next.id]: _drop, ...rest } = prev; return rest; });
    setHoveredTrackIndex(null);
    setTrackUndoTick(n => n + 1);
    showToast(message);
  };
  const undoTrackEdit = (id: string) => {
    const now = tracks.find(t => t.id === id);
    if (!now) return;
    // Dopo un riavvio resta solo l'originale di «Ripara»: i punti aggiunti dopo non si perdono
    const before = trackUndoRef.current[id]?.pop() ?? (now.beforeRepair && { ...now.beforeRepair, waypoints: now.waypoints });
    if (!before) return;
    // Cambiati solo i punti: linea, quote delle cime e analisi restano quelle di adesso
    const sameLine = before.latlngs === now.latlngs;
    setTracks(prev => prev.map(t => (t.id !== id ? t : sameLine ? { ...t, waypoints: before.waypoints } : before)));
    if (!sameLine) {
      setGpxTrailAnalysis(prev => { const { [id]: _drop, ...rest } = prev; return rest; });
      setHoveredTrackIndex(null);
    }
    setTrackUndoTick(n => n + 1);
    showToast('Modifica annullata');
  };
  const undoTrackEditRef = useRef(undoTrackEdit);
  undoTrackEditRef.current = undoTrackEdit;

  // --- Punti dentro il GPX (richiesta 34): si aggiungono alla traccia scelta, la linea non cambia ---
  /** Punto della scheda aperta, dell'elenco o toccato sulla mappa */
  const shownPoi = selectedPoi ?? (inspectedLocation ? cardPointToPoi(inspectedLocation) : null);
  const gpxTrack = currentStatsTrack && !currentStatsTrack.hidden && shownPoi
    && (findWaypoint(currentStatsTrack, shownPoi) || isNearTrack(currentStatsTrack, shownPoi.coordinates.lat, shownPoi.coordinates.lng)) ? currentStatsTrack : null;
  const toggleGpxPoint = () => {
    if (!gpxTrack || !shownPoi) return;
    const old = gpxTrack.waypoints ?? [], had = findWaypoint(gpxTrack, shownPoi);
    if (!had && old.length >= MAX_WAYPOINTS) { showToast(`Il GPX ha già ${MAX_WAYPOINTS} punti: toglierne uno per aggiungerne altri`); return; }
    (trackUndoRef.current[gpxTrack.id] ||= []).push(gpxTrack);
    setTracks(prev => prev.map(t => (t.id === gpxTrack.id ? { ...t, waypoints: had ? old.filter(w => w !== had) : [...old, shownPoi] } : t)));
    setTrackUndoTick(n => n + 1);
    showToast(had ? `Tolto dal GPX: ${shownPoi.name}` : `Aggiunto al GPX: ${shownPoi.name}`, { label: 'Annulla', run: () => undoTrackEditRef.current(gpxTrack.id) });
  };
  // Quota arrivata dopo il tocco su «Aggiungi al GPX»
  useEffect(() => {
    if (shownPoi?.altitude) setTracks(prev => (prev.some(t => withAltitude(t, shownPoi) !== t) ? prev.map(t => withAltitude(t, shownPoi)) : prev));
  }, [shownPoi?.id, shownPoi?.altitude]);
  const gpxPoint = gpxTrack && shownPoi ? { trackName: gpxTrack.name, on: !!findWaypoint(gpxTrack, shownPoi), toggle: toggleGpxPoint } : null;
  const exportTrack = (t: LoadedTrack) => {
    // Note e dati di oggi per i punti che l'app conosce
    const ids = new Set(t.waypoints?.map(w => w.id)), known = new Map<string, POI>();
    if (ids.size) allPois.forEach(p => { if (ids.has(p.id)) known.set(p.id, p); });
    exportTextFile(`proexplorer_${safeFileName(t.name).replace(/^proexplorer_/, '')}.gpx`, trackToGpx(t, t.waypoints?.map(w => known.get(w.id) ?? w)), 'application/gpx+xml')
      .then(r => { if (r !== 'cancelled') showToast('Traccia esportata in GPX'); })
      .catch(() => showToast('Esportazione GPX non riuscita'));
  };
  /** La traccia diventa tappe del pianificatore (tratti in linea retta): si spostano, tolgono o rifanno sui sentieri. */
  const editTrackInPlanner = (t: LoadedTrack) => {
    const plan = t.plan?.key === lineKey(t.latlngs) ? t.plan : null;
    if (plan) {
      setTourLoopBack(plan.loop);
      setTourWaypoints(plan.stops);
      startDrawingTour();
      return;
    }
    const wps = trackToWaypoints(t);
    if (wps.length < 2) return;
    setTourLoopBack(false);
    setTourWaypoints(wps);
    startDrawingTour();
    showToast(`${wps.length} tappe dalla traccia: i tratti che cambi seguono i sentieri`);
  };
  const trackEditBar = currentStatsTrack ? (
    <TrackEditBar
      track={currentStatsTrack}
      tracks={tracks}
      hoveredIndex={pairTrackIndex == null ? hoveredTrackIndex : null}
      speeds={{ horizKmh: userSettings.horizSpeedKmh || 4, ascentMh: userSettings.ascentSpeedMh || 350 }}
      canUndo={!!trackUndoRef.current[currentStatsTrack.id]?.length || !!currentStatsTrack.beforeRepair}
      mapRef={mapRef}
      pair={pairTrackIndex != null && hoveredTrackIndex != null ? [hoveredTrackIndex, pairTrackIndex] : null}
      onReplace={replaceTrack}
      onUndo={() => undoTrackEdit(currentStatsTrack.id)}
      onModeChange={mode => {
        setTrackEditActive(mode);
        // L'anteprima si guarda sulla mappa: scheda bassa e traccia intera in vista
        if (mode === 'repair') { setTrackSize('third'); centerOnTrack(currentStatsTrack, true); }
      }}
      exitKey={trackEditExitKey}
      onEditInPlanner={() => editTrackInPlanner(currentStatsTrack)}
    />
  ) : null;

  /** Ricerca a tutto schermo, dal pulsante in alto e dall'elenco delle tappe */
  const openSearch = () => {
    setOfflineOpen(false);
    setShowSuggestions(true);
    window.setTimeout(() => fullScreenSearchInputRef.current?.focus(), 40);
  };

  // ---- Tasto "Indietro" di Android / gesto indietro ----
  // Senza una voce nella cronologia, "Indietro" con un pannello aperto chiudeva l'intera app.
  // Quando si apre un pannello si aggiunge una voce; "Indietro" chiude il pannello più in alto.
  const isDetailOverlayOpen = isDetailPanelOpen && !!selectedPoi;
  /** Punto della scheda in basso, che venga dall'elenco o dalla mappa. null: scheda chiusa. */
  const cardPoint = viewMode !== 'map' || isTrackPanelOpen || showSuggestions || isDetailOverlayOpen ? null
    : selectedPoi ? poiToPoint(selectedPoi, geoAnalysis, isLoadingAnalysis) : inspectedLocation;
  const closePointCard = () => { setPickingTargetOrigin(null); clearInspectedLocation(); setSelectedPoi(null); };
  /** Tocco sulla mappa mentre si pianifica: con qualcosa di aperto lo chiude o lo riduce, e non mette tappe */
  tapPlannerRef.current = point => {
    if (cardPoint) closePointCard();
    else if (loopFolded) pickLoopAt(point);
    else if (plannerView === 'loop' && loopShown.loops.length) setPlannerSize('low');
    else if (plannerView !== 'bar' || pickedStop) { setPlannerView('bar'); setPickedStop(null); }
    else return false;
    return true;
  };
  // Scheda ridotta larga come lo schermo: i pulsanti della mappa le stanno sopra. Su schermi larghi resta a sinistra e non li tocca
  const aboveCard = !cardPoint || isInspectedExpanded ? '' : weatherOverlayActive ? 'bottom-[calc(var(--scheda-punto,0px)+148px)] sm:bottom-[190px]' : 'bottom-[calc(var(--scheda-punto,0px)+24px)] sm:bottom-6';
  // Lato scelto in Impostazioni › Aspetto: le due colonne si scambiano, SOS compreso. Su schermi larghi la scheda del punto
  // sta a sinistra e si scosta la colonna che c'è lì, qualunque sia
  const mirrored = userSettings.layout.hand === 'left', AT_RIGHT = 'right-2.5 sm:right-4 items-end';
  const atLeft = `left-2.5 items-start ${cardPoint ? (isInspectedExpanded ? 'sm:left-[24rem]' : 'sm:left-[22rem]') : 'sm:left-4'}`;
  // Goccia sul punto della mappa scelto: c'è finché c'è la sua scheda
  const pinKind = cardPoint?.pinKind, pinLat = cardPoint?.lat, pinLng = cardPoint?.lng;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !pinKind || pinLat === undefined || pinLng === undefined) return;
    const pin = new ProMarker(map, [pinLat, pinLng], createSelectedPin(pinKind), { zIndex: 100000, onClick: () => {} }); // il tocco sulla goccia non passa alla mappa
    inspectedMarkerRef.current = pin;
    return () => { pin.remove(); if (inspectedMarkerRef.current === pin) inspectedMarkerRef.current = null; };
  }, [isMapReady, pinKind, pinLat, pinLng]);
  // Sotto la goccia l'icona piccola sparisce, come per rifugi e bivacchi
  const pickedIds = (selectedPoi ? mapIdsOf(selectedPoi.id) : pinKind && cardPoint?.mapId ? [cardPoint.mapId] : []).join();
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !pickedIds) return;
    return hidePickedIcons(map, pickedIds.split(',').map(Number));
  }, [isMapReady, pickedIds, styleEpoch]);
  // Pulsanti della mappa: regole in docs/regole-interazione.md.
  // Barra in alto: tocco sulla mappa, disegno, taglia/unisci traccia. Mai con la ricerca aperta.
  // Pannello traccia chiuso: finisce anche il taglia/unisci (i pulsanti non restano nascosti)
  useEffect(() => { if (!isTrackPanelOpen) setTrackEditExitKey(k => k + 1); }, [isTrackPanelOpen]);
  // Aprire una traccia porta sulla mappa: nella Lista la sua scheda non si vede (difetto 132)
  // Togliere un percorso da «I miei percorsi» invece non sposta dalla Lista
  useEffect(() => { if (isTrackPanelOpen && !isSettingsOpen) setViewMode('map'); }, [isTrackPanelOpen, focusedTrackId]);
  // Dal 23/12/2026 il tocco sulla mappa non nasconde più nulla. Mentre si disegna restano ricerca, mappe, 3D, SOS e posizione.
  const hideTop = !showSuggestions && (pickingHome || trackEditActive);
  // Bollini dei filtri attivi: non devono coprire ricerca, scheda traccia e pannelli (problema 32);
  // il numero sul pulsante Filtri resta visibile
  const hasFilterChips = (!!home && homeMaxKm > 0) || showFavoritesOnly || (selectedTypes.length > 0 && selectedTypes.length < 5) || filterWater || filterByTrack;
  const hideFilterChips = hideTop || mapWork || showSuggestions || isTrackSheetVisible || isLayersMenuOpen || isTrailsMenuOpen || isSportMenuOpen;
  // Una scheda del punto chiude quelle di scialpinismo e webcam
  const pointCardKey = selectedPoi && viewMode === 'map' ? `poi:${selectedPoi?.id}` : inspectedLocation ? `pt:${inspectedLocation.lat},${inspectedLocation.lng}` : '';
  useEffect(() => { if (pointCardKey) { setSkiTour(null); setWebcams(null); } }, [pointCardKey]);
  useEffect(() => { if (skiTour) setWebcams(null); }, [skiTour]);
  // Anche i menu Percorsi e Livelli: portano la colonna dei pulsanti sopra la scheda
  useEffect(() => { if (isTrailsMenuOpen || isLayersMenuOpen) { setSkiTour(null); setWebcams(null); } }, [isTrailsMenuOpen, isLayersMenuOpen]);
  const hideSide = (!showSuggestions && trackEditActive) || profileTouching || (isDrawingTour && plannerSheet);
  const hiddenCls = 'opacity-0 invisible pointer-events-none';
  // Solo i menu bloccano il tocco: il tocco che chiude un menu non cambia i pulsanti
  const menuOpen = isLayersMenuOpen || isTrailsMenuOpen || isSportMenuOpen || isSidebarOpen || !!tapChoices;
  const menuOpenRef = useRef(false);
  const lastMenuClosedAtRef = useRef(0);
  menuJustClosedRef.current = () => menuOpenRef.current || Date.now() - lastMenuClosedAtRef.current < 600;
  // Webcam (solo in prova): la scheda prende il posto delle altre in basso, un gruppo avvicina solo la mappa
  tapWebcamRef.current = pt => {
    const hit = trackEditActive ? null : webcamTapRef.current(pt);
    if (hit === 'scheda') { vibrateOnPoint(); clearInspectedLocation(); setSelectedPoi(null); setSkiTour(null); setIsTrackPanelOpen(false); }
    return !!hit;
  };
  // Pericolo valanghe acceso: un tocco sulla zona apre il bollettino. Da vicino no: il colore riempie lo schermo e ogni tocco lo aprirebbe
  tapBulletinRef.current = (lat, lng) => {
    const map = mapRef.current;
    if (!showAvalancheLayer || !map || map.getZoom() >= 12 || trackEditActive || inspectedLocation || isTrackSheetVisible) return false;
    const zone = microRegions && findMicroRegionId(microRegions, lat, lng);
    if (!zone || !currentBulletinFor(avalancheSet, zone)) return false;
    setBulletinSpot({ lat, lng });
    return true;
  };
  useEffect(() => {
    if (menuOpenRef.current && !menuOpen) lastMenuClosedAtRef.current = Date.now();
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);
  const infoOpen = useSyncExternalStore(subscribeInfo, currentInfo);
  const anyOverlayOpen =
    !!tour ||
    !!arranging ||
    !!foundOnMap.found ||
    !!infoOpen ||
    !!whatsNew ||
    isSosOpen ||
    isSettingsOpen ||
    isOfflineManagerOpen ||
    isLegendOpen ||
    !!bulletinSpot ||
    showSuggestions ||
    isWeatherPanelOpen ||
    isDetailOverlayOpen ||
    isSidebarOpen ||
    (isTrackPanelOpen && tracks.length > 0) ||
    isLayersMenuOpen ||
    isTrailsMenuOpen ||
    isSportMenuOpen ||
    isListOrderOpen ||
    offlineOpen ||
    (recorder.open && recorder.status.state !== 'none') ||
    mapWork ||
    !!inspectedLocation ||
    !!skiTour ||
    !!webcams ||
    !!selectedPoi ||
    viewMode === 'list';
  const backGuardPushedRef = useRef(false);
  const ignoreNextPopRef = useRef(false);
  const [backGuardTick, setBackGuardTick] = useState(0);
  const closeTopOverlayRef = useRef<() => boolean>(() => false);
  closeTopOverlayRef.current = () => {
    // Guida aperta: Indietro chiude solo la guida, come «Salta» (problema 33)
    if (tour) { saveSeenTourSteps(tour.steps.map(s => s.id)); setTour(null); return true; }
    // Scheda di un pulsante «i»: Indietro torna a quello che c'era sotto
    if (infoOpen) { closeInfo(); return true; }
    if (isSosOpen) { setIsSosOpen(false); return true; }
    if (permissionsOpen) { closePermissions(); return true; }
    if (whatsNew) { closeWhatsNew(); return true; }
    if (isSportMenuOpen) { setIsSportMenuOpen(false); return true; }
    if (isListOrderOpen) { setIsListOrderOpen(false); return true; }
    // Sopra il menu Mappe o le Impostazioni: Indietro torna lì
    if (isLegendOpen) { setIsLegendOpen(false); return true; }
    // Aperta dalle Impostazioni sta sopra: Indietro torna lì
    if (isOfflineManagerOpen) { setIsOfflineManagerOpen(false); return true; }
    if (arranging) { stopArranging(); return true; }
    if (isSettingsOpen) {
      // In una sotto-pagina Indietro torna all'elenco delle Impostazioni
      if (settingsPage) setSettingsPage(null); else setIsSettingsOpen(false);
      return true;
    }
    if (showSuggestions) { setShowSuggestions(false); return true; }
    if (bulletinSpot) { setBulletinSpot(null); return true; } // sta sopra al meteo e alla scheda da cui si apre
    if (isWeatherPanelOpen && weatherSearching) { setWeatherSearching(false); return true; }
    if (isWeatherPanelOpen) { setIsWeatherPanelOpen(false); return true; }
    if (isDetailOverlayOpen) {
      // Come la freccia della scheda: torna al punto precedente, se c'è
      if (poiDetailHistory.length > 0) {
        const prevPoi = poiDetailHistory[poiDetailHistory.length - 1];
        setPoiDetailHistory(prev => prev.slice(0, -1));
        setSelectedPoi(prevPoi);
        if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
      } else {
        setIsDetailPanelOpen(false);
      }
      return true;
    }
    if (isSidebarOpen) { setIsSidebarOpen(false); return true; }
    // Taglia/unisci traccia: Indietro esce prima dal lavoro, poi chiude il pannello
    if (isTrackSheetVisible && trackEditActive) { setTrackEditExitKey(k => k + 1); return true; }
    if (isTrackSheetVisible && tracks.length > 0) {
      if (isTrackPanelExpanded) setTrackSize('third');
      else setIsTrackPanelOpen(false);
      return true;
    }
    if (isLayersMenuOpen || isTrailsMenuOpen) { setIsLayersMenuOpen(false); setIsTrailsMenuOpen(false); return true; }
    if (recorder.open && recorder.status.state !== 'none') { recorder.setOpen(false); return true; }
    if (webcams) { setWebcams(null); return true; }
    if (skiTour) { setSkiTour(null); return true; }
    // Scheda del punto tenuto premuto: si chiude con la X o con Indietro (docs/regole-interazione.md)
    if (inspectedLocation) { clearInspectedLocation(); return true; }
    // Scheda del punto sulla mappa (es. scelto dalla ricerca): Indietro la chiude, non chiede di uscire (difetto 54)
    if (selectedPoi) { setSelectedPoi(null); if (viewMode === 'map') return true; }
    // Disegno del percorso: Indietro chiude il disegno (come «Fine»), non l'app
    if (pickingHome) { setPickingHome(false); return true; }
    if (offlineOpen) { setOfflineOpen(false); return true; }
    if (foundOnMap.found && viewMode === 'map' && !isDrawingTour) { foundOnMap.clear(); return true; }
    if (isDrawingTour && pickedStop) { setPickedStop(null); return true; }
    if (isDrawingTour && plannerView === 'loop' && loopShown.loops.length && !loopFolded) { setPlannerSize('low'); return true; }
    if (isDrawingTour && plannerView !== 'bar') { setPlannerView('bar'); return true; }
    if (isDrawingTour) { closePlanner(); return true; }
    if (viewMode === 'list') { setViewMode('map'); return true; }
    return false;
  };

  useEffect(() => {
    if (anyOverlayOpen && !backGuardPushedRef.current) {
      window.history.pushState({ mountproOverlay: true }, '');
      backGuardPushedRef.current = true;
    } else if (!anyOverlayOpen && backGuardPushedRef.current) {
      // Pannello chiuso dall'interfaccia: togli la voce, così il prossimo "Indietro" non va sprecato
      backGuardPushedRef.current = false;
      ignoreNextPopRef.current = true;
      window.history.back();
    }
  }, [anyOverlayOpen, backGuardTick]);

  useEffect(() => {
    const onPopState = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      if (!backGuardPushedRef.current) return;
      backGuardPushedRef.current = false;
      // Se restano pannelli aperti, l'effetto sopra rimette la voce nella cronologia
      if (closeTopOverlayRef.current()) setBackGuardTick(t => t + 1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Conferma prima di chiudere l'app con Indietro (richiesta del proprietario, 21/12/2026): evita uscite
  // per tocchi involontari. Con questo ascoltatore Capacitor non gestisce più Indietro da solo:
  // se c'è cronologia (pannelli aperti) si torna indietro come prima, altrimenti si chiede conferma.
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const exitConfirmOpenRef = useRef(false);
  exitConfirmOpenRef.current = isExitConfirmOpen;
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    import('@capacitor/app').then(({ App: NativeApp }) =>
      NativeApp.addListener('backButton', ({ canGoBack }) => {
        if (exitConfirmOpenRef.current) { setIsExitConfirmOpen(false); return; }
        // Android dice canGoBack = false se il pannello si è aperto prima di qualsiasi tocco (es. la guida all'avvio)
        if (canGoBack || backGuardPushedRef.current) window.history.back();
        else setIsExitConfirmOpen(true);
      }).then(h => {
        if (cancelled) h.remove(); else sub = h;
      }),
    ).catch(() => {});
    return () => { cancelled = true; sub?.remove(); };
  }, []);
  const confirmExitApp = () => {
    setIsExitConfirmOpen(false);
    import('@capacitor/app').then(({ App: NativeApp }) => NativeApp.minimizeApp()).catch(() => {});
  };

  // ---- Pulsanti della mappa come li ha scelti la persona (Impostazioni › Aspetto, services/layoutChoices.ts) ----
  const { layout } = userSettings, inList = viewMode === 'list', isOn = (id: MapButtonId) => ![...layout.top.off, ...layout.side.off, ...layout.corner.off].includes(id as never);
  const activeCount = selectedTypes.length + otherFilterCount({ selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterDrinkable, filterRoof, minCapacity, filterFireplace, filterFee, filterOpen, showFavoritesOnly, homeMaxKm }, !!home, filterByTrack);
  const toggle3d = () => {
    if (hasTerrainFile) { setIs3dTerrain(!is3dTerrain); return; }
    showToast('Per il 3D serve il rilievo della mappa Montagna', {
      label: 'Mappe offline',
      run: () => { setOfflineManagerTab('downloaded'); setIsOfflineManagerOpen(true); },
    });
  };
  // Un pulsante tolto torna da solo finché serve: filtri accesi, 3D acceso, menu aperto dalla Lista.
  // Col mirino (percorso, scelta della casa) la Lista non c'è: Cerca resta sempre, e la fila sotto sparisce
  const topVisible = (id: TopButton) => mapWork && (id === 'sport' || id === 'trails') ? false
    : isOn(id) || !arranging && (id === 'search' ? mapWork : id === 'filters' ? activeCount > 0 : id === 'view3d' ? is3dTerrain : id === 'sport' ? isSportMenuOpen : isTrailsMenuOpen);
  const topAt = placeTop(mapWork ? TOP_BUTTONS : layout.top.order, topVisible);
  const openMenu = isSportMenuOpen ? 'sport' : isTrailsMenuOpen ? 'trails' : null, menuOnTop = !!openMenu, menuBelow = menuOnTop && (topAt.under === openMenu || topAt.below === openMenu);
  /** Pulsanti tolti, in cima alla Lista */
  const removedButtons: MapButtonId[] = [...layout.top.order.filter(id => id !== 'search' && id !== 'filters'), 'avalanche' as const, 'weather' as const].filter(id => !isOn(id));
  const openBulletinAtCenter = () => { const c = mapRef.current?.getCenter(); if (c) avalanche.open({ lat: c.lat, lng: c.lng }); };
  const leftColumnRef = useRef<HTMLDivElement>(null), sideColumnRef = useRef<HTMLDivElement>(null);
  useColumnSlide(leftColumnRef, viewMode === 'map'); useColumnSlide(sideColumnRef, viewMode === 'map');
  /** Meteo, bollettino e scala: solo a mappa libera */
  const quietMap = !isTrackPanelOpen && !mapWork && !cardPoint;
  const scaleAt = (place: ScalePlace) => quietMap && isOn('scale') && layout.scale === place && <div data-scale={place} className="px-1"><ScaleBar mapRef={mapRef} /></div>;
  const openRemoved = (id: MapButtonId) => {
    if (id === 'weather') { void handleOpenWeatherPanel(); return; }
    if (id === 'avalanche') { openBulletinAtCenter(); return; }
    setViewMode('map');
    if (id === 'view3d') toggle3d(); else if (id === 'sport') setIsSportMenuOpen(true); else setIsTrailsMenuOpen(true);
  };
  const topButton = (id: TopButton, menuSide: 'left-0' | 'right-0') => {
    switch (id) {
      case 'search': return (
        <button type="button" data-tour="search" aria-label="Cerca" title="Cerca" onClick={openSearch} className={`relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border rounded-xl flex items-center justify-center shadow-xl transition-all shrink-0 cursor-pointer ${searchQuery ? 'border-orange-500 text-orange-400' : 'border-zinc-800 text-zinc-300 hover:text-white'}`}>
          {MAP_BUTTONS.search.icon}
        </button>
      );
      case 'view3d': return (
        <button
          type="button"
          data-tour="view3d"
          aria-label="Rilievo 3D"
          aria-pressed={is3dTerrain}
          title={is3dTerrain ? 'Torna alla mappa piatta' : 'Mostra il rilievo in 3D'}
          onClick={toggle3d}
          className={`relative w-10 h-10 sm:w-11 sm:h-11 border rounded-xl flex items-center justify-center shadow-xl text-sm font-black transition-all shrink-0 cursor-pointer ${is3dTerrain ? 'bg-orange-600 border-orange-500 text-white' : 'bg-zinc-900/95 border-zinc-800 text-zinc-300 hover:text-white'}`}
        >
          {is3dTerrain ? '2D' : '3D'}
        </button>
      );
      case 'filters': return (
        <button data-tour="filters" onClick={() => setIsSidebarOpen(true)} className={`relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border rounded-xl flex items-center justify-center shadow-xl transition-all shrink-0 cursor-pointer ${activeCount > 0 ? 'border-orange-500 text-orange-400' : 'border-zinc-800 text-zinc-300 hover:text-white'}`} title="Apri filtri">
          {MAP_BUTTONS.filters.icon}
          {activeCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-orange-600 text-white text-2xs font-bold flex items-center justify-center border border-zinc-950 shadow">
              {activeCount}
            </span>
          )}
        </button>
      );
      case 'sport': return (
        <div ref={sportMenuRef} data-tour="profile" className="relative shrink-0">
          <button aria-haspopup="menu" aria-expanded={isSportMenuOpen} onClick={() => setIsSportMenuOpen(v => !v)} className={`relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border rounded-xl flex items-center justify-center shadow-xl transition-all cursor-pointer ${isSportMenuOpen || sport.current !== 'explorer' ? 'border-orange-500 text-orange-400' : 'border-zinc-800 text-zinc-300 hover:text-white'}`} title={`Sport: ${sportName(sport, sport.current)}`}>
            {buttonIcon('sport', sport.current)}
          </button>
          {isSportMenuOpen && (
            <div data-sport-menu className={`absolute ${menuSide} top-full mt-2 w-[min(285px,calc(100vw-80px))] bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-2xl p-3.5 shadow-2xl z-[4000] max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-134px)] overflow-y-auto overscroll-contain scroll-tondo animate-in fade-in slide-in-from-top-2`}>
              <div className="flex items-center justify-between mb-3">
                <h2 className={PANEL_TITLE}>Sport</h2>
                <CloseButton label="Chiudi sport" onClick={() => setIsSportMenuOpen(false)} className="-my-2 -mr-2" />
              </div>
              <SportChoice sport={sport} onPick={chooseSport} addSports={() => { setIsSportMenuOpen(false); setIsSettingsOpen(true); setSettingsPage('profile'); }} />
            </div>
          )}
        </div>
      );
      case 'trails': return (
        <div ref={trailsMenuRef} className="relative shrink-0">
          {isTrailsMenuOpen && (
             <div className={`absolute ${menuSide} top-full mt-2 w-[min(285px,calc(100vw-80px))] max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-134px)] bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-2xl p-3.5 shadow-2xl overflow-y-auto scroll-tondo z-[4000] animate-in fade-in slide-in-from-top-2`}>
               <div className="flex items-center justify-between mb-3">
                 <h2 className={PANEL_TITLE}>Percorsi</h2>
                 <CloseButton label="Chiudi percorsi" onClick={() => setIsTrailsMenuOpen(false)} className="-my-2 -mr-2" />
               </div>
               {/* Pianifica in cima (A4.3, approvato il 21/12/2026), con Registra accanto (proprietario, 30/12/2026) */}
               <div className="mb-3 space-y-2">
                 {recorder.available && recorder.status.state === 'none' && (
                   <button type="button" data-record-start data-tour="record-start" onClick={() => { setIsTrailsMenuOpen(false); void recorder.start(); }} className="w-full py-2 px-3 bg-emerald-950/60 hover:bg-emerald-700 text-emerald-400 border border-emerald-500/50 rounded-xl text-2xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer">
                     <CircleDot size={13} className="text-emerald-400" />
                     <span>Registra l'uscita</span>
                   </button>
                 )}
                 <button
                   onClick={() => {
                     startDrawingTour();
                   }}
                   className="w-full py-2 px-3 bg-emerald-950/60 hover:bg-emerald-700 text-emerald-400 border border-emerald-500/50 rounded-xl text-2xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                 >
                   <Route size={13} className="text-emerald-400" />
                   <span>
                     Pianifica sulla mappa {tourWaypoints.length > 0 ? `(${tourWaypoints.length} tappe)` : ''}
                   </span>
                 </button>
               </div>
               <button type="button" onClick={() => { setIsTrailsMenuOpen(false); setIsSettingsOpen(true); setSettingsPage('tracks'); }} className="mb-1 flex min-h-11 w-full items-center justify-between text-left text-sm font-bold text-zinc-200 cursor-pointer">
                 I miei percorsi <ChevronRight size={18} className="shrink-0 text-zinc-500" />
               </button>
               <TrackList tracks={tracks} onShow={showTrack} onStats={openTrackStats} onToggle={toggleTrackVisibility} onRemove={removeTrack} onLoad={() => fileInputRef.current?.click()} />
               {tracks.length > 0 && (
                 <div data-near-track className="mt-3 space-y-2 border-t border-zinc-800 pt-3">
                   <Tile wide label="Filtra vicino al percorso" on={filterByTrack} onToggle={() => setFilterByTrack(!filterByTrack)} />
                   {filterByTrack && (
                     <div className="px-1">
                       <div className="mb-2 flex justify-between text-xs text-zinc-400">
                         <span>Distanza massima</span>
                         <b className="text-zinc-100">{trackBuffer < 1 ? `${trackBuffer * 1000} m` : `${fmtMax(trackBuffer)} km`}</b>
                       </div>
                       <input type="range" min="0.5" max="10" step="0.5" value={trackBuffer} onChange={(e) => setTrackBuffer(parseFloat(e.target.value))} className="h-1 w-full cursor-pointer appearance-none rounded-xl bg-zinc-800 accent-orange-500" />
                     </div>
                   )}
                 </div>
               )}
             </div>
          )}
          <button data-tour="trails" onClick={() => { const next = !isTrailsMenuOpen; setIsTrailsMenuOpen(next); if (next) setIsLayersMenuOpen(false); }} className={`w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border ${isTrailsMenuOpen || tracks.length > 0 ? 'border-orange-500 text-orange-400' : 'border-zinc-800 text-zinc-300'} rounded-xl flex items-center justify-center shadow-xl hover:text-white transition-all cursor-pointer`} title="Percorsi"> {MAP_BUTTONS.trails.icon} </button>
        </div>
      );
    }
  };
  const settingsButton = (
    <button data-tour="settings" onClick={() => setIsSettingsOpen(true)} className="relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl flex items-center justify-center shadow-xl text-zinc-300 hover:text-white transition-all shrink-0 cursor-pointer" title="Impostazioni">
      <Settings size={18}/>
      {pendingUpdate && <UpdateDot />}
    </button>
  );

  return (
    <div
      ref={appRootRef}
      className="flex flex-col h-full w-full bg-zinc-950 text-zinc-200 overflow-hidden font-sans relative"
    >
      {isExitConfirmOpen && (
        <div
          className="fixed inset-0 z-[9999] bg-black/60 flex items-center justify-center p-6"
          onClick={() => setIsExitConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Uscire da Pro Explorer?"
            className="w-full max-w-xs bg-zinc-900 border border-zinc-700 rounded-2xl p-5 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-white">Uscire da Pro Explorer?</h2>
            <p className="text-xs text-zinc-400 mt-1.5">Premi Indietro di nuovo o «Resta» per continuare.</p>
            <div className="flex gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setIsExitConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 border border-zinc-700 text-sm font-bold text-zinc-100"
              >
                Resta
              </button>
              <button
                type="button"
                onClick={confirmExitApp}
                className="flex-1 py-2.5 rounded-xl bg-orange-600 text-sm font-bold text-white"
              >
                Esci
              </button>
            </div>
          </div>
        </div>
      )}
      <style>{`
        .pulse-animation {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7);
            animation: pulse-blue 1.5s infinite cubic-bezier(0.66, 0, 0, 1);
        }
        @keyframes pulse-blue {
            to {
                box-shadow: 0 0 0 10px rgba(59, 130, 246, 0);
            }
        }
        .custom-poi-marker > div,
        .custom-poi-cluster > div,
        .inspected-point-pin > div,
        .tour-waypoint-marker > div {
            transition-property: transform, opacity, box-shadow, filter !important;
        }
        .tour-waypoint-marker > div {
            transform-origin: 0 0;
        }
        .custom-poi-marker-expanded > div {
            transition-property: opacity, box-shadow !important;
        }
      `}</style>
      
      <SideMenu {...{ home, homeMaxKm, setHomeMaxKm, openProfile: () => { setIsSidebarOpen(false); setIsSettingsOpen(true); setSettingsPage('profile'); }, exportPoisToGpx, count: shownPois.length, inList: viewMode === 'list', nearTrackKm: filterByTrack ? trackBuffer : null, clearNearTrack: () => setFilterByTrack(false), filterFee, filterFireplace, filterOpen, filterRoof, filterWater, filterDrinkable, isSidebarOpen, maxAltitude, minAltitude, minCapacity, selectedExposures, selectedTypes, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setFilterDrinkable, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef }} />

      {/* Mentre si sistema, la mappa dietro si guarda soltanto: anche per TalkBack e tastiera */}
      <main inert={!!arranging} className="flex-1 relative h-full w-full">
        {/* Header Controls (senza z-index contenitore bloccante, così Ricerca z-7000 e Tour Planner z-4500 stanno sempre sopra ai tasti laterali z-2800) */}
        <header className="absolute top-3 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 flex flex-col gap-1.5 sm:gap-2.5 pointer-events-none">
           <div data-map-row-top data-map-work={mapWork || undefined} className={`relative ${offlineOpen ? 'z-[4600]' : menuOnTop && !menuBelow ? 'z-[5600]' : 'z-[2900]'} has-[[data-search-screen]]:z-[7000] flex items-center gap-1.5 sm:gap-2 w-full max-w-lg mx-auto pointer-events-none transition-[opacity,visibility] duration-200 ${hideTop ? hiddenCls : '*:pointer-events-auto'}`}>
             <button data-tour="list" onClick={() => setViewMode(v => v === 'list' ? 'map' : 'list')} className="relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl flex items-center justify-center shadow-xl text-zinc-300 hover:text-white transition-all shrink-0 cursor-pointer" title={viewMode === 'list' ? 'Passa alla Mappa' : 'Passa alla Lista'}> {viewMode === 'list' ? <MapIcon size={19}/> : <List size={19}/>} {pendingUpdate && viewMode === 'map' && <UpdateDot />} </button>
             {inList ? topButton('search', 'left-0') : topAt.next && topButton(topAt.next, 'left-0')}
             {/* In mezzo alla prima fila quello che cambia la mappa: senza rete e filtri attivi (proprietario, 31/12/2026). Alto come un pulsante: se vanno a capo non spostano la fila sotto */}
             <div data-map-state className="pointer-events-none! relative flex h-10 min-w-0 flex-1 items-start justify-center gap-1.5">
               {isOffline && <OfflineTag small={hasFilterChips && !hideFilterChips} open={offlineOpen} setOpen={setOfflineOpen} forced={!userSettings.forceOfflineMode && !userSettings.lowPower ? null : userSettings.lowPower ? 'lowPower' : 'offline'} mapMissing={mapMissing && !useSavedAreas} hasTrails={!!outdoorInfo.trails && !outdoorInfo.trails.damaged} weatherAt={savedWeatherAt} onMaps={() => { setOfflineOpen(false); setIsOfflineManagerOpen(true); }} />}
               {hasFilterChips && !(isOffline && hideFilterChips) && <div className={`flex min-w-0 flex-wrap justify-center gap-1.5 pt-1.5 animate-in fade-in slide-in-from-top-2 pointer-events-none *:pointer-events-auto transition-[opacity,visibility] duration-200 ${hideFilterChips ? hiddenCls : ''}`}>
             {home && homeMaxKm > 0 && (
               <button onClick={() => setHomeMaxKm(0)} aria-label="Togli il filtro distanza da casa" className="h-7 px-2.5 bg-orange-600 shadow-md rounded-full text-white text-2xs font-bold border border-orange-500 cursor-pointer">{homeMaxKm} km da casa</button>
             )}
             {showFavoritesOnly && (
               <button onClick={() => setShowFavoritesOnly(false)} className="w-7 h-7 bg-red-600/95 hover:bg-red-500 shadow-md rounded-full text-white border border-red-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95" title="Solo preferiti (tocca per rimuovere)">
                 <Heart size={13} className="fill-white"/>
               </button>
             )} 
             {selectedTypes.length > 0 && selectedTypes.length < 5 && (
                selectedTypes.map(st => (
                  <button 
                    key={st} 
                    onClick={() => toggleType(st)}
                    className="w-7 h-7 bg-orange-600 hover:bg-orange-500 shadow-md rounded-full text-white border border-orange-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    title={`${st} (tocca per rimuovere)`}
                  >
                     <KindIcon kind={KIND_OF_TYPE[st]} size={13} />
                  </button>
                ))
             )}
             {filterWater && (
               <button onClick={() => setFilterWater(false)} className="w-7 h-7 bg-blue-600/95 hover:bg-blue-500 shadow-md rounded-full text-white border border-blue-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95" title="Acqua potabile vicina (tocca per rimuovere)">
                 <Droplets size={13}/>
               </button>
             )} 
             {filterByTrack && (
               <button onClick={() => setFilterByTrack(false)} className="w-7 h-7 bg-purple-600/95 hover:bg-purple-500 shadow-md rounded-full text-white border border-purple-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95" title="Sul percorso GPX (tocca per rimuovere)">
                 <Route size={13}/>
               </button>
             )} 
               </div>}
             </div>

             {/* --- VISTA RICERCA A SCHERMO INTERO STILE OSMAND --- */}
             <SearchOverlay {...{ activeSuggestionIndex, allPois, clearRecentSearches, enrichPoiWithOsmAndMeta, favorites, fullScreenSearchInputRef, handleGlobalSearch, handleSuggestionClick, isGlobalSearching, isRemoteAutocompleteLoading, mapRef, mapViewState, recentSearchPois, searchCategoryFilter, searchOsmSubkindFilter, searchQuery, searchSortMode, searchSuggestions, searchFrom, setActiveSuggestionIndex, setSearchOsmSubkindFilter, setSearchQuery, setSearchSortMode, setShowSuggestions, setViewMode, showSuggestions, toggleWaypointInTour, tourWaypoints, userLocation, showOnMap: foundOnMap.show }} />
             {inList ? settingsButton : topAt.inner && topButton(topAt.inner, 'right-0')}
             {inList ? topButton('filters', 'right-0') : topAt.corner && topButton(topAt.corner, 'right-0')}
          </div>
          {/* Seconda fila: un pulsante sotto la Lista e uno sotto l'angolo a destra (di partenza Sport e Percorsi, scelta del proprietario, 30/12/2026) */}
          <div data-map-row className={`relative ${menuBelow ? 'z-[5600]' : 'z-[2900]'} mx-auto flex w-full max-w-lg items-start gap-1.5 pointer-events-none ${mapWork ? 'hidden' : ''}`}>
             {!inList && topAt.under && <div className={`shrink-0 pointer-events-auto ${hideTop ? hiddenCls : ''}`}>{topButton(topAt.under, 'left-0')}</div>}
             {!inList && topAt.below && <div className={`ml-auto shrink-0 pointer-events-auto ${hideSide ? hiddenCls : ''}`}>{topButton(topAt.below, 'right-0')}</div>}
          </div>

          {foundOnMap.found && viewMode === 'map' && <div className="relative z-[2900] flex justify-center pointer-events-none"><FoundChip label={foundOnMap.found.label} kind={foundOnMap.found.kind} onClose={foundOnMap.clear} /></div>}

          {isSearchingArea && viewMode === 'map' && (
            <div className="relative z-[2900] flex justify-center pointer-events-none animate-in fade-in slide-in-from-top-1">
              <span className="px-3 py-1 bg-zinc-900/95 backdrop-blur shadow-xl rounded-full text-2xs font-bold text-orange-400 border border-orange-500/50 flex items-center gap-2">
                <Loader2 size={12} className="animate-spin"/> Aggiorno mappa...
              </span>
            </div>
          )}

          {pickingTargetOrigin && viewMode === 'map' && (
            <div className="relative z-[2900] pointer-events-auto mx-auto bg-cyan-950/95 backdrop-blur-md border border-cyan-400/70 rounded-full px-3.5 py-1.5 shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-2">
              <Compass size={14} className="text-cyan-400 animate-pulse shrink-0" />
              <span className="text-2xs font-bold text-cyan-100">
                Tocca un altro punto sulla mappa per puntarlo
              </span>
              <button
                type="button"
                onClick={() => setPickingTargetOrigin(null)}
                className="px-2 py-0.5 rounded-full bg-zinc-900/80 hover:bg-zinc-800 text-2xs font-bold text-zinc-300 hover:text-white border border-zinc-700 cursor-pointer"
              >
                Annulla
              </button>
            </div>
          )}

          {recorder.status.state !== 'none' && !isDrawingTour && (
            <RecordCard numbers={shown(layout.record)} status={recorder.status} open={recorder.open} setOpen={recorder.setOpen} pace={walkSpeeds} saving={recorder.saving} onCommand={recorder.command} onSave={recorder.save} onDiscard={recorder.discard} />
          )}

          {/* --- [MODULAR FEATURE 4] TACTICAL COMPASS & TARGET LOCK HUD PILL --- */}
          {!isDrawingTour && <TargetLockCard {...{ currentStatsTrack, inspectedLocation, mapRef, mapViewState, setTargetLock, showToast, targetLock, userHeading, userLocation, userSettings }} />}

          {/* Percorso cominciato e non salvato: una riga per riprenderlo */}
          {!isDrawingTour && !pickingHome && !isTrackPanelOpen && <PlannerPill stops={tourWaypoints} loop={tourLoopBack} route={computedTourRoute} computing={isComputingTour} onOpen={startDrawingTour} onClear={clearTourPlanner} />}
        </header>

        {/* Lista e mappa: la mappa resta sempre caricata (solo nascosta) per tornarci all'istante */}
        {viewMode === 'list' && (
          <PoiList
            key={isMapReady ? 'pronta' : 'attesa'} // se l'app parte dalla Lista, la zona della mappa si sa solo quando è pronta
            top={<RemovedButtons ids={removedButtons} sport={sport.current} onOpen={openRemoved} />}
            pois={listPois}
            position={userLocation}
            center={mapViewState.current.center}
            mapShape={() => mapView(mapRef.current)}
            first={listFirst}
            firstAt={listRequest?.at}
            orderOpen={isListOrderOpen}
            setOrderOpen={setIsListOrderOpen}
            anyType={!selectedTypes.length}
            favorites={favorites}
            highlightedId={highlightedPoiId}
            onOpen={p => { setSelectedPoi(p); setIsDetailPanelOpen(true); }}
            toggleFavorite={toggleFavorite}
            openFilters={() => setIsSidebarOpen(true)}
          />
        )}
        {(
          <div ref={mapOuterWrapperRef} className={`h-full w-full overflow-hidden bg-zinc-950 ${viewMode === 'map' ? 'relative' : isMapReady ? 'hidden' : 'invisible absolute inset-0'}`}>
             {/* Mappa MapLibre: ruota e si inclina da sola, le icone restano dritte. Posizione nello stile in linea:
                 la classe maplibregl-map imposterebbe position: relative e altezza zero.
                 zIndex 0 chiude le icone della mappa dentro la mappa: senza, quelle con z-index alto
                 finirebbero sopra i pannelli dell'app */}
             <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0, zIndex: 0 }} />
             {viewMode === 'map' && (
                 <div ref={leftColumnRef} data-map-left data-at={mirrored ? 'right' : 'left'} data-map-work={mapWork || undefined} style={mapWork && crossPos && !cardPoint ? { bottom: rootRect().bottom - crossPos.barTop + 10 } : undefined} className={`absolute ${mirrored ? AT_RIGHT : atLeft} z-[2800] flex flex-col gap-2 transition-[opacity,visibility,left,right] duration-300 pointer-events-none ${isTrackPanelOpen && tracks.length > 0 && !isTrackPanelExpanded ? (trackSize === 'low' ? 'bottom-[76px]' : 'bottom-[calc(var(--scheda-traccia)+12px)]') : aboveCard || (weatherOverlayActive ? 'bottom-[190px]' : 'bottom-3 sm:bottom-6')}`}>
                   {/* In cima alla colonna: dove il bollettino non c'è, gli altri non si spostano */}
                   {quietMap && isOn('avalanche') && <AvalancheButton mapRef={mapRef} avalanche={avalanche} always={!!arranging} />}
                   {!isDrawingTour && (
            <button
              type="button"
              onClick={() => setIsSosOpen(true)}
              data-tour="sos"
              className={`pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 bg-red-600 border border-red-400/70 rounded-2xl flex items-center justify-center shadow-lg active:bg-red-700 text-white text-2xs font-black tracking-wide cursor-pointer ${hideSide ? hiddenCls : ''}`}
              title="Emergenza: chiama 112 e invia la posizione"
              aria-label="Emergenza SOS"
            >
              SOS
            </button>
                   )}
                   {!isTrackPanelOpen && !mapWork && (<div className={`flex items-end gap-5 ${mirrored ? 'flex-row-reverse' : ''}`}>
                   {/* Senza rete il numero di prima sembrerebbe attuale: il pannello mostra la previsione salvata con la sua data */}
                   {(isOffline || arranging) && !cardPoint && isOn('weather') && (
                     <button type="button" data-tour="weather-chip" onClick={() => handleOpenWeatherPanel()} className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 px-3 text-left shadow-2xl">
                       <span><span className="block text-xs font-bold leading-tight text-zinc-300">Meteo</span><span className="block text-2xs leading-tight text-zinc-400">{arranging && !isOffline ? 'al centro' : savedWeatherAt === null ? 'non salvato qui' : `salvato ${agoText(savedWeatherAt)}`}</span></span>
                     </button>
                   )}
                   {centerWeather && !isOffline && !arranging && !cardPoint && isOn('weather') && (
                     <div data-tour="weather-chip" onClick={() => handleOpenWeatherPanel()} className="pointer-events-auto bg-zinc-900/90 border border-zinc-700/50 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 cursor-pointer hover:bg-zinc-800 transition-all duration-300 group">
                         <div className="bg-zinc-800 rounded-xl p-1.5 flex items-center justify-center group-hover:bg-zinc-700 transition-colors"> {getWeatherIcon(centerWeather.code, isNightAtCenter())} </div>
                         <div> <div className="text-xs font-bold text-white leading-none mb-0.5">{Math.round(centerWeather.temp)}°C</div> <div className="text-2xs text-blue-400 font-bold flex items-center gap-1"> <Droplets size={10} className="fill-blue-400"/> {centerWeather.humidity}% </div> </div>
                     </div>
                   )}
                   {/* Fonti della mappa e, se scelta qui, la scala */}
                   <div className={`flex flex-col gap-1 ${mirrored ? 'items-end' : 'items-start'}`}>
                   <div
                     ref={(el) => {
                       attributionSlotRef.current = el;
                       if (el && attributionElRef.current && attributionElRef.current.parentElement !== el) {
                         el.appendChild(attributionElRef.current);
                       }
                     }}
                     className="pointer-events-auto max-w-[60vw] empty:hidden"
                   />
                   {scaleAt('beside')}
                   </div>
                   </div>)}
                   {scaleAt('under')}
                 </div>
             )}

             {/* Inspected Arbitrary Map Point Card - Minimale di default con espansione (z-3600 sempre sopra i tasti a destra z-2800); nascosta mentre è aperta la ricerca, che altrimenti copre */}
             <InspectedPointCard {...{ walkSpeeds, gpxPoint, point: cardPoint, poi: selectedPoi, mobileOperator: userSettings.mobileOperator, avalanche, handleOpenWeatherPanel, handleSaveWaypointFromPoint, inspectedSwipeRef, isInspectedExpanded, pickingTargetOrigin, setIsInspectedExpanded, setPickingTargetOrigin, showToast, toggleFavorite, toggleTarget, weatherOverlayActive }}
               planning={isDrawingTour}
               toggleWaypointInTour={(wp: TourWaypoint) => { toggleWaypointInTour(wp); if (isDrawingTour) closePointCard(); }}
               onClose={closePointCard}
               openDetails={() => setIsDetailPanelOpen(true)}
               isFavorite={!!selectedPoi && favorites.has(selectedPoi.id)}
               isTarget={!!selectedPoi && targetLock?.id === selectedPoi.id}
               isInRoute={id => tourWaypoints.some(w => w.id === id)}
             />
          </div>
        )}

        {viewMode === 'map' && (
          <React.Suspense fallback={null}>
            <MapsSheet
              {...{ mobileOperator: userSettings.mobileOperator, mapRef, isMapReady, styleEpoch, mapStyle, setMapStyle, outdoorArchive, satelliteContent, setSatelliteContent, winterContent, setWinterContent, showContours, setShowContours, showSlopeAngles, setShowSlopeAngles, showAspect, setShowAspect, weatherOverlayActive, setWeatherOverlayActive, showAvalancheLayer, setShowAvalancheLayer, avalancheSet, avalancheLoading, avalancheError, refreshAvalanche, showToast, skiTour, setSkiTour, webcams, setWebcams, webcamTapRef }}
              open={isLayersMenuOpen}
              setOpen={setIsLayersMenuOpen}
              onView={setMapsView}
              prefsEpoch={mapsPrefsEpoch}
              openLegend={() => setIsLegendOpen(true)}
              askOutdoor={() => {
                setIsLayersMenuOpen(false); // sta sopra a tutte le pagine: ne coprirebbe la parte bassa (difetto 151)
                showToast('Senza rete la mappa Montagna serve sul telefono: scaricala o importala');
                setOfflineManagerTab('downloaded');
                setIsOfflineManagerOpen(true);
              }}
              bulletinAtCenter={() => {
                const c = mapRef.current?.getCenter();
                if (c) avalanche.open({ lat: c.lat, lng: c.lng, point: true });
              }}
            />
          </React.Suspense>
        )}

        {/* Floating Radar Player Bar */}
        <WeatherMapStrip visible={viewMode === 'map' && weatherOverlayActive && !isTrackPanelOpen && !isDrawingTour} {...radar} onClose={() => setWeatherOverlayActive(false)} />

        {viewMode === 'map' && (
          <div ref={sideColumnRef} data-map-side data-at={mirrored ? 'left' : 'right'} data-sopra-traccia={(isTrackPanelOpen && tracks.length > 0 && !isTrackPanelExpanded) || undefined} data-map-work={mapWork || undefined} style={mapWork && crossPos && !cardPoint ? { bottom: rootRect().bottom - crossPos.barTop + 10 } : undefined} className={`absolute ${mirrored ? atLeft : AT_RIGHT} ${isLayersMenuOpen ? 'z-[4600]' : 'z-[2800]'} flex flex-col gap-2 sm:gap-3 pointer-events-none transition-[opacity,visibility,left,right] duration-300 ${hideSide ? hiddenCls : ''} ${isTrackPanelOpen && tracks.length > 0 && !isTrackPanelExpanded ? (trackSize === 'low' ? 'bottom-[76px]' : 'bottom-[calc(var(--scheda-traccia)+12px)]') : customAreaSelecting ? 'bottom-[215px]' : aboveCard || (weatherOverlayActive ? 'bottom-[190px]' : 'bottom-3 sm:bottom-6')}`}>
                   {/* Bussola, in cima alla colonna (scelta del proprietario, 30/12/2026): appare quando la mappa è ruotata e riporta il Nord in alto con animazione fluida */}
                   {Math.abs(mapBearing % 360) > 0.5 && (
                     <button
                       onClick={resetMapNorth}
                       className="pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900/95 border border-orange-500/50 rounded-2xl flex flex-col items-center justify-center shadow-2xl hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer animate-in zoom-in-90 fade-in duration-150 relative group"
                       title="Riporta la mappa con il Nord in alto (0°)"
                     >
                       <div
                         ref={compassNeedleRef}
                         style={{ transform: `rotate(${visualBearingRef.current}deg)` }}
                         className="w-7 h-7 flex items-center justify-center will-change-transform"
                       >
                         <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                           {/* Ago Nord (Rosso) */}
                           <polygon points="12,2 15.5,12 8.5,12" fill="#ef4444" />
                           {/* Ago Sud (Bianco/Grigio) */}
                           <polygon points="12,22 15.5,12 8.5,12" fill="#e4e4e7" />
                           <circle cx="12" cy="12" r="2" fill="#18181b" stroke="#ffffff" strokeWidth="1" />
                         </svg>
                       </div>
                       <span
                         ref={compassDegTextRef}
                         className="text-2xs font-mono font-bold text-orange-400 leading-none -mt-0.5"
                       >
                         {Math.round((mapBearing % 360 + 360) % 360)}°
                       </span>
                     </button>
                   )}
             
             {shown(layout.side).map(id => (
              <React.Fragment key={id}>
                {id === 'layers' ? (
                  <div ref={layersMenuRef} className="pointer-events-auto relative">
                    <button data-tour="layers" onClick={() => { const next = !isLayersMenuOpen; setIsLayersMenuOpen(next); if (next) setIsTrailsMenuOpen(false); }} className={`w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isLayersMenuOpen ? 'border-orange-500 text-orange-400' : 'border-zinc-700 text-zinc-300'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all cursor-pointer`} title="Mappa e Livelli"> {MAP_BUTTONS.layers.icon} </button>
                  </div>
                ) : id === 'locate' ? (
                  <button data-tour="locate" onClick={handleLocateUser} className={`pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isLocating ? 'border-orange-500' : 'border-zinc-700'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all text-zinc-200 cursor-pointer`} title="La mia posizione">
                      {isLocating ? <Loader2 size={21} className="animate-spin text-orange-400"/> : <Locate size={21} className={userLocation ? "text-blue-500 fill-blue-500/20" : ""} />}
                  </button>
                ) : (
                  <div data-zoom className="pointer-events-auto flex flex-col rounded-2xl overflow-hidden shadow-lg border border-zinc-700 bg-zinc-900">
                     <button onClick={handleZoomIn} className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-zinc-800 active:bg-zinc-700 transition-colors text-zinc-200 border-b border-zinc-800 cursor-pointer" title="Ingrandisci"><Plus size={21} /></button>
                     <button onClick={handleZoomOut} className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-zinc-800 active:bg-zinc-700 transition-colors text-zinc-200 cursor-pointer" title="Riduci"><Minus size={21} /></button>
                  </div>
                )}
              </React.Fragment>
             ))}
             {scaleAt('across')}
          </div>
        )}
      </main>

      {viewMode === 'map' && showOutdoorUpdateBanner && !isOfflineManagerOpen && !isDrawingTour && !arranging && (
        <div className="fixed left-3 right-3 top-[124px] z-[3500] mx-auto max-w-sm rounded-2xl border border-orange-500/50 bg-zinc-900/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-2.5">
            <RefreshCw size={16} className="mt-0.5 shrink-0 text-orange-400" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-zinc-100">{outdoorDamaged ? 'Mappa danneggiata sul telefono' : 'Mappa aggiornata disponibile'}</div>
              <div className="text-2xs text-zinc-400">
                {outdoorDamaged ? 'File incompleto, da scaricare di nuovo: ' : 'Nuovi punti e dati per '}{[...outdoorStaleKinds.map(k => OUTDOOR_KIND_LABELS[k].split(' (')[0].toLowerCase()), ...MAP_ZONES.filter(z => outdoorInfo.zones?.[z.id]?.stale).map(z => z.name)].join(', ')}. {formatBytes(outdoorUpdateBytes)}, meglio in Wi-Fi e con almeno {String(freeSpaceGB(outdoorUpdateBytes)).replace('.', ',')} GB liberi.
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => { setIsOfflineManagerOpen(true); }}
                  className="rounded-xl bg-orange-600 px-3 py-1.5 text-xs font-bold text-white active:bg-orange-500"
                >
                  {outdoorDamaged ? 'Riscarica' : 'Aggiorna'}
                </button>
                <button type="button" onClick={dismissOutdoorUpdate} className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 active:bg-zinc-700">
                  Più tardi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pickingHome && <HomeBar onConfirm={confirmHome} onCancel={() => setPickingHome(false)} />}
      {mapWork && viewMode === 'map' && crossPos && !plannerSheet && !loopFolded && !cardPoint && (() => {
        // Mirino fisso al centro della mappa visibile: con i guanti si sposta la mappa e si preme «Aggiungi»
        return (
          <div
            className="pointer-events-none fixed z-[3550] -translate-x-1/2 -translate-y-1/2"
            style={{ left: crossPos.x - rootRect().left, top: crossPos.y - rootRect().top }}
          >
            <div className="relative h-10 w-10">
              <div className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              <div className="absolute top-1/2 left-0 h-[2px] w-full -translate-y-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-500" />
            </div>
          </div>
        );
      })()}

      {isDrawingTour && viewMode === 'map' && (
        <PlannerBar
          view={plannerView} setView={v => { setPlannerView(v); setPickedStop(null); }} size={plannerSize} setSize={setPlannerSize} aside={!!cardPoint}
          stops={tourWaypoints} loop={tourLoopBack} route={computedTourRoute} computing={isComputingTour}
          profile={tourProfile} setProfile={setTourProfile} straight={drawStraight} setStraight={setDrawStraight} pace={tourPace} setPace={setTourPace}
          canUndo={tourHistoryLen > 0} place={drawPlace} onAddPlace={addDrawPlace} onDropPlace={() => setDrawPlace(null)}
          picked={pickedStop && tourWaypoints.some(w => w.id === pickedStop) ? tourWaypoints.findIndex(w => w.id === pickedStop) : null} onDropPick={() => setPickedStop(null)}
          onAddAtCross={() => {
            const r = mapRef.current?.getContainer().getBoundingClientRect();
            if (r && crossPos) addStopAtRef.current(new maplibregl.Point(crossPos.x - r.left, crossPos.y - r.top), false);
          }}
          onUndo={undoTourEdit} onReverse={reverseTourWaypoints} onOutAndBack={outAndBackTour} onToggleLoop={() => setTourLoopBack(v => !v)}
          onProposeLoop={openLoopFinder}
          loopFound={loopShown.loops.length > 0}
          loopFinder={(area, areaStyle) => {
            if (!loopStart) return null;
            // La partenza è la prima tappa com'è adesso: si può spostare anche col pannello aperto; cambiate le tappe si ricomincia
            const { via, dropped } = loopVia(tourWaypoints), start = tourWaypoints[0] ?? loopStart;
            return <LoopFinder area={area} areaStyle={areaStyle} size={plannerSize} onSize={setPlannerSize} tapped={loopTapped} key={tourWaypoints.map(w => `${w.id}:${w.lat.toFixed(5)},${w.lng.toFixed(5)}`).join('|')} pois={allPois} favorites={favorites} onProfilePoint={showProfilePointOnMap} from={start.name} start={start} through={via.map(w => w.name)} dropped={dropped}
              onPreview={(loops, selected) => setLoopShown({ loops, selected })}
              onSearch={async (form, skip) => {
                // Di più giorni ci si ferma già nei rifugi: restano da preferire le cime
                const prefer = await loopWishes(start, form.peaks, form.huts && form.days === 1, form.days), beds = form.days > 1 ? bedsFrom(allPois, form.sleep) : [];
                return searchLoops(async skipped => {
                  const a = await generateLoopsOffline(loopRequest(form, [start.lat, start.lng], via.map(w => [w.lat, w.lng]), tourPace, prefer, skipped, beds, via.map(w => !!w.night)), at => fetchAltitudeForCoordinate(at.lat, at.lng));
                  if (a === 'no-network') return null;
                  // Stesso calcolo del pianificatore: i numeri qui sono quelli che si ritrovano dopo «Usa questo»
                  const loops: ShownLoop[] = await Promise.all(a.loops.map(async l => {
                    const r = await computeHikingTourRoute(loopStops(l, tourWaypoints, s => ({ ...s, altitude: null }), 'prova'), true, l.profile, tourPace).catch(() => null);
                    return r?.routingSource === 'offline_trails' ? { ...asPlanned(l, form, r.stats, r.legs), route: r } : l;
                  }));
                  return { ...a, loops };
                }, (l: ShownLoop) => !form.limitEle || !l.route || !!l.route.profileUnknown || l.route.stats.maxElevation <= form.maxEle, skip);
              }}
              onUse={l => {
                const before = { stops: tourWaypoints, loop: tourLoopBack, profile: tourProfile };
                setTourWaypoints(loopStops(l, tourWaypoints, s => ({ ...s, altitude: null }), Date.now().toString(36)));
                setTourLoopBack(true); setTourProfile(l.profile); setLoopShown({ loops: [], selected: 0 });
                viewBeforeSheetRef.current = null; setPlannerView('bar'); fitUsedLoop(l.coords);
                showToast(l.days ? `${l.days.length} giorni pronti: orari e notti in «Dettagli»` : l.profile === tourProfile ? 'Giro pronto: puoi spostare le tappe' : `Giro pronto, con i sentieri «${l.profile === 'alpine' ? 'Alpinismo' : 'Escursionismo'}»`, { label: 'Annulla', run: () => { setTourWaypoints(before.stops); setTourLoopBack(before.loop); setTourProfile(before.profile); } });
              }} />;
          }}
          onStartHere={userLocation && !tourWaypoints.some(w => w.id === 'gps-origin') ? startTourHere : undefined}
          onClear={clearTourPlanner} onExport={exportPlannedTourToGpx} onSave={promoteTourToActiveTrack} onClose={closePlanner} onSearch={openSearch}
          onMove={moveTourWaypoint} onRemove={removeTourWaypointAt} onToggleStraight={toggleLegStraight}
          onShow={w => { viewBeforeSheetRef.current = null; setPlannerView('bar'); centerAtCrossRef.current(w.lat, w.lng, toMapZoom(14)); }}
          onProfilePoint={showProfilePointOnMap}
          onNight={sleepAtStop} pois={allPois} favorites={favorites}
          details={{
            date: planDeparture.date, time: planDeparture.time, offline: isOffline, avalanche,
            onDate: date => setPlanDeparture(d => ({ ...d, date, chosen: true })), onTime: time => setPlanDeparture(d => ({ ...d, time, chosen: true })),
            onSleep: sleepAtHut, onMorning: setMorning,
            onShowPlace: at => { viewBeforeSheetRef.current = null; setPlannerView('bar'); centerAtCrossRef.current(at.lat, at.lng, toMapZoom(14)); },
          }}
        />
      )}

      {permissionsOpen && !isSosOpen && <PermissionWelcome onClose={closePermissions} />}
      {whatsNew && !isSosOpen && <WhatsNew releases={whatsNew} onClose={() => closeWhatsNew()} onShowAll={() => closeWhatsNew('all')}
        onShowGuide={newsTourSteps(whatsNew.map(r => r.version)).length ? () => closeWhatsNew('guide') : undefined} />}
      <InfoSheet />
      {tour && <AppTour steps={tour.steps} isNews={tour.isNews} more={newsTour.length > 0}
        onClose={completed => { setTour(null); if (completed) showNextNews(newsTour); else setNewsTour([]); }} />}

      {tapChoices && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 px-6" onClick={() => setTapChoices(null)}>
          {/* select-none: la lista nasce sotto il dito che tiene premuto, e Android selezionerebbe la parola aprendo «Copia» */}
          <div data-tap-choices className="w-full max-w-sm select-none overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-zinc-800 pl-4 pr-1">
              <h2 className={PANEL_TITLE}>Quale vuoi aprire?</h2>
              <CloseButton label="Chiudi lista" onClick={() => setTapChoices(null)} />
            </div>
            {tapChoices.map(c => {
              const color = c.kind === 'rifugio' ? 'text-red-400' : c.kind === 'bivacco' ? 'text-orange-400'
                : ['drinking', 'fountain', 'water', 'spring'].includes(c.kind) ? 'text-sky-400' : c.kind === 'camp' ? 'text-emerald-400'
                : c.kind === 'path' || c.kind === 'ferrata' ? 'text-rose-400' : c.kind === 'peak' || c.kind === 'saddle' ? 'text-amber-500' : 'text-zinc-400';
              return (
                <button
                  key={c.key}
                  className="flex w-full items-center gap-3 border-b border-zinc-800 px-4 py-3 text-left last:border-b-0 active:bg-zinc-800"
                  onClick={() => { setTapChoices(null); c.pick(); }}
                >
                  <KindIcon kind={c.kind} className={color} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-zinc-100">{c.label}</span>
                    <span className="block truncate text-xs text-zinc-400">{c.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isSosOpen && (
        <SosSheet
          onClose={() => setIsSosOpen(false)}
          settings={userSettings}
          shelters={allPois
            .filter(p => p.type === POIType.BIVOUAC || p.type === POIType.REFUGE)
            .map(p => ({ name: p.name, type: p.type, lat: p.coordinates.lat, lng: p.coordinates.lng }))}
          lastKnown={userLocation ? { lat: userLocation.lat, lng: userLocation.lng } : null}
          mapCenter={mapRef.current ? { lat: mapRef.current.getCenter().lat, lng: mapRef.current.getCenter().lng } : mapViewState.current.center}
          showToast={showToast}
        />
      )}

      {apkUpdate && !apkUpdateDismissed && (
        <div className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+124px)] z-[8500] sm:left-auto sm:w-96 bg-zinc-900/95 backdrop-blur border border-emerald-500/50 rounded-2xl shadow-2xl p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Nuova versione {apkUpdate.versionName}</div>
            <div className="text-2xs text-zinc-400 leading-snug">
              {apkUpdateProgress === undefined
                ? 'Si installa sopra questa: mappa e dati restano.'
                : apkUpdateProgress === null
                ? 'Scarico...'
                : `Scarico... ${Math.round(apkUpdateProgress * 100)}%`}
            </div>
          </div>
          <button
            type="button"
            disabled={apkUpdateProgress !== undefined}
            onClick={() => void installApk(apkUpdate.url)}
            className="px-3 py-2 rounded-xl bg-emerald-600 active:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
          >
            Aggiorna
          </button>
          <CloseButton label="Più tardi" onClick={() => setApkUpdateDismissed(true)} className="-my-1 -ml-2 -mr-2" />
        </div>
      )}

      {webUpdateReady && !webUpdateLater && (!apkUpdate || apkUpdateDismissed) && (
        <div className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+124px)] z-[8500] sm:left-auto sm:w-96 bg-zinc-900/95 backdrop-blur border border-emerald-500/50 rounded-2xl shadow-2xl p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Aggiornamento {webUpdateReady.version} pronto</div>
            <div className="text-2xs text-zinc-400 leading-snug">Si attiva solo quando lo decidi tu. Con la X lo ritrovi in Impostazioni, Informazioni.</div>
          </div>
          <button
            type="button"
            onClick={() => {
              // Difetto 58: a volte il primo tocco non riavvia. Se dopo 2,5 s l'app è ancora qui, riprova una volta.
              const id = webUpdateReady.id;
              const fail = (err: unknown) => {
                console.warn('Aggiornamento:', err);
                showToast('Non riesco ad attivarlo ora: riprova tra poco.');
              };
              applyWebUpdateNow(id).catch(fail);
              window.setTimeout(() => { applyWebUpdateNow(id).catch(fail); }, 2500);
            }}
            className="px-3 py-2 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Riavvia ora
          </button>
          <CloseButton label="Più tardi" onClick={() => { updateLater(webUpdateReady.version); setWebUpdateLater(true); }} className="-my-1 -ml-2 -mr-2" />
        </div>
      )}

      {/* Hidden File Input for GPX Upload */}
      <input type="file" ref={fileInputRef} accept=".gpx" className="hidden" onChange={handleGpxUpload} />

      {/* GPX TRACK PANEL */}
      <TrackPanel selectedPoiId={selectedPoi?.id} numbersChoice={layout.track} recorder={recorder} {...{ walkSpeeds, gpxWeatherError, mobileOperator: userSettings.mobileOperator, gpxWeatherDepartureDate, gpxWeatherDepartureTime, exportTrack, setRoutePinIds, allPois, isMapReady, favorites, openPoiCardRef, pairTrackIndex, setPairTrackIndex, setProfileTouching, trackEditActive, trackEditBar, centerOnTrack, currentStatsTrack, fileInputRef, focusedTrackId, gpxTrailAnalysis, gpxWeatherWatch, hoveredTrackIndex, isLoadingGpxWeather, isLoadingTrailAnalysis, isOffline, isTrackPanelExpanded, isTrackPanelOpen: isTrackSheetVisible, mapRef, runGpxTrailAnalysis, setFocusedTrackId, setGpxWeatherDepartureDate, setGpxWeatherDepartureTime, setHoveredTrackIndex, trackSize, setTrackSize, setIsTrackPanelOpen, tracks }} />
      
      {/* --- [LOCKED FEATURE] DETAIL PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      <PoiDetailPanel {...{ avalanche, gpxPoint, mobileOperator: userSettings.mobileOperator, detailPanelRef, detailScrollRef, exportPoisToGpx, favorites, geoAnalysis, handleShowInList, handleShowOnMap, isDetailPanelOpen, isLoadingAnalysis, nearestWaterSources, poiDetailHistory, retryAnalysis: () => setAnalysisTry(n => n + 1), saveUserNote, selectedPoi, setIsDetailPanelOpen, setPoiDetailHistory, setSelectedPoi, setUserNoteDraft, setViewMode, targetLock, toggleFavorite, toggleTarget, toggleWaypointInTour, tourWaypoints, userNoteDraft }} />

      {/* --- [LOCKED FEATURE] WEATHER PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      {bulletinSpot && <AvalanchePage key={`${bulletinSpot.lat},${bulletinSpot.lng}`} avalanche={avalanche} spot={bulletinSpot} onClose={() => setBulletinSpot(null)} />}
      <WeatherPanel {...{ avalanche, areaWeatherInfo, isLoadingAreaWeather, isWeatherPanelOpen, mapRef, setIsWeatherPanelOpen, weatherTarget, handleOpenWeatherPanel, weatherSearching, setWeatherSearching }} />


      {/* --- [MODULAR FEATURE 5] MIRINO INTERATTIVO SELEZIONE RIQUADRO AREA PERSONALIZZATA (STILE OSMAND / KOMOOT) --- */}
      <CustomAreaPicker {...{ activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, customAreaSelecting, downloadMapArea, isDownloading, isOffline, offlineDownloadStyle, setCustomAreaNameDraft, setCustomAreaSelecting, setIsOfflineManagerOpen, setMapStyle, setOfflineDownloadStyle, viewMode }} />

      {/* Banner compatto su Mappa quando un download continua in background fuori dalla pagina Mappe Offline */}
      {!isOfflineManagerOpen && !customAreaSelecting && !arranging && activeDownloadProgress && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[420px] z-[6500] bg-zinc-900/95 backdrop-blur-md border border-orange-500/50 rounded-2xl p-3 shadow-2xl animate-in slide-in-from-bottom-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <button
              type="button"
              onClick={() => setIsOfflineManagerOpen(true)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer flex-1"
            >
              <Loader2 size={15} className="animate-spin text-orange-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {activeDownloadProgress.packageName}
                </div>
                <div className="text-2xs text-orange-400 truncate">
                  {activeDownloadProgress.phaseLabel}
                </div>
              </div>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono font-bold text-orange-400 tabular-nums">
                {activeDownloadProgress.percent}%
              </span>
              <button
                type="button"
                onClick={cancelOfflinePackageDownload}
                className="min-h-11 rounded-xl border border-zinc-700 px-3 text-xs font-bold text-zinc-200 active:bg-zinc-800 cursor-pointer"
              >
                Annulla
              </button>
            </div>
          </div>
          <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-orange-500 transition-all duration-150"
              style={{ width: `${activeDownloadProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* --- [MODULAR FEATURE 5] PAGINA INTERA DEDICATA: GESTIONE MAPPE OFFLINE & AREE ALPINE --- */}
      <OfflineManager backLabel={isSettingsOpen ? 'Torna alle Impostazioni' : 'Torna alla Mappa'} {...{ activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, deleteOfflineType, deleteMapZone, downloadedTypeFilter, downloadMapArea, downloadOfflineTypes, focusOfflinePackageOnMap, handleDeleteOfflinePackage, importOutdoorFiles, isDownloading, isOffline, isOfflineManagerOpen, mapRef, offlineDownloadStyle, offlineManagerTab, outdoorAbortRef, outdoorBusy, outdoorFileInputRef, outdoorInfo, regionSearchFilter, savedOfflinePackages, selectedMacroZone, setCustomAreaNameDraft, setCustomAreaSelecting, setDownloadedTypeFilter, setIsOfflineManagerOpen, setOfflineManagerTab, setRegionSearchFilter, setSelectedMacroZone, setShowOfflineBoundsOnMap, setViewMode, showOfflineBoundsOnMap, showToast, startOfflinePackageDownload }} />

      {/* Hidden File Input for Full Backup JSON Import */}
      <input
        type="file"
        ref={backupFileInputRef}
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFullBackupJson}
      />

      {/* --- [MODULAR FEATURE 6] PAGINA INTERA DEDICATA "IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP" --- */}
      {arranging && <ArrangeScreens sport={sport.current} screen={arranging} layout={layout} onChange={next => updateUserSettings({ layout: next })} onDone={stopArranging} />}
      <SettingsPage {...{ startArranging, pendingUpdate, home, setHome, pickHomeOnMap, settingsPage, setSettingsPage, confirmClearDb, setConfirmClearDb, exportPoisToGpx, allPois, applyPacePreset, backupFileInputRef, favorites, handleExportFullBackupJson, isResolvingSosAltitude, isSettingsOpen, mapViewState, openSectionGuide, savedOfflinePackages, setIsSettingsOpen, setMapStyle, setTour, setViewMode, showToast, sosResolvedAltitude, tracks, updateUserSettings, userLocation, userSettings, sosGpsFix, sosLocating, sosGpsError, outdoorInfo, fromList: viewMode === 'list', showTrack, openTrackStats, toggleTrackVisibility, removeTrack, loadGpx: () => fileInputRef.current?.click() }}
        sport={sport}
        chooseSport={chooseSport}
        currentSportState={currentSportState}
        editSport={editSport}
        resetSport={resetSport}
        renameSport={renameSport}
        togglePracticed={togglePracticed}
        openOffline={() => setIsOfflineManagerOpen(true)}
        openLegend={() => setIsLegendOpen(true)}
        offlineBusy={outdoorBusy ? `${outdoorBusy.label}${outdoorBusy.total ? ` ${Math.round(outdoorBusy.loaded / outdoorBusy.total * 100)}%` : ''}` : null}
      />

      {isLegendOpen && (
        <React.Suspense fallback={null}>
          <LegendPage map={mapIdOf(mapStyle, !!mapsView?.snowSat)} theme={mapThemeRef.current} hasOutdoor={!!outdoorArchive} backLabel={isSettingsOpen ? 'Torna alle Impostazioni' : 'Torna alle Mappe'} onClose={() => setIsLegendOpen(false)} />
        </React.Suspense>
      )}

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className={`fixed ${mapWork || viewMode !== 'map' ? 'top-20' : 'top-[106px] sm:top-[122px]'} left-1/2 w-max max-w-[calc(100vw-32px)] -translate-x-1/2 z-[9000] bg-zinc-900/95 backdrop-blur border border-orange-500/50 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 pointer-events-none`}>
          <CheckCircle2 size={16} className="text-orange-400 shrink-0"/>
          <span>{toastMessage}</span>
          {toastAction && (
            <button type="button" onClick={() => { const { run } = toastAction; setToastMessage(null); setToastAction(null); run(); }} className="pointer-events-auto min-h-11 shrink-0 rounded-xl bg-orange-600 px-3 text-white active:bg-orange-500">{toastAction.label}</button>
          )}
        </div>
      )}
    </div>
  );
}
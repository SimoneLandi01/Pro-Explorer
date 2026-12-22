// --- MOUNTPRO EXPLORER - MAIN APP COMPONENT [LOCKED LOGIC] ---
// This file contains the core logic for Map, List, GPX, Weather, and UI.
// Modifications should be minimal to preserve established functionality.

import React, { useState, useMemo, useEffect, useRef, useCallback, startTransition } from 'react';
import Supercluster, { ClusterProperties, PointFeature } from 'supercluster';
import { reverseWaypointLegs, fetchOsmPois, searchOsmPoisByName, classifyOsmSearchFeature, resolvePoiLocality, enrichPoisWithAltitude, fetchAltitudeForCoordinate, analyzeGpxTrailAndPeaks, GpxTrailAnalysisResult, computeHikingTourRoute, TourWaypoint, ComputedTourRoute, preloadOfflineAreaTrailNetwork, seedElevationCacheFromPois, seedElevationCacheFromPoints } from './services/osmService.ts'; 
import { nameParts, normalizeName } from './services/nameIndex.ts';
import { loadPoiBundle,getLoadedBundlePois, isGridCellInBundle, formatDataDate, PoiBundleMeta } from './services/poiBundle.ts';
import { dbService } from './services/dbService.ts';
import { analyzeLocationPhysics, GeoAnalysis } from './services/analysisService.ts';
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
} from './services/settingsService.ts';
import { 
  Map as MapIcon, 
  List, 
  Mountain, 
  Droplets, 
  Home, 
  Signal, 
  Sun, 
  Navigation, 
  ChevronLeft, 
  Info,
  Wind,
  Filter,
  Layers,
  CloudRain,
  Loader2,
  Search,
  Compass,
  ImageIcon,
  Zap,
  Flame,
  Smartphone,
  WifiOff,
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
  X,
  Thermometer,
  Sunrise,
  Sunset,
  ArrowRight,
  Tent,
  Database,
  Heart, 
  Star,
  BedDouble,
  Building,
  Key,
  Euro,
  Save,
  Edit3,
  Unlock,
  Coins,
  FileUp,
  Footprints,
  Trash2,
  Route,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Maximize2,
  Minimize2,
  BarChart3,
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
  Eye, 
  EyeOff,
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
  MapPin,
  BookOpen,
  Leaf,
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
  User as UserIcon,
} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { Capacitor } from '@capacitor/core';
import { exportTextFile, safeFileName } from './services/fileExport';
import { setLocalDemSource } from './services/contourLayer.ts';
import { registerLocalProtocols } from './services/maplibreProtocols.ts';
import {
  ProMarker,
  MarkerGroup,
  divIcon,
  toMapZoom,
  getAppZoom,
  OVERLAY,
  setOverlayData,
  featureCollection,
  lineFeature,
  boxFeature,
  ensureOverlayLayers,
  featureAt,
  TAPPABLE_LAYERS,
  HUT_LAYERS,
  markerTappedRecently,
  buildMainStyle,
  applyBaseVisibility,
  replaceBaseStyle,
  setRadarFrames as setMapRadarFrames,
  showRadarFrame,
  clearRadar,
} from './services/mainMap.ts';
import type { TrailProfile } from './services/trailGraph';
import { setDemSampleZoom } from './services/demSample';
import { resetTrailRouter } from './services/trailRouting';
import ScaleBar from './components/ScaleBar.tsx';
import RouteProfile from './components/RouteProfile';
import AppTour, { TOURS, TOUR_STEPS, TOUR_SECTION_LABELS, forgetTourSection, pendingTourSteps, resetSectionTours, saveSeen as saveSeenTourSteps, TourSection, TourStep } from './components/AppTour.tsx';
import { describeFeature, traceLine, formatLength, pointsAt, linesAt, metersBetween, InspectFact, InspectItem, TracedLine } from './services/mapInspect.ts';
import { attachMapImages, prepareMapImages } from './services/mapImages.ts';
import type { MapTheme } from './services/mapThemes.ts';
import { loadSatelliteContent, loadWinterContent, saveSatelliteContent, saveWinterContent, type MapContent, type WinterContent } from './services/mapContent.ts';
import AvalancheCard from './components/AvalancheCard.tsx';
import SosSheet from './components/SosSheet.tsx';
import { ensureLocationEnabled } from './services/locationEnabler.ts';
import { cleanDescription } from './utils/poiText.ts';
import { ApkUpdateInfo, applyWebUpdateNow, checkForUpdates, downloadAndInstallApk } from './services/appUpdater.ts';
import { bulletinsNeedRefresh, isBulletinExpired, BulletinSet, DANGER_COLORS, DANGER_LABELS, DangerLevel, MicroRegionFeature, currentBulletinFor, fetchAvalancheBulletins, loadCachedBulletins, loadMicroRegions } from './services/avalancheService.ts';
import {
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

import MenuGroup from './components/MenuGroup.tsx';
import SettingsPage, { SettingsSubPage } from './components/SettingsPage.tsx';
import OfflineManager from './components/OfflineManager.tsx';
import CustomAreaPicker from './components/CustomAreaPicker.tsx';
import WeatherPanel from './components/WeatherPanel.tsx';
import PoiDetailPanel from './components/PoiDetailPanel.tsx';
import TrackPanel from './components/TrackPanel.tsx';
import TrackEditBar from './components/TrackEditBar.tsx';
import { trackToWaypoints } from './services/trackEdit.ts';
import SideMenu from './components/SideMenu.tsx';
import DrawRouteBar from './components/DrawRouteBar.tsx';
import LayersMenu from './components/LayersMenu.tsx';
import WeatherMapStrip from './components/WeatherMapStrip.tsx';
// Prova del nuovo menu mappe con neve e scialpinismo: solo in «Pro Explorer Test» (vedi components/MapsSheet.tsx)
const MapsSheet = __NEVE_PROVA__ ? React.lazy(() => import('./components/MapsSheet.tsx')) : null;
import InspectedPointCard from './components/InspectedPointCard.tsx';
import TourPlannerPanel from './components/TourPlannerPanel.tsx';
import TargetLockCard from './components/TargetLockCard.tsx';
import SearchOverlay from './components/SearchOverlay.tsx';
import { OUTDOOR_KIND_LABELS, OUTDOOR_RELEASE, OUTDOOR_VECTOR_RELEASE, OUTDOOR_LATEST_SIZES, OUTDOOR_UPDATE_DISMISSED_KEY, outdoorStale, OUTDOOR_DOWNLOAD_URLS, LEGACY_MOCK_POI_IDS, MapPointInfo, TapChoice } from './services/appShared.ts';
import { POI, POIType, Exposure, SignalStrength } from './types.ts';
import { getDistance, getDistanceFromPointToSegment, isPointNearPolyline, computeBearing, computeSolarTimes, computeCaiWalkingEstimate } from './utils/geo.ts';
import { matchesPoiFilter } from './utils/poiFilter';
import { radarFramesFrom } from './services/radarFrames';
import { useOnClickOutside } from './hooks/useOnClickOutside.ts';
import type { MapsView, SkiTour } from './components/MapsSheet.tsx';
import type { Webcam } from './services/webcams.ts';
import { escapeHtml, jsArgAttr, safeCssColor } from './utils/html.ts';
import { OVERPASS_MIN_ZOOM, OVERPASS_CELL_DEG, OVERPASS_CELL_TTL_MS, OVERPASS_CELL_CACHE_KEY, loadOverpassCellCache, persistOverpassCellCache } from './services/overpassCellCache.ts';
import { createCustomIcon, createClusterIcon } from './services/mapIcons.ts';
import { getWeatherIcon, getWeatherIconLarge } from './components/weatherIcons.tsx';
import { TrackPoint, TrackStats, RadarFrame, LoadedTrack, GpxWeatherCheckpoint, GpxWeatherWatchData, TargetLockPoint, TRACK_COLORS } from './services/trackTypes.ts';

// --- [LOCKED FEATURE] UTILS & GEOMETRY ---
// DO NOT MODIFY GEOMETRY FUNCTIONS WITHOUT PERMISSION




export default function App() {
  // --- [MODULAR FEATURE 6] STATO IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP ---
  const [userSettings, setUserSettings] = useState<UserAppSettings>(() => loadUserSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // A4.4: pulsanti nascosti con un tocco su un punto vuoto della mappa (come Mapy)
  const [chromeHidden, setChromeHidden] = useState(false);
  const [trackEditActive, setTrackEditActive] = useState(false);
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
  const [viewMode, setViewMode] = useState<'list' | 'map'>('map'); 
  const [geoAnalysis, setGeoAnalysis] = useState<GeoAnalysis | null>(null); 
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState(false);
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine || loadUserSettings().forceOfflineMode);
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
  // Remove unused Ref for weather panel since we are full screen now
  const weatherPanelRef = useRef<HTMLDivElement>(null); 

  // Radar Animation State
  const [radarFrames, setRadarFrames] = useState<RadarFrame[]>([]);
  const [currentFrameIndex, setCurrentFrameIndex] = useState<number>(-1);
  const [isRadarPlaying, setIsRadarPlaying] = useState(false);
  const [isRadarLoading, setIsRadarLoading] = useState(false);
  const radarLayersRef = useRef<string[]>([]); 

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
  const [isTrackPanelOpen, setIsTrackPanelOpen] = useState(false);
  const [isTrackPanelExpanded, setIsTrackPanelExpanded] = useState(false);
  const touchStartRef = useRef<number | null>(null);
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
    return false;
  });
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
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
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
  const searchContainerRef = useRef<HTMLDivElement>(null);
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
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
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
            baseMap.set(p.id, p);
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
            setTracks(savedTracks);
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
    loadData();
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
      if (typeof window === 'undefined' || !window.DeviceOrientationEvent) return;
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
  }, [compassListenerKey]);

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

  const saveToDb = async (pois: POI[]) => {
     if (pois.length > 0) {
        await dbService.savePois(pois);
     }
  };

  const toggleFavorite = async (e: React.MouseEvent, poi: POI) => {
     e.stopPropagation();
     const newFavs = new Set(favorites);
     if (newFavs.has(poi.id)) {
        newFavs.delete(poi.id);
     } else {
        newFavs.add(poi.id);
        await dbService.savePois([poi]);
     }
     setFavorites(newFavs);
     try {
       localStorage.setItem('mountpro_favorites', JSON.stringify([...newFavs]));
     } catch (e) { }
  };

  const saveUserNote = async () => {
    if (!selectedPoi) return;
    const updatedPoi = { ...selectedPoi, userNote: userNoteDraft };
    setAllPois(prev => prev.map(p => p.id === updatedPoi.id ? updatedPoi : p));
    setSelectedPoi(updatedPoi);
    await dbService.savePois([updatedPoi]);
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
    showToast("Nota personale salvata e sincronizzata!");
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
      listToExport = filteredPois;
    }

    if (listToExport.length === 0) {
      showToast("Nessun punto da esportare. Aggiungi preferiti, note o seleziona filtri.");
      return;
    }

    const escapeXml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const wptsXml = listToExport
      .map(p => {
        const details = [
          `Tipo: ${p.type}`,
          p.capacity ? `Posti: ${p.capacity}` : null,
          p.hasWater ? 'Acqua: Presente' : 'Acqua: Assente',
          p.hasFireplace ? 'Stufa: Presente' : null,
          p.userNote ? `Nota Personale: ${p.userNote}` : null,
          p.description || '',
        ]
          .filter(Boolean)
          .join(' | ');

        return `  <wpt lat="${p.coordinates.lat.toFixed(6)}" lon="${p.coordinates.lng.toFixed(6)}">
    <ele>${p.altitude || 0}</ele>
    <name>${escapeXml(p.name)}</name>
    <type>${escapeXml(p.type)}</type>
    <desc>${escapeXml(details)}</desc>
  </wpt>`;
      })
      .join('\n');

    const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pro Explorer" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>Pro Explorer Waypoints (${mode === 'saved' ? 'Preferiti e Note' : mode === 'single' ? singlePoi?.name : 'Punti Filtrati'})</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
${wptsXml}
</gpx>`;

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
  const [gpxWeatherDepartureDate, setGpxWeatherDepartureDate] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [gpxWeatherDepartureTime, setGpxWeatherDepartureTime] = useState<string>(() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  // Stati testo editabili da tastiera numerica mobile (GG/MM/AAAA e OO:MM) sincronizzati con gpxWeatherDepartureDate/Time
  const formatIsoToItaDate = (iso: string) => {
    const [y, m, d] = iso.split('-');
    if (y && m && d) return `${d}/${m}/${y}`;
    return iso;
  };
  const [gpxDateDraft, setGpxDateDraft] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  });
  const [gpxTimeDraft, setGpxTimeDraft] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });

  useEffect(() => {
    setGpxDateDraft(formatIsoToItaDate(gpxWeatherDepartureDate));
  }, [gpxWeatherDepartureDate]);

  useEffect(() => {
    setGpxTimeDraft(gpxWeatherDepartureTime);
  }, [gpxWeatherDepartureTime]);

  const tryParseIsoDate = (raw: string): string | null => {
    const cleaned = raw.trim();
    // Accetta formato GG/MM/AAAA (o GG-MM-AAAA) e AAAA-MM-GG
    const itaMatch = cleaned.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (itaMatch) {
      const dd = parseInt(itaMatch[1], 10);
      const mm = parseInt(itaMatch[2], 10);
      const yyyy = parseInt(itaMatch[3], 10);
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12 && yyyy >= 2024 && yyyy <= 2035) {
        return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }
    }
    const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      const yyyy = parseInt(isoMatch[1], 10);
      const mm = parseInt(isoMatch[2], 10);
      const dd = parseInt(isoMatch[3], 10);
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12 && yyyy >= 2024 && yyyy <= 2035) {
        return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }
    }
    return null;
  };

  const commitGpxDateDraft = useCallback((raw: string) => {
    const parsedIso = tryParseIsoDate(raw);
    if (parsedIso) {
      setGpxWeatherDepartureDate(parsedIso);
      setGpxDateDraft(formatIsoToItaDate(parsedIso));
      return;
    }
    const cleaned = raw.trim();
    const parts = cleaned.split(/[\/\-\.]/);
    const now = new Date();
    if (parts.length >= 2) {
      const dd = parseInt(parts[0], 10);
      const mm = parseInt(parts[1], 10);
      let yyyy = parts[2] ? parseInt(parts[2], 10) : now.getFullYear();
      if (yyyy < 100) yyyy += 2000;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12 && yyyy >= 2024 && yyyy <= 2035) {
        const iso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        setGpxWeatherDepartureDate(iso);
        setGpxDateDraft(`${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${yyyy}`);
        return;
      }
    }
    setGpxDateDraft(formatIsoToItaDate(gpxWeatherDepartureDate));
  }, [gpxWeatherDepartureDate]);

  const commitGpxTimeDraft = useCallback((raw: string) => {
    const cleaned = raw.trim();
    const digitsOnly = cleaned.replace(/\D/g, '');
    let hh = -1;
    let mm = -1;
    if (cleaned.includes(':') || cleaned.includes('.')) {
      const [hStr, mStr] = cleaned.split(/[:\.]/);
      hh = parseInt(hStr || '0', 10);
      mm = parseInt(mStr || '0', 10);
    } else if (digitsOnly.length >= 3) {
      hh = parseInt(digitsOnly.slice(0, digitsOnly.length - 2), 10);
      mm = parseInt(digitsOnly.slice(-2), 10);
    } else if (digitsOnly.length > 0) {
      hh = parseInt(digitsOnly, 10);
      mm = 0;
    }
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      const formatted = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      setGpxWeatherDepartureTime(formatted);
      setGpxTimeDraft(formatted);
      return;
    }
    setGpxTimeDraft(gpxWeatherDepartureTime);
  }, [gpxWeatherDepartureTime]);

  const shiftGpxDepartureDays = useCallback((deltaDays: number) => {
    const base = new Date(`${gpxWeatherDepartureDate}T12:00:00`);
    if (Number.isNaN(base.getTime())) return;
    base.setDate(base.getDate() + deltaDays);
    const iso = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
    setGpxWeatherDepartureDate(iso);
  }, [gpxWeatherDepartureDate]);

  const shiftGpxDepartureHours = useCallback((deltaHours: number) => {
    const [hStr, mStr] = gpxWeatherDepartureTime.split(':');
    const curH = parseInt(hStr || '8', 10);
    const curM = parseInt(mStr || '0', 10);
    const nextH = (curH + deltaHours + 24) % 24;
    setGpxWeatherDepartureTime(`${String(nextH).padStart(2, '0')}:${String(curM).padStart(2, '0')}`);
  }, [gpxWeatherDepartureTime]);

  // --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] GPX TRAIL SURFACES, WAYTYPES, SAC & OSM PEAK STATE ---
  const [gpxTrailAnalysis, setGpxTrailAnalysis] = useState<Record<string, GpxTrailAnalysisResult>>({});
  const [isLoadingTrailAnalysis, setIsLoadingTrailAnalysis] = useState(false);

  // --- [MODULAR FEATURE 1.3] PIANIFICATORE RAPIDO "AGGIUNGI AL TOUR" (MULTI-WAYPOINT ROUTE BUILDER) ---
  const [tourWaypoints, setTourWaypoints] = useState<TourWaypoint[]>([]);
  const tourLoadedRef = useRef(false);
  const [isTourPlannerOpen, setIsTourPlannerOpen] = useState(false);
  const [tourLoopBack, setTourLoopBack] = useState(false);
  const [isComputingTour, setIsComputingTour] = useState(false);
  const [computedTourRoute, setComputedTourRoute] = useState<ComputedTourRoute | null>(null);
  const tourPlannerLayerGroupRef = useRef<MarkerGroup | null>(null);
  // Disegno del percorso sulla mappa (come Komoot): ogni tocco è una tappa agganciata ai sentieri
  const [isDrawingTour, setIsDrawingTour] = useState(false);
  const drawingTourRef = useRef(false);
  drawingTourRef.current = isDrawingTour;
  const [tourProfile, setTourProfile] = useState<TrailProfile>(() =>
    localStorage.getItem('proexplorer_tour_profile_v1') === 'alpine' ? 'alpine' : 'hike'
  );
  useEffect(() => { localStorage.setItem('proexplorer_tour_profile_v1', tourProfile); }, [tourProfile]);
  // «Annulla»: stati precedenti delle tappe (qualsiasi modifica: tocco, trascinamento, inverti...)
  const tourHistoryRef = useRef<{ wps: TourWaypoint[]; loop: boolean }[]>([]);
  const tourPrevRef = useRef<{ wps: TourWaypoint[]; loop: boolean } | null>(null);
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
  const drawStraightRef = useRef(false);
  drawStraightRef.current = drawStraight;

  const toggleWaypointInTour = useCallback((wp: TourWaypoint) => {
    setTourWaypoints(prev => {
      const exists = prev.some(item => item.id === wp.id);
      if (exists) {
        const next = prev.filter(item => item.id !== wp.id);
        showToast(`Rimosso dal Tour: ${wp.name}`);
        if (next.length === 0) {
          setIsTourPlannerOpen(false);
          setComputedTourRoute(null);
        }
        return next;
      }
      if (prev.length >= 30) {
        showToast("Massimo 30 tappe per singolo Tour");
        return prev;
      }
      const next = [...prev, wp];
      showToast(`Tappa #${next.length} aggiunta al Tour: ${wp.name}`);
      if (next.length >= 2) {
        setIsTourPlannerOpen(true);
      }
      return next;
    });
  }, []);

  const moveTourWaypoint = useCallback((index: number, direction: -1 | 1) => {
    setTourWaypoints(prev => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  }, []);

  const reverseTourWaypoints = useCallback(() => {
    setTourWaypoints(prev => reverseWaypointLegs(prev));
    showToast("Ordine tappe del Tour invertito");
  }, []);

  const clearTourPlanner = useCallback(() => {
    setTourWaypoints([]);
    setComputedTourRoute(null);
    setIsTourPlannerOpen(false);
    setTourLoopBack(false);
    showToast("Pianificatore Tour azzerato");
  }, []);
  useEffect(() => {
    const cur = { wps: tourWaypoints, loop: tourLoopBack };
    const prev = tourPrevRef.current;
    tourPrevRef.current = cur;
    if (!prev || tourUndoingRef.current) {
      tourUndoingRef.current = false;
      return;
    }
    tourHistoryRef.current = [...tourHistoryRef.current.slice(-49), prev];
    setTourHistoryLen(tourHistoryRef.current.length);
  }, [tourWaypoints, tourLoopBack]);
  const undoTourEdit = useCallback(() => {
    const last = tourHistoryRef.current.pop();
    setTourHistoryLen(tourHistoryRef.current.length);
    if (!last) return;
    tourUndoingRef.current = true;
    setTourWaypoints(last.wps);
    setTourLoopBack(last.loop);
  }, []);
  /** Andata e ritorno: si torna indietro per le stesse tappe */
  const outAndBackTour = useCallback(() => {
    setTourLoopBack(false);
    setTourWaypoints(prev => {
      if (prev.length < 2) return prev;
      const stamp = Date.now();
      // Il ritorno verso la tappa j ripete il tratto j→j+1 dell'andata: stesso tipo (sentiero o linea retta)
      const n = prev.length;
      const back = prev.slice(0, -1).reverse().map((w, k) => ({
        ...w, id: `${w.id}-rit-${stamp}-${k}`, name: `${w.name} (ritorno)`, straight: !!prev[n - 1 - k].straight,
        via: prev[n - 1 - k].via ? [...prev[n - 1 - k].via!].reverse() : undefined,
      }));
      return [...prev, ...back].slice(0, 30);
    });
    showToast('Andata e ritorno: aggiunto il rientro per la stessa via');
  }, []);
  const newTapId = () => `tap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const moveTourWaypointTo = useCallback((index: number, lat: number, lng: number) => {
    setTourWaypoints(prev => prev.map((w, i) => (i === index
      ? { ...w, id: w.id.startsWith('tap-') ? w.id : newTapId(), name: w.id.startsWith('tap-') ? w.name : `Punto ${i + 1}`, lat, lng, altitude: null }
      : w)));
  }, []);
  /** Dito sul profilo: pallino rosso nel punto corrispondente della mappa */
  const showProfilePointOnMap = useCallback((pt: { lat: number; lng: number } | null) => {
    setProfileTouching(!!pt);
    const map = mapRef.current;
    if (!map) return;
    setOverlayData(map, OVERLAY.highlight, featureCollection(pt
      ? [{ type: 'Feature', properties: { spot: true }, geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] } }]
      : []));
  }, []);
  /** Il tratto che arriva alla tappa index passa da sentiero a linea retta e viceversa */
  const toggleLegStraight = useCallback((index: number) => {
    setTourWaypoints(prev => prev.map((w, i) => (i === index ? { ...w, straight: !w.straight } : w)));
  }, []);
  const removeTourWaypointAt = useCallback((index: number) => {
    setTourWaypoints(prev => prev.filter((_, i) => i !== index));
    showToast('Tappa tolta · «Annulla» per rimetterla');
  }, []);
  const startDrawingTour = () => {
    clearInspectedLocation();
    setWebcams(null);
    setSkiTour(null);
    setIsTrailsMenuOpen(false);
    setIsLayersMenuOpen(false);
    setIsTourPlannerOpen(false);
    setViewMode('map');
    setIsDrawingTour(true);
  };
  const finishDrawingTour = () => {
    setIsDrawingTour(false);
    if (tourWaypoints.length >= 2) setIsTourPlannerOpen(true);
  };
  // Posizione del mirino: al centro della mappa che si vede, tra il riquadro del tour in alto e la barra in basso
  const [crossPos, setCrossPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!isDrawingTour) { setCrossPos(null); return; }
    const measure = () => {
      const r = mapRef.current?.getContainer().getBoundingClientRect();
      if (!r) return;
      const bar = document.querySelector('[data-tour="draw-bar"]')?.getBoundingClientRect();
      const top = Math.max(r.top + 110, document.querySelector('[data-tour="tour-header"]')?.getBoundingClientRect().bottom ?? 0);
      const bottom = Math.min(r.bottom, bar?.top ?? r.bottom);
      const next = { x: Math.round(r.left + r.width / 2), y: Math.round((top + bottom) / 2) };
      setCrossPos(p => (p && p.x === next.x && p.y === next.y ? p : next));
    };
    measure();
    const t = window.setInterval(measure, 500);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(t); window.removeEventListener('resize', measure); };
  }, [isDrawingTour]);
  // Tocco sulla mappa mentre si disegna: tappa sul punto toccato (o sul rifugio/cima/fonte toccati)
  const addTapWaypointRef = useRef<(tap: maplibregl.LngLat, hits: maplibregl.MapGeoJSONFeature[]) => void>(() => {});
  addTapWaypointRef.current = (tap, hits) => {
    let named: TourWaypoint | null = null;
    for (const f of hits) {
      if (f.layer.id === 'ov-huts') {
        const poi = allPoisRef.current.find(p => p.id === f.properties?.id);
        if (poi) {
          named = { id: newTapId(), name: poi.name || poi.type, lat: poi.coordinates.lat, lng: poi.coordinates.lng, altitude: poi.altitude > 0 ? poi.altitude : null };
          break;
        }
        continue;
      }
      const it = describeFeature(f, tap);
      if (it && !it.line && it.title) {
        named = { id: newTapId(), name: it.title, lat: it.lat, lng: it.lng, altitude: null };
        break;
      }
    }
    setTourWaypoints(prev => {
      if (prev.length >= 30) {
        showToast('Massimo 30 tappe per singolo Tour');
        return prev;
      }
      const wp = named ?? { id: newTapId(), name: prev.length === 0 ? 'Partenza' : `Punto ${prev.length + 1}`, lat: tap.lat, lng: tap.lng, altitude: null };
      return [...prev, prev.length && drawStraightRef.current ? { ...wp, straight: true } : wp];
    });
  };

  // Tappa in mezzo: trova il tratto del percorso più vicino al tocco e inserisce lì la tappa
  const computedTourRouteRef = useRef(computedTourRoute);
  computedTourRouteRef.current = computedTourRoute;
  const insertTapOnLineRef = useRef<(tap: maplibregl.LngLat) => boolean>(() => false);
  insertTapOnLineRef.current = tap => {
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
    setTourWaypoints(prev => {
      if (prev.length >= 30) { showToast('Massimo 30 tappe per singolo Tour'); return prev; }
      if (leg >= prev.length - 1) {
        // tratto di rientro dell'anello: la tappa va in fondo
        return [...prev, { id: newTapId(), name: `Punto ${prev.length + 1}`, lat: tap.lat, lng: tap.lng, altitude: null }];
      }
      const next = prev[leg + 1];
      const wp: TourWaypoint = { id: newTapId(), name: 'Tappa in mezzo', lat: tap.lat, lng: tap.lng, altitude: null, straight: next.straight };
      if (next.via?.length) {
        // Tratto da traccia GPX: i punti intermedi si dividono nel punto più vicino al tocco
        let cut = 0, cutD = Infinity;
        next.via.forEach(([la, ln], k) => {
          const d = (la - tap.lat) ** 2 + ((ln - tap.lng) * Math.cos((tap.lat * Math.PI) / 180)) ** 2;
          if (d < cutD) { cutD = d; cut = k; }
        });
        wp.via = next.via.slice(0, cut + 1);
        return [...prev.slice(0, leg + 1), wp, { ...next, via: next.via.slice(cut) }, ...prev.slice(leg + 2)];
      }
      return [...prev.slice(0, leg + 1), wp, ...prev.slice(leg + 1)];
    });
    return true;
  };

  useEffect(() => {
    (window as any).openMountProDetails = (e: MouseEvent, id: string) => {
      e.stopPropagation();
      const p = allPois.find(item => item.id === id);
      if (p) {
        setSelectedPoi(p);
        setIsDetailPanelOpen(true);
      }
    };

    (window as any).toggleMountProFavorite = (e: MouseEvent, id: string) => {
        e.stopPropagation();
        const p = allPois.find(item => item.id === id);
        if (p) {
            toggleFavorite(e as any, p);
        }
    };

    (window as any).toggleMountProTargetLock = (e: MouseEvent, id: string) => {
        e.stopPropagation();
        const p = allPois.find(item => item.id === id);
        if (p) {
            setTargetLock(prev => {
                if (prev?.id === p.id) {
                    showToast("Target Lock disattivato");
                    return null;
                }
                showToast(`Target bloccato: ${p.name}`);
                return {
                    id: p.id,
                    name: p.name,
                    lat: p.coordinates.lat,
                    lng: p.coordinates.lng,
                    altitude: p.altitude || null,
                };
            });
        }
    };

    (window as any).toggleMountProTourWaypoint = (e: MouseEvent, id: string) => {
        e.stopPropagation();
        const p = allPois.find(item => item.id === id);
        if (p) {
            toggleWaypointInTour({
                id: p.id,
                name: p.name,
                lat: p.coordinates.lat,
                lng: p.coordinates.lng,
                altitude: p.altitude || null,
                category: p.type,
            });
        }
    };

    (window as any).closeMountProPopup = (e: MouseEvent) => {
        e.stopPropagation();
        setSelectedPoi(null);
    };
  }, [allPois, toggleWaypointInTour]); 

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
    return normalize(initSettings.defaultMapStyle);
  });
  // --- [MODULAR FEATURE 7 & 8] Curve di livello + Strati Invernali & Scialpinismo ---
  const [satelliteContent, setSatelliteContent] = useState<MapContent>(loadSatelliteContent);
  useEffect(() => saveSatelliteContent(satelliteContent), [satelliteContent]);
  const [winterContent, setWinterContent] = useState<WinterContent>(loadWinterContent);
  useEffect(() => saveWinterContent(winterContent), [winterContent]);
  // Solo in prova (MapsSheet): scelte di Montagna e Neve satellite, itinerario di scialpinismo toccato
  const [mapsView, setMapsView] = useState<MapsView | null>(null);
  const [skiTour, setSkiTour] = useState<SkiTour | null>(null);
  const [webcams, setWebcams] = useState<Webcam[] | null>(null);
  const webcamTapRef = useRef<(pt: { x: number; y: number }) => 'scheda' | 'gruppo' | null>(() => null);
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
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const run = () =>
      checkForUpdates()
        .then(r => {
          if (r.apk) setApkUpdate(r.apk);
          if (r.webReady && r.webBundleId) setWebUpdateReady({ version: r.webReady, id: r.webBundleId });
        })
        .catch(err => console.warn('Controllo aggiornamenti:', err));
    // A ogni apertura (decisione del proprietario, 21/12/2026): poco dopo l'avvio e al ritorno in primo piano
    const first = setTimeout(run, 2500);
    let sub: { remove: () => void } | null = null;
    import('@capacitor/app').then(({ App: NativeApp }) =>
      NativeApp.addListener('resume', run).then(h => {
        sub = h;
      }),
    );
    return () => {
      clearTimeout(first);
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
  const avalancheSetRef = useRef(avalancheSet);
  avalancheSetRef.current = avalancheSet;
  const [avalancheClock, setAvalancheClock] = useState(0); // ridisegna la mappa se nel frattempo sono scaduti
  useEffect(() => {
    let lastTry = 0;
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      setAvalancheClock(n => n + 1);
      if (!navigator.onLine || Date.now() - lastTry < 5 * 60_000 || !bulletinsNeedRefresh(avalancheSetRef.current)) return;
      lastTry = Date.now();
      refreshAvalanche();
    };
    check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refreshAvalanche]);
  const [isLayersMenuOpen, setIsLayersMenuOpen] = useState(false);

  // --- [MODULAR FEATURE 5] CENTRO MAPPE OFFLINE (STILE KOMOOT / MAPY.CZ / OSMAND) ---
  // Stati modulari per gestione pacchetti regionali, selezione riquadro personalizzato e stato download
  const [isOfflineManagerOpen, setIsOfflineManagerOpen] = useState(false);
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
  const [outdoorInfo, setOutdoorInfo] = useState<Partial<Record<OfflineArchiveKind, OfflineArchiveInfo>>>({});
  const [outdoorBusy, setOutdoorBusy] = useState<{ label: string; loaded: number; total: number | null } | null>(null);
  const outdoorAbortRef = useRef<AbortController | null>(null);
  const outdoorFileInputRef = useRef<HTMLInputElement | null>(null);
  // File mappa sul telefono più vecchi di quelli pubblicati (avviso «mappa aggiornata disponibile»)
  const outdoorStaleKinds = (['vector', 'terrain', 'trails'] as const).filter(k => outdoorStale(k, outdoorInfo[k]));
  const outdoorDamaged = outdoorStaleKinds.some(k => outdoorInfo[k]?.damaged);
  const outdoorUpdateSignature = outdoorStaleKinds.map(k => `${k}:${outdoorInfo[k]?.damaged ? 'danneggiata' : OUTDOOR_LATEST_SIZES[k]}`).join(',');
  const [outdoorUpdateDismissed, setOutdoorUpdateDismissed] = useState(() => localStorage.getItem(OUTDOOR_UPDATE_DISMISSED_KEY) || '');
  const showOutdoorUpdateBanner = outdoorStaleKinds.length > 0 && outdoorUpdateDismissed !== outdoorUpdateSignature;
  const dismissOutdoorUpdate = () => {
    localStorage.setItem(OUTDOOR_UPDATE_DISMISSED_KEY, outdoorUpdateSignature);
    setOutdoorUpdateDismissed(outdoorUpdateSignature);
  };

  // Zoom massimo del rilievo: quello del file salvato, altrimenti 13 dalla rete
  const demMaxZoomRef = useRef(13);
  const mapThemeRef = useRef<MapTheme>((localStorage.getItem('pro_map_theme') as MapTheme) || 'classica');
  const trailsSigRef = useRef<string | undefined>(undefined);
  const refreshOutdoorArchives = useCallback(async () => {
    const [vectorInfo, terrainInfo, trailsInfo] = await Promise.all([
      getOfflineArchiveInfo('vector'),
      getOfflineArchiveInfo('terrain'),
      getOfflineArchiveInfo('trails'),
    ]);
    // Rete dei sentieri cambiata (scaricata, importata, eliminata): il pianificatore la ricarica
    const trailsSig = trailsInfo ? `${trailsInfo.sizeBytes}-${trailsInfo.savedAt}` : '';
    if (trailsSigRef.current !== undefined && trailsSigRef.current !== trailsSig) resetTrailRouter();
    trailsSigRef.current = trailsSig;
    const [vector, terrain] = await Promise.all([
      // Un file tagliato o rovinato non si usa: buchi nella mappa senza spiegazione
      vectorInfo && !vectorInfo.damaged ? openOfflineArchive('vector') : Promise.resolve(null),
      terrainInfo && !terrainInfo.damaged ? openOfflineArchive('terrain') : Promise.resolve(null),
    ]);
    // Prima il rilievo locale, poi la mappa: così rilievo e curve nascono già dal file salvato
    registerLocalProtocols(vector, terrain);
    demMaxZoomRef.current = terrain && terrainInfo ? terrainInfo.maxZoom ?? 12 : 13;
    setDemSampleZoom(terrain && terrainInfo ? terrainInfo.maxZoom ?? 12 : 12);
    setLocalDemSource(
      terrain && terrainInfo
        ? {
            minZoom: terrainInfo.minZoom ?? 8,
            maxZoom: terrainInfo.maxZoom ?? 12,
            getTile: async (z, x, y) => (await terrain.getZxy(z, x, y))?.data ?? null,
          }
        : null,
    );
    setOutdoorInfo({
      ...(vectorInfo ? { vector: vectorInfo } : {}),
      ...(terrainInfo ? { terrain: terrainInfo } : {}),
      ...(trailsInfo ? { trails: trailsInfo } : {}),
    });
    setOutdoorArchive(vector);
    setOutdoorChecked(true);
  }, []);

  useEffect(() => {
    refreshOutdoorArchives().catch(() => {}).finally(() => setOutdoorChecked(true));
  }, [refreshOutdoorArchives]);

  const runOutdoorTask = async (label: string, task: (onProgress: (l: number, t: number | null) => void) => Promise<unknown>) => {
    setOutdoorBusy({ label, loaded: 0, total: null });
    try {
      await task((loaded, total) => setOutdoorBusy({ label, loaded, total }));
      await refreshOutdoorArchives();
      return true;
    } catch (e: any) {
      if (e?.name !== 'AbortError') showToast(e?.message || 'Operazione non riuscita');
      return false;
    } finally {
      setOutdoorBusy(null);
    }
  };

  const downloadOutdoorPackage = async () => {
    const kinds = (Object.keys(OUTDOOR_DOWNLOAD_URLS) as OfflineArchiveKind[]).filter(k => OUTDOOR_DOWNLOAD_URLS[k]);
    if (kinds.length === 0) {
      showToast('Download non ancora disponibile: usa "Importa file"');
      return;
    }
    const ctrl = new AbortController();
    outdoorAbortRef.current = ctrl;
    for (const kind of kinds) {
      // Si scarica quello che manca o che è più vecchio di quello pubblicato (il file nuovo sostituisce il vecchio)
      if (outdoorInfo[kind] && !outdoorStale(kind, outdoorInfo[kind])) continue;
      const ok = await runOutdoorTask(OUTDOOR_KIND_LABELS[kind], onProgress =>
        downloadOfflineArchive(kind, OUTDOOR_DOWNLOAD_URLS[kind], OUTDOOR_LATEST_SIZES[kind], onProgress, ctrl.signal),
      );
      if (!ok) break;
    }
    outdoorAbortRef.current = null;
  };

  const importOutdoorFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const ok = await runOutdoorTask(`Importo ${file.name}`, onProgress => importOfflineArchiveFile(file, onProgress));
      if (ok) showToast(`${file.name} salvato sul telefono`);
    }
  };

  const deleteOutdoorPackage = async () => {
    await deleteOfflineArchive('vector');
    await deleteOfflineArchive('terrain');
    await deleteOfflineArchive('trails');
    await refreshOutdoorArchives();
    showToast('Mappa OSM Montagna eliminata dal telefono');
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
    return initSettings.autoSaveFilters ? loadSavedFiltersStartupState() : null;
  }, []);
  const [selectedTypes, setSelectedTypes] = useState<POIType[]>(() => initialSavedFilters?.selectedTypes || []);
  // Punto scelto dalla ricerca: resta visibile anche se i filtri lo escludono (difetto 40)
  const [searchPinnedPoiId, setSearchPinnedPoiId] = useState<string | null>(null);
  const toggleType = (t: POIType) => {
    setSelectedTypes(prev => prev.includes(t) ? prev.filter(item => item !== t) : [...prev, t]);
  };
  const [minAltitude, setMinAltitude] = useState<number>(() => initialSavedFilters?.minAltitude ?? 0);
  const [maxAltitude, setMaxAltitude] = useState<number>(() => initialSavedFilters?.maxAltitude ?? 4810);
  const [selectedExposures, setSelectedExposures] = useState<Exposure[]>(() => initialSavedFilters?.selectedExposures || []); 
  const [filterWater, setFilterWater] = useState<boolean>(() => Boolean(initialSavedFilters?.filterWater));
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
    setIsOffline(!navigator.onLine || userSettings.forceOfflineMode);
  }, [userSettings]);

  useEffect(() => {
    if (!userSettings.autoSaveFilters) return;
    saveFiltersStartupState({
      selectedTypes,
      minAltitude,
      maxAltitude,
      selectedExposures,
      filterWater,
      filterRoof,
      minCapacity,
      filterFireplace,
      filterFee,
      filterOpen,
      showFavoritesOnly,
    });
  }, [
    userSettings.autoSaveFilters,
    selectedTypes,
    minAltitude,
    maxAltitude,
    selectedExposures,
    filterWater,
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
      favorites: Array.from(favorites),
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
        filterRoof,
        minCapacity,
        filterFireplace,
        filterFee,
        filterOpen,
        showFavoritesOnly,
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
    filterRoof,
    minCapacity,
    filterFireplace,
    filterFee,
    filterOpen,
    showFavoritesOnly,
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
            setUserSettings(prev => ({ ...prev, ...parsed.userSettings }));
          }
          if (Array.isArray(parsed.favorites)) {
            const favSet = new Set(parsed.favorites);
            setFavorites(favSet);
            localStorage.setItem('mountpro_favorites', JSON.stringify(parsed.favorites));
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
              dbService.savePois(merged);
              return merged;
            });
          }
          if (Array.isArray(parsed.gpxTracks)) {
            setTracks(parsed.gpxTracks);
            if (parsed.gpxTracks.length > 0) {
              setFocusedTrackId(parsed.gpxTracks[0].id);
            }
          }
          if (Array.isArray(parsed.tourWaypoints)) {
            setTourWaypoints(parsed.tourWaypoints);
          }
          if (parsed.filtersStartup) {
            const fs = parsed.filtersStartup;
            if (Array.isArray(fs.selectedTypes)) setSelectedTypes(fs.selectedTypes);
            if (typeof fs.minAltitude === 'number') setMinAltitude(fs.minAltitude);
            if (typeof fs.maxAltitude === 'number') setMaxAltitude(fs.maxAltitude);
            if (Array.isArray(fs.selectedExposures)) setSelectedExposures(fs.selectedExposures);
            setFilterWater(Boolean(fs.filterWater));
            setFilterRoof(Boolean(fs.filterRoof));
            if (typeof fs.minCapacity === 'number') setMinCapacity(fs.minCapacity);
            setFilterFireplace(Boolean(fs.filterFireplace));
            setFilterFee(Boolean(fs.filterFee));
            setFilterOpen(Boolean(fs.filterOpen));
            setShowFavoritesOnly(Boolean(fs.showFavoritesOnly));
          }
          showToast('Backup JSON ripristinato con successo!');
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
  }, [tourWaypoints]);

  useEffect(() => {
    if (allPois.length > 0) {
      seedElevationCacheFromPois(allPois);
    }
  }, [allPois]);

  // Inspected arbitrary map point state
  const [inspectedLocation, setInspectedLocation] = useState<{
    lat: number;
    lng: number;
    /** Nome e tipo del punto della mappa toccato (acqua, panorama...), se c'è */
    title?: string;
    kindLabel?: string;
    /** Righe della scheda: grado, numero, lunghezza, orari... */
    facts?: InspectFact[];
    altitude: number | null;
    isLoadingAltitude: boolean;
    weather: {
      temp: number;
      code: number;
      humidity: number;
      windSpeed?: number;
      savedAt?: number; // meteo salvato (senza rete): quando è stato scaricato
    } | null;
    isLoadingWeather: boolean;
    signalEstimate?: {
      level: SignalStrength;
      reason: string;
    } | null;
    isLoadingSignal?: boolean;
  } | null>(null);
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
    const map = mapRef.current;
    if (map?.getSource(OVERLAY.highlight)) setOverlayData(map, OVERLAY.highlight, featureCollection([]));
  }, [searchQuery]);

  const clearInspectedLocation = useCallback(() => {
    setInspectedLocation(null);
    if (mapRef.current?.getSource(OVERLAY.highlight)) setOverlayData(mapRef.current, OVERLAY.highlight, featureCollection([]));
    if (lineIdleRef.current) { mapRef.current?.off('idle', lineIdleRef.current); lineIdleRef.current = null; }
    if (inspectedMarkerRef.current) {
      inspectedMarkerRef.current.remove();
      inspectedMarkerRef.current = null;
    }
  }, []);
  const markersRef = useRef<Map<string, ProMarker>>(new Map());
  const superclusterRef = useRef<Supercluster<{ poi: POI }> | null>(null);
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
  const [tour, setTour] = useState<{ steps: TourStep[]; isNews: boolean; section?: TourSection } | null>(null);
  // Crediti delle mappe (obbligatori per OpenStreetMap e gli altri fornitori), mostrati sotto la scala
  const attributionSlotRef = useRef<HTMLDivElement | null>(null);
  const attributionElRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const layersMenuRef = useRef<HTMLDivElement>(null);
  const trailsMenuRef = useRef<HTMLDivElement>(null);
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
  useOnClickOutside(layersMenuRef, e => { if (!(e.target as Element | null)?.closest?.('[data-maps-sheet]')) setIsLayersMenuOpen(false); });
  useOnClickOutside(trailsMenuRef, () => setIsTrailsMenuOpen(false));
  useOnClickOutside(sidebarContentRef, () => setIsSidebarOpen(false));
  // Removed click outside for DetailPanel since it's full screen

  useEffect(() => {
    const handleOnline = () => setIsOffline(userSettingsRef.current.forceOfflineMode ? true : false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (selectedPoi) {
      setGeoAnalysis(null);
      setIsLoadingAnalysis(true);
      // Supporta sia modalità online che fallback cache/stima offline (analyzeLocationPhysics)
      analyzeLocationPhysics(selectedPoi.coordinates.lat, selectedPoi.coordinates.lng)
        .then(data => {
            setGeoAnalysis(data);
            setIsLoadingAnalysis(false);
        })
        .catch(() => setIsLoadingAnalysis(false));

      // Auto-risoluzione altitudine con modello DEM (online o interpolazione IDW offline) se non indicata
      if (!selectedPoi.altitude || selectedPoi.altitude === 0) {
        fetchAltitudeForCoordinate(selectedPoi.coordinates.lat, selectedPoi.coordinates.lng)
          .then(ele => {
            if (ele && ele > 0) {
              const updated = { ...selectedPoi, altitude: ele };
              setSelectedPoi(prev => prev?.id === updated.id ? updated : prev);
              setAllPois(prev => prev.map(p => p.id === updated.id ? updated : p));
              dbService.savePois([updated]);
            }
          })
          .catch(err => console.warn("Altitude auto-resolve error:", err));
      }
    } else {
      setGeoAnalysis(null);
    }
  }, [selectedPoi?.id, isOffline]);

  // Funzione helper per normalizzare accenti e punteggiatura nella ricerca testuale
  const normalizeSearchText = useCallback((str: string) => {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }, []);

  const matchesSearchCategory = useCallback(
    (poi: POI, cat: 'all' | 'bivouac' | 'refuge' | 'water' | 'peaks' | 'nearby') => {
      if (cat === 'all' || cat === 'nearby') return true;
      if (cat === 'bivouac') return poi.type === POIType.BIVOUAC;
      if (cat === 'refuge') return poi.type === POIType.REFUGE;
      if (cat === 'water') return poi.type === POIType.FOUNTAIN || poi.hasWater;
      if (cat === 'peaks') return poi.type === POIType.VIEWPOINT || poi.type === POIType.PICNIC;
      return true;
    },
    []
  );

  // Arricchisce anche i POI del database locale con le etichette OsmAnd (es. "Picco montuoso", "Bivacco", "Rifugio", "Castello Tesino")
  const enrichPoiWithOsmAndMeta = useCallback((poi: POI): POI => {
    if (poi.categoryLabel && poi.osmSubkind && poi.locality) return poi;
    const synthTags: Record<string, any> = {
      name: poi.name,
      tourism:
        poi.type === POIType.BIVOUAC
          ? 'wilderness_hut'
          : poi.type === POIType.REFUGE
          ? 'alpine_hut'
          : poi.type === POIType.PICNIC
          ? 'picnic_site'
          : undefined,
      amenity: poi.type === POIType.FOUNTAIN ? 'drinking_water' : undefined,
      natural: poi.type === POIType.VIEWPOINT ? 'peak' : undefined,
    };
    const classified = classifyOsmSearchFeature(synthTags, undefined, undefined, poi.name);
    const resolvedLoc =
      poi.locality ||
      resolvePoiLocality({}, {}, poi.coordinates.lat, poi.coordinates.lng);
    return {
      ...poi,
      categoryLabel: poi.categoryLabel || classified.categoryLabel,
      osmSubkind: poi.osmSubkind || classified.osmSubkind,
      locality: resolvedLoc || undefined,
    };
  }, []);

  // Calcola suggerimenti intelligenti: multi-token, insensibile agli accenti, ordinato per rilevanza o distanza dal centro mappa/GPS
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    // Ricerca online programmata ma mai partita (timer appena annullato): va rifatta
    if (remoteSearchRef.current.pending && !remoteSearchRef.current.started) remoteSearchRef.current.key = '';
    setActiveSuggestionIndex(-1);

    const refOrigin = userLocation || mapViewState.current.center;
    const rawTrimmed = searchQuery.trim();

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
        exposure: Exposure.VARIOUS,
        signal: SignalStrength.NONE,
        hasWater: false,
        hasRoof: false,
        hasElectricity: false,
        hasFireplace: false,
        description: `Coordinate GPS dirette (${formatDetected}) · WGS84: ${cLat.toFixed(6)}, ${cLng.toFixed(6)} · DMS Elicottero: ${dmsInfo.combined}`,
        imageUrl: '',
        categoryLabel: `Coordinate GPS (${dmsInfo.combined})`,
        locality: loc ? `${loc} • Vai al punto sulla mappa` : 'Vai al punto sulla mappa',
        osmSubkind: 'place',
      };
    }

    // 2. Ricerca locale multi-token e insensibile agli accenti su tutti i POI in memoria
    const normQuery = normalizeSearchText(rawTrimmed);
    const tokens = normQuery.split(/\s+/).filter(Boolean);

    const scoredLocal = allPois
      .filter(p => matchesSearchCategory(p, searchCategoryFilter))
      .map(rawPoi => {
        const p = enrichPoiWithOsmAndMeta(rawPoi);
        const normName = normalizeSearchText(p.name);
        const normType = normalizeSearchText(p.categoryLabel || p.type);
        const normLoc = normalizeSearchText(p.locality || '');
        const normDesc = normalizeSearchText(p.description || '');
        const normOp = normalizeSearchText(p.operator || '');
        const normNote = normalizeSearchText(p.userNote || '');
        const altStr = p.altitude ? `${p.altitude}m ${p.altitude}` : '';
        const extraKeywords = [
          p.hasWater ? 'acqua fontana sorgente ruscello' : '',
          p.hasFireplace ? 'stufa camino riscaldamento' : '',
          p.hasRoof ? 'tetto coperto ricovero malga' : '',
        ].join(' ');

        const haystack = `${normName} ${normType} ${normLoc} ${normDesc} ${normOp} ${normNote} ${altStr} ${extraKeywords}`;
        const allTokensMatch = tokens.every(tk => haystack.includes(tk));
        if (!allTokensMatch) return null;

        let score = 0;
        if (normName === normQuery) score += 120;
        else if (normName.startsWith(normQuery)) score += 85;
        else if (normName.includes(normQuery)) score += 55;

        tokens.forEach(tk => {
          if (normName.startsWith(tk) || normName.includes(` ${tk}`)) score += 25;
        });

        if (favorites.has(p.id)) score += 20;
        if (p.userNote) score += 15;

        const distKm = getDistance(
          refOrigin.lat,
          refOrigin.lng,
          p.coordinates.lat,
          p.coordinates.lng
        );
        score += Math.max(0, 18 - distKm * 0.25);

        return { poi: p, score, distKm };
      })
      .filter((item): item is { poi: POI; score: number; distKm: number } => item !== null)
      .sort((a, b) => {
        if (searchSortMode === 'distance' || searchCategoryFilter === 'nearby') return a.distKm - b.distKm;
        return b.score - a.score;
      })
      // Lo stesso punto salvato più volte (scelto da ricerche diverse) compare una volta sola (difetto 55)
      .filter((item, idx, arr) => !arr.slice(0, idx).some(prev =>
        normalizeSearchText(prev.poi.name) === normalizeSearchText(item.poi.name) &&
        (prev.poi.osmSubkind || 'place') === (item.poi.osmSubkind || 'place') &&
        getDistance(prev.poi.coordinates.lat, prev.poi.coordinates.lng, item.poi.coordinates.lat, item.poi.coordinates.lng) < 0.35))
      .slice(0, 14)
      .map(item => item.poi);

    const initialList = syntheticCoordPoi ? [syntheticCoordPoi, ...scoredLocal] : scoredLocal;

    // Coordinate scritte a mano: niente ricerca online (dava lo stesso punto due volte)
    if (syntheticCoordPoi) {
      setIsRemoteAutocompleteLoading(false);
      setSearchSuggestions(initialList);
      return;
    }

    const remoteKey = `${normalizeSearchText(rawTrimmed)}|${searchCategoryFilter}|${isOffline ? 'offline' : 'online'}`;
      const showRemote = (remoteResults: POI[]) => {
        // Se ci sono già risultati vicini, scarta gli omonimi lontanissimi (es. «pord» → luoghi in Polonia)
        const hasNearby = initialList.length > 0 || remoteResults.some(p =>
          getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng) < 280
        );
        const filteredRemote = remoteResults.filter(p =>
          matchesSearchCategory(p, searchCategoryFilter) &&
          (!hasNearby || getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng) < 400)
        );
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
          const isDuplicateOfLocal = mergedList.some(ex => {
            const sameKind = (ex.osmSubkind || 'place') === (p.osmSubkind || 'place');
            const km = getDistance(ex.coordinates.lat, ex.coordinates.lng, p.coordinates.lat, p.coordinates.lng);
            // stesso nome vicino, oppure stesso tipo a meno di 150 m (nome in un'altra lingua)
            return sameKind && ((normalizeSearchText(ex.name) === normalizeSearchText(p.name) && km < 0.35) ||
              (km < 0.15 && ['peak', 'saddle', 'refuge', 'bivouac', 'shelter', 'fountain', 'water'].includes(p.osmSubkind || '')));
          });
          if (!isDuplicateOfLocal) {
            mergedList.push(p);
          }
        });
        // Prima chi si chiama così, poi chi ha le parole nel nome, in fondo chi è solo in quel comune
        // (es. «Canazei»: il paese prima delle fontane di Canazei)
        if (searchSortMode !== 'distance' && searchCategoryFilter !== 'nearby') {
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
        setSearchSuggestions(mergedList.slice(0, 22));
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
  }, [searchQuery, searchCategoryFilter, searchSortMode, isOffline, allPois, favorites, userLocation, normalizeSearchText, matchesSearchCategory, enrichPoiWithOsmAndMeta]);

  const ensureMarkerVisible = (poi: POI, map: maplibregl.Map, isRemote: boolean = false) => {
      const target: [number, number] = [poi.coordinates.lng, poi.coordinates.lat];
      const container = map.getContainer();
      const mapW = container.clientWidth;
      const mapH = container.clientHeight;
      if (!mapW || !mapH) return;

      // Dimensioni reali della card popup espansa (larghezza max 195px, altezza ~180px con padding e freccia)
      const cardWidth = Math.min(195, window.innerWidth - 32);
      const cardHeight = 180;

      // Margini di sicurezza rigorosi e dinamici in base ai pannelli attivi:
      const extraTop = (tourWaypoints.length > 0 ? 52 : 0) + (targetLock ? 48 : 0);
      const safeTop = 135 + extraTop;
      const safeBottom = weatherOverlayActive ? 155 : (isTrackPanelOpen ? Math.round(mapH * 0.42) : (inspectedLocation ? 125 : 85));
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

  const handleSuggestionClick = async (poi: POI, openFullSheet: boolean = false) => {
      setShowSuggestions(false);
      setActiveSuggestionIndex(-1);
      // Il nome scelto va nella casella senza far partire un'altra ricerca online (la rotellina restava accesa)
      remoteSearchRef.current = {
        key: `${normalizeSearchText(poi.name.trim())}|${searchCategoryFilter}`,
        results: [], pending: false, started: true,
      };
      setIsRemoteAutocompleteLoading(false);
      setSearchQuery(poi.name); 
      savePoiToRecentSearches(poi);
      
      setAllPois(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          if (!existingIds.has(poi.id)) {
              const updated = [...prev, poi];
              saveToDb(updated);
              return updated;
          }
          return prev;
      });

      // Difetto 40: il punto cercato resta visibile anche se i filtri lo escluderebbero,
      // senza accendere da soli tutto il suo tipo (prima si attivavano i punti panoramici)
      setSearchPinnedPoiId(poi.id);
      
      clearInspectedLocation();
      setSelectedPoi(poi);
      setIsDetailPanelOpen(openFullSheet); 
      
      if (viewMode === 'list' && !openFullSheet) {
          setHighlightedPoiId(poi.id);
          setTimeout(() => {
              const element = document.getElementById(`poi-card-${poi.id}`);
              if (element) {
                  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
          }, 120);
      } else if (mapRef.current) {
          ensureMarkerVisible(poi, mapRef.current, true);
      }

      if (poi.altitude === 0) {
          try {
             const enriched = await enrichPoisWithAltitude([poi]);
             if (enriched.length > 0) {
                 const fullPoi = enriched[0];
                 setAllPois(prev => prev.map(p => p.id === fullPoi.id ? fullPoi : p));
                 setSelectedPoi(prev => prev && prev.id === fullPoi.id ? fullPoi : prev);
                 savePoiToRecentSearches(fullPoi);
                 dbService.savePois([fullPoi]);
             }
          } catch(e) { console.error("Enrichment failed", e); }
      }
  };

  // Tocco su un rifugio o bivacco disegnato nella mappa: si apre come il segnaposto
  hutTapRef.current = (id) => {
    const map = mapRef.current;
    const poi = allPoisRef.current.find(p => p.id === id);
    if (!map || !poi) return;
    clearInspectedLocation();
    setSelectedPoi(poi);
    setIsDetailPanelOpen(false);
    ensureMarkerVisible(poi, map);
  };

  // Avvio della guida: a mappa pronta, una volta per apertura, se ci sono passi da vedere
  const tourCheckedRef = useRef(false);
  useEffect(() => {
    if (!isMapReady || tourCheckedRef.current) return;
    tourCheckedRef.current = true;
    const pending = pendingTourSteps();
    if (!pending.steps.length) return;
    const t = window.setTimeout(() => setTour(pending), 1500);
    return () => window.clearTimeout(t);
  }, [isMapReady]);

  // Guide dei menu: la prima volta che si apre un menu parte la sua guida (dopo la guida principale)
  const tourOpenRef = useRef(false);
  tourOpenRef.current = !!tour;
  const sectionOpen: Partial<Record<TourSection, boolean>> = {
    filters: isSidebarOpen,
    list: viewMode === 'list',
    layers: isLayersMenuOpen && !MapsSheet, // la guida spiega ancora il menu vecchio
    trails: isTrailsMenuOpen,
    offline: isOfflineManagerOpen,
    planner: isTourPlannerOpen,
    draw: isDrawingTour,
    track: isTrackPanelOpen && tracks.length > 0,
    card: !!inspectedLocation,
    detail: isDetailPanelOpen,
    weather: isWeatherPanelOpen,
    settings: isSettingsOpen,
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
    if (tour?.section && !sectionOpen[tour.section]) setTour(null);
  }, [sectionKey, tour]);

  /** Dalle Impostazioni: apre il menu e la sua guida. Le schede (punto, pianificatore...) servono un punto:
   *  la loro guida riparte la prossima volta che si aprono. */
  const openSectionGuide = (sec: TourSection) => {
    setIsSettingsOpen(false);
    forgetTourSection(sec);
    const show = () => window.setTimeout(() => setTour({ steps: TOURS[sec], isNews: false, section: sec }), 700);
    switch (sec) {
      case 'filters': setViewMode('map'); setIsSidebarOpen(true); show(); break;
      case 'layers': setViewMode('map'); setIsTrailsMenuOpen(false); setIsLayersMenuOpen(true); show(); break;
      case 'trails': setViewMode('map'); setIsLayersMenuOpen(false); setIsTrailsMenuOpen(true); show(); break;
      case 'offline': setIsOfflineManagerOpen(true); show(); break;
      case 'list': setViewMode('list'); show(); break;
      case 'weather': setViewMode('map'); handleOpenWeatherPanel(); show(); break;
      case 'settings': setIsSettingsOpen(true); show(); break;
      case 'draw': startDrawingTour(); show(); break;
      default:
        setViewMode('map');
        showToast('La guida partirà quando apri ' + TOUR_SECTION_LABELS[sec].toLowerCase());
    }
  };

  // Tocco su punti e linee della mappa (come Mapy): uno solo si apre subito, più di uno mostra la lista
  mapPoiTapRef.current = (hits, tap) => {
    const seen = new Set<string>();
    const choices: TapChoice[] = [];
    for (const f of hits) {
      if (f.layer.id === 'ov-huts') {
        const props = f.properties || {};
        const poi = allPoisRef.current.find(p => p.id === props.id);
        if (!poi || seen.has(poi.id)) continue;
        seen.add(poi.id);
        choices.push({
          key: poi.id, kind: props.kind === 'rifugio' ? 'rifugio' : 'bivacco',
          label: poi.name || poi.type,
          sub: `${poi.type}${poi.altitude > 0 ? ` · ${Math.round(poi.altitude)} m` : ''}`,
          pick: () => hutTapRef.current(poi.id),
        });
        continue;
      }
      const item = describeFeature(f, tap);
      if (!item) continue;
      // Stessa linea in più pezzi o stesso punto in due livelli (icona e nome): una riga sola
      const dedupe = item.line ? `${item.kind}|${item.title}|${item.facts.map(x => x.value).join('|')}` : item.key;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const sub = [item.kindLabel, ...item.facts.slice(0, 1).map(x => x.value)].filter(x => x && x !== item.title).join(' · ');
      choices.push({ key: dedupe, kind: item.kind, label: item.title, sub, pick: () => openMapItemRef.current(item) });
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
    if (!item.line || !map) {
      // Icona scelta: cerchio sotto l'icona, al posto del mirino
      if (map?.getSource(OVERLAY.highlight)) {
        setOverlayData(map, OVERLAY.highlight, featureCollection([
          { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [item.lng, item.lat] } },
        ]));
      }
      handleSelectMapPointRef.current(item.lat, item.lng, {
        title: item.title, kindLabel: item.title === item.kindLabel ? undefined : item.kindLabel, facts: item.facts, highlighted: true,
      });
      return;
    }
    const line = item.line;
    // Ricostruisce il tratto con le tessere caricate; ritorna le righe della scheda
    const trace = () => {
      const traced = traceLine(map, line);
      setOverlayData(map, OVERLAY.highlight, featureCollection(traced.lines.map(l => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l } }))));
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
      setIsTrackPanelExpanded(false);
      setIsDetailPanelOpen(false);
      centerOnTrack(track, true);
    } else {
      setIsTourPlannerOpen(true);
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

  // --- [MODULAR FEATURE 1.3] CALCOLO AUTOMATICO PERCORSO MULTI-TAPPA & RENDERING MAPPA ---
  useEffect(() => {
    if (tourWaypoints.length < 2) {
      setComputedTourRoute(null);
      setIsComputingTour(false);
      return;
    }

    let cancelled = false;
    setIsComputingTour(true);

    computeHikingTourRoute(tourWaypoints, tourLoopBack, tourProfile, tourPace)
      .then(res => {
        if (cancelled) return;
        setComputedTourRoute(res);
      })
      .catch(err => {
        console.warn("Tour routing error:", err);
      })
      .finally(() => {
        if (!cancelled) setIsComputingTour(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tourWaypoints, tourLoopBack, tourProfile, tourPace]);

  const updateTourPlannerLayer = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (!tourPlannerLayerGroupRef.current) tourPlannerLayerGroupRef.current = new MarkerGroup();
    const group = tourPlannerLayerGroupRef.current;
    group.clear();

    // 1. Percorso calcolato sui sentieri (bordo scuro + linea verde; tratteggiata se in linea retta),
    //    oppure linea provvisoria leggera durante il calcolo
    const lines = [];
    if (tourWaypoints.length > 0 && computedTourRoute && computedTourRoute.latlngs.length >= 2) {
      const br = computedTourRoute.legBreaks;
      if (br && br.length === tourWaypoints.length + (tourLoopBack ? 1 : 0) && tourWaypoints.some(w => w.straight)) {
        // Tratti in linea retta tratteggiati, quelli sui sentieri continui
        for (let i = 0; i < br.length - 1; i++) {
          const part = computedTourRoute.latlngs.slice(br[i], br[i + 1] + 1);
          if (part.length >= 2) lines.push(lineFeature(part, { kind: 'route', dashed: !!tourWaypoints[i + 1]?.straight && !tourWaypoints[i + 1]?.via?.length }));
        }
      } else {
        lines.push(lineFeature(computedTourRoute.latlngs, { kind: 'route', dashed: computedTourRoute.routingSource === 'direct_trail' }));
      }
    } else if (tourWaypoints.length >= 2 && isComputingTour) {
      const directLatLngs: [number, number][] = tourWaypoints.map(w => [w.lat, w.lng]);
      if (tourLoopBack) directLatLngs.push([tourWaypoints[0].lat, tourWaypoints[0].lng]);
      lines.push(lineFeature(directLatLngs, { kind: 'draft' }));
    }
    setOverlayData(map, OVERLAY.tour, featureCollection(lines));

    // 2. Marker numerati per ciascuna tappa (1, 2, 3...)
    tourWaypoints.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === tourWaypoints.length - 1 && tourWaypoints.length > 1 && !tourLoopBack;
      const badgeBg = isStart
        ? 'bg-emerald-600 border-white text-white'
        : isEnd
        ? 'bg-orange-600 border-white text-white'
        : 'bg-zinc-900 border-emerald-400 text-emerald-300';

      const wpIcon = divIcon({
        className: 'tour-waypoint-marker',
        html: `
          <div class="relative flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-pointer group">
            <div class="w-7 h-7 rounded-full border-2 shadow-xl flex items-center justify-center font-mono text-xs font-black ${badgeBg} transition-transform group-hover:scale-110">
              ${idx + 1}
            </div>
            <div class="mt-0.5 px-1.5 py-0.2 rounded bg-zinc-950/90 border border-zinc-700 text-[9px] font-bold text-white whitespace-nowrap shadow-md max-w-[110px] truncate">
              ${escapeHtml(wp.name)}
            </div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      group.add(new ProMarker(map, [wp.lat, wp.lng], wpIcon, {
        zIndex: 12000 + idx * 10,
        onClick: () => (drawingTourRef.current ? removeTourWaypointAt(idx) : setIsTourPlannerOpen(true)),
        onDragEnd: (lat, lng) => moveTourWaypointTo(idx, lat, lng),
      }));
    });
  }, [tourWaypoints, computedTourRoute, tourLoopBack, isMapReady, isComputingTour, moveTourWaypointTo, removeTourWaypointAt]);

  useEffect(() => {
    updateTourPlannerLayer();
  }, [updateTourPlannerLayer, viewMode]);

  // Promuove il Tour pianificato in una traccia GPX attiva completa (con Profilo 1.1, Analisi Fondo/SAC 1.2 e Meteo Orario)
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
        : `Tour: ${firstWp.name} → ${lastWp.name}`;

    const newTrack: LoadedTrack = {
      id: `tour-${Date.now()}`,
      name: tourName,
      latlngs: computedTourRoute.latlngs,
      points: computedTourRoute.points,
      stats: computedTourRoute.stats,
      color: TRACK_COLORS[tracks.length % TRACK_COLORS.length],
    };

    setTracks(prev => [...prev, newTrack]);
    setFocusedTrackId(newTrack.id);
    setFilterByTrack(true);
    setIsTrackPanelOpen(true);
    setIsTrackPanelExpanded(false);
    setIsTourPlannerOpen(false);
    setIsDetailPanelOpen(false);
    centerOnTrack(newTrack, true);
    showToast("Tour caricato nel Profilo Altimetrico e Analisi Percorso!");
  }, [computedTourRoute, tourWaypoints, tourLoopBack, tracks.length]);

  // Esporta il Tour pianificato (Tappe + Tracciato completo sui sentieri con quote DEM) in un file .GPX standard
  const exportPlannedTourToGpx = useCallback(() => {
    if (!computedTourRoute || tourWaypoints.length < 2) {
      showToast("Aggiungi almeno 2 tappe per esportare il Tour in .GPX");
      return;
    }

    const escapeXml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const wptsXml = tourWaypoints
      .map(
        (w, i) => `  <wpt lat="${w.lat.toFixed(6)}" lon="${w.lng.toFixed(6)}">
    <ele>${w.altitude || 0}</ele>
    <name>${escapeXml(`${i + 1}. ${w.name}`)}</name>
    <type>${escapeXml(w.category || 'Tappa Tour')}</type>
  </wpt>`
      )
      .join('\n');

    const trkptsXml = computedTourRoute.points
      .map(
        pt => `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}">
        <ele>${Math.round(pt.ele)}</ele>
      </trkpt>`
      )
      .join('\n');

    const firstWp = tourWaypoints[0];
    const lastWp = tourLoopBack ? tourWaypoints[0] : tourWaypoints[tourWaypoints.length - 1];
    const tourTitle = `Pro Explorer Tour: ${firstWp.name} - ${lastWp.name}`;

    const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pro Explorer - Tour Planner" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(tourTitle)}</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
${wptsXml}
  <trk>
    <name>${escapeXml(tourTitle)}</name>
    <trkseg>
${trkptsXml}
    </trkseg>
  </trk>
</gpx>`;

    const dateStr = new Date().toISOString().slice(0, 10);
    exportTextFile(`proexplorer_tour_${dateStr}.gpx`, gpxContent, 'application/gpx+xml')
      .then(r => { if (r !== 'cancelled') showToast('File .GPX del Tour esportato'); })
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
      setIsOfflineManagerOpen(false);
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
              exposure: Exposure.VARIOUS,
              signal: SignalStrength.NONE,
              hasWater: false,
              hasRoof: false,
              hasElectricity: false,
              hasFireplace: false,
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
          setAllPois(prev => { 
              const existingIds = new Set(prev.map(p => p.id)); 
              const combined = [...prev, ...results.filter(p => !existingIds.has(p.id))]; 
              saveToDb(combined); 
              return combined; 
          }); 
          setSearchPinnedPoiId(target.id); // difetto 40: niente filtri accesi da soli
          clearInspectedLocation();
          setSelectedPoi(target); 
          setIsDetailPanelOpen(false); 
          
          if (viewMode === 'list') {
              setHighlightedPoiId(target.id);
              setTimeout(() => {
                  const element = document.getElementById(`poi-card-${target.id}`);
                  if (element) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 120);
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
  const handleGpxUpload = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = (e) => { try { const text = e.target?.result as string; const parser = new DOMParser(); const xmlDoc = parser.parseFromString(text, "text/xml"); const isTruncated = xmlDoc.getElementsByTagName("parsererror").length > 0; const allPts = Array.from(xmlDoc.getElementsByTagName("trkpt")); if (isTruncated) allPts.pop(); const trkpts = allPts.filter(p => { const la = parseFloat(p.getAttribute("lat") || ""), lo = parseFloat(p.getAttribute("lon") || ""); return Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la !== 0 || lo !== 0); }); const skippedPts = allPts.length - trkpts.length; let badEles = 0; const rawEles = trkpts.map(p => { const txt = p.getElementsByTagName("ele")[0]?.textContent?.trim(); if (!txt) return undefined; const v = parseFloat(txt.replace(',', '.')); if (Number.isFinite(v)) return v; badEles++; return undefined; }); let lastEle = rawEles.find(v => v !== undefined) ?? 0; const fixedEles = rawEles.map(v => (lastEle = v ?? lastEle)); if (trkpts.length === 0) { showToast("Nessuna traccia valida trovata."); return; } const points: TrackPoint[] = []; const latlngs: [number, number][] = []; let totalDist = 0, gain = 0, loss = 0, minEle = Infinity, maxEle = -Infinity, minEleIdx = 0, maxEleIdx = 0; let maxGrade = 0; let gradeAccumulator = 0; let totalTime = 0; let hasTime = false; let sumHr = 0, maxHr = 0, hrCount = 0; let sumTemp = 0, tempCount = 0; let ascentTimeSeconds = 0; for (let i = 0; i < trkpts.length; i++) { const lat = parseFloat(trkpts[i].getAttribute("lat") || "0"); const lng = parseFloat(trkpts[i].getAttribute("lon") || "0"); const ele = fixedEles[i]; const timeNode = trkpts[i].getElementsByTagName("time")[0]; let timeTs: number | undefined = undefined; if (timeNode) { const ts = new Date(timeNode.textContent || "").getTime(); if (Number.isFinite(ts)) { hasTime = true; timeTs = ts; } } let hr = undefined, temp = undefined, cadence = undefined; const extensions = trkpts[i].getElementsByTagName("extensions")[0]; if (extensions) { const hrNode = extensions.querySelector("hr, heartrate, *[nodeName='gpxtpx:hr'], *[nodeName='gpxtpx:heartrate']"); if (hrNode && Number.isFinite(parseFloat(hrNode.textContent || ""))) { hr = parseFloat(hrNode.textContent); sumHr += hr; if (hr > maxHr) maxHr = hr; hrCount++; } const tempNode = extensions.querySelector("atemp, temp, temperature, *[nodeName='gpxtpx:atemp'], *[nodeName='gpxtpx:temp']"); if (tempNode && Number.isFinite(parseFloat(tempNode.textContent || ""))) { temp = parseFloat(tempNode.textContent); sumTemp += temp; tempCount++; } const cadNode = extensions.querySelector("cad, cadence, *[nodeName='gpxtpx:cad'], *[nodeName='gpxtpx:cadence']"); if (cadNode && cadNode.textContent) { cadence = parseFloat(cadNode.textContent); } } latlngs.push([lat, lng]); let distStep = 0; if (i > 0) { const prev = points[i-1]; distStep = getDistance(prev.lat, prev.lng, lat, lng); totalDist += distStep; const eleDiff = ele - prev.ele; if (eleDiff > 0) { gain += eleDiff; if (hasTime && timeTs && prev.time) { const dt = (timeTs - prev.time) / 1000; if (dt > 0 && dt < 120) { ascentTimeSeconds += dt; } } } else { loss += Math.abs(eleDiff); } if (distStep > 0.01) { const grade = Math.abs((eleDiff / (distStep * 1000)) * 100); if (grade < 100) { if (grade > maxGrade) maxGrade = grade; gradeAccumulator += grade; } } if (hasTime && timeTs && prev.time) { totalTime += (timeTs - prev.time) / 1000; } } if (ele < minEle) { minEle = ele; minEleIdx = i; } if (ele > maxEle) { maxEle = ele; maxEleIdx = i; } points.push({ lat, lng, ele, dist: totalDist, time: timeTs, hr, temp, cadence }); } const wpts = xmlDoc.getElementsByTagName("wpt"); for (let w = 0; w < wpts.length; w++) { const wLat = parseFloat(wpts[w].getAttribute("lat") || "0"); const wLng = parseFloat(wpts[w].getAttribute("lon") || "0"); const wEleNode = wpts[w].getElementsByTagName("ele")[0]; const wEle = wEleNode ? parseFloat((wEleNode.textContent || "0").replace(',', '.')) : 0; if (wEle > maxEle && points.length > 0) { let cIdx = -1; let cDist = 0.15; for (let pIdx = 0; pIdx < points.length; pIdx++) { const d = getDistance(wLat, wLng, points[pIdx].lat, points[pIdx].lng); if (d < cDist) { cDist = d; cIdx = pIdx; } } if (cIdx !== -1) { points[cIdx].ele = wEle; maxEle = wEle; maxEleIdx = cIdx; } } } const step = Math.ceil(points.length / 400); const simplifiedPoints = points.filter((_, i) => i === 0 || i === points.length - 1 || i === maxEleIdx || i === minEleIdx || i % step === 0); let estimatedTime = 0; let isEstimated = false; const hSpd = Math.max(1.5, userSettingsRef.current.horizSpeedKmh || 4.0); const upSpd = Math.max(150, userSettingsRef.current.ascentSpeedMh || 350.0); if (!hasTime || totalTime === 0) { isEstimated = true; estimatedTime = (totalDist / hSpd) * 3600 + (gain / upSpd) * 3600; totalTime = estimatedTime; ascentTimeSeconds = (gain / upSpd) * 3600; } const avgSpeed = totalTime > 0 ? (totalDist / (totalTime / 3600)) : 0; const avgGrade = points.length > 1 ? gradeAccumulator / points.length : 0; let vam = 0; if (ascentTimeSeconds > 600 && gain > 50) { vam = (gain / (ascentTimeSeconds / 3600)); } const newTrack: LoadedTrack = { id: crypto.randomUUID(), name: file.name.replace(/\.gpx$/i, ''), latlngs: latlngs, points: simplifiedPoints, stats: { totalDistance: totalDist, elevationGain: gain, elevationLoss: loss, minElevation: minEle === Infinity ? 0 : minEle, maxElevation: maxEle === -Infinity ? 0 : maxEle, totalTimeSeconds: totalTime, avgSpeedKmh: avgSpeed, maxGrade: maxGrade, avgGrade: avgGrade, isEstimatedTime: isEstimated, vam: vam > 0 ? Math.round(vam) : undefined, avgHr: hrCount > 0 ? Math.round(sumHr / hrCount) : undefined, maxHr: maxHr > 0 ? Math.round(maxHr) : undefined, avgTemp: tempCount > 0 ? Math.round(sumTemp / tempCount) : undefined }, color: TRACK_COLORS[tracks.length % TRACK_COLORS.length], hidden: false, eles: points.map(p => p.ele), times: hasTime ? points.map(p => p.time) : undefined }; setTracks(prev => [...prev, newTrack]); setFocusedTrackId(newTrack.id); setFilterByTrack(true); setIsTrackPanelOpen(true); setIsTrackPanelExpanded(false); setIsTrailsMenuOpen(false); setIsSidebarOpen(false); setIsDetailPanelOpen(false); centerOnTrack(newTrack, true); if (isTruncated) showToast(`File GPX incompleto o danneggiato: caricati solo i primi ${points.length} punti.`); else if (skippedPts || badEles) showToast(`File GPX in parte danneggiato: ${[skippedPts && `punti senza posizione saltati: ${skippedPts}`, badEles && `quote sbagliate corrette: ${badEles}`].filter(Boolean).join(", ")}.`); } catch (err) { console.error("GPX Parse Error", err); showToast("Errore nel caricamento del file GPX."); } }; reader.readAsText(file); event.target.value = ''; };
  const removeTrack = (id: string) => { setTracks(prev => { const newTracks = prev.filter(t => t.id !== id); if (newTracks.length === 0) setFilterByTrack(false); return newTracks.map((t, idx) => ({...t, color: TRACK_COLORS[idx % TRACK_COLORS.length]})); }); if (focusedTrackId === id) setFocusedTrackId(null); setHoveredTrackIndex(null); };
  const toggleTrackVisibility = (id: string) => {
    setTracks(prev => prev.map(t => (t.id === id ? { ...t, hidden: !t.hidden } : t)));
  };
  const centerOnTrack = (track: LoadedTrack, withOffset = false) => {
    const map = mapRef.current;
    if (!map || track.latlngs.length === 0) return;
    const lats = track.latlngs.map(p => p[0]);
    const lngs = track.latlngs.map(p => p[1]);
    const vh = map.getContainer().clientHeight || window.innerHeight;
    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: { top: 50, left: 50, right: 50, bottom: 50 + (withOffset ? Math.round(vh * 0.36) : 0) } }
    );
  };
  // Lista a blocchi: si disegnano 60 schede, le altre arrivano scorrendo (con migliaia di punti
  // disegnarle tutte insieme bloccava il passaggio alla lista)
  const LIST_PAGE = 60;
  const [listRenderLimit, setListRenderLimit] = useState(LIST_PAGE);
  const listObserverRef = useRef<IntersectionObserver | null>(null);
  const listSentinelRef = useCallback((el: HTMLDivElement | null) => {
    listObserverRef.current?.disconnect();
    listObserverRef.current = null;
    if (!el) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setListRenderLimit(n => n + LIST_PAGE);
    }, { rootMargin: '600px' });
    observer.observe(el);
    listObserverRef.current = observer;
  }, []);

  useEffect(() => { if (viewMode === 'map') setListRenderLimit(LIST_PAGE); }, [viewMode]);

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

  const filteredPois = useMemo(() => { 
    return allPois.filter(p => {
      if (searchPinnedPoiId && p.id === searchPinnedPoiId) return true; // punto scelto dalla ricerca
      if (showFavoritesOnly && !favorites.has(p.id)) return false;
      if (filterByTrack && tracks.length > 0) { 
        const { lat, lng } = p.coordinates;
        const isNearAny = trackFilterShapes.some(sh =>
          lat >= sh.minLat && lat <= sh.maxLat && lng >= sh.minLng && lng <= sh.maxLng &&
          isPointNearPolyline(p.coordinates, sh.line, trackBuffer));
        if (!isNearAny) return false; 
      } 
      return matchesPoiFilter(p, {
        types: selectedTypes, minAltitude, maxAltitude, exposures: selectedExposures,
        water: filterWater, roof: filterRoof, minCapacity, fireplace: filterFireplace, fee: filterFee, open: filterOpen,
      });
    }); 
  }, [allPois, searchPinnedPoiId, selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterRoof, showFavoritesOnly, favorites, minCapacity, filterFireplace, filterFee, filterOpen, filterByTrack, tracks, trackBuffer, trackFilterShapes]);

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

      if (newPois.length > 0) {
        const knownIds = new Set(allPoisRef.current.map(p => p.id));
        const added = newPois.filter(p => !knownIds.has(p.id));
        if (added.length > 0) {
          setAllPois(prev => {
            const ids = new Set(prev.map(p => p.id));
            const reallyNew = added.filter(p => !ids.has(p.id));
            return reallyNew.length > 0 ? [...prev, ...reallyNew] : prev;
          });
          // Salva solo i POI nuovi (non sovrascrive note/preferiti dei POI già presenti)
          dbService.savePois(added).catch(err => console.warn('Salvataggio POI fallito:', err));
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') console.warn('Caricamento POI Overpass fallito:', err);
    } finally {
      if (overpassAbortRef.current === controller) {
        overpassAbortRef.current = null;
        setIsSearchingArea(false);
      }
    }
  };
  const updateCenterWeather = async () => { if (!mapRef.current || isOfflineRef.current) return; if (weatherAbortController.current) { weatherAbortController.current.abort(); } const controller = new AbortController(); weatherAbortController.current = controller; const center = mapRef.current.getCenter(); try { const res = await fetch( `https://api.open-meteo.com/v1/forecast?latitude=${center.lat.toFixed(4)}&longitude=${center.lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,weather_code`, { signal: controller.signal } ); if (!res.ok) { return; } const data = await res.json(); if (data.current) { const cw = { temp: data.current.temperature_2m, code: data.current.weather_code, humidity: data.current.relative_humidity_2m }; setCenterWeather(cw); try { localStorage.setItem('mountpro_center_weather_v1', JSON.stringify(cw)); } catch {} } } catch (e: any) { if (e.name === 'AbortError') return; } finally { if (weatherAbortController.current === controller) { weatherAbortController.current = null; } } };
  
  const handleOpenWeatherPanel = async (overrideCoords?: { lat: number; lng: number }) => { 
    setIsWeatherPanelOpen(true); 
    const targetCoords = overrideCoords || (mapRef.current ? mapRef.current.getCenter() : { lat: 46.2, lng: 11.4 }); 
    setIsLoadingAreaWeather(true); 
    try { 
      const data = await analyzeLocationPhysics(targetCoords.lat, targetCoords.lng); 
      setAreaWeatherInfo(data); 
    } finally { 
      setIsLoadingAreaWeather(false); 
    } 
  };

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
      altitude: null,
      isLoadingAltitude: true,
      weather: null,
      isLoadingWeather: true,
      signalEstimate: null,
      isLoadingSignal: true,
    });

    // Niente mirino: l'elemento toccato (icona, sentiero, impianto...) è già evidenziato da chi chiama;
    // per un punto vuoto della mappa basta un piccolo cerchio (livello ov-highlight-point)
    if (mapRef.current) {
      inspectedMarkerRef.current?.remove();
      inspectedMarkerRef.current = null;
      if (!info?.highlighted && mapRef.current.getSource(OVERLAY.highlight)) {
        setOverlayData(mapRef.current, OVERLAY.highlight, featureCollection([
          { type: 'Feature', properties: { spot: true }, geometry: { type: 'Point', coordinates: [lng, lat] } },
        ]));
      }
    }

    // Risoluzione altimetrica DEM puntuale + sincronizzazione automatica con Punta / Target Lock
    fetchAltitudeForCoordinate(lat, lng)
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

    // Unificata richiesta meteo + stima copertura rete cellulare (dimezza chiamate di rete in quota)
    analyzeLocationPhysics(lat, lng)
      .then(analysis => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return {
            ...prev,
            signalEstimate: analysis.signalEstimate,
            isLoadingSignal: false,
            isLoadingWeather: false,
            weather: analysis.weather
              ? {
                  temp: Math.round(analysis.weather.temp),
                  code: analysis.weather.conditionCode,
                  humidity: Math.round(analysis.weather.humidity),
                  windSpeed: Math.round(analysis.weather.windSpeed || 0),
                  savedAt: analysis.weather.savedAt,
                }
              : prev.weather,
          };
        });
      })
      .catch(() => {
        setInspectedLocation(prev => {
          if (!prev || prev.lat !== lat || prev.lng !== lng) return prev;
          return { ...prev, isLoadingSignal: false, isLoadingWeather: false };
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
      name: `Punto Quota ${inspectedLocation.altitude ? `${inspectedLocation.altitude} m` : 'Mappa'}`,
      type: POIType.VIEWPOINT,
      coordinates: { lat: inspectedLocation.lat, lng: inspectedLocation.lng },
      altitude: inspectedLocation.altitude || 0,
      exposure: Exposure.SOUTH,
      signal: SignalStrength.NONE,
      capacity: 0,
      hasWater: false,
      hasRoof: false,
      hasElectricity: false,
      hasFireplace: false,
      isFree: true,
      isOpen: true,
      source: 'local',
      description: `Punto selezionato su mappa (${inspectedLocation.lat.toFixed(5)}, ${inspectedLocation.lng.toFixed(5)}).`,
      imageUrl: '',
    };
    setAllPois(prev => [newWaypoint, ...prev]);
    await dbService.savePois([newWaypoint]);
    showToast("Punto salvato come Waypoint!");
    setSelectedPoi(newWaypoint);
    clearInspectedLocation();
  };

  useEffect(() => { if (!isSidebarOpen && !isOfflineRef.current && viewMode === 'map') executeFetch(); }, [isSidebarOpen, viewMode]);
  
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
  const hasTerrainFile = !!outdoorInfo.terrain;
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
            if (__NEVE_PROVA__ && !drawingTourRef.current && tapWebcamRef.current(pt)) return;
            const ski = __NEVE_PROVA__ && !drawingTourRef.current ? featureAt(map, pt as any, ['ov-scialp-line', 'ov-scialp-giu'], 8) : null;
            if (ski) { clearInspectedLocation(); setSelectedPoi(null); setSkiTour(ski.properties as SkiTour); return; }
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
              if (navigator.vibrate) {
                try { navigator.vibrate(40); } catch (err) {}
              }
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
            if (navigator.vibrate) {
              try { navigator.vibrate(40); } catch (err) {}
            }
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
            // Disegno del percorso: il tocco mette una tappa
            if (drawingTourRef.current) {
              const hits = pointsAt(map, e.point);
              // Tocco sulla linea del percorso (non su un punto con nome): tappa in mezzo a quel tratto
              if (!hits.length && featureAt(map, e.point, [...TAPPABLE_LAYERS.tour], 10) && insertTapOnLineRef.current(e.lngLat)) return;
              addTapWaypointRef.current(e.lngLat, hits);
              return;
            }
            // Webcam (solo in prova): basta un tocco, l'icona è un pulsante
            // (non se il tocco serve a chiudere un menu)
            if (__NEVE_PROVA__ && !pickingTargetOriginRef.current && !menuOpenRef.current && Date.now() - lastMenuClosedAtRef.current >= 600 && tapWebcamRef.current(e.point)) return;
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
            // Regole in docs/regole-interazione.md: il tocco chiude solo i menu (lo fa il tocco fuori) e
            // nasconde/mostra i pulsanti; le schede si chiudono solo con la X o con Indietro
            toggleChromeOnEmptyTapRef.current();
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
  useEffect(() => { 
    if (weatherOverlayActive && radarFrames.length === 0) { 
      setIsRadarLoading(true);
      fetch('https://api.rainviewer.com/public/weather-maps.json')
        .then(res => res.json())
        .then((data) => { 
          const { host, frames } = radarFramesFrom(data);
          if (frames.length > 0) {
            setRadarFrames(frames); 

            const map = mapRef.current;
            if (map) {
              const urls = frames.map(frame => `${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`);
              const lastIdx = Math.max(0, frames.length - 1);
              // Lo stile può essere ancora in caricamento (es. cambio di mappa): si aspetta che sia pronto
              const apply = () => {
                setMapRadarFrames(map, urls);
                radarLayersRef.current = urls;
                showRadarFrame(map, lastIdx);
              };
              if (map.isStyleLoaded()) apply(); else map.once('idle', apply);
              setCurrentFrameIndex(lastIdx);
              setIsRadarPlaying(true);
            }
          } 
        })
        .catch(err => {
          console.error("RainViewer Fetch Error", err);
          showToast("Errore di caricamento radar precipitazioni");
        })
        .finally(() => {
          setIsRadarLoading(false);
        }); 
    } else if (!weatherOverlayActive) { 
      if (mapRef.current) clearRadar(mapRef.current);
      radarLayersRef.current = [];  
      setRadarFrames([]); 
      setCurrentFrameIndex(-1); 
      setIsRadarPlaying(false); 
      setIsRadarLoading(false);
    } 
  }, [weatherOverlayActive]);

  useEffect(() => { 
    let interval: ReturnType<typeof setInterval>; 
    if (isRadarPlaying && radarFrames.length > 0) { 
      interval = setInterval(() => { 
        setCurrentFrameIndex(prev => { 
          const next = prev + 1; 
          return next >= radarFrames.length ? 0 : next; 
        }); 
      }, 650); 
    } 
    return () => clearInterval(interval); 
  }, [isRadarPlaying, radarFrames]);

  useEffect(() => { 
    if (!mapRef.current || !isMapReady) return; 
    if (radarLayersRef.current.length > 0) showRadarFrame(mapRef.current, currentFrameIndex); 
  }, [currentFrameIndex, radarFrames, isMapReady]); 
  // Il file "OSM Montagna" o il rilievo sono cambiati (scaricati o cancellati): si ricarica lo stile,
  // tenendo tracce, percorsi e radar
  const [styleEpoch, setStyleEpoch] = useState(0);
  const loadedArchiveRef = useRef<PMTiles | null | undefined>(undefined);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    if (loadedArchiveRef.current === undefined) {
      loadedArchiveRef.current = outdoorArchive;
      return;
    }
    if (loadedArchiveRef.current === outdoorArchive) return;
    loadedArchiveRef.current = outdoorArchive;
    replaceBaseStyle(map, buildMainStyle({ demMaxZoom: demMaxZoomRef.current, theme: mapThemeRef.current }), () => {
      ensureOverlayLayers(map);
      setStyleEpoch(e => e + 1);
    });
  }, [outdoorArchive, isMapReady]);

  // Mappa di base e livelli invernali: sono tutti nello stile, qui si sceglie cosa mostrare
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    applyBaseVisibility(map, {
      style: mapStyle,
      hasOutdoor: !!outdoorArchive && !mapsView?.outOfZone,
      contours: showContours,
      slope: showSlopeAngles,
      aspect: showAspect,
      satellite: satelliteContent,
      // In prova gli itinerari di scialpinismo li disegna MapsSheet, con salite e discese
      winter: mapsView ? { ...winterContent, skitour: false } : winterContent,
      outdoor: mapsView?.outdoor,
      snowSat: mapsView?.snowSat ? { ...mapsView.snowSat, skitour: false } : undefined,
      snowOnPhoto: mapsView?.snowOnPhoto,
    });
  }, [mapStyle, isMapReady, showContours, showSlopeAngles, showAspect, satelliteContent, winterContent, outdoorArchive, styleEpoch, mapsView]);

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
      // Scaduto: grigio, mai il colore di un pericolo che può essere cambiato
      const expired = !!b && isBulletinExpired(b);
      return {
        type: 'Feature' as const,
        geometry: feature.geometry,
        properties: {
          stroke: isLow ? '#3f6212' : '#27272a',
          weight: isLow ? 1.2 : 0.8,
          strokeOpacity: isLow ? 0.7 : 0.6,
          fill: expired ? '#71717a' : DANGER_COLORS[level],
          fillOpacity: expired ? 0.3 : b && level > 0 ? (isLow ? 0.3 : 0.26) : 0,
        },
      };
    });
    setOverlayData(map, OVERLAY.avalanche, featureCollection(features));
  }, [isMapReady, showAvalancheLayer, microRegions, avalancheSet, avalancheClock, styleEpoch]);
  
  // Rifugi e bivacchi sempre visibili nella mappa. Quelli già mostrati come segnaposto (filtro attivo)
  // o il punto scelto non si ripetono.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;
    const shown = new Set(filteredPois.map(p => p.id));
    if (selectedPoi) shown.add(selectedPoi.id);
    const features = allPois
      .filter(p => (p.type === POIType.REFUGE || p.type === POIType.BIVOUAC) && !shown.has(p.id))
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
  }, [isMapReady, allPois, filteredPois, selectedPoi?.id, styleEpoch]);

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
    const zoom = Math.floor(getAppZoom(map));

    const clustersAndPoints = sc.getClusters(bbox, zoom);
    const activeMarkerKeys = new Set<string>();

    // 1. Render/Aggiorna i cluster e i singoli POI visibili nell'area corrente
    clustersAndPoints.forEach(item => {
      const [lng, lat] = item.geometry.coordinates;
      const isCluster = item.properties && 'cluster' in item.properties && (item.properties as any).cluster;

      if (isCluster) {
        const clusterProps = item.properties as ClusterProperties;
        const clusterId = clusterProps.cluster_id;
        const count = clusterProps.point_count;
        const key = `cluster-${clusterId}`;
        activeMarkerKeys.add(key);

        if (markers.has(key)) {
          const m = markers.get(key)!;
          const prevCount = (m as any)._clusterCount;
          if (prevCount !== count) {
            m.setIcon(createClusterIcon(count));
            (m as any)._clusterCount = count;
          }
          m.setLatLng([lat, lng]);
        } else {
          const m = new ProMarker(map, [lat, lng], createClusterIcon(count), {
            zIndex: 500,
            onClick: () => {
              if (!mapRef.current || !superclusterRef.current) return;
              const curZoom = getAppZoom(mapRef.current);
              let expansionZoom = superclusterRef.current.getClusterExpansionZoom(clusterId);
              if (expansionZoom <= curZoom) {
                expansionZoom = curZoom + 2;
              }
              mapRef.current.flyTo({ center: [lng, lat], zoom: toMapZoom(Math.min(expansionZoom, 17)), duration: 450 });
            },
          });

          (m as any)._clusterCount = count;

          markers.set(key, m);
        }
      } else {
        const poi = (item.properties as { poi: POI }).poi;
        const key = `poi-${poi.id}`;
        activeMarkerKeys.add(key);

        const isSelected = selectedPoi?.id === poi.id;
        const isFav = favorites.has(poi.id);
        const analysis = isSelected ? geoAnalysis : null;

        if (markers.has(key)) {
          const m = markers.get(key)!;
          const prevState = (m as any)._customState || {};
          const prevLevel = prevState.analysis?.signalEstimate?.level;
          const currLevel = analysis?.signalEstimate?.level;
          if (prevState.isSelected !== isSelected || prevState.isFav !== isFav || (isSelected && prevLevel !== currLevel)) {
            m.setIcon(createCustomIcon(poi, isSelected, isFav, analysis));
            m.setZIndex(isSelected ? 100000 : (isFav ? 500 : 0));
            (m as any)._customState = { isSelected, isFav, analysis };
          }
          m.setLatLng([poi.coordinates.lat, poi.coordinates.lng]);
        } else {
          const m = new ProMarker(map, [poi.coordinates.lat, poi.coordinates.lng], createCustomIcon(poi, isSelected, isFav, analysis), {
            zIndex: isSelected ? 100000 : (isFav ? 500 : 0),
            onClick: () => {
              clearInspectedLocation();
              setSelectedPoi(poi);
              setIsDetailPanelOpen(false);
              ensureMarkerVisible(poi, map);
            },
          });
          (m as any)._customState = { isSelected, isFav, analysis };

          markers.set(key, m);
        }
      }
    });

    // 2. Se un POI è selezionato (es. da ricerca globale/offline o click), renderizzalo sempre unclustered con la sua card espansa attiva
    if (selectedPoi) {
      const isPoiRendered = true;
      if (isPoiRendered) {
        const key = `poi-${selectedPoi.id}`;
        activeMarkerKeys.add(key);
        const isFav = favorites.has(selectedPoi.id);

        if (markers.has(key)) {
          const m = markers.get(key)!;
          m.setIcon(createCustomIcon(selectedPoi, true, isFav, geoAnalysis));
          m.setZIndex(100000);
          (m as any)._customState = { isSelected: true, isFav, analysis: geoAnalysis };
          m.setLatLng([selectedPoi.coordinates.lat, selectedPoi.coordinates.lng]);
        } else {
          const m = new ProMarker(map, [selectedPoi.coordinates.lat, selectedPoi.coordinates.lng], createCustomIcon(selectedPoi, true, isFav, geoAnalysis), {
            zIndex: 100000,
            onClick: () => {
              clearInspectedLocation();
              setSelectedPoi(selectedPoi);
              setIsDetailPanelOpen(false);
              ensureMarkerVisible(selectedPoi, map);
            },
          });

          (m as any)._customState = { isSelected: true, isFav, analysis: geoAnalysis };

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
  }, [isMapReady, viewMode, selectedPoi, favorites, geoAnalysis, filteredPois]);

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
    const pointsToIndex = selectedPoi
      ? filteredPois.filter(p => p.id !== selectedPoi.id)
      : filteredPois;

    const features: PointFeature<{ poi: POI }>[] = pointsToIndex.map(poi => ({
      type: 'Feature',
      properties: { poi },
      geometry: {
        type: 'Point',
        coordinates: [poi.coordinates.lng, poi.coordinates.lat],
      },
    }));

    const sc = new Supercluster<{ poi: POI }>({
      radius: 72, // Raggio raggruppamento in pixel (con l'archivio della zona ci sono migliaia di punti: meno icone = mappa fluida)
      maxZoom: 15, // A zoom >= 16 tutti i punti sono sempre visibili singolarmente
      minPoints: 2, // Almeno 2 punti per formare un cluster
    });
    sc.load(features);
    superclusterRef.current = sc;

    updateMapClustersRef.current();
  }, [filteredPois, selectedPoi?.id]);

  useEffect(() => {
    updateMapClusters();
  }, [updateMapClusters]);

  const toggleExposure = (exp: Exposure) => { setSelectedExposures(prev => prev.includes(exp) ? prev.filter(e => e !== exp) : [...prev, exp]); };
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
          mapRef.current.flyTo({ center: [longitude, latitude], zoom: toMapZoom(16), duration: 1000 });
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
      mapRef.current.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: toMapZoom(16), duration: 1000 });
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
  const handleShowInList = () => {
    const idx = selectedPoi ? filteredPois.findIndex(p => p.id === selectedPoi.id) : -1;
    setListRenderLimit(Math.max(LIST_PAGE, idx + LIST_PAGE));
    setViewMode('list'); setIsDetailPanelOpen(false); setTimeout(() => { const element = document.getElementById(`poi-card-${selectedPoi?.id}`); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100); };
  const openGoogleMapsReview = () => { if (!selectedPoi) return; const query = `${selectedPoi.name} ${selectedPoi.coordinates.lat},${selectedPoi.coordinates.lng}`; const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`; window.open(url, '_blank'); };
  const generateChartPath = (points: TrackPoint[], width: number, height: number, minEle: number, maxEle: number, totalDist: number) => { if (points.length < 2) return ''; const eleRange = maxEle - minEle || 1; const pts = points.map(p => { const x = (p.dist / totalDist) * width; const y = height - ((p.ele - minEle) / eleRange) * height; return `${x.toFixed(1)},${y.toFixed(1)}`; }); return pts.join(' '); };

  // --- [MODULAR FEATURE 1.1] KOMOOT-STYLE SLOPE-COLORED ELEVATION PROFILE ---
  const [colorChartBySlope, setColorChartBySlope] = useState(true);

  const getSlopeBandInfo = (absGrade: number) => {
    if (absGrade < 6) {
      return { band: 'easy' as const, label: '<6% Dolce', stroke: '#10b981', gradId: 'slopeGradEasy', textClass: 'text-emerald-400', bgClass: 'bg-emerald-500' };
    }
    if (absGrade < 12) {
      return { band: 'medium' as const, label: '6-12% Media', stroke: '#eab308', gradId: 'slopeGradMedium', textClass: 'text-yellow-400', bgClass: 'bg-yellow-500' };
    }
    if (absGrade < 20) {
      return { band: 'steep' as const, label: '12-20% Ripida', stroke: '#f97316', gradId: 'slopeGradSteep', textClass: 'text-orange-400', bgClass: 'bg-orange-500' };
    }
    return { band: 'extreme' as const, label: '>20% Estrema', stroke: '#ef4444', gradId: 'slopeGradExtreme', textClass: 'text-red-400', bgClass: 'bg-red-500' };
  };

  const formatRadarTime = (ts: number) => { const date = new Date(ts * 1000); return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const formatDuration = (seconds: number) => { const h = Math.floor(seconds / 3600); const m = Math.floor((seconds % 3600) / 60); return h > 0 ? `${h}h ${m}m` : `${m}m`; };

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

  // --- [MODULAR FEATURE 1] GPX WEATHER WATCH AUTOMATIC SAMPLING (CON DATA/ORA PARTENZA E CRONOPROGRAMMA PASSAGGIO) ---
  useEffect(() => {
    if (!currentStatsTrack || isOffline || currentStatsTrack.points.length < 2) return;
    const existing = gpxWeatherWatch[currentStatsTrack.id];
    if (
      existing &&
      existing.departureDate === gpxWeatherDepartureDate &&
      existing.departureTime === gpxWeatherDepartureTime
    ) {
      return;
    }

    const pts = currentStatsTrack.points;
    const startIdx = 0;
    const endIdx = pts.length - 1;
    let peakIdx = 0;
    let maxE = -Infinity;
    pts.forEach((p, idx) => {
      if (p.ele > maxE) {
        maxE = p.ele;
        peakIdx = idx;
      }
    });

    // Calcolo tempi di percorrenza progressivi (Partenza -> Quota Max -> Arrivo)
    const totalDurationSec =
      currentStatsTrack.stats.totalTimeSeconds ||
      Math.round((currentStatsTrack.stats.totalDistance / 4) * 3600 + (currentStatsTrack.stats.elevationGain / 550) * 3600);

    let gainToPeak = 0;
    for (let i = 1; i <= peakIdx; i++) {
      const dEle = pts[i].ele - pts[i - 1].ele;
      if (dEle > 0) gainToPeak += dEle;
    }
    const munterPeakSec = Math.round((pts[peakIdx].dist / 4) * 3600 + (gainToPeak / 550) * 3600);
    const munterTotalSec = Math.max(
      1,
      Math.round((pts[endIdx].dist / 4) * 3600 + (currentStatsTrack.stats.elevationGain / 550) * 3600)
    );
    const peakRatio = Math.min(0.95, Math.max(0.05, munterPeakSec / munterTotalSec));
    const peakOffsetSec = Math.round(totalDurationSec * peakRatio);

    // Costruzione timestamp di partenza scelto dall'utente
    const [yr, mo, dy] = gpxWeatherDepartureDate.split('-').map(Number);
    const [hr, mn] = gpxWeatherDepartureTime.split(':').map(Number);
    const baseNow = new Date();
    const startDateObj = new Date(
      yr || baseNow.getFullYear(),
      (mo || baseNow.getMonth() + 1) - 1,
      dy || baseNow.getDate(),
      Number.isFinite(hr) ? hr : baseNow.getHours(),
      Number.isFinite(mn) ? mn : 0,
      0
    );

    const sampleIndices = [
      { label: 'Partenza' as const, idx: startIdx, offsetSec: 0 },
      { label: 'Quota Max' as const, idx: peakIdx, offsetSec: peakOffsetSec },
      { label: 'Arrivo' as const, idx: endIdx, offsetSec: totalDurationSec },
    ];

    let cancelled = false;
    setIsLoadingGpxWeather(true);

    Promise.all(
      sampleIndices.map(async s => {
        const pt = pts[s.idx];
        const targetDate = new Date(startDateObj.getTime() + s.offsetSec * 1000);
        const passageTime = `${String(targetDate.getHours()).padStart(2, '0')}:${String(targetDate.getMinutes()).padStart(2, '0')}`;

        // Arrotonda all'ora più vicina per il match con la serie oraria Open-Meteo
        const roundedHourDate = new Date(targetDate.getTime() + 30 * 60 * 1000);
        const targetIsoPrefix = `${roundedHourDate.getFullYear()}-${String(roundedHourDate.getMonth() + 1).padStart(2, '0')}-${String(roundedHourDate.getDate()).padStart(2, '0')}T${String(roundedHourDate.getHours()).padStart(2, '0')}:00`;

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${pt.lat.toFixed(4)}&longitude=${pt.lng.toFixed(4)}&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation&hourly=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation_probability,freezing_level_height&forecast_days=7&timezone=auto`;
        const res = await fetch(url);
        const data = await res.json();

        const hourlyTimes: string[] = Array.isArray(data?.hourly?.time) ? data.hourly.time : [];
        let hourIdx = hourlyTimes.findIndex(t => t === targetIsoPrefix);
        if (hourIdx < 0 && hourlyTimes.length > 0) {
          // Fallback all'indice orario temporalmente più vicino
          let bestDiff = Infinity;
          hourlyTimes.forEach((t, i) => {
            const diff = Math.abs(new Date(t).getTime() - targetDate.getTime());
            if (diff < bestDiff) {
              bestDiff = diff;
              hourIdx = i;
            }
          });
        }
        if (hourIdx < 0) hourIdx = new Date().getHours();

        const precipProb = data?.hourly?.precipitation_probability?.[hourIdx] ?? 0;
        const freezingLvl = data?.hourly?.freezing_level_height?.[hourIdx] ?? 3200;
        const rawTemp = data?.hourly?.temperature_2m?.[hourIdx] ?? data?.current?.temperature_2m ?? 10;
        const windSpeed = data?.hourly?.wind_speed_10m?.[hourIdx] ?? data?.current?.wind_speed_10m ?? 0;
        const windGusts = data?.hourly?.wind_gusts_10m?.[hourIdx] ?? data?.current?.wind_gusts_10m ?? 0;
        const weatherCode = data?.hourly?.weather_code?.[hourIdx] ?? data?.current?.weather_code ?? 0;

        // Correzione termica standard (-0.65°C / 100m) rispetto all'elevazione modello se disponibile
        const modelEle = typeof data?.elevation === 'number' ? data.elevation : pt.ele;
        const adjustedTemp = Math.round(rawTemp - (pt.ele - modelEle) * 0.0065);

        return {
          checkpoint: {
            label: s.label,
            pointIndex: s.idx,
            lat: pt.lat,
            lng: pt.lng,
            ele: Math.round(pt.ele),
            temp: adjustedTemp,
            windSpeed: Math.round(windSpeed),
            windGusts: Math.round(windGusts),
            weatherCode,
            precipProb: Math.round(precipProb),
            passageTime,
          } as GpxWeatherCheckpoint,
          freezingLvl: Math.round(freezingLvl),
        };
      })
    )
      .then(results => {
        if (cancelled) return;
        const checkpoints = results.map(r => r.checkpoint);
        const freezingLevel = results[1]?.freezingLvl ?? 3000;
        const alerts: { level: 'danger' | 'warn' | 'ok'; message: string }[] = [];

        const maxGusts = Math.max(...checkpoints.map(c => c.windGusts));
        const maxPrecipProb = Math.max(...checkpoints.map(c => c.precipProb));
        const hasStormCode = checkpoints.some(c => c.weatherCode >= 95);
        const hasRainSnowCode = checkpoints.some(c => c.weatherCode >= 51);
        const peakEle = checkpoints[1].ele;

        if (hasStormCode) {
          alerts.push({ level: 'danger', message: 'Allerta Temporali prevista nella fascia oraria di passaggio' });
        }
        if (maxGusts >= 45) {
          alerts.push({
            level: maxGusts >= 65 ? 'danger' : 'warn',
            message: `Vento forte in quota: raffiche fino a ${maxGusts} km/h`,
          });
        }
        if (peakEle > freezingLevel) {
          alerts.push({
            level: 'warn',
            message: `Zero termico (${freezingLevel} m) sotto la Quota Max (${peakEle} m) — possibile ghiaccio`,
          });
        }
        if (maxPrecipProb >= 50 || hasRainSnowCode) {
          alerts.push({
            level: 'warn',
            message: `Rischio precipitazioni negli orari di passaggio (prob. max ${maxPrecipProb}%)`,
          });
        }
        if (alerts.length === 0) {
          alerts.push({
            level: 'ok',
            message: 'Condizioni meteo favorevoli negli orari stimati di passaggio',
          });
        }

        setGpxWeatherWatch(prev => ({
          ...prev,
          [currentStatsTrack.id]: {
            trackId: currentStatsTrack.id,
            freezingLevel,
            departureDate: gpxWeatherDepartureDate,
            departureTime: gpxWeatherDepartureTime,
            checkpoints,
            alerts,
          },
        }));
      })
      .catch(err => {
        console.warn('GPX Weather Watch error:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingGpxWeather(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentStatsTrack?.id, isOffline, gpxWeatherDepartureDate, gpxWeatherDepartureTime]);

  // --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI AUTOMATICA SENTIERO, FONDO, DIFFICOLTÀ SAC & QUOTA CIMA OSM ---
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

      // Se la traccia passa per una cima ufficiale OpenStreetMap (es. 2220m) o ha quota calibrata DEM,
      // riallinea la quota massima della traccia e i vertici del profilo altimetrico
      const needsMaxUpdate =
        result.calibratedMaxElevation > 0 &&
        result.calibratedMaxElevation !== Math.round(track.stats.maxElevation);

      if (needsMaxUpdate || result.calibratedPointUpdates.length > 0) {
        setTracks(prevTracks =>
          prevTracks.map(tr => {
            if (tr.id !== track.id) return tr;
            const updatedPts = tr.points.map(pt => ({ ...pt }));

            for (const upd of result.calibratedPointUpdates) {
              if (updatedPts[upd.index]) {
                const delta = upd.newEle - updatedPts[upd.index].ele;
                updatedPts[upd.index].ele = upd.newEle;
                // Raccordo morbido sui 2 punti adiacenti per evitare uno spike artificiale sul grafico
                if (upd.index > 0 && Math.abs(delta) < 120) {
                  updatedPts[upd.index - 1].ele = Math.round(updatedPts[upd.index - 1].ele + delta * 0.45);
                }
                if (upd.index < updatedPts.length - 1 && Math.abs(delta) < 120) {
                  updatedPts[upd.index + 1].ele = Math.round(updatedPts[upd.index + 1].ele + delta * 0.45);
                }
              }
            }

            // Se la cima è calibrata da una vetta ufficiale OSM (es. 2220m), evita che rumore GPS residuo superi la quota cartografica
            if (result.maxElevationSource === 'osm_peak' && result.calibratedMaxElevation > 0) {
              for (let k = 0; k < updatedPts.length; k++) {
                if (updatedPts[k].ele > result.calibratedMaxElevation) {
                  updatedPts[k].ele = result.calibratedMaxElevation;
                }
              }
            }

            const actualMax =
              result.maxElevationSource === 'osm_peak' && result.calibratedMaxElevation > 0
                ? result.calibratedMaxElevation
                : Math.max(result.calibratedMaxElevation, ...updatedPts.map(p => p.ele));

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
              checkpoints: existing.checkpoints.map(cp =>
                cp.label === 'Quota Max'
                  ? { ...cp, ele: result.calibratedMaxElevation }
                  : cp
              ),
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
    runGpxTrailAnalysis(currentStatsTrack);
  }, [currentStatsTrack?.id, isOffline, gpxTrailAnalysis, runGpxTrailAnalysis]);

  // Padding verticale aumentato per evitare che il profilo altimetrico risulti verticalmente "strecciato"
  const rawEleSpan = currentStatsTrack ? (currentStatsTrack.stats.maxElevation - currentStatsTrack.stats.minElevation) : 0;
  const elePadding = currentStatsTrack ? Math.max(rawEleSpan * 0.25, 80) : 0; 
  const chartMaxEle = currentStatsTrack ? currentStatsTrack.stats.maxElevation + Math.max(rawEleSpan * 0.35, 110) : 0;

  // Calcolo pre-elaborato dei segmenti di pendenza per il grafico altimetrico Komoot-style
  const slopeChartData = useMemo(() => {
    if (!currentStatsTrack || currentStatsTrack.points.length < 2) return null;
    const pts = currentStatsTrack.points;
    const totalDist = currentStatsTrack.stats.totalDistance || 1;
    const minEle = currentStatsTrack.stats.minElevation - elePadding;
    const eleRange = chartMaxEle - minEle || 1;
    const width = 1000;
    const height = 200;

    let distEasy = 0;
    let distMedium = 0;
    let distSteep = 0;
    let distExtreme = 0;

    const pointGrades: number[] = new Array(pts.length).fill(0);
    const segments: {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      grade: number;
      stroke: string;
      gradId: string;
    }[] = [];

    for (let i = 1; i < pts.length; i++) {
      // Pendenza su circa 100 m (50 m prima e dopo): tra punti vicini il rumore GPS dava strisce verdi e rosse alternate
      const mid = (pts[i - 1].dist + pts[i].dist) / 2;
      let prevIdx = i - 1;
      while (prevIdx > 0 && mid - pts[prevIdx].dist < 0.05) prevIdx--;
      let nextIdx = i;
      while (nextIdx < pts.length - 1 && pts[nextIdx].dist - mid < 0.05) nextIdx++;
      const dKmWindow = pts[nextIdx].dist - pts[prevIdx].dist;
      const dEleWindow = pts[nextIdx].ele - pts[prevIdx].ele;
      const rawGrade = dKmWindow > 0.005 ? (dEleWindow / (dKmWindow * 1000)) * 100 : 0;
      const clampedGrade = Math.max(-65, Math.min(65, rawGrade));
      pointGrades[i] = clampedGrade;

      const segDist = Math.max(0, pts[i].dist - pts[i - 1].dist);
      const absG = Math.abs(clampedGrade);
      const info = getSlopeBandInfo(absG);

      if (info.band === 'easy') distEasy += segDist;
      else if (info.band === 'medium') distMedium += segDist;
      else if (info.band === 'steep') distSteep += segDist;
      else distExtreme += segDist;

      const x1 = (pts[i - 1].dist / totalDist) * width;
      const y1 = height - ((pts[i - 1].ele - minEle) / eleRange) * height;
      const x2 = (pts[i].dist / totalDist) * width;
      const y2 = height - ((pts[i].ele - minEle) / eleRange) * height;

      segments.push({
        x1,
        y1,
        x2,
        y2,
        grade: clampedGrade,
        stroke: info.stroke,
        gradId: info.gradId,
      });
    }
    pointGrades[0] = pointGrades[1] || 0;

    const sumDist = distEasy + distMedium + distSteep + distExtreme || 1;
    return {
      segments,
      pointGrades,
      distribution: {
        easyPct: Math.round((distEasy / sumDist) * 100),
        mediumPct: Math.round((distMedium / sumDist) * 100),
        steepPct: Math.round((distSteep / sumDist) * 100),
        extremePct: Math.round((distExtreme / sumDist) * 100),
      },
    };
  }, [currentStatsTrack, elePadding, chartMaxEle]);

  const handleChartMouseMove = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
      if (!currentStatsTrack || !currentStatsTrack.points || currentStatsTrack.points.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
      const x = clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      const targetDist = ratio * (currentStatsTrack.stats.totalDistance || 0);

      // Trova il punto il cui valore reale di distanza (p.dist) corrisponde alla posizione X sul grafico
      const pts = currentStatsTrack.points;
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const diff = Math.abs(pts[i].dist - targetDist);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      setHoveredTrackIndex(bestIdx);
  };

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
    const prevVersion = trackUndoRef.current[id]?.pop();
    if (!prevVersion) return;
    setTracks(prev => prev.map(t => (t.id === id ? prevVersion : t)));
    setGpxTrailAnalysis(prev => { const { [id]: _drop, ...rest } = prev; return rest; });
    setHoveredTrackIndex(null);
    setTrackUndoTick(n => n + 1);
    showToast('Modifica annullata');
  };
  /** La traccia diventa tappe del pianificatore (tratti in linea retta): si spostano, tolgono o rifanno sui sentieri. */
  const editTrackInPlanner = (t: LoadedTrack) => {
    const wps = trackToWaypoints(t);
    if (wps.length < 2) return;
    setTourLoopBack(false);
    setTourWaypoints(wps);
    setIsTrackPanelOpen(false);
    startDrawingTour();
    showToast(`${wps.length} punti dalla traccia: trascinali, toccali per toglierli o cambia i tratti in «Sentiero»`);
  };
  const trackEditBar = currentStatsTrack ? (
    <TrackEditBar
      track={currentStatsTrack}
      tracks={tracks}
      hoveredIndex={hoveredTrackIndex}
      speeds={{ horizKmh: userSettings.horizSpeedKmh || 4, ascentMh: userSettings.ascentSpeedMh || 350 }}
      canUndo={!!trackUndoRef.current[currentStatsTrack.id]?.length}
      onReplace={replaceTrack}
      onUndo={() => undoTrackEdit(currentStatsTrack.id)}
      onModeChange={setTrackEditActive}
      exitKey={trackEditExitKey}
      onEditInPlanner={() => editTrackInPlanner(currentStatsTrack)}
    />
  ) : null;

  /** Altezza massima dei menu a lato (Livelli, Tracce): il menu finisce 144 px sotto il suo pulsante e non deve
   *  salire oltre la barra di ricerca, anche quando il pannello della traccia spinge in alto i pulsanti. */
  const menuMaxHeight = (anchor: HTMLElement | null): number | undefined => {
    if (!anchor) return undefined;
    const r = anchor.getBoundingClientRect();
    return Math.max(220, Math.min(window.innerHeight - 115, Math.round(r.bottom + 144 - 70)));
  };

  const handleChartMouseLeave = () => {
      setHoveredTrackIndex(null);
  };

  // ---- Tasto "Indietro" di Android / gesto indietro ----
  // Senza una voce nella cronologia, "Indietro" con un pannello aperto chiudeva l'intera app.
  // Quando si apre un pannello si aggiunge una voce; "Indietro" chiude il pannello più in alto.
  const isDetailOverlayOpen = isDetailPanelOpen && !!selectedPoi;
  // Pulsanti della mappa: regole in docs/regole-interazione.md.
  // Barra in alto: tocco sulla mappa, disegno, taglia/unisci traccia. Mai con la ricerca aperta.
  // Pannello traccia chiuso: finisce anche il taglia/unisci (i pulsanti non restano nascosti)
  useEffect(() => { if (!isTrackPanelOpen) setTrackEditExitKey(k => k + 1); }, [isTrackPanelOpen]);
  const hideTop = !showSuggestions && (chromeHidden || isDrawingTour || trackEditActive);
  // Bollini dei filtri attivi: non devono coprire ricerca, scheda traccia e pannelli (problema 32);
  // il numero sul pulsante Filtri resta visibile
  const hideFilterChips = hideTop || showSuggestions || isTrackPanelOpen || isLayersMenuOpen || isTrailsMenuOpen;
  // Scheda aperta (pressione lunga): la colonna a destra si nasconde da sola; un tocco sulla mappa la richiama
  const pointCardKey = isDetailOverlayOpen ? `poi:${selectedPoi?.id}` : inspectedLocation ? `pt:${inspectedLocation.lat},${inspectedLocation.lng}` : '';
  const cardKey = pointCardKey || (skiTour ? `sci:${skiTour.id}` : webcams ? `cam:${webcams[0].id}` : '');
  const [cardSideHidden, setCardSideHidden] = useState(false);
  useEffect(() => { setCardSideHidden(!!cardKey); }, [cardKey]);
  useEffect(() => { if (pointCardKey) { setSkiTour(null); setWebcams(null); } }, [pointCardKey]);
  useEffect(() => { if (skiTour) setWebcams(null); }, [skiTour]);
  const hideSide = hideTop || profileTouching || (!!cardKey && cardSideHidden);
  const hiddenCls = 'opacity-0 invisible pointer-events-none';
  // Solo i menu bloccano il tocco: il tocco che chiude un menu non cambia i pulsanti
  const menuOpen = isLayersMenuOpen || isTrailsMenuOpen || isSidebarOpen || !!tapChoices;
  const menuOpenRef = useRef(false);
  const lastMenuClosedAtRef = useRef(0);
  // Webcam (solo in prova): la scheda prende il posto delle altre in basso, un gruppo avvicina solo la mappa
  tapWebcamRef.current = pt => {
    const hit = trackEditActive ? null : webcamTapRef.current(pt);
    if (hit === 'scheda') { clearInspectedLocation(); setSelectedPoi(null); setSkiTour(null); setIsTrackPanelOpen(false); }
    return !!hit;
  };
  useEffect(() => {
    if (menuOpenRef.current && !menuOpen) lastMenuClosedAtRef.current = Date.now();
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);
  const anyChromeHiddenRef = useRef(false);
  anyChromeHiddenRef.current = chromeHidden || (!!cardKey && cardSideHidden);
  const toggleChromeOnEmptyTapRef = useRef<() => void>(() => {});
  toggleChromeOnEmptyTapRef.current = () => {
    if (drawingTourRef.current || trackEditActive) return;
    if (menuOpenRef.current || Date.now() - lastMenuClosedAtRef.current < 600) return;
    if (anyChromeHiddenRef.current) { setChromeHidden(false); setCardSideHidden(false); }
    else setChromeHidden(true);
  };
  const anyOverlayOpen =
    !!tour ||
    isSosOpen ||
    isSettingsOpen ||
    isOfflineManagerOpen ||
    showSuggestions ||
    isWeatherPanelOpen ||
    isDetailOverlayOpen ||
    isSidebarOpen ||
    (isTrackPanelOpen && tracks.length > 0) ||
    isLayersMenuOpen ||
    isTrailsMenuOpen ||
    isTourPlannerOpen ||
    isDrawingTour ||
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
    if (isSosOpen) { setIsSosOpen(false); return true; }
    if (isSettingsOpen) {
      // In una sotto-pagina Indietro torna all'elenco delle Impostazioni
      if (settingsPage) setSettingsPage(null); else setIsSettingsOpen(false);
      return true;
    }
    if (isOfflineManagerOpen) { setIsOfflineManagerOpen(false); return true; }
    if (showSuggestions) { setShowSuggestions(false); return true; }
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
    if (isTrackPanelOpen && trackEditActive) { setTrackEditExitKey(k => k + 1); return true; }
    if (isTrackPanelOpen && tracks.length > 0) {
      if (isTrackPanelExpanded) setIsTrackPanelExpanded(false);
      else setIsTrackPanelOpen(false);
      return true;
    }
    if (isLayersMenuOpen || isTrailsMenuOpen) { setIsLayersMenuOpen(false); setIsTrailsMenuOpen(false); return true; }
    if (webcams) { setWebcams(null); return true; }
    if (skiTour) { setSkiTour(null); return true; }
    // Scheda del punto tenuto premuto: si chiude con la X o con Indietro (docs/regole-interazione.md)
    if (inspectedLocation) { clearInspectedLocation(); return true; }
    // Scheda del punto sulla mappa (es. scelto dalla ricerca): Indietro la chiude, non chiede di uscire (difetto 54)
    if (selectedPoi) { setSelectedPoi(null); return true; }
    // Disegno del percorso: Indietro chiude il disegno (come «Fine»), non l'app
    if (isDrawingTour) { finishDrawingTour(); return true; }
    if (isTourPlannerOpen) { setIsTourPlannerOpen(false); return true; }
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
        if (canGoBack) window.history.back();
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
      
      <SideMenu {...{ exportPoisToGpx, filteredPois, filterFee, filterFireplace, filterOpen, filterRoof, filterWater, isSidebarOpen, maxAltitude, minAltitude, minCapacity, selectedExposures, selectedTypes, setFilterFee, setFilterFireplace, setFilterOpen, setFilterRoof, setFilterWater, setIsSidebarOpen, setMaxAltitude, setMinAltitude, setMinCapacity, setSelectedExposures, setSelectedTypes, setShowFavoritesOnly, showFavoritesOnly, showToast, sidebarContentRef, toggleExposure, toggleType }} />

      <main className="flex-1 relative h-full w-full">
        {/* Header Controls (senza z-index contenitore bloccante, così Ricerca z-7000 e Tour Planner z-4500 stanno sempre sopra ai tasti laterali z-2800) */}
        <header className="absolute top-3 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 flex flex-col gap-1.5 sm:gap-2.5 pointer-events-none">
           <div className={`relative z-[2900] flex items-center gap-1.5 sm:gap-2 w-full max-w-lg mx-auto pointer-events-auto transition-[opacity,visibility] duration-200 ${hideTop ? hiddenCls : ''}`}>
             <button data-tour="list" onClick={() => setViewMode(v => v === 'list' ? 'map' : 'list')} className="w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl flex items-center justify-center shadow-xl text-zinc-300 hover:text-white transition-all shrink-0 cursor-pointer" title={viewMode === 'list' ? 'Passa alla Mappa' : 'Passa alla Lista'}> {viewMode === 'list' ? <MapIcon size={19}/> : <List size={19}/>} </button>
             <div ref={searchContainerRef} className="flex-1 min-w-0 relative shadow-xl">
               <form onSubmit={handleGlobalSearch} className="w-full relative">
                 <Search className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none"/>
                 <input
                   type="text"
                   value={searchQuery}
                   onChange={e => {
                     setSearchQuery(e.target.value);
                     setShowSuggestions(true);
                   }}
                   onFocus={() => {
                     setShowSuggestions(true);
                     setTimeout(() => fullScreenSearchInputRef.current?.focus(), 40);
                   }}
                   data-tour="search"
                   placeholder={isOffline ? "Cerca (offline)" : "Cerca un luogo"}
                   className="w-full h-10 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl pl-8 pr-7 sm:pl-10 sm:pr-10 text-[13px] sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none text-zinc-200 placeholder:text-zinc-500 transition-all cursor-text"
                 />
                 {isGlobalSearching || isRemoteAutocompleteLoading ? (
                   // Il centraggio sta sul contenitore: animate-spin sovrascrive transform e la rotellina saliva e scendeva
                   <span className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center pointer-events-none">
                     <Loader2 className="w-4 h-4 text-orange-500 animate-spin"/>
                   </span>
                 ) : searchQuery.length > 0 ? (
                   <button
                     type="button"
                     onClick={() => {
                       setSearchQuery('');
                       setSearchOsmSubkindFilter('all');
                       setActiveSuggestionIndex(-1);
                     }}
                     className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                     title="Cancella ricerca"
                   >
                     <X size={14} />
                   </button>
                 ) : isOffline ? (
                   <WifiOff className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-orange-500"/>
                 ) : null}
               </form>
             </div>

             {/* --- VISTA RICERCA A SCHERMO INTERO STILE OSMAND --- */}
             <SearchOverlay {...{ activeSuggestionIndex, allPois, clearRecentSearches, enrichPoiWithOsmAndMeta, favorites, fullScreenSearchInputRef, handleGlobalSearch, handleSuggestionClick, isGlobalSearching, isRemoteAutocompleteLoading, mapRef, mapViewState, recentSearchPois, searchCategoryFilter, searchOsmSubkindFilter, searchQuery, searchSortMode, searchSuggestions, setActiveSuggestionIndex, setSearchOsmSubkindFilter, setSearchQuery, setSearchSortMode, setShowSuggestions, setViewMode, showSuggestions, toggleWaypointInTour, tourWaypoints, userLocation }} />
             {(() => {
               const activeCount = selectedTypes.length + (minAltitude > 0 || maxAltitude < 4810 ? 1 : 0) + (filterWater ? 1 : 0) + (filterRoof ? 1 : 0) + (filterFireplace ? 1 : 0) + (filterOpen ? 1 : 0) + (filterFee ? 1 : 0) + (showFavoritesOnly ? 1 : 0) + (minCapacity > 0 ? 1 : 0) + (selectedExposures.length > 0 ? 1 : 0) + (filterByTrack ? 1 : 0);
               return (
                 <>
                   <button
                     onClick={() => {
                       setCustomAreaSelecting(false);
                       setIsOfflineManagerOpen(true);
                     }}
                     className={`relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border rounded-xl flex items-center justify-center shadow-xl transition-all shrink-0 cursor-pointer ${
                       isDownloading
                         ? 'border-orange-500 text-orange-400'
                         : savedOfflinePackages.length > 0
                         ? 'border-emerald-500/60 text-emerald-400 hover:text-emerald-300'
                         : 'border-zinc-800 text-zinc-300 hover:text-white'
                     }`}
                     title="Apri Pagina Mappe Offline"
                     data-tour="offline"
                   >
                     {isDownloading ? (
                       <Loader2 size={17} className="animate-spin text-orange-400" />
                     ) : (
                       <Download size={17} />
                     )}
                     {savedOfflinePackages.length > 0 && !isDownloading && (
                       <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center border border-zinc-950 shadow">
                         {savedOfflinePackages.length}
                       </span>
                     )}
                   </button>
                   <button data-tour="profile" onClick={() => setIsSettingsOpen(true)} className="w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl flex items-center justify-center shadow-xl text-zinc-300 hover:text-white transition-all shrink-0 cursor-pointer" title="Profilo e impostazioni">
                     <UserIcon size={18}/>
                   </button>
                   <button data-tour="filters" onClick={() => setIsSidebarOpen(true)} className={`relative w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900/95 border rounded-xl flex items-center justify-center shadow-xl transition-all shrink-0 cursor-pointer ${activeCount > 0 ? 'border-orange-500 text-orange-500' : 'border-zinc-800 text-zinc-300 hover:text-white'}`} title="Apri filtri">
                     <Filter size={17}/>
                     {activeCount > 0 && (
                       <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-orange-600 text-white text-[9px] font-bold flex items-center justify-center border border-zinc-950 shadow">
                         {activeCount}
                       </span>
                     )}
                   </button>
                 </>
               );
             })()}
          </div>
          <div className={`relative z-[2900] flex justify-center flex-wrap gap-1.5 animate-in fade-in slide-in-from-top-2 pointer-events-auto max-w-lg mx-auto transition-[opacity,visibility] duration-200 ${hideFilterChips ? hiddenCls : ''}`}> 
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
                    className="w-7 h-7 bg-orange-600/95 hover:bg-orange-500 shadow-md rounded-full text-white border border-orange-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    title={`${st} (tocca per rimuovere)`}
                  >
                     {st === POIType.BIVOUAC ? <Tent size={13}/> : st === POIType.REFUGE ? <Home size={13}/> : st === POIType.FOUNTAIN ? <Droplets size={13}/> : st === POIType.PICNIC ? <Leaf size={13}/> : st === POIType.VIEWPOINT ? <Compass size={13}/> : <MapPin size={13}/>}
                  </button>
                ))
             )}
             {filterWater && (
               <button onClick={() => setFilterWater(false)} className="w-7 h-7 bg-blue-600/95 hover:bg-blue-500 shadow-md rounded-full text-white border border-blue-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95" title="Acqua nelle vicinanze (tocca per rimuovere)">
                 <Droplets size={13}/>
               </button>
             )} 
             {filterByTrack && (
               <button onClick={() => setFilterByTrack(false)} className="w-7 h-7 bg-purple-600/95 hover:bg-purple-500 shadow-md rounded-full text-white border border-purple-500 flex items-center justify-center cursor-pointer transition-transform active:scale-95" title="Sul percorso GPX (tocca per rimuovere)">
                 <Route size={13}/>
               </button>
             )} 
          </div>

          {isSearchingArea && viewMode === 'map' && (
            <div className="relative z-[2900] flex justify-center pointer-events-none animate-in fade-in slide-in-from-top-1">
              <span className="px-3 py-1 bg-zinc-900/95 backdrop-blur shadow-xl rounded-full text-[11px] font-bold text-orange-400 border border-orange-500/50 flex items-center gap-2">
                <Loader2 size={12} className="animate-spin"/> Aggiorno mappa...
              </span>
            </div>
          )}

          {pickingTargetOrigin && viewMode === 'map' && (
            <div className="relative z-[2900] pointer-events-auto mx-auto bg-cyan-950/95 backdrop-blur-md border border-cyan-400/70 rounded-full px-3.5 py-1.5 shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-2">
              <Compass size={14} className="text-cyan-400 animate-pulse shrink-0" />
              <span className="text-[11px] font-bold text-cyan-100">
                Tocca un altro punto sulla mappa per puntarlo
              </span>
              <button
                type="button"
                onClick={() => setPickingTargetOrigin(null)}
                className="px-2 py-0.5 rounded-full bg-zinc-900/80 hover:bg-zinc-800 text-[10px] font-bold text-zinc-300 hover:text-white border border-zinc-700 cursor-pointer"
              >
                Annulla
              </button>
            </div>
          )}

          {/* --- [MODULAR FEATURE 4] TACTICAL COMPASS & TARGET LOCK HUD PILL --- */}
          <TargetLockCard {...{ currentStatsTrack, inspectedLocation, mapRef, mapViewState, setTargetLock, showToast, targetLock, userHeading, userLocation, userSettings }} />

          {/* --- [MODULAR FEATURE 1.3] PIANIFICATORE RAPIDO "AGGIUNGI AL TOUR" HUD & DRAWER --- */}
          <TourPlannerPanel {...{ clearTourPlanner, computedTourRoute, exportPlannedTourToGpx, isComputingTour, isDrawingTour, isTourPlannerOpen, mapRef, moveTourWaypoint, promoteTourToActiveTrack, reverseTourWaypoints, setIsLayersMenuOpen, setIsTourPlannerOpen, setIsTrailsMenuOpen, setTourLoopBack, setTourPace, setTourWaypoints, showProfilePointOnMap, showToast, startDrawingTour, toggleLegStraight, toggleWaypointInTour, tourLoopBack, tourPace, tourWaypoints, userLocation }} />
        </header>

        {/* Lista e mappa: la mappa resta sempre caricata (solo nascosta) per tornarci all'istante */}
        {viewMode === 'list' && (
          <div className="h-full w-full bg-zinc-950 overflow-y-auto touch-scroll">
            <div className="pt-28 px-6 pb-32 min-h-full max-w-7xl mx-auto">
              {filteredPois.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredPois.slice(0, listRenderLimit).map(p => (
                    <div 
                      id={`poi-card-${p.id}`} 
                      key={p.id} 
                      onClick={() => { setSelectedPoi(p); setIsDetailPanelOpen(true); }} 
                      className={`bg-zinc-900 rounded-2xl overflow-hidden hover:border-zinc-600 transition-all cursor-pointer group shadow-lg relative p-5 flex flex-col h-full justify-between border ${highlightedPoiId === p.id ? 'border-orange-500 ring-2 ring-orange-500' : 'border-zinc-800'}`}
                    >
                      <div className="mb-4"> <div className="flex justify-between items-start mb-2"> <h4 className="font-bold text-lg text-zinc-100 leading-tight pr-2">{p.name}</h4> <button onClick={(e) => toggleFavorite(e, p)} className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-full border transition-all ${favorites.has(p.id) ? 'bg-red-900/30 text-red-500 border-red-500/50' : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-zinc-200'}`}> <Heart size={16} className={favorites.has(p.id) ? "fill-red-500" : ""}/> </button> </div> <div className="flex items-center gap-2 mb-3"> <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${p.type === POIType.REFUGE ? 'bg-rose-600/20 text-rose-400 border-rose-600/30' : p.type === POIType.FOUNTAIN ? 'bg-sky-600/20 text-sky-400 border-sky-600/30' : p.type === POIType.PICNIC ? 'bg-emerald-600/20 text-emerald-400 border-emerald-600/30' : p.type === POIType.VIEWPOINT ? 'bg-purple-600/20 text-purple-400 border-purple-600/30' : 'bg-orange-600/20 text-orange-500 border-orange-600/30'}`}>{p.categoryLabel || p.type}</span> <span className="text-zinc-400 text-xs font-mono">{p.altitude > 0 ? `${p.altitude} m` : 'Rilevamento...'}</span> </div> {cleanDescription(p.description) && <p className="text-sm text-zinc-400 line-clamp-2">{cleanDescription(p.description)}</p>} </div>
                      {(p.type === POIType.BIVOUAC || p.type === POIType.REFUGE) && (<div className="grid grid-cols-2 gap-2 mb-4"> {p.capacity ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <BedDouble size={14} className="text-orange-500 shrink-0"/> <span>{p.capacity} Posti</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Tent size={14} className="text-zinc-600 shrink-0"/> <span>Posti n.d.</span> </div> )} {p.hasFireplace || p.hasRoof ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> {p.hasFireplace ? <Flame size={14} className="text-yellow-500 shrink-0"/> : <Home size={14} className="text-zinc-400 shrink-0"/>} <span>{p.hasFireplace ? 'Stufa' : 'Al coperto'}</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Flame size={14} className="text-zinc-600 shrink-0"/> <span>Senza stufa</span> </div> )} {p.operator ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <Building size={14} className="text-blue-400 shrink-0"/> <span className="truncate">{p.operator}</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-800/30 p-2 rounded-lg"> <Building size={14} className="text-zinc-600 shrink-0"/> <span>Non gestito</span> </div> )} {p.hasWater ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <Droplets size={14} className="text-blue-500 shrink-0"/> <span>Acqua</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Droplets size={14} className="text-zinc-600 shrink-0"/> <span>Acqua assente</span> </div> )} </div>)}
                      {p.userNote && ( <div className="mt-auto bg-emerald-950/30 border border-emerald-900/50 rounded-lg p-2 flex items-start gap-2"> <Edit3 size={12} className="text-emerald-500 mt-0.5 shrink-0"/> <p className="text-[10px] text-emerald-200/80 italic line-clamp-2">{p.userNote}</p> </div> )}
                    </div>
                  ))}
                  {filteredPois.length > listRenderLimit && (
                    <div ref={listSentinelRef} className="col-span-full py-6 text-center text-xs text-zinc-500">
                      Carico altri punti… ({listRenderLimit} di {filteredPois.length})
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-24 text-zinc-500 text-center">
                  <Filter size={44} className="mb-4 text-zinc-700"/>
                  <p className="text-sm font-bold text-zinc-300 mb-1">Nessun punto di interesse visibile</p>
                  <p className="text-xs text-zinc-500 max-w-xs mb-4">Seleziona una o più tipologie (Bivacco, Rifugio, Fontana...) dal pannello filtri per esplorare i punti.</p>
                  <button
                    onClick={() => setIsSidebarOpen(true)}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow"
                  >
                    Apri Filtri
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {(
          <div ref={mapOuterWrapperRef} className={`h-full w-full relative overflow-hidden bg-zinc-950 ${viewMode === 'list' ? 'hidden' : ''}`}>
             {/* Mappa MapLibre: ruota e si inclina da sola, le icone restano dritte. Posizione nello stile in linea:
                 la classe maplibregl-map imposterebbe position: relative e altezza zero.
                 zIndex 0 chiude le icone della mappa dentro la mappa: senza, quelle con z-index alto
                 finirebbero sopra i pannelli dell'app */}
             <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0, zIndex: 0 }} />
             {viewMode === 'map' && !isTrackPanelOpen && (
                 <div className={`absolute left-2.5 sm:left-4 z-[1500] flex flex-col items-start gap-2 transition-all duration-300 pointer-events-none ${chromeHidden ? 'opacity-0 invisible' : ''} ${weatherOverlayActive ? 'bottom-[120px]' : 'bottom-3 sm:bottom-6'}`}>
                   {centerWeather && !isOffline && !inspectedLocation && (
                     <div data-tour="weather-chip" onClick={() => handleOpenWeatherPanel()} className="pointer-events-auto bg-zinc-900/90 border border-zinc-700/50 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 cursor-pointer hover:bg-zinc-800 transition-all duration-300 group">
                         <div className="bg-zinc-800 rounded-xl p-1.5 flex items-center justify-center group-hover:bg-zinc-700 transition-colors"> {getWeatherIcon(centerWeather.code)} </div>
                         <div> <div className="text-xs font-bold text-white leading-none mb-0.5">{centerWeather.temp}°C</div> <div className="text-[10px] text-blue-400 font-bold flex items-center gap-1"> <Droplets size={10} className="fill-blue-400"/> {centerWeather.humidity}% </div> </div>
                     </div>
                   )}
                   {/* Scala delle distanze stile Mapy (21/12/2026): righello senza riquadro, sotto il meteo,
                       con il fondo allineato all'ultimo pulsante a destra (stesso bottom dei due contenitori) */}
                   <div className={`pl-1 ${inspectedLocation ? 'hidden' : ''}`}>
                     <ScaleBar mapRef={mapRef} />
                   </div>
                   <div
                     ref={(el) => {
                       attributionSlotRef.current = el;
                       if (el && attributionElRef.current && attributionElRef.current.parentElement !== el) {
                         el.appendChild(attributionElRef.current);
                       }
                     }}
                     className="pointer-events-auto max-w-[60vw] empty:hidden"
                   />
                 </div>
             )}

             {/* Inspected Arbitrary Map Point Card - Minimale di default con espansione (z-3600 sempre sopra i tasti a destra z-2800); nascosta mentre è aperta la ricerca, che altrimenti copre */}
             <InspectedPointCard {...{ avalancheError, avalancheLoading, avalancheSet, clearInspectedLocation, customAreaSelecting, handleOpenWeatherPanel, handleSaveWaypointFromPoint, inspectedLocation, inspectedSwipeRef, isInspectedExpanded, isTrackPanelOpen, microRegions, pickingTargetOrigin, refreshAvalanche, selectedPoi, setIsInspectedExpanded, setPickingTargetOrigin, showSuggestions, showToast, toggleWaypointInTour, viewMode, weatherOverlayActive }} />
          </div>
        )}

        {MapsSheet && viewMode === 'map' && (
          <React.Suspense fallback={null}>
            <MapsSheet
              {...{ mapRef, isMapReady, styleEpoch, mapStyle, setMapStyle, outdoorArchive, satelliteContent, setSatelliteContent, winterContent, setWinterContent, showContours, setShowContours, is3dTerrain, setIs3dTerrain, hasTerrainFile, showSlopeAngles, setShowSlopeAngles, showAspect, setShowAspect, weatherOverlayActive, setWeatherOverlayActive, showAvalancheLayer, setShowAvalancheLayer, avalancheSet, avalancheLoading, avalancheError, refreshAvalanche, showToast, skiTour, setSkiTour, webcams, setWebcams, webcamTapRef }}
              open={isLayersMenuOpen}
              setOpen={setIsLayersMenuOpen}
              onView={setMapsView}
              askOutdoor={() => {
                showToast('Mappa OSM Montagna non ancora sul telefono: scaricala o importala');
                setOfflineManagerTab('downloaded');
                setIsOfflineManagerOpen(true);
              }}
              inspectCenter={() => {
                const c = mapRef.current?.getCenter();
                if (!c) return;
                handleSelectMapPoint(c.lat, c.lng);
                setIsInspectedExpanded(true);
              }}
            />
          </React.Suspense>
        )}

        {/* Floating Radar Player Bar */}
        <WeatherMapStrip {...{ currentFrameIndex, isRadarLoading, isRadarPlaying, isTrackPanelOpen, radarFrames, setCurrentFrameIndex, setIsRadarPlaying, setWeatherOverlayActive, viewMode, weatherOverlayActive }} />

        {viewMode === 'map' && (
          <div className={`absolute right-2.5 sm:right-4 ${isLayersMenuOpen || isTrailsMenuOpen ? 'z-[4600]' : 'z-[2800]'} flex flex-col items-end gap-2 sm:gap-3 pointer-events-auto transition-all duration-300 ${hideSide ? hiddenCls : ''} ${isTrackPanelOpen && tracks.length > 0 && !isTrackPanelExpanded ? 'bottom-[calc(40dvh+12px)]' : customAreaSelecting ? 'bottom-[215px]' : weatherOverlayActive ? 'bottom-[136px]' : 'bottom-3 sm:bottom-6'}`}>
             {/* Pulsante Bussola Dinamico: appare quando la mappa è ruotata e riporta il Nord in alto con animazione fluida */}
             {Math.abs(mapBearing % 360) > 0.5 && (
               <button
                 onClick={resetMapNorth}
                 className="w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900/95 border border-orange-500/70 rounded-2xl flex flex-col items-center justify-center shadow-2xl hover:bg-zinc-800 active:scale-95 transition-all cursor-pointer animate-in zoom-in-90 fade-in duration-150 relative group"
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
                   className="text-[8px] font-mono font-bold text-orange-400 leading-none -mt-0.5"
                 >
                   {Math.round((mapBearing % 360 + 360) % 360)}°
                 </span>
               </button>
             )}

             <div ref={trailsMenuRef} className="relative">
               {isTrailsMenuOpen && (
                  <div style={{ maxHeight: menuMaxHeight(trailsMenuRef.current) }} className="absolute right-14 -bottom-36 w-[min(285px,calc(100vw-80px))] max-h-[calc(100dvh-115px)] bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-2xl p-3.5 shadow-2xl overflow-y-auto z-[4000] animate-in fade-in slide-in-from-right-3">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider flex items-center gap-2"><Route size={12} className="text-orange-500"/> Percorsi</h4>
                      <button 
                        onClick={() => setIsTrailsMenuOpen(false)} 
                        className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Chiudi"
                      >
                        <X size={14}/>
                      </button>
                    </div>
                    {/* Pianifica in cima (A4.3, approvato il 21/12/2026) */}
                    <div className="mb-3">
                      <button
                        onClick={() => {
                          startDrawingTour();
                        }}
                        className="w-full py-2 px-3 bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/40 rounded-xl text-[11px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Route size={13} className="text-emerald-400" />
                        <span>
                          Pianifica sulla mappa {tourWaypoints.length > 0 ? `(${tourWaypoints.length} tappe)` : ''}
                        </span>
                      </button>
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Le mie tracce</div>
                    {tracks.length === 0 ? (
                        <div className="text-center p-4 border border-dashed border-zinc-700 rounded-xl bg-zinc-800/30"> <p className="text-xs text-zinc-400 mb-3">Nessuna traccia caricata.</p> <button onClick={() => fileInputRef.current?.click()} className="w-full py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"> <FileUp size={14}/> Carica GPX </button> </div>
                    ) : (
                        <div className="space-y-2">
                           {tracks.map((track) => (
                               <div key={track.id} className={`flex items-center justify-between p-2.5 bg-zinc-800 rounded-lg border gap-2 transition-opacity ${track.hidden ? 'border-zinc-800 opacity-60' : 'border-zinc-700'}`}> 
                                  <button onClick={() => { if (track.hidden) toggleTrackVisibility(track.id); centerOnTrack(track); }} className="flex-1 min-w-0 text-left flex items-center gap-2 group cursor-pointer hover:bg-zinc-700/50 rounded p-1 -ml-1 transition-colors"> 
                                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: track.color }} />
                                    <div className="overflow-x-auto hide-scrollbar whitespace-nowrap mask-linear-fade w-full">
                                       <span className={`text-xs font-bold transition-colors ${track.hidden ? 'line-through text-zinc-500' : 'text-zinc-200 group-hover:text-white'}`}>{track.name}</span>
                                    </div>
                                  </button> 
                                  <div className="flex items-center gap-0.5">
                                      <button
                                        onClick={() => toggleTrackVisibility(track.id)}
                                        className={`p-1.5 hover:bg-zinc-700 rounded transition-colors shrink-0 cursor-pointer ${track.hidden ? 'text-zinc-500 hover:text-zinc-300' : 'text-emerald-400 hover:text-emerald-300'}`}
                                        title={track.hidden ? 'Mostra traccia sulla mappa' : 'Nascondi traccia dalla mappa'}
                                      >
                                        {track.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                                      </button>
                                      <button onClick={() => { setFocusedTrackId(track.id); setIsTrackPanelOpen(true); setIsTrailsMenuOpen(false); clearInspectedLocation(); centerOnTrack(track, true); }} className="p-1.5 hover:bg-zinc-700 rounded text-zinc-400 hover:text-white transition-colors shrink-0 cursor-pointer" title="Statistiche"> <BarChart3 size={16}/> </button>
                                      <button onClick={() => removeTrack(track.id)} className="p-1.5 hover:bg-zinc-700 rounded text-zinc-400 hover:text-red-400 transition-colors shrink-0 cursor-pointer" title="Rimuovi"> <Trash2 size={16}/> </button> 
                                  </div>
                               </div>
                           ))}
                           <button onClick={() => fileInputRef.current?.click()} className="w-full py-2 border border-zinc-700 hover:bg-zinc-800 text-zinc-300 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"> <Plus size={12}/> Aggiungi traccia GPX ({tracks.length} {tracks.length === 1 ? 'caricata' : 'caricate'}) </button>
                        </div>
                    )}
                    {tracks.length > 0 && (
                      <MenuGroup id="trails.near" title="Cerca vicino al percorso" icon={<Filter size={12} className="text-purple-400" />}>
                         <button onClick={() => setFilterByTrack(!filterByTrack)} className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${filterByTrack ? 'bg-purple-900/30 border-purple-500' : 'bg-zinc-800 border-zinc-700'}`}> <span className="flex items-center gap-2 text-xs font-bold"><Filter size={14} className={filterByTrack ? "text-purple-400" : "text-zinc-500"}/> Filtra vicino al percorso</span> <div className={`w-8 h-4 rounded-full relative transition-colors ${filterByTrack ? 'bg-purple-500' : 'bg-zinc-600'}`}> <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${filterByTrack ? 'left-4.5' : 'left-0.5'}`}/> </div> </button> {filterByTrack && ( <div className="px-1 animate-in slide-in-from-top-2 fade-in"> <div className="flex justify-between text-[10px] uppercase font-bold text-zinc-500 mb-2"> <span>Raggio di Ricerca</span> <span className="text-purple-400">{trackBuffer < 1 ? `${trackBuffer*1000} m` : `${trackBuffer} km`}</span> </div> <input type="range" min="0.5" max="10" step="0.5" value={trackBuffer} onChange={(e) => setTrackBuffer(parseFloat(e.target.value))} className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500" /> </div> )} 
                      </MenuGroup>
                    )}
                  </div>
               )}
               <button data-tour="trails" onClick={() => { const next = !isTrailsMenuOpen; setIsTrailsMenuOpen(next); if (next) { setIsLayersMenuOpen(false); setIsTourPlannerOpen(false); } }} className={`w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isTrailsMenuOpen || tracks.length > 0 ? 'border-orange-500 text-orange-500' : 'border-zinc-700 text-zinc-300'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all cursor-pointer`} title="Percorsi"> <Footprints size={20}/> </button>
             </div>
             
             <div ref={layersMenuRef} className="relative">
               {!MapsSheet && <LayersMenu {...{ layersMenuMaxH: menuMaxHeight(layersMenuRef.current), activeDownloadProgress, avalancheError, avalancheLoading, avalancheSet, downloadMapArea, handleSelectMapPoint, isDownloading, isLayersMenuOpen, isOffline, mapRef, mapStyle, outdoorArchive, refreshAvalanche, savedOfflinePackages, setCustomAreaSelecting, setIsInspectedExpanded, setIsLayersMenuOpen, setIsOfflineManagerOpen, setMapStyle, setOfflineManagerTab, setShowAspect, setShowAvalancheLayer, setShowContours, setShowSlopeAngles, setWeatherOverlayActive, showAspect, showAvalancheLayer, showContours, showSlopeAngles, showToast, weatherOverlayActive, is3dTerrain, setIs3dTerrain, hasTerrainFile, satelliteContent, setSatelliteContent, winterContent, setWinterContent }} />}
               <button data-tour="layers" onClick={() => { const next = !isLayersMenuOpen; setIsLayersMenuOpen(next); if (next) { setIsTrailsMenuOpen(false); setIsTourPlannerOpen(false); } }} className={`w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isLayersMenuOpen ? 'border-orange-500 text-orange-500' : 'border-zinc-700 text-zinc-300'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all cursor-pointer`} title="Mappa e Livelli"> <Layers size={20}/> </button>
             </div>
            
            <button
              type="button"
              onClick={() => setIsSosOpen(true)}
              data-tour="sos"
              className="w-11 h-11 sm:w-12 sm:h-12 bg-red-600 border border-red-400/70 rounded-2xl flex items-center justify-center shadow-lg active:bg-red-700 text-white text-[11px] font-black tracking-wide cursor-pointer"
              title="Emergenza: chiama 112 e invia la posizione"
              aria-label="Emergenza SOS"
            >
              SOS
            </button>

            <button data-tour="locate" onClick={handleLocateUser} className={`w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isLocating ? 'border-orange-500' : 'border-zinc-700'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all text-zinc-200 cursor-pointer`} title="La mia posizione">
                {isLocating ? <Loader2 size={21} className="animate-spin text-orange-500"/> : <Locate size={21} className={userLocation ? "text-blue-500 fill-blue-500/20" : ""} />}
            </button>

            <div className="flex flex-col rounded-2xl overflow-hidden shadow-lg border border-zinc-700 bg-zinc-900">
               <button onClick={handleZoomIn} className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-zinc-800 active:bg-zinc-700 transition-colors text-zinc-200 border-b border-zinc-800 cursor-pointer" title="Ingrandisci"><Plus size={21} /></button>
               <button onClick={handleZoomOut} className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-zinc-800 active:bg-zinc-700 transition-colors text-zinc-200 cursor-pointer" title="Riduci"><Minus size={21} /></button>
            </div>
          </div>
        )}
      </main>

      {viewMode === 'map' && showOutdoorUpdateBanner && !isOfflineManagerOpen && (
        <div className="fixed left-3 right-3 top-[76px] z-[3500] mx-auto max-w-sm rounded-2xl border border-orange-500/60 bg-zinc-900/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-2.5">
            <RefreshCw size={16} className="mt-0.5 shrink-0 text-orange-300" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold text-zinc-100">{outdoorDamaged ? 'Mappa danneggiata sul telefono' : 'Mappa aggiornata disponibile'}</div>
              <div className="text-[11.5px] text-zinc-400">
                {outdoorDamaged ? 'File incompleto, da scaricare di nuovo: ' : 'Nuovi punti e dati per '}{outdoorStaleKinds.map(k => OUTDOOR_KIND_LABELS[k].split(' (')[0].toLowerCase()).join(', ')}. {formatBytes(outdoorStaleKinds.reduce((n, k) => n + OUTDOOR_LATEST_SIZES[k], 0))}, meglio in Wi-Fi.
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => { setIsOfflineManagerOpen(true); }}
                  className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white active:bg-orange-500"
                >
                  {outdoorDamaged ? 'Riscarica' : 'Aggiorna'}
                </button>
                <button type="button" onClick={dismissOutdoorUpdate} className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 active:bg-zinc-700">
                  Più tardi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isDrawingTour && viewMode === 'map' && crossPos && (() => {
        // Mirino fisso al centro della mappa visibile: con i guanti si sposta la mappa e si preme «Aggiungi»
        return (
          <div
            className="pointer-events-none fixed z-[3550] -translate-x-1/2 -translate-y-1/2"
            style={{ left: crossPos.x, top: crossPos.y }}
          >
            <div className="relative h-10 w-10">
              <div className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              <div className="absolute top-1/2 left-0 h-[2px] w-full -translate-y-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400" />
            </div>
          </div>
        );
      })()}

      <DrawRouteBar {...{ addTapWaypointRef, computedTourRoute, crossPos, drawStraight, finishDrawingTour, isComputingTour, isDrawingTour, mapRef, outAndBackTour, reverseTourWaypoints, setDrawStraight, setTourLoopBack, setTourProfile, showProfilePointOnMap, tourHistoryLen, tourLoopBack, tourProfile, tourWaypoints, undoTourEdit }} />

      {tour && <AppTour steps={tour.steps} isNews={tour.isNews} onClose={() => setTour(null)} />}

      {tapChoices && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 px-6" onClick={() => setTapChoices(null)}>
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl" onClick={e => e.stopPropagation()}>
            {tapChoices.map(c => {
              const Icon = c.kind === 'rifugio' || c.kind === 'food' || c.kind === 'restaurant' || c.kind === 'cafe' || c.kind === 'bar' || c.kind === 'hotel' ? Home : c.kind === 'bivacco' || c.kind === 'camp' || c.kind === 'shelter' ? Tent
                : c.kind === 'water' || c.kind === 'spring' ? Droplets : c.kind === 'viewpoint' ? Eye
                : c.kind === 'peak' || c.kind === 'saddle' || c.kind === 'climbing' ? Mountain
                : c.kind === 'path' || c.kind === 'track' || c.kind === 'ferrata' ? Footprints
                : c.kind === 'lift' || c.kind === 'piste' ? Activity : c.kind === 'guidepost' ? Flag : MapPin;
              const color = c.kind === 'rifugio' ? 'text-red-400' : c.kind === 'bivacco' ? 'text-orange-400'
                : c.kind === 'water' || c.kind === 'spring' ? 'text-sky-400' : c.kind === 'camp' ? 'text-emerald-400'
                : c.kind === 'path' || c.kind === 'ferrata' ? 'text-rose-400' : c.kind === 'peak' || c.kind === 'saddle' ? 'text-amber-500' : 'text-zinc-400';
              return (
                <button
                  key={c.key}
                  className="flex w-full items-center gap-3 border-b border-zinc-800 px-4 py-3 text-left last:border-b-0 active:bg-zinc-800"
                  onClick={() => { setTapChoices(null); c.pick(); }}
                >
                  <Icon size={20} className={`shrink-0 ${color}`} />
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
        <div className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+76px)] z-[8500] sm:left-auto sm:w-96 bg-zinc-900/95 backdrop-blur border border-emerald-500/50 rounded-2xl shadow-2xl p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Nuova versione {apkUpdate.versionName}</div>
            <div className="text-[11px] text-zinc-400 leading-snug">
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
            onClick={async () => {
              setApkUpdateProgress(null);
              try {
                await downloadAndInstallApk(apkUpdate.url, setApkUpdateProgress);
              } catch (err) {
                console.warn('Aggiornamento APK:', err);
                showToast('Aggiornamento non riuscito: riprova con una connessione migliore.');
              } finally {
                setApkUpdateProgress(undefined);
              }
            }}
            className="px-3 py-2 rounded-xl bg-emerald-600 active:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
          >
            Aggiorna
          </button>
          <button type="button" onClick={() => setApkUpdateDismissed(true)} className="p-1.5 text-zinc-400 hover:text-white cursor-pointer" aria-label="Più tardi">
            <X size={16} />
          </button>
        </div>
      )}

      {webUpdateReady && !apkUpdate && (
        <div className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+76px)] z-[8500] sm:left-auto sm:w-96 bg-zinc-900/95 backdrop-blur border border-emerald-500/50 rounded-2xl shadow-2xl p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Aggiornamento {webUpdateReady.version} pronto</div>
            <div className="text-[11px] text-zinc-400 leading-snug">Riavvia ora, oppure si attiva alla prossima apertura.</div>
          </div>
          <button
            type="button"
            onClick={() => {
              // Difetto 58: a volte il primo tocco non riavvia. Se dopo 2,5 s l'app è ancora qui, riprova una volta.
              const id = webUpdateReady.id;
              const fail = (err: unknown) => {
                console.warn('Aggiornamento:', err);
                showToast('Non riesco ad attivarlo ora: si attiverà alla prossima apertura.');
              };
              applyWebUpdateNow(id).catch(fail);
              window.setTimeout(() => { applyWebUpdateNow(id).catch(fail); }, 2500);
            }}
            className="px-3 py-2 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Riavvia ora
          </button>
          <button type="button" onClick={() => setWebUpdateReady(null)} className="p-1.5 text-zinc-400 hover:text-white cursor-pointer" aria-label="Più tardi">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Hidden File Input for GPX Upload */}
      <input type="file" ref={fileInputRef} accept=".gpx" className="hidden" onChange={handleGpxUpload} />

      {/* GPX TRACK PANEL */}
      <TrackPanel {...{ setProfileTouching, trackEditBar, centerOnTrack, chartMaxEle, colorChartBySlope, commitGpxDateDraft, commitGpxTimeDraft, currentStatsTrack, elePadding, fileInputRef, focusedTrackId, formatDuration, generateChartPath, getSlopeBandInfo, gpxDateDraft, gpxTimeDraft, gpxTrailAnalysis, gpxWeatherWatch, handleChartMouseLeave, handleChartMouseMove, hoveredTrackIndex, hoveredTrackPoint, isLoadingGpxWeather, isLoadingTrailAnalysis, isOffline, isTrackPanelExpanded, isTrackPanelOpen, mapRef, runGpxTrailAnalysis, setColorChartBySlope, setFocusedTrackId, setGpxDateDraft, setGpxTimeDraft, setGpxWeatherDepartureDate, setGpxWeatherDepartureTime, setHoveredTrackIndex, setIsTrackPanelExpanded, setIsTrackPanelOpen, slopeChartData, touchStartRef, tracks, tryParseIsoDate }} />
      
      {/* --- [LOCKED FEATURE] DETAIL PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      <PoiDetailPanel {...{ detailPanelRef, detailScrollRef, exportPoisToGpx, favorites, geoAnalysis, handleShowInList, handleShowOnMap, isDetailPanelOpen, isLoadingAnalysis, nearestWaterSources, openGoogleMapsReview, poiDetailHistory, saveUserNote, selectedPoi, setIsDetailPanelOpen, setPoiDetailHistory, setSelectedPoi, setTargetLock, setUserNoteDraft, setViewMode, showToast, targetLock, toggleFavorite, toggleWaypointInTour, tourWaypoints, userNoteDraft }} />

      {/* --- [LOCKED FEATURE] WEATHER PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      <WeatherPanel {...{ areaWeatherInfo, isLoadingAreaWeather, isWeatherPanelOpen, mapRef, setIsWeatherPanelOpen }} />


      {/* --- [MODULAR FEATURE 5] MIRINO INTERATTIVO SELEZIONE RIQUADRO AREA PERSONALIZZATA (STILE OSMAND / KOMOOT) --- */}
      <CustomAreaPicker {...{ activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, customAreaSelecting, downloadMapArea, isDownloading, isOffline, offlineDownloadStyle, setCustomAreaNameDraft, setCustomAreaSelecting, setIsOfflineManagerOpen, setMapStyle, setOfflineDownloadStyle, viewMode }} />

      {/* Banner compatto su Mappa quando un download continua in background fuori dalla pagina Mappe Offline */}
      {!isOfflineManagerOpen && !customAreaSelecting && activeDownloadProgress && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[420px] z-[6500] bg-zinc-900/95 backdrop-blur-md border border-orange-500/60 rounded-2xl p-3 shadow-2xl animate-in slide-in-from-bottom-3">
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
                <div className="text-[10px] text-orange-300 truncate">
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
                className="p-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
                title="Annulla download"
              >
                <X size={13} />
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
      <OfflineManager {...{ activeDownloadProgress, cancelOfflinePackageDownload, currentViewportBounds, customAreaNameDraft, deleteOutdoorPackage, downloadedTypeFilter, downloadMapArea, downloadOutdoorPackage, focusOfflinePackageOnMap, handleDeleteOfflinePackage, importOutdoorFiles, isDownloading, isOffline, isOfflineManagerOpen, mapRef, mapStyle, offlineDownloadStyle, offlineManagerTab, outdoorAbortRef, outdoorBusy, outdoorFileInputRef, outdoorInfo, outdoorStaleKinds, regionSearchFilter, savedOfflinePackages, selectedMacroZone, setCustomAreaNameDraft, setCustomAreaSelecting, setDownloadedTypeFilter, setIsOfflineManagerOpen, setMapStyle, setOfflineManagerTab, setRegionSearchFilter, setSelectedMacroZone, setShowOfflineBoundsOnMap, setViewMode, showOfflineBoundsOnMap, showToast, startOfflinePackageDownload }} />

      {/* Hidden File Input for Full Backup JSON Import */}
      <input
        type="file"
        ref={backupFileInputRef}
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFullBackupJson}
      />

      {/* --- [MODULAR FEATURE 6] PAGINA INTERA DEDICATA "IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP" --- */}
      <SettingsPage {...{ settingsPage, setSettingsPage, confirmClearDb, setConfirmClearDb, overpassCellCacheRef, setAllPois, exportPoisToGpx, allPois, applyPacePreset, backupFileInputRef, favorites, handleExportFullBackupJson, isResolvingSosAltitude, isSettingsOpen, mapViewState, openSectionGuide, savedOfflinePackages, setIsSettingsOpen, setMapStyle, setTour, setViewMode, showToast, sosResolvedAltitude, tracks, updateUserSettings, userLocation, userSettings, sosGpsFix, sosLocating, sosGpsError, outdoorInfo }} />

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[9000] bg-zinc-900/95 backdrop-blur border border-orange-500/60 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 pointer-events-none">
          <CheckCircle2 size={16} className="text-orange-500 shrink-0"/>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
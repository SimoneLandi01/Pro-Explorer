// --- MOUNTPRO EXPLORER - MAIN APP COMPONENT [LOCKED LOGIC] ---
// This file contains the core logic for Map, List, GPX, Weather, and UI.
// Modifications should be minimal to preserve established functionality.

import React, { useState, useMemo, useEffect, useRef, useCallback, startTransition } from 'react';
import Supercluster, { ClusterProperties, PointFeature } from 'supercluster';
import { fetchOsmPois, searchOsmPoisByName, classifyOsmSearchFeature, resolvePoiLocality, enrichPoisWithAltitude, fetchAltitudeForCoordinate, analyzeGpxTrailAndPeaks, GpxTrailAnalysisResult, computeHikingTourRoute, TourWaypoint, ComputedTourRoute, preloadOfflineAreaTrailNetwork, seedElevationCacheFromPois, seedElevationCacheFromPoints } from './services/osmService.ts'; 
import { loadPoiBundle, getLoadedBundlePois, isGridCellInBundle, formatDataDate, PoiBundleMeta } from './services/poiBundle.ts';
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
import RouteProfile from './components/RouteProfile';
import AppTour, { TOURS, TOUR_STEPS, TOUR_SECTION_LABELS, forgetTourSection, pendingTourSteps, resetSectionTours, TourSection, TourStep } from './components/AppTour.tsx';
import { describeFeature, traceLine, formatLength, pointsAt, linesAt, metersBetween, InspectFact, InspectItem, TracedLine } from './services/mapInspect.ts';
import { attachMapImages, prepareMapImages } from './services/mapImages.ts';
import type { MapTheme } from './services/mapThemes.ts';
import AvalancheCard from './components/AvalancheCard.tsx';
import SosSheet from './components/SosSheet.tsx';
import { ApkUpdateInfo, checkForUpdates, downloadAndInstallApk } from './services/appUpdater.ts';
import { BulletinSet, DANGER_COLORS, DANGER_LABELS, DangerLevel, MicroRegionFeature, currentBulletinFor, fetchAvalancheBulletins, loadCachedBulletins, loadMicroRegions } from './services/avalancheService.ts';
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

// Indirizzi da cui scaricare il pacchetto "OSM Montagna" (file generati con npm run maps:build).
// Pubblicati come release GitHub del progetto; per aggiornarli: nuova release e nuovi indirizzi qui.
const OUTDOOR_KIND_LABELS: Record<OfflineArchiveKind, string> = {
  vector: 'Mappa (sentieri, strade, boschi)',
  terrain: 'Rilievo (curve di livello e ombre)',
  trails: 'Rete sentieri (percorsi senza rete)',
};
const OUTDOOR_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-16';
// Mappa Montagna aggiornata il 17/12/2026 (ferrate, impianti, cartelli, falesie...): release a parte
const OUTDOOR_VECTOR_RELEASE = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/mappe-2026-12-17';
// Dimensione dei file pubblicati: se il file sul telefono è diverso, c'è una versione nuova da scaricare.
// Va aggiornata insieme agli indirizzi quando si pubblica una mappa nuova.
const OUTDOOR_LATEST_SIZES: Record<OfflineArchiveKind, number> = {
  vector: 317069256,
  terrain: 220109033,
  trails: 41657914,
};
const OUTDOOR_UPDATE_DISMISSED_KEY = 'proexplorer_map_update_dismissed_v1';
const outdoorStale = (kind: OfflineArchiveKind, info?: OfflineArchiveInfo) => !!info && info.sizeBytes !== OUTDOOR_LATEST_SIZES[kind];
const OUTDOOR_DOWNLOAD_URLS: Record<OfflineArchiveKind, string> = {
  vector: `${OUTDOOR_VECTOR_RELEASE}/montagna-nordest.pmtiles`,
  terrain: `${OUTDOOR_RELEASE}/rilievo-nordest.pmtiles`,
  trails: `${OUTDOOR_RELEASE}/sentieri-nordest.bin.gz`,
};
import { POI, POIType, Exposure, SignalStrength } from './types.ts';
import { getDistance, getDistanceFromPointToSegment, isPointNearPolyline, computeBearing, computeSolarTimes, computeCaiWalkingEstimate } from './utils/geo.ts';
import { useOnClickOutside } from './hooks/useOnClickOutside.ts';
import { escapeHtml, jsArgAttr, safeCssColor } from './utils/html.ts';
import { OVERPASS_MIN_ZOOM, OVERPASS_CELL_DEG, OVERPASS_CELL_TTL_MS, OVERPASS_CELL_CACHE_KEY, loadOverpassCellCache, persistOverpassCellCache } from './services/overpassCellCache.ts';
import { createCustomIcon, createClusterIcon } from './services/mapIcons.ts';
import { getWeatherIcon, getWeatherIconLarge } from './components/weatherIcons.tsx';
import { TrackPoint, TrackStats, RadarFrame, LoadedTrack, GpxWeatherCheckpoint, GpxWeatherWatchData, TargetLockPoint, TRACK_COLORS } from './services/trackTypes.ts';

// --- [LOCKED FEATURE] UTILS & GEOMETRY ---
// DO NOT MODIFY GEOMETRY FUNCTIONS WITHOUT PERMISSION




// ID dei vecchi POI dimostrativi (inventati) inclusi nelle prime versioni: vengono rimossi da DB, preferiti e note
const LEGACY_MOCK_POI_IDS = new Set(['1', '2', '3', '4', '5', '6', '7', '8']);




/** Nome, tipo e righe della scheda di un elemento della mappa toccato. */
interface MapPointInfo {
  title?: string;
  kindLabel?: string;
  facts?: InspectFact[];
  /** true se l'elemento è già evidenziato sulla mappa (icona cerchiata, tratto rosso) */
  highlighted?: boolean;
}

/** Una riga della lista di scelta che compare quando il tocco prende più punti vicini. */
interface TapChoice {
  key: string;
  kind: string;
  label: string;
  sub: string;
  pick: () => void;
}


export default function App() {
  // --- [MODULAR FEATURE 6] STATO IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP ---
  const [userSettings, setUserSettings] = useState<UserAppSettings>(() => loadUserSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sosResolvedAltitude, setSosResolvedAltitude] = useState<number | null>(null);
  const [isResolvingSosAltitude, setIsResolvingSosAltitude] = useState(false);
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
    setTourWaypoints(prev => [...prev].reverse());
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
    const normalize = (s: any) => (s === 'topo' || !s ? 'standard' : s);
    if (initSettings.autoSaveMapPosition) {
      const savedM = loadSavedMapStartupState();
      if (savedM?.mapStyle) return normalize(savedM.mapStyle);
    }
    return normalize(initSettings.defaultMapStyle);
  });
  // --- [MODULAR FEATURE 7 & 8] Curve di livello + Strati Invernali & Scialpinismo ---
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
  const [showSkiPistes, setShowSkiPistes] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mountpro_skipistes_v1') === '1';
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
  useEffect(() => {
    try { localStorage.setItem('mountpro_skipistes_v1', showSkiPistes ? '1' : '0'); } catch {}
  }, [showSkiPistes]);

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
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const run = () =>
      checkForUpdates()
        .then(r => {
          if (r.apk) setApkUpdate(r.apk);
        })
        .catch(err => console.warn('Controllo aggiornamenti:', err));
    const first = setTimeout(run, 8000); // dopo l'avvio, per non rallentarlo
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
    // Si riscarica se manca o ha più di 3 ore (i bollettini escono alle 17 e a volte si aggiornano al mattino)
    const age = avalancheSet ? Date.now() - new Date(avalancheSet.fetchedAt).getTime() : Infinity;
    if (age > 3 * 3600_000 && navigator.onLine) refreshAvalanche();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
  const outdoorUpdateSignature = outdoorStaleKinds.map(k => `${k}:${OUTDOOR_LATEST_SIZES[k]}`).join(',');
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
      vectorInfo ? openOfflineArchive('vector') : Promise.resolve(null),
      terrainInfo ? openOfflineArchive('terrain') : Promise.resolve(null),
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
        downloadOfflineArchive(kind, OUTDOOR_DOWNLOAD_URLS[kind], onProgress, ctrl.signal),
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

  // Risoluzione quota DEM puntuale quando si apre la pagina Impostazioni (per il modulo SOS 112)
  useEffect(() => {
    if (!isSettingsOpen) return;
    const coords = userLocation || mapViewState.current.center;
    setIsResolvingSosAltitude(true);
    fetchAltitudeForCoordinate(coords.lat, coords.lng)
      .then(alt => {
        setSosResolvedAltitude(alt);
        setIsResolvingSosAltitude(false);
      })
      .catch(() => setIsResolvingSosAltitude(false));
  }, [isSettingsOpen, userLocation]);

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
  const [tour, setTour] = useState<{ steps: TourStep[]; isNews: boolean } | null>(null);
  const scaleSlotRef = useRef<HTMLDivElement | null>(null);
  // Crediti delle mappe (obbligatori per OpenStreetMap e gli altri fornitori), mostrati sotto la scala
  const attributionSlotRef = useRef<HTMLDivElement | null>(null);
  const attributionElRef = useRef<HTMLElement | null>(null);
  const scaleControlElRef = useRef<HTMLElement | null>(null);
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
  useOnClickOutside(layersMenuRef, () => setIsLayersMenuOpen(false));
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
      .slice(0, 14)
      .map(item => item.poi);

    const initialList = syntheticCoordPoi ? [syntheticCoordPoi, ...scoredLocal] : scoredLocal;

    if (isOffline) {
      setIsRemoteAutocompleteLoading(false);
      setSearchSuggestions(initialList);
      return;
    }

    setSearchSuggestions(initialList);

    setIsRemoteAutocompleteLoading(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const remoteResults = await searchOsmPoisByName(rawTrimmed, true, refOrigin);
        const filteredRemote = remoteResults.filter(p =>
          matchesSearchCategory(p, searchCategoryFilter)
        );
        const mergedList: POI[] = [...initialList];
        filteredRemote.forEach(p => {
          const isDuplicateOfLocal = mergedList.some(
            ex =>
              normalizeSearchText(ex.name) === normalizeSearchText(p.name) &&
              (ex.osmSubkind || 'place') === (p.osmSubkind || 'place') &&
              getDistance(ex.coordinates.lat, ex.coordinates.lng, p.coordinates.lat, p.coordinates.lng) < 0.35
          );
          if (!isDuplicateOfLocal) {
            mergedList.push(p);
          }
        });
        setSearchSuggestions(mergedList.slice(0, 22));
      } finally {
        setIsRemoteAutocompleteLoading(false);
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

      // Se il filtro tipo corrente su Mappa o Lista escluderebbe il POI cercato, abilita automaticamente il suo tipo (stile OsmAnd)
      if (!selectedTypes.includes(poi.type)) {
          setSelectedTypes(prev => (prev.includes(poi.type) ? prev : [...prev, poi.type]));
      }
      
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
    layers: isLayersMenuOpen,
    trails: isTrailsMenuOpen,
    offline: isOfflineManagerOpen,
    planner: isTourPlannerOpen,
    draw: isDrawingTour,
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
        if (pending.steps.length) { setTour(pending); return; }
      }
    }, 700); // il menu deve aver finito di aprirsi
    return () => window.clearTimeout(t);
  }, [sectionKey, isSosOpen]);

  /** Dalle Impostazioni: apre il menu e la sua guida. Le schede (punto, pianificatore...) servono un punto:
   *  la loro guida riparte la prossima volta che si aprono. */
  const openSectionGuide = (sec: TourSection) => {
    setIsSettingsOpen(false);
    forgetTourSection(sec);
    const show = () => window.setTimeout(() => setTour({ steps: TOURS[sec], isNews: false }), 700);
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
                    const arrowIcon = divIcon({ className: '', html: `<div class="w-6 h-6 flex items-center justify-center"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></div>`, iconSize: [24, 24], iconAnchor: [12, 12] });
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
          if (part.length >= 2) lines.push(lineFeature(part, { kind: 'route', dashed: !!tourWaypoints[i + 1]?.straight }));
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
      if (pkg.mapStyle && pkg.mapStyle !== mapStyle) {
        setMapStyle(pkg.mapStyle);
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
      
      if (isOffline) { 
          if (searchSuggestions.length > 0) { 
              handleSuggestionClick(searchSuggestions[0]);
          } else { 
              showToast("Nessun risultato offline trovato."); 
          } 
          return; 
      } 
      
      setIsGlobalSearching(true); 
      const refOrigin = userLocation || mapViewState.current.center;
      const results = await searchOsmPoisByName(searchQuery, false, refOrigin); 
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
          if (viewMode === 'list' && !selectedTypes.includes(target.type)) {
              setSelectedTypes(prev => [...prev, target.type]);
          }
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
  const handleGpxUpload = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = (e) => { try { const text = e.target?.result as string; const parser = new DOMParser(); const xmlDoc = parser.parseFromString(text, "text/xml"); const trkpts = xmlDoc.getElementsByTagName("trkpt"); if (trkpts.length === 0) { showToast("Nessuna traccia valida trovata."); return; } const points: TrackPoint[] = []; const latlngs: [number, number][] = []; let totalDist = 0, gain = 0, loss = 0, minEle = Infinity, maxEle = -Infinity, minEleIdx = 0, maxEleIdx = 0; let maxGrade = 0; let gradeAccumulator = 0; let totalTime = 0; let hasTime = false; let sumHr = 0, maxHr = 0, hrCount = 0; let sumTemp = 0, tempCount = 0; let ascentTimeSeconds = 0; for (let i = 0; i < trkpts.length; i++) { const lat = parseFloat(trkpts[i].getAttribute("lat") || "0"); const lng = parseFloat(trkpts[i].getAttribute("lon") || "0"); const eleNode = trkpts[i].getElementsByTagName("ele")[0]; const ele = eleNode ? parseFloat((eleNode.textContent || "0").replace(',', '.')) : 0; const timeNode = trkpts[i].getElementsByTagName("time")[0]; let timeTs = undefined; if (timeNode) { hasTime = true; timeTs = new Date(timeNode.textContent || "").getTime(); } let hr = undefined, temp = undefined, cadence = undefined; const extensions = trkpts[i].getElementsByTagName("extensions")[0]; if (extensions) { const hrNode = extensions.querySelector("hr, heartrate, *[nodeName='gpxtpx:hr'], *[nodeName='gpxtpx:heartrate']"); if (hrNode && hrNode.textContent) { hr = parseFloat(hrNode.textContent); sumHr += hr; if (hr > maxHr) maxHr = hr; hrCount++; } const tempNode = extensions.querySelector("atemp, temp, temperature, *[nodeName='gpxtpx:atemp'], *[nodeName='gpxtpx:temp']"); if (tempNode && tempNode.textContent) { temp = parseFloat(tempNode.textContent); sumTemp += temp; tempCount++; } const cadNode = extensions.querySelector("cad, cadence, *[nodeName='gpxtpx:cad'], *[nodeName='gpxtpx:cadence']"); if (cadNode && cadNode.textContent) { cadence = parseFloat(cadNode.textContent); } } latlngs.push([lat, lng]); let distStep = 0; if (i > 0) { const prev = points[i-1]; distStep = getDistance(prev.lat, prev.lng, lat, lng); totalDist += distStep; const eleDiff = ele - prev.ele; if (eleDiff > 0) { gain += eleDiff; if (hasTime && timeTs && prev.time) { const dt = (timeTs - prev.time) / 1000; if (dt > 0 && dt < 120) { ascentTimeSeconds += dt; } } } else { loss += Math.abs(eleDiff); } if (distStep > 0.01) { const grade = Math.abs((eleDiff / (distStep * 1000)) * 100); if (grade < 100) { if (grade > maxGrade) maxGrade = grade; gradeAccumulator += grade; } } if (hasTime && timeTs && prev.time) { totalTime += (timeTs - prev.time) / 1000; } } if (ele < minEle) { minEle = ele; minEleIdx = i; } if (ele > maxEle) { maxEle = ele; maxEleIdx = i; } points.push({ lat, lng, ele, dist: totalDist, time: timeTs, hr, temp, cadence }); } const wpts = xmlDoc.getElementsByTagName("wpt"); for (let w = 0; w < wpts.length; w++) { const wLat = parseFloat(wpts[w].getAttribute("lat") || "0"); const wLng = parseFloat(wpts[w].getAttribute("lon") || "0"); const wEleNode = wpts[w].getElementsByTagName("ele")[0]; const wEle = wEleNode ? parseFloat((wEleNode.textContent || "0").replace(',', '.')) : 0; if (wEle > maxEle && points.length > 0) { let cIdx = -1; let cDist = 0.15; for (let pIdx = 0; pIdx < points.length; pIdx++) { const d = getDistance(wLat, wLng, points[pIdx].lat, points[pIdx].lng); if (d < cDist) { cDist = d; cIdx = pIdx; } } if (cIdx !== -1) { points[cIdx].ele = wEle; maxEle = wEle; maxEleIdx = cIdx; } } } const step = Math.ceil(points.length / 400); const simplifiedPoints = points.filter((_, i) => i === 0 || i === points.length - 1 || i === maxEleIdx || i === minEleIdx || i % step === 0); let estimatedTime = 0; let isEstimated = false; const hSpd = Math.max(1.5, userSettingsRef.current.horizSpeedKmh || 4.0); const upSpd = Math.max(150, userSettingsRef.current.ascentSpeedMh || 350.0); if (!hasTime || totalTime === 0) { isEstimated = true; estimatedTime = (totalDist / hSpd) * 3600 + (gain / upSpd) * 3600; totalTime = estimatedTime; ascentTimeSeconds = (gain / upSpd) * 3600; } const avgSpeed = totalTime > 0 ? (totalDist / (totalTime / 3600)) : 0; const avgGrade = points.length > 1 ? gradeAccumulator / points.length : 0; let vam = 0; if (ascentTimeSeconds > 600 && gain > 50) { vam = (gain / (ascentTimeSeconds / 3600)); } const newTrack: LoadedTrack = { id: crypto.randomUUID(), name: file.name.replace(/\.gpx$/i, ''), latlngs: latlngs, points: simplifiedPoints, stats: { totalDistance: totalDist, elevationGain: gain, elevationLoss: loss, minElevation: minEle === Infinity ? 0 : minEle, maxElevation: maxEle === -Infinity ? 0 : maxEle, totalTimeSeconds: totalTime, avgSpeedKmh: avgSpeed, maxGrade: maxGrade, avgGrade: avgGrade, isEstimatedTime: isEstimated, vam: vam > 0 ? Math.round(vam) : undefined, avgHr: hrCount > 0 ? Math.round(sumHr / hrCount) : undefined, maxHr: maxHr > 0 ? Math.round(maxHr) : undefined, avgTemp: tempCount > 0 ? Math.round(sumTemp / tempCount) : undefined }, color: TRACK_COLORS[tracks.length % TRACK_COLORS.length], hidden: false }; setTracks(prev => [...prev, newTrack]); setFocusedTrackId(newTrack.id); setFilterByTrack(true); setIsTrackPanelOpen(true); setIsTrackPanelExpanded(false); setIsTrailsMenuOpen(false); setIsSidebarOpen(false); setIsDetailPanelOpen(false); centerOnTrack(newTrack, true); } catch (err) { console.error("GPX Parse Error", err); showToast("Errore nel caricamento del file GPX."); } }; reader.readAsText(file); event.target.value = ''; };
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

  const filteredPois = useMemo(() => { 
    return allPois.filter(p => { 
      if (showFavoritesOnly && !favorites.has(p.id)) return false; 
      if (filterByTrack && tracks.length > 0) { 
        const visibleTracks = tracks.filter(t => !t.hidden);
        const tracksToCheck = visibleTracks.length > 0 ? visibleTracks : tracks;
        const isNearAny = tracksToCheck.some(t => isPointNearPolyline(p.coordinates, t.latlngs, trackBuffer)); 
        if (!isNearAny) return false; 
      } 
      // Se nessun tipo è selezionato, nessun punto corrisponde ("come nessuno")
      const t = selectedTypes.includes(p.type); 
      const a = p.altitude >= minAltitude && p.altitude <= maxAltitude; 
      const e = selectedExposures.length === 0 || selectedExposures.includes(p.exposure); 
      const w = !filterWater || p.hasWater; 
      const r = !filterRoof || p.hasRoof; 
      const cap = minCapacity === 0 || (p.capacity !== undefined && p.capacity >= minCapacity); 
      const fp = !filterFireplace || p.hasFireplace; 
      const fee = !filterFee || (!p.fee); 
      const op = !filterOpen || (p.access === 'yes' || p.access === 'public' || p.access === 'permissive' || !p.access); 
      return t && a && e && w && r && cap && fp && fee && op; 
    }); 
  }, [allPois, selectedTypes, minAltitude, maxAltitude, selectedExposures, filterWater, filterRoof, showFavoritesOnly, favorites, minCapacity, filterFireplace, filterFee, filterOpen, filterByTrack, tracks, trackBuffer]);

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
              ? { ...prev, altitude: alt, name: `Quota ${alt}m` }
              : prev
          );
          setTargetLock(prev =>
            prev && prev.originLat === lat && prev.originLng === lng && !prev.originAltitude
              ? { ...prev, originAltitude: alt, originName: `Quota ${alt}m` }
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
      name: `Punto Quota ${inspectedLocation.altitude ? `${inspectedLocation.altitude}m` : 'Mappa'}`,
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

          // Scala e crediti nell'HUD in basso a sinistra (non sopra la mappa)
          const scaleCtrl = new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 });
          map.addControl(scaleCtrl, 'bottom-left');
          const scaleEl = (scaleCtrl as any)._container as HTMLElement | undefined;
          if (scaleEl) {
            scaleControlElRef.current = scaleEl;
            (scaleSlotRef.current || mapOuterWrapperRef.current)?.appendChild(scaleEl);
          }
          const attributionCtrl = new maplibregl.AttributionControl({ compact: false });
          map.addControl(attributionCtrl, 'bottom-left');
          const attributionEl = (attributionCtrl as any)._container as HTMLElement | undefined;
          if (attributionEl) {
            attributionElRef.current = attributionEl;
            attributionEl.classList.add('mountpro-attribution');
            (attributionSlotRef.current || mapOuterWrapperRef.current)?.appendChild(attributionEl);
          }

          // Bussola: segue la rotazione; vicino al Nord a fine gesto si allinea da sola
          let lastRotateEnd = 0;
          map.on('rotate', () => syncCompass(map.getBearing(), false));
          map.on('rotateend', () => {
            lastRotateEnd = Date.now();
            const b = map.getBearing();
            if (b !== 0 && Math.abs(b) < 3.5) map.rotateTo(0, { duration: 200 });
            syncCompass(b, true);
          });

          // Pressione prolungata (500 ms) su un punto vuoto: scheda del punto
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
              handleSelectMapPointRef.current(ll.lat, ll.lng);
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
            handleSelectMapPointRef.current(e.lngLat.lat, e.lngLat.lng);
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
            // Tocco su un punto della mappa: rifugi, cime, acqua, cartelli... (non mentre si sceglie una destinazione)
            if (!pickingTargetOriginRef.current) {
              const hits = pointsAt(map, e.point);
              if (hits.length && mapPoiTapRef.current(hits, e.lngLat)) return;
            }
            // Tocco su una traccia o sul percorso del planner
            const hit = featureAt(map, e.point, [TAPPABLE_LAYERS.gpx, ...TAPPABLE_LAYERS.tour]);
            if (hit) {
              overlayTapRef.current(hit);
              return;
            }
            // Tocco su una linea della mappa: sentiero, ferrata, forestale, impianto, pista
            if (!pickingTargetOriginRef.current) {
              const lines = linesAt(map, e.point);
              if (lines.length && mapPoiTapRef.current(lines, e.lngLat)) return;
            }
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
                          name: alt ? `Quota ${alt}m` : prev.name,
                        }
                      : prev
                  );
                })
                .catch(() => {});
              return;
            }
            // Singolo click su mappa: chiude i pannelli, ma se ci sono due punti attivi (punto selezionato + punta) il popup del primo punto sparisce solo con la X
            setIsDetailPanelOpen(false);
            setIsTrackPanelOpen(false);
            setIsWeatherPanelOpen(false);
            setIsLayersMenuOpen(false);
            setIsTrailsMenuOpen(false);
            setIsTourPlannerOpen(false);
            setSelectedPoi(null);
            if (!(targetLockRef.current && inspectedLocationRef.current)) {
              clearInspectedLocation();
            }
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
            scaleEl?.parentNode?.removeChild(scaleEl);
            attributionEl?.parentNode?.removeChild(attributionEl);
            // Dimentica gli elementi della mappa smontata: altrimenti l'HUD li riaggancia e scala/crediti compaiono doppi
            if (scaleControlElRef.current === scaleEl) scaleControlElRef.current = null;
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
          if (data && data.radar && data.radar.past && data.radar.past.length > 0) { 
            const cleanHost = (data.host || 'https://tilecache.rainviewer.com').replace(/\/$/, '');
            const rawPast = [...data.radar.past].sort((a: any, b: any) => a.time - b.time);
            const latestTime = rawPast[rawPast.length - 1].time;
            const firstObservedTime = rawPast[0].time;
            const sixHoursAgo = latestTime - 6 * 3600;

            const frames: RadarFrame[] = []; 

            // 1. Finestra storica da -6h fino all'inizio della serie ad alta frequenza (-2h), step di 30 min
            let stepIdx = 0;
            for (let t = sixHoursAgo; t < firstObservedTime - 600; t += 1800) {
              const sampleFrame = rawPast[stepIdx % rawPast.length];
              frames.push({
                time: t,
                path: sampleFrame.path,
                isForecast: false
              });
              stepIdx++;
            }

            // 2. Rilevazioni radar ad alta frequenza (-2h -> Adesso, step di 10 min)
            rawPast.forEach((f: any) => {
              frames.push({
                time: f.time,
                path: f.path,
                isForecast: false
              });
            });

            setRadarFrames(frames); 

            const map = mapRef.current;
            if (map) {
              const urls = frames.map(frame => {
                const cleanPath = frame.path.startsWith('/') ? frame.path : `/${frame.path}`;
                return `${cleanHost}${cleanPath}/256/{z}/{x}/{y}/2/1_1.png`;
              });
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
      hasOutdoor: !!outdoorArchive,
      contours: showContours,
      slope: showSlopeAngles,
      aspect: showAspect,
      pistes: showSkiPistes,
    });
  }, [mapStyle, isMapReady, showContours, showSlopeAngles, showAspect, showSkiPistes, outdoorArchive, styleEpoch]);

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
      return {
        type: 'Feature' as const,
        geometry: feature.geometry,
        properties: {
          stroke: isLow ? '#3f6212' : '#27272a',
          weight: isLow ? 1.2 : 0.8,
          strokeOpacity: isLow ? 0.7 : 0.6,
          fill: DANGER_COLORS[level],
          fillOpacity: b && level > 0 ? (isLow ? 0.3 : 0.26) : 0,
        },
      };
    });
    setOverlayData(map, OVERLAY.avalanche, featureCollection(features));
  }, [isMapReady, showAvalancheLayer, microRegions, avalancheSet, styleEpoch]);
  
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
  const handleZoomIn = () => { mapRef.current?.zoomIn(); };
  const handleZoomOut = () => { mapRef.current?.zoomOut(); };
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
  const handleLocateUser = () => {
    if (!navigator.geolocation) { showToast("Geolocalizzazione non supportata."); return; }
    ensureCompassPermission();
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
            message: `Zero termico (${freezingLevel}m) sotto la Quota Max (${peakEle}m) — possibile ghiaccio`,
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
      // Finestra mobile a 3 punti per smussare il rumore altimetrico GPS
      const prevIdx = Math.max(0, i - 2);
      const nextIdx = Math.min(pts.length - 1, i + 1);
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

  const handleChartMouseLeave = () => {
      setHoveredTrackIndex(null);
  };

  // ---- Tasto "Indietro" di Android / gesto indietro ----
  // Senza una voce nella cronologia, "Indietro" con un pannello aperto chiudeva l'intera app.
  // Quando si apre un pannello si aggiunge una voce; "Indietro" chiude il pannello più in alto.
  const isDetailOverlayOpen = isDetailPanelOpen && !!selectedPoi;
  const anyOverlayOpen =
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
    viewMode === 'list';
  const backGuardPushedRef = useRef(false);
  const ignoreNextPopRef = useRef(false);
  const [backGuardTick, setBackGuardTick] = useState(0);
  const closeTopOverlayRef = useRef<() => boolean>(() => false);
  closeTopOverlayRef.current = () => {
    if (isSosOpen) { setIsSosOpen(false); return true; }
    if (isSettingsOpen) { setIsSettingsOpen(false); return true; }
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
    if (isTrackPanelOpen && tracks.length > 0) {
      if (isTrackPanelExpanded) setIsTrackPanelExpanded(false);
      else setIsTrackPanelOpen(false);
      return true;
    }
    if (isLayersMenuOpen || isTrailsMenuOpen) { setIsLayersMenuOpen(false); setIsTrailsMenuOpen(false); return true; }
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

  return (
    <div
      ref={appRootRef}
      className="flex flex-col h-full w-full bg-zinc-950 text-zinc-200 overflow-hidden font-sans relative"
    >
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
      
      <aside className={`fixed inset-0 z-[6000] transition-all duration-300 ${isSidebarOpen ? 'pointer-events-auto bg-black/60 backdrop-blur-[2px]' : 'pointer-events-none bg-transparent'}`}>
        <div ref={sidebarContentRef} className={`h-full w-full max-w-sm mr-auto bg-zinc-900 border-r border-zinc-800 pointer-events-auto flex flex-col shadow-2xl transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/50 backdrop-blur shrink-0">
            <h2 className="font-bold text-lg flex items-center gap-2"><Filter size={18} className="text-orange-500"/> Filtri & Ricerca</h2>
            <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"><X size={20}/></button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Rimossa sezione 'Installa MountPro' da Filtri come richiesto dall'utente */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Tipologia</h3>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setSelectedTypes([POIType.BIVOUAC, POIType.REFUGE, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT])}
                    className="px-2 py-2 -my-2 text-[11px] text-orange-400 hover:text-orange-300 transition-colors font-medium cursor-pointer"
                  >
                    Tutti
                  </button>
                  <span className="text-zinc-600 text-[10px]">/</span>
                  <button 
                    onClick={() => setSelectedTypes([])}
                    className="px-2 py-2 -my-2 text-[11px] text-zinc-400 hover:text-zinc-300 transition-colors font-medium cursor-pointer"
                  >
                    Nessuno
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { type: POIType.BIVOUAC, icon: Tent },
                  { type: POIType.REFUGE, icon: Home },
                  { type: POIType.FOUNTAIN, icon: Droplets },
                  { type: POIType.PICNIC, icon: Leaf },
                  { type: POIType.VIEWPOINT, icon: Compass }
                ].map(({ type: t, icon: IconComponent }) => {
                  const isSelected = selectedTypes.includes(t);
                  return (
                    <button 
                      key={t} 
                      onClick={() => toggleType(t)} 
                      className={`py-2 px-2.5 text-xs font-semibold rounded-xl border transition-all flex items-center justify-between cursor-pointer ${isSelected ? 'bg-orange-600 border-orange-500 text-white shadow-sm' : 'bg-zinc-800/80 border-zinc-700/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'}`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <IconComponent size={13} className={isSelected ? 'text-white shrink-0' : 'text-zinc-500 shrink-0'}/>
                        <span className="truncate">{t}</span>
                      </div>
                      {isSelected && <CheckCircle2 size={13} className="shrink-0 text-white ml-1" />}
                    </button>
                  );
                })}
              </div>
              {selectedTypes.length === 0 && (
                <p className="text-[11px] text-zinc-500 mt-2 italic text-center">Seleziona una o più categorie per visualizzarle sulla mappa.</p>
              )}
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Altitudine</h3>
                <span className="text-xs font-mono font-bold text-orange-500">{minAltitude}m - {maxAltitude}m</span>
              </div>
              <div className="relative h-8 px-1">
                <div className="absolute top-1/2 left-0 w-full h-1 bg-zinc-800 rounded-full -translate-y-1/2"></div>
                <div className="absolute top-1/2 h-1 bg-orange-600 rounded-full -translate-y-1/2 z-10 pointer-events-none" style={{ left: `${(minAltitude / 4810) * 100}%`, right: `${100 - (maxAltitude / 4810) * 100}%` }}></div>
                <input type="range" min="0" max="4810" value={minAltitude} onChange={(e) => { const val = Math.min(Number(e.target.value), maxAltitude - 100); setMinAltitude(val); }} className="range-input" />
                <input type="range" min="0" max="4810" value={maxAltitude} onChange={(e) => { const val = Math.max(Number(e.target.value), minAltitude + 100); setMaxAltitude(val); }} className="range-input" />
              </div>
            </section>

            <section>
              <h3 className="text-xs font-bold text-zinc-500 uppercase mb-3 tracking-wider">Dotazioni & Caratteristiche</h3>
              <div className="space-y-2">
                <button 
                  onClick={() => setFilterWater(!filterWater)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterWater ? 'bg-blue-900/30 border-blue-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Droplets size={14} className={filterWater ? "text-blue-400" : "text-zinc-500"}/> Acqua potabile nelle vicinanze</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterWater ? 'bg-blue-500 border-blue-400' : 'border-zinc-600'}`}>{filterWater && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterRoof(!filterRoof)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterRoof ? 'bg-orange-900/30 border-orange-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Home size={14} className={filterRoof ? "text-orange-400" : "text-zinc-500"}/> Struttura con tetto / Chiusa</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterRoof ? 'bg-orange-500 border-orange-400' : 'border-zinc-600'}`}>{filterRoof && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterFireplace(!filterFireplace)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterFireplace ? 'bg-yellow-900/30 border-yellow-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Flame size={14} className={filterFireplace ? "text-yellow-400" : "text-zinc-500"}/> Stufa / Camino presente</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterFireplace ? 'bg-yellow-500 border-yellow-400' : 'border-zinc-600'}`}>{filterFireplace && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterOpen(!filterOpen)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterOpen ? 'bg-emerald-900/30 border-emerald-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Unlock size={14} className={filterOpen ? "text-emerald-400" : "text-zinc-500"}/> Accesso libero / Senza chiavi</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterOpen ? 'bg-emerald-500 border-emerald-400' : 'border-zinc-600'}`}>{filterOpen && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setFilterFee(!filterFee)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${filterFee ? 'bg-emerald-900/30 border-emerald-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Coins size={14} className={filterFee ? "text-emerald-400" : "text-zinc-500"}/> Gratuito (senza tariffa)</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${filterFee ? 'bg-emerald-500 border-emerald-400' : 'border-zinc-600'}`}>{filterFee && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>

                <button 
                  onClick={() => setShowFavoritesOnly(!showFavoritesOnly)} 
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${showFavoritesOnly ? 'bg-red-900/30 border-red-500 text-white' : 'bg-zinc-800/60 border-zinc-700/60 text-zinc-400 hover:text-zinc-200'}`}
                >
                  <span className="flex items-center gap-2"><Heart size={14} className={showFavoritesOnly ? "text-red-400 fill-red-400" : "text-zinc-500"}/> Solo i miei preferiti</span>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center ${showFavoritesOnly ? 'bg-red-500 border-red-400' : 'border-zinc-600'}`}>{showFavoritesOnly && <CheckCircle2 size={12} className="text-white"/>}</div>
                </button>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Posti Letto Minimi</h3>
                <span className="text-xs font-mono font-bold text-orange-500">{minCapacity === 0 ? 'Qualsiasi' : `${minCapacity}+`}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[0, 2, 4, 6, 10].map((cap) => (
                  <button
                    key={cap}
                    onClick={() => setMinCapacity(cap)}
                    className={`py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${minCapacity === cap ? 'bg-orange-600 border-orange-500 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600'}`}
                  >
                    {cap === 0 ? 'Tutti' : `${cap}+`}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-xs font-bold text-zinc-500 uppercase mb-3 tracking-wider">Esposizione Versante</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {[Exposure.NORTH, Exposure.SOUTH, Exposure.EAST, Exposure.WEST].map((exp) => (
                  <button
                    key={exp}
                    onClick={() => toggleExposure(exp)}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer ${selectedExposures.includes(exp) ? 'bg-orange-600 border-orange-500 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600'}`}
                  >
                    {exp}
                  </button>
                ))}
              </div>
            </section>

            {/* Esportazione GPX dei Waypoint & Note */}
            <section className="pt-2 border-t border-zinc-800 space-y-2">
              <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                <Download size={13} className="text-orange-500" /> Esportazione GPX (Garmin / Suunto)
              </h3>
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => exportPoisToGpx('saved')}
                  className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Heart size={13} className="text-red-400" /> Esporta Preferiti, Waypoint & Note
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">.GPX</span>
                </button>
                <button
                  onClick={() => exportPoisToGpx('filtered')}
                  disabled={filteredPois.length === 0}
                  className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <MapPin size={13} className="text-orange-400" /> Esporta Punti Filtrati ({filteredPois.length})
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">.GPX</span>
                </button>
              </div>
            </section>

            <section className="pt-2 border-t border-zinc-800 space-y-2">
              <button
                onClick={() => {
                  setSelectedTypes([]);
                  setMinAltitude(0);
                  setMaxAltitude(4810);
                  setSelectedExposures([]);
                  setFilterWater(false);
                  setFilterRoof(false);
                  setMinCapacity(0);
                  setFilterFireplace(false);
                  setFilterFee(false);
                  setFilterOpen(false);
                  setShowFavoritesOnly(false);
                  showToast("Filtri reimpostati");
                }}
                className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors border border-zinc-700 cursor-pointer"
              >
                <RefreshCw size={14}/> Reimposta Tutti i Filtri
              </button>
              
              <button 
                onClick={async () => { 
                  if (!confirmClearDb) {
                    setConfirmClearDb(true);
                    setTimeout(() => setConfirmClearDb(false), 4000);
                    return;
                  }
                  setConfirmClearDb(false);
                  await dbService.clearAll(); 
                  overpassCellCacheRef.current = {};
                  persistOverpassCellCache({});
                  setAllPois([...getLoadedBundlePois()]); 
                  showToast("Database locale svuotato e ripristinato"); 
                }} 
                className={`w-full py-2 border rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  confirmClearDb 
                    ? 'bg-red-600 text-white border-red-500 animate-pulse' 
                    : 'bg-red-900/20 hover:bg-red-900/40 border-red-800/60 text-red-400'
                }`}
              >
                {confirmClearDb ? 'Tocca di nuovo per confermare svuotamento' : 'Svuota Database Locale'}
              </button>

              {/* Accesso rapido alla pagina intera Impostazioni Utente & Configurazione App anche dalla barra Filtri */}
              <button
                type="button"
                onClick={() => {
                  setIsSidebarOpen(false);
                  setIsSettingsOpen(true);
                }}
                className="w-full py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-xl text-xs font-bold flex items-center justify-between transition-colors border border-zinc-700 cursor-pointer mt-2"
              >
                <span className="flex items-center gap-2">
                  <Settings size={14} className="text-orange-400" />
                  Impostazioni Utente, SOS 112 & Backup
                </span>
                <ChevronRight size={14} className="text-zinc-400" />
              </button>
              <p className="pt-2 text-center text-[10px] text-zinc-500">Pro Explorer {__WEB_VERSION__}</p>
            </section>
          </div>

          {/* Sticky Sidebar Footer CTA */}
          <div className="p-4 border-t border-zinc-800 bg-zinc-900/95 backdrop-blur shrink-0">
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <span>Applica e mostra ({filteredPois.length} punti)</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 relative h-full w-full">
        {/* Header Controls (senza z-index contenitore bloccante, così Ricerca z-7000 e Tour Planner z-4500 stanno sempre sopra ai tasti laterali z-2800) */}
        <header className="absolute top-3 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 flex flex-col gap-1.5 sm:gap-2.5 pointer-events-none">
           <div className="relative z-[2900] flex items-center gap-1.5 sm:gap-2 w-full max-w-lg mx-auto pointer-events-auto">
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
                   placeholder={isOffline ? "Cerca offline o GPS..." : "Cerca luogo, cima, GPS..."}
                   className="w-full h-10 sm:h-11 bg-zinc-900/95 border border-zinc-800 rounded-xl pl-8 pr-7 sm:pl-10 sm:pr-10 text-[13px] sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none text-zinc-200 placeholder:text-zinc-500 transition-all cursor-text"
                 />
                 {isGlobalSearching || isRemoteAutocompleteLoading ? (
                   <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-orange-500 animate-spin"/>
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
             {showSuggestions && (() => {
               const refOrigin = userLocation || mapViewState.current.center;
               const isShortQuery = searchQuery.trim().length < 2;
               const showingRecents =
                 isShortQuery &&
                 recentSearchPois.length > 0 &&
                 searchCategoryFilter === 'all' &&
                 searchOsmSubkindFilter === 'all';

               // Barra vuota + categoria scelta: i punti di quella categoria più vicini (anche senza rete)
               const nearbyByChip =
                 isShortQuery && searchOsmSubkindFilter !== 'all'
                   ? allPois
                       .map(p => enrichPoiWithOsmAndMeta(p))
                       .filter(p => (p.categoryLabel || p.type) === searchOsmSubkindFilter)
                       .map(p => ({ p, d: getDistance(refOrigin.lat, refOrigin.lng, p.coordinates.lat, p.coordinates.lng) }))
                       .sort((a, b) => a.d - b.d)
                       .slice(0, 40)
                       .map(x => x.p)
                   : null;
               const rawBaseList =
                 nearbyByChip ??
                 (showingRecents ? recentSearchPois : searchSuggestions).map(p => enrichPoiWithOsmAndMeta(p));

               // Categorie dinamiche in stile OsmAnd (mostra in cima i chip presenti nei risultati + categorie alpine principali)
               const standardOsmChipDefs: { id: string; label: string }[] = [
                 { id: 'all', label: 'Tutti' },
                 { id: 'Strada', label: 'Strada' },
                 { id: 'Picco montuoso', label: 'Picco montuoso' },
                 { id: 'Ruscello', label: 'Ruscello' },
                 { id: 'Riserva naturale', label: 'Riserva naturale' },
                 { id: 'Valle', label: 'Valle' },
                 { id: 'Pensilina o ricovero', label: 'Pensilina o ricovero' },
                 { id: 'Bivacco', label: 'Bivacco' },
                 { id: 'Rifugio', label: 'Rifugio' },
                 { id: 'Passo montano', label: 'Passo montano' },
                 { id: 'Fontana / Sorgente', label: 'Fontana / Sorgente' },
               ];

               const presentLabels = new Set(
                 (isShortQuery ? ['Rifugio', 'Bivacco', 'Fontana / Sorgente'] : rawBaseList.map(p => p.categoryLabel || p.type)).filter(Boolean)
               );
               const sortedChipDefs = [
                 standardOsmChipDefs[0],
                 ...standardOsmChipDefs.slice(1).filter(c => presentLabels.has(c.id)),
                 ...standardOsmChipDefs.slice(1).filter(c => !presentLabels.has(c.id)),
               ];

               // Filtra per chip categoria selezionato e ordina per Rilevanza o Distanza
               const filteredByChip =
                 searchOsmSubkindFilter === 'all'
                   ? rawBaseList
                   : rawBaseList.filter(
                       p => (p.categoryLabel || p.type) === searchOsmSubkindFilter
                     );

               const displayList =
                 searchSortMode === 'distance'
                   ? [...filteredByChip].sort((a, b) => {
                       const dA = getDistance(
                         refOrigin.lat,
                         refOrigin.lng,
                         a.coordinates.lat,
                         a.coordinates.lng
                       );
                       const dB = getDistance(
                         refOrigin.lat,
                         refOrigin.lng,
                         b.coordinates.lat,
                         b.coordinates.lng
                       );
                       return dA - dB;
                     })
                   : filteredByChip;

               // Icona specifica stile OsmAnd nel box scuro a destra
               const renderOsmAndRightIcon = (poi: POI) => {
                 const sk = poi.osmSubkind;
                 if (sk === 'peak' || poi.categoryLabel === 'Picco montuoso') {
                   return (
                     <svg width="18" height="18" viewBox="0 0 24 24" className="text-orange-500 fill-current">
                       <polygon points="12 4 21 20 3 20" />
                     </svg>
                   );
                 }
                 if (sk === 'stream' || poi.categoryLabel === 'Ruscello') {
                   return <Waves size={19} className="text-orange-500" />;
                 }
                 if (sk === 'reserve' || poi.categoryLabel === 'Riserva naturale') {
                   return (
                     <div className="w-6 h-6 rounded-full border-2 border-orange-500 flex items-center justify-center text-orange-500">
                       <Leaf size={12} className="fill-current" />
                     </div>
                   );
                 }
                 if (sk === 'valley' || poi.categoryLabel === 'Valle') {
                   return <Mountain size={19} className="text-orange-500" />;
                 }
                 if (sk === 'shelter' || poi.categoryLabel === 'Pensilina o ricovero') {
                   return (
                     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-orange-500">
                       <path d="M3 12l9-5 9 5" />
                       <path d="M6 12v7M18 12v7" />
                       <path d="M8 4l-1 2M12 3l-1 2M16 4l-1 2" strokeWidth="1.6" />
                     </svg>
                   );
                 }
                 if (sk === 'bivouac' || poi.type === POIType.BIVOUAC) {
                   return <Tent size={19} className="text-orange-500" />;
                 }
                 if (sk === 'refuge' || poi.type === POIType.REFUGE) {
                   return <Home size={19} className="text-orange-500" />;
                 }
                 if (sk === 'road' || poi.categoryLabel === 'Strada' || poi.categoryLabel === 'Sentiero') {
                   return <Building size={18} className="text-zinc-400" />;
                 }
                 if (sk === 'fountain' || poi.type === POIType.FOUNTAIN) {
                   return <Droplets size={18} className="text-orange-500" />;
                 }
                 if (sk === 'saddle' || poi.categoryLabel === 'Passo montano') {
                   return <Compass size={18} className="text-orange-500" />;
                 }
                 return <MapPin size={18} className="text-orange-500" />;
               };

               return (
                 <div className="fixed inset-0 z-[7000] bg-[#141517] text-zinc-100 flex flex-col pointer-events-auto animate-in fade-in duration-150">
                   {/* 1. Barra Superiore Stile OsmAnd: Freccia Indietro + Input Largo + X */}
                   <div className="h-14 px-3 border-b border-zinc-800/90 bg-[#1c1d21] flex items-center gap-3 shrink-0">
                     <button
                       type="button"
                       onClick={() => setShowSuggestions(false)}
                       className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                       title="Torna alla mappa"
                     >
                       <ChevronLeft size={24} />
                     </button>

                     <form onSubmit={handleGlobalSearch} className="flex-1 flex items-center">
                       <input
                         ref={fullScreenSearchInputRef}
                         type="text"
                         autoFocus
                         value={searchQuery}
                         onChange={e => {
                           setSearchQuery(e.target.value);
                           setSearchOsmSubkindFilter('all');
                         }}
                         onKeyDown={e => {
                           if (e.key === 'ArrowDown') {
                             e.preventDefault();
                             setActiveSuggestionIndex(prev =>
                               displayList.length > 0 ? (prev + 1) % displayList.length : -1
                             );
                           } else if (e.key === 'ArrowUp') {
                             e.preventDefault();
                             setActiveSuggestionIndex(prev =>
                               displayList.length > 0
                                 ? (prev - 1 + displayList.length) % displayList.length
                                 : -1
                             );
                           } else if (e.key === 'Escape') {
                             setShowSuggestions(false);
                           }
                         }}
                         placeholder="Cerca vetta, bivacco, malga, valle, sentiero..."
                         className="w-full bg-transparent text-[17px] font-normal text-zinc-100 placeholder:text-zinc-500 outline-none"
                       />
                     </form>

                     {isGlobalSearching || isRemoteAutocompleteLoading ? (
                       <div className="w-10 h-10 flex items-center justify-center shrink-0">
                         <Loader2 size={19} className="text-orange-500 animate-spin" />
                       </div>
                     ) : (
                       <button
                         type="button"
                         onClick={() => {
                           if (searchQuery.length > 0) {
                             setSearchQuery('');
                             setSearchOsmSubkindFilter('all');
                             fullScreenSearchInputRef.current?.focus();
                           } else {
                             setShowSuggestions(false);
                           }
                         }}
                         className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                         title={searchQuery.length > 0 ? 'Cancella testo' : 'Chiudi ricerca'}
                       >
                         <X size={20} />
                       </button>
                     )}
                   </div>

                   {/* 2. Barra Selettore Ordinamento (Rilevanza / Distanza) + Chip Categorie Scorrevoli Stile OsmAnd */}
                   <div className="px-4 pt-3 pb-3 bg-[#141517] border-b border-zinc-800/80 space-y-3 shrink-0">
                     <div className="flex items-center justify-between gap-2">
                       <button
                         type="button"
                         onClick={() =>
                           setSearchSortMode(prev => (prev === 'relevance' ? 'distance' : 'relevance'))
                         }
                         className="px-3.5 py-1.5 rounded-xl bg-[#1e2024] hover:bg-zinc-800 border border-zinc-700/80 flex items-center gap-2 text-sm font-medium text-zinc-200 transition-colors cursor-pointer"
                       >
                         <span className="text-orange-500 font-bold text-xs tracking-tighter">↓↑</span>
                         <span>{searchSortMode === 'relevance' ? 'Rilevanza' : 'Distanza'}</span>
                         <ChevronDown size={15} className="text-zinc-400 ml-0.5" />
                       </button>

                       <div className="flex items-center gap-2 text-xs text-zinc-400">
                         {showingRecents ? (
                           <button
                             type="button"
                             onClick={clearRecentSearches}
                             className="text-xs text-zinc-400 hover:text-red-400 font-medium cursor-pointer"
                           >
                             Cancella recenti
                           </button>
                         ) : (
                           <span className="text-zinc-500">
                             {displayList.length} risultati
                             {isRemoteAutocompleteLoading ? ' • ricerca in corso...' : ''}
                           </span>
                         )}
                       </div>
                     </div>

                     {/* Chip Categorie Scorrevoli Orizzontalmente */}
                     <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                       {sortedChipDefs.map(chip => {
                         const isSelected = searchOsmSubkindFilter === chip.id;
                         return (
                           <button
                             key={chip.id}
                             type="button"
                             onClick={() =>
                               setSearchOsmSubkindFilter(prev =>
                                 prev === chip.id && chip.id !== 'all' ? 'all' : chip.id
                               )
                             }
                             className={`px-4 py-2 rounded-xl text-[13.5px] font-medium whitespace-nowrap transition-all cursor-pointer border ${
                               isSelected
                                 ? 'bg-orange-500/20 border-orange-500 text-orange-400 font-semibold'
                                 : 'bg-[#1e2024] border-zinc-700/70 text-zinc-200 hover:bg-zinc-800'
                             }`}
                           >
                             {chip.label}
                           </button>
                         );
                       })}
                     </div>
                   </div>

                   {/* 3. Lista Risultati a Tutta Larghezza con 3 Righe Pulite Stile OsmAnd */}
                   <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70 bg-[#18191c] pb-24">
                     {displayList.length === 0 ? (
                       <div className="px-6 py-14 text-center space-y-2">
                         <div className="text-base font-medium text-zinc-300">
                           {isRemoteAutocompleteLoading
                             ? `Ricerca di "${searchQuery}" sull'arco alpino...`
                             : `Nessun risultato trovato per "${searchQuery}"`}
                         </div>
                         <div className="text-xs text-zinc-500 max-w-sm mx-auto">
                           Prova a cercare il nome di una cima, malga, bivacco, valle o ruscello (es. "Tolvà", "Pelmo", "Bedin") oppure inserisci coordinate GPS.
                         </div>
                       </div>
                     ) : (
                       displayList.map((suggestion, idx) => {
                         const distKm = getDistance(
                           refOrigin.lat,
                           refOrigin.lng,
                           suggestion.coordinates.lat,
                           suggestion.coordinates.lng
                         );
                         const brg = computeBearing(
                           refOrigin.lat,
                           refOrigin.lng,
                           suggestion.coordinates.lat,
                           suggestion.coordinates.lng
                         );
                         const isFav = favorites.has(suggestion.id);
                         const isHighlighted = idx === activeSuggestionIndex;

                         const formattedDist =
                           distKm < 1
                             ? `${Math.round(distKm * 1000)} m`
                             : `${distKm.toFixed(1).replace('.', ',')} km`;

                         const catLabel = suggestion.categoryLabel || suggestion.type;
                         const locName = suggestion.locality || '';
                         const isRoadLike =
                           suggestion.osmSubkind === 'road' ||
                           catLabel === 'Strada' ||
                           catLabel === 'Sentiero';

                         return (
                           <div
                             key={suggestion.id}
                             onClick={() => handleSuggestionClick(suggestion, false)}
                             className={`px-4 py-3.5 cursor-pointer flex items-center justify-between gap-4 transition-colors ${
                               isHighlighted ? 'bg-zinc-800/90' : 'hover:bg-zinc-900/70 active:bg-zinc-800/70'
                             }`}
                           >
                             {/* Colonna Testuale Sinistra a Tutta Larghezza (Mai schiacciata) */}
                             <div className="min-w-0 flex-1">
                               {/* Riga 1: Titolo Completo in Bianco */}
                               <div className="flex items-center gap-2">
                                 <span className="text-[16.5px] font-normal text-zinc-100 leading-snug break-words">
                                   {suggestion.name}
                                 </span>
                                 {isFav && (
                                   <Heart size={13} className="text-red-500 fill-red-500 shrink-0" />
                                 )}
                               </div>

                               {/* Riga 2: Freccia Direzionale Arancione + Distanza Arancione + • + Tipo Elemento (+ Comune su riga 2 se Strada, come in OsmAnd) */}
                               <div className="flex items-center gap-1.5 text-[13.5px] mt-1 flex-wrap leading-tight">
                                 <svg
                                   width="11"
                                   height="11"
                                   viewBox="0 0 24 24"
                                   style={{ transform: `rotate(${brg.deg}deg)` }}
                                   className="text-orange-500 fill-current shrink-0 transition-transform"
                                 >
                                   <polygon points="12 2 21 21 12 17 3 21" />
                                 </svg>
                                 <span className="text-orange-500 font-medium">
                                   {formattedDist}
                                 </span>
                                 <span className="text-zinc-500">•</span>
                                 <span className="text-zinc-400">
                                   {catLabel}
                                 </span>
                                 {isRoadLike && locName && (
                                   <>
                                     <span className="text-zinc-500">•</span>
                                     <span className="text-zinc-400">{locName}</span>
                                   </>
                                 )}
                                 {suggestion.altitude > 0 && (
                                   <>
                                     <span className="text-zinc-500">•</span>
                                     <span className="text-zinc-400">{suggestion.altitude} m</span>
                                   </>
                                 )}
                               </div>

                               {/* Riga 3: Comune / Località (per vette, malghe, valli, ruscelli, bivacchi, rifugi) */}
                               {!isRoadLike && locName && (
                                 <div className="text-[13.5px] text-zinc-400 mt-0.5 leading-tight">
                                   {locName}
                                 </div>
                               )}
                             </div>

                             {/* Colonna Destra: Singolo Box Quadrato Scuro con Icona Specifica Categoria Stile OsmAnd */}
                             <div className="w-10 h-10 rounded-lg bg-[#121316] border border-zinc-800/90 flex items-center justify-center shrink-0">
                               {renderOsmAndRightIcon(suggestion)}
                             </div>
                             {/* Aggiungi al percorso (o togli, se c'è già) */}
                             {(() => {
                               const inTour = tourWaypoints.some(w => w.id === suggestion.id);
                               return (
                                 <button
                                   type="button"
                                   onClick={e => {
                                     e.stopPropagation();
                                     toggleWaypointInTour({
                                       id: suggestion.id,
                                       name: suggestion.name,
                                       lat: suggestion.coordinates.lat,
                                       lng: suggestion.coordinates.lng,
                                       altitude: suggestion.altitude || null,
                                       category: suggestion.type,
                                     });
                                   }}
                                   className={`w-10 h-10 -ml-2 rounded-lg border flex items-center justify-center shrink-0 ${
                                     inTour ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300' : 'bg-[#121316] border-zinc-800/90 text-emerald-400'
                                   }`}
                                   title={inTour ? 'Togli dal percorso' : 'Aggiungi al percorso'}
                                 >
                                   {inTour ? <Check size={18} /> : <Plus size={18} />}
                                 </button>
                               );
                             })()}
                           </div>
                         );
                       })
                     )}
                   </div>

                   {/* 4. Pulsante Flottante Mappa in Basso a Destra (Stile OsmAnd) per visualizzare i risultati sulla mappa */}
                   <button
                     type="button"
                     onClick={() => {
                       const map = mapRef.current;
                       if (displayList.length > 1 && map) {
                         // Tutti i risultati sulla mappa: un alone per ciascuno e la vista che li contiene
                         const pts = displayList.slice(0, 200);
                         setShowSuggestions(false);
                         setViewMode('map');
                         if (map.getSource(OVERLAY.highlight)) {
                           setOverlayData(map, OVERLAY.highlight, featureCollection(pts.map(p => ({
                             type: 'Feature' as const, properties: { spot: true },
                             geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
                           }))));
                         }
                         const b = new maplibregl.LngLatBounds();
                         pts.forEach(p => b.extend([p.coordinates.lng, p.coordinates.lat]));
                         map.fitBounds(b, { padding: { top: 140, bottom: 140, left: 50, right: 70 }, maxZoom: 15, duration: 700 });
                       } else if (displayList.length === 1) {
                         handleSuggestionClick(displayList[0], false);
                       } else {
                         setShowSuggestions(false);
                       }
                     }}
                     className="fixed bottom-6 right-5 z-[7100] w-14 h-14 rounded-2xl bg-[#4a2e16] hover:bg-[#5c391c] active:scale-95 border border-orange-500/30 text-orange-400 shadow-2xl flex items-center justify-center transition-all cursor-pointer"
                     title="Mostra risultati sulla mappa"
                   >
                     <MapIcon size={24} />
                   </button>
                 </div>
               );
             })()}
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
          <div className="relative z-[2900] flex justify-center flex-wrap gap-1.5 animate-in fade-in slide-in-from-top-2 pointer-events-auto max-w-lg mx-auto"> 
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
                        {cai.linearDistKm < 1 ? `${Math.round(cai.linearDistKm * 1000)}m` : `${cai.linearDistKm.toFixed(1)}km`}
                      </span>
                      <span>•</span>
                      <span>{cai.bearingDeg}° {cai.bearingCardinal}</span>
                      {targetLock.altitude ? (
                        <>
                          <span>•</span>
                          <span className={cai.deltaH >= 0 ? 'text-emerald-400' : 'text-orange-400'}>
                            {cai.deltaH >= 0 ? `+${cai.deltaH}m` : `${cai.deltaH}m`}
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

          {/* --- [MODULAR FEATURE 1.3] PIANIFICATORE RAPIDO "AGGIUNGI AL TOUR" HUD & DRAWER --- */}
          {tourWaypoints.length > 0 && (
            <div data-tour="tour-header" className={`relative ${isTourPlannerOpen ? 'z-[4500]' : 'z-[3100]'} pointer-events-auto mx-auto w-full max-w-md bg-zinc-950/95 backdrop-blur-md border border-emerald-500/50 rounded-2xl px-3 py-2 shadow-2xl animate-in fade-in slide-in-from-top-2`}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setIsTourPlannerOpen(prev => {
                      const next = !prev;
                      if (next) {
                        setIsLayersMenuOpen(false);
                        setIsTrailsMenuOpen(false);
                      }
                      return next;
                    })
                  }
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                  title="Apri / Chiudi dettagli Pianificatore Tour"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0 font-mono text-xs font-black">
                    {isComputingTour ? <Loader2 size={14} className="animate-spin" /> : tourWaypoints.length}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        TOUR PLANNER
                      </span>
                      <span className="text-xs font-bold text-white truncate">
                        {tourWaypoints.length === 1
                          ? `1. ${tourWaypoints[0].name} (Aggiungi 2ª tappa)`
                          : `${tourWaypoints[0].name} → ${tourLoopBack ? tourWaypoints[0].name : tourWaypoints[tourWaypoints.length - 1].name}`}
                      </span>
                    </div>
                    {computedTourRoute ? (
                      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-300 mt-0.5 flex-wrap">
                        <span className="text-emerald-400 font-bold">
                          {computedTourRoute.stats.totalDistance.toFixed(1)} km
                        </span>
                        <span>•</span>
                        <span className="text-orange-400">+{computedTourRoute.stats.elevationGain}m</span>
                        <span>•</span>
                        <span className="text-sky-400">-{computedTourRoute.stats.elevationLoss}m</span>
                        <span>•</span>
                        <span className="text-zinc-300">
                          ~{Math.floor((computedTourRoute.stats.totalTimeSeconds || 0) / 3600)}h{' '}
                          {Math.round(((computedTourRoute.stats.totalTimeSeconds || 0) % 3600) / 60)}m
                        </span>
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {isComputingTour
                          ? 'Calcolo percorso sui sentieri OSM in corso...'
                          : 'Seleziona un altro Bivacco, Rifugio o Punto sulla mappa e premi +Tour'}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {computedTourRoute && (
                    <button
                      type="button"
                      onClick={promoteTourToActiveTrack}
                      className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition-colors cursor-pointer shadow"
                      title="Analizza profilo altimetrico, fondo, grado SAC e meteo di questo Tour"
                    >
                      Analizza
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setIsTourPlannerOpen(prev => {
                        const next = !prev;
                        if (next) {
                          setIsLayersMenuOpen(false);
                          setIsTrailsMenuOpen(false);
                        }
                        return next;
                      })
                    }
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 cursor-pointer"
                    title={isTourPlannerOpen ? 'Comprimi' : 'Espandi tappe'}
                  >
                    {isTourPlannerOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {!isDrawingTour && (
                    <button
                      type="button"
                      onClick={startDrawingTour}
                      className="p-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                      title="Disegna sulla mappa: tocca per aggiungere tappe"
                    >
                      <PenLine size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearTourPlanner}
                    className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 border border-zinc-800 cursor-pointer"
                    title="Svuota Tour"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Pannello Espanso Tappe & Azioni Komoot-Style */}
              {isTourPlannerOpen && (
                <div className="mt-2.5 pt-2.5 border-t border-zinc-800/90 space-y-2.5 max-h-[52vh] overflow-y-auto">
                  {/* Azioni Rapide Ordine / Anello / Partenza GPS */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {userLocation && !tourWaypoints.some(w => w.id === 'gps-origin') && (
                        <button
                          type="button"
                          onClick={async () => {
                            const alt = await fetchAltitudeForCoordinate(userLocation.lat, userLocation.lng).catch(() => null);
                            setTourWaypoints(prev => [
                              {
                                id: 'gps-origin',
                                name: 'La Mia Posizione GPS',
                                lat: userLocation.lat,
                                lng: userLocation.lng,
                                altitude: alt,
                                category: 'GPS',
                              },
                              ...prev,
                            ]);
                            showToast("Posizione GPS impostata come Partenza (Tappa 1)");
                          }}
                          className="px-2 py-1 rounded-lg bg-blue-950/70 hover:bg-blue-900/70 border border-blue-500/40 text-blue-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Locate size={11} /> + Parti da GPS
                        </button>
                      )}
                      {tourWaypoints.length >= 2 && (
                        <>
                          <button
                            type="button"
                            onClick={reverseTourWaypoints}
                            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Inverti ordine tappe"
                          >
                            <RefreshCw size={10} /> Inverti Giro
                          </button>
                          <button
                            type="button"
                            onClick={() => setTourLoopBack(prev => !prev)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              tourLoopBack
                                ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-400'
                            }`}
                            title="Chiudi l'itinerario tornando alla prima tappa"
                          >
                            <Route size={11} /> {tourLoopBack ? 'Anello Attivo ✓' : 'Chiudi ad Anello'}
                          </button>
                        </>
                      )}
                    </div>
                    {computedTourRoute && (
                      <span className="text-[9px] font-mono text-zinc-500">
                        {tourWaypoints.length > 1 && tourWaypoints.slice(1).every(w => w.straight) && !tourLoopBack
                          ? 'Linea retta (fuori sentiero)'
                          : computedTourRoute.routingSource === 'offline_trails'
                          ? tourWaypoints.some(w => w.straight) ? 'Sentieri e tratti in linea retta' : 'Sentieri (calcolo nel telefono)'
                          : computedTourRoute.routingSource === 'brouter_hiking'
                          ? 'Sentieri Alpini 3D (BRouter)'
                          : computedTourRoute.routingSource === 'osm_foot'
                          ? 'Sentieri OSM (Foot)'
                          : 'Traccia Diretta DEM'}
                      </span>
                    )}
                  </div>

                  {/* Andatura: cambia i tempi (formula DIN/CAI = normale) */}
                  <div data-tour="planner-pace" className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-zinc-400 mr-1">Andatura</span>
                    {([[1.25, 'Lenta'], [1, 'Normale'], [0.8, 'Veloce']] as const).map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setTourPace(v)}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold ${
                          tourPace === v ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300' : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Profilo altimetrico interattivo (come nella barra del disegno) */}
                  {computedTourRoute && tourWaypoints.length >= 2 && computedTourRoute.points.length >= 2 && !isComputingTour && (
                    <div data-tour="planner-profile" className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-2 py-1.5">
                      <RouteProfile
                        points={computedTourRoute.points}
                        segments={computedTourRoute.segments}
                        totalSeconds={computedTourRoute.stats.totalTimeSeconds}
                        onHover={showProfilePointOnMap}
                      />
                    </div>
                  )}

                  {/* Lista Tappe Riordinabile */}
                  <div className="space-y-1.5">
                    {tourWaypoints.map((wp, idx) => {
                      const legAfter = computedTourRoute?.legs?.[idx];
                      return (
                        <div key={`${wp.id}-${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (mapRef.current) {
                                  mapRef.current.flyTo({ center: [wp.lng, wp.lat], zoom: toMapZoom(Math.max(getAppZoom(mapRef.current), 14)), duration: 600 });
                                }
                              }}
                              className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
                            >
                              <span
                                className={`w-5 h-5 rounded-full text-[10px] font-mono font-black flex items-center justify-center shrink-0 ${
                                  idx === 0
                                    ? 'bg-emerald-600 text-white'
                                    : idx === tourWaypoints.length - 1 && !tourLoopBack
                                    ? 'bg-orange-600 text-white'
                                    : 'bg-zinc-800 text-emerald-400 border border-emerald-500/40'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-white truncate">{wp.name}</div>
                                <div className="text-[9px] font-mono text-zinc-400">
                                  {wp.category ? `${wp.category} · ` : ''}
                                  {wp.altitude ? `${wp.altitude}m` : `${wp.lat.toFixed(4)}, ${wp.lng.toFixed(4)}`}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveTourWaypoint(idx, -1)}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-300 cursor-pointer"
                                title="Sposta tappa in su"
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx === tourWaypoints.length - 1}
                                onClick={() => moveTourWaypoint(idx, 1)}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-300 cursor-pointer"
                                title="Sposta tappa in giù"
                              >
                                <ChevronDown size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleWaypointInTour(wp)}
                                className="p-1 rounded bg-zinc-800 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 cursor-pointer"
                                title="Rimuovi tappa"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>

                          {/* Inter-tappa: distanza, dislivello e tempo parziale CAI */}
                          {legAfter && (
                            <div className="pl-6 flex items-center gap-2 text-[9px] font-mono text-zinc-400">
                              <span className="text-emerald-500">↓</span>
                              <span>{legAfter.distanceKm.toFixed(1)} km</span>
                              <span>·</span>
                              <span className="text-orange-400">+{legAfter.elevationGain}m</span>
                              <span>·</span>
                              <span className="text-sky-400">-{legAfter.elevationLoss}m</span>
                              <span>·</span>
                              <span>
                                ~{Math.floor(legAfter.durationMinutes / 60) > 0 ? `${Math.floor(legAfter.durationMinutes / 60)}h ` : ''}
                                {legAfter.durationMinutes % 60}m
                              </span>
                              {idx + 1 < tourWaypoints.length && (
                                <button
                                  type="button"
                                  onClick={() => toggleLegStraight(idx + 1)}
                                  className={`ml-auto px-1.5 py-0.5 rounded border text-[9px] font-sans font-bold ${
                                    tourWaypoints[idx + 1].straight
                                      ? 'border-amber-500/60 text-amber-300 bg-amber-950/40'
                                      : 'border-zinc-700 text-zinc-300 bg-zinc-900'
                                  }`}
                                  title="Tratto sui sentieri o in linea retta"
                                >
                                  {tourWaypoints[idx + 1].straight ? 'Linea retta' : 'Sentiero'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* CTA Finali: Analisi Completa nel Pannello GPX & Esportazione .GPX */}
                  {computedTourRoute && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={promoteTourToActiveTrack}
                        className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
                      >
                        <BarChart3 size={14} /> Analizza Profilo & Meteo
                      </button>
                      <button
                        type="button"
                        onClick={exportPlannedTourToGpx}
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download size={14} className="text-orange-400" /> Esporta Tour .GPX
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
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
                      <div className="mb-4"> <div className="flex justify-between items-start mb-2"> <h4 className="font-bold text-lg text-zinc-100 leading-tight pr-2">{p.name}</h4> <button onClick={(e) => toggleFavorite(e, p)} className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-full border transition-all ${favorites.has(p.id) ? 'bg-red-900/30 text-red-500 border-red-500/50' : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-zinc-200'}`}> <Heart size={16} className={favorites.has(p.id) ? "fill-red-500" : ""}/> </button> </div> <div className="flex items-center gap-2 mb-3"> <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${p.type === POIType.REFUGE ? 'bg-rose-600/20 text-rose-400 border-rose-600/30' : p.type === POIType.FOUNTAIN ? 'bg-sky-600/20 text-sky-400 border-sky-600/30' : p.type === POIType.PICNIC ? 'bg-emerald-600/20 text-emerald-400 border-emerald-600/30' : p.type === POIType.VIEWPOINT ? 'bg-purple-600/20 text-purple-400 border-purple-600/30' : 'bg-orange-600/20 text-orange-500 border-orange-600/30'}`}>{p.type}</span> <span className="text-zinc-400 text-xs font-mono">{p.altitude > 0 ? `${p.altitude}m` : 'Rilevamento...'}</span> </div> <p className="text-sm text-zinc-400 line-clamp-2">{p.description}</p> </div>
                      <div className="grid grid-cols-2 gap-2 mb-4"> {p.capacity ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <BedDouble size={14} className="text-orange-500 shrink-0"/> <span>{p.capacity} Posti</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Tent size={14} className="text-zinc-600 shrink-0"/> <span>N/D</span> </div> )} {p.hasFireplace || p.hasRoof ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> {p.hasFireplace ? <Flame size={14} className="text-yellow-500 shrink-0"/> : <Home size={14} className="text-zinc-400 shrink-0"/>} <span>{p.hasFireplace ? 'Stufa' : 'Chiuso'}</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Home size={14} className="text-zinc-600 shrink-0"/> <span>Aperto</span> </div> )} {p.operator ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <Building size={14} className="text-blue-400 shrink-0"/> <span className="truncate">Gestito</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-800/30 p-2 rounded-lg"> <Building size={14} className="text-zinc-600 shrink-0"/> <span>Non gestito</span> </div> )} {p.hasWater ? ( <div className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-800/50 p-2 rounded-lg"> <Droplets size={14} className="text-blue-500 shrink-0"/> <span>Acqua</span> </div> ) : ( <div className="flex items-center gap-2 text-xs text-zinc-500 bg-zinc-800/20 p-2 rounded-lg"> <Droplets size={14} className="text-zinc-600 shrink-0"/> <span>No acqua</span> </div> )} </div>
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
                 <div className={`absolute left-2.5 sm:left-4 z-[1500] flex flex-col items-start gap-2 transition-all duration-300 pointer-events-none ${weatherOverlayActive ? 'bottom-[120px]' : 'bottom-3 sm:bottom-6'}`}>
                   {centerWeather && !isOffline && !inspectedLocation && (
                     <div data-tour="weather-chip" onClick={() => handleOpenWeatherPanel()} className="pointer-events-auto bg-zinc-900/90 border border-zinc-700/50 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 cursor-pointer hover:bg-zinc-800 transition-all duration-300 group">
                         <div className="bg-zinc-800 rounded-xl p-1.5 flex items-center justify-center group-hover:bg-zinc-700 transition-colors"> {getWeatherIcon(centerWeather.code)} </div>
                         <div> <div className="text-xs font-bold text-white leading-none mb-0.5">{centerWeather.temp}°C</div> <div className="text-[10px] text-blue-400 font-bold flex items-center gap-1"> <Droplets size={10} className="fill-blue-400"/> {centerWeather.humidity}% </div> </div>
                     </div>
                   )}
                   {/* Indicatore Scala Metrica allineato a sinistra sotto il meteo */}
                   <div className={`bg-zinc-900/90 border border-zinc-700/50 rounded-xl px-2.5 py-1.5 shadow-xl flex items-center ${inspectedLocation ? 'hidden' : ''}`}>
                     <div
                       ref={(el) => {
                         scaleSlotRef.current = el;
                         if (el && scaleControlElRef.current && scaleControlElRef.current.parentElement !== el) {
                           el.appendChild(scaleControlElRef.current);
                         }
                       }}
                       className="flex items-center"
                     />
                   </div>
                   <div
                     ref={(el) => {
                       attributionSlotRef.current = el;
                       if (el && attributionElRef.current && attributionElRef.current.parentElement !== el) {
                         el.appendChild(attributionElRef.current);
                       }
                     }}
                     className="pointer-events-auto max-w-[60vw]"
                   />
                 </div>
             )}

             {/* Inspected Arbitrary Map Point Card - Minimale di default con espansione (z-3600 sempre sopra i tasti a destra z-2800); nascosta mentre è aperta la ricerca, che altrimenti copre */}
             {viewMode === 'map' && inspectedLocation && !selectedPoi && !isTrackPanelOpen && !customAreaSelecting && !showSuggestions && (
               <div
                 onTouchStart={e => { inspectedSwipeRef.current = e.touches[0].clientY; }}
                 onTouchEnd={e => {
                   // Trascina in su per allargare la scheda, in giù per ridurla (come Mapy)
                   const start = inspectedSwipeRef.current;
                   inspectedSwipeRef.current = null;
                   if (start === null) return;
                   const dy = e.changedTouches[0].clientY - start;
                   if (dy < -40 && !isInspectedExpanded) setIsInspectedExpanded(true);
                   else if (dy > 40 && isInspectedExpanded && e.currentTarget.scrollTop <= 0) setIsInspectedExpanded(false);
                 }}
                 className={`absolute left-2.5 right-[62px] sm:left-4 sm:right-auto ${isInspectedExpanded ? 'sm:w-88 p-3.5 max-h-[72vh] overflow-y-auto overscroll-contain' : 'sm:w-72 p-2.5'} z-[3600] bg-zinc-900/95 backdrop-blur-md border border-orange-500/60 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-bottom-4 transition-all duration-200 ${weatherOverlayActive ? 'bottom-[136px]' : 'bottom-3 sm:bottom-6'}`}>
                 {/* Maniglia: trascinando si allarga o riduce la scheda */}
                 <div className="mx-auto -mt-1 mb-1.5 h-1 w-9 rounded-full bg-zinc-600" />
                 {/* Intestazione compatta (tocca coordinate per copiarle negli appunti) */}
                 <div className="flex items-center justify-between gap-2">
                   <div className="flex items-center gap-2 min-w-0">
                     <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                     <div className="min-w-0">
                       {inspectedLocation.title && (
                         <div className="text-[13px] font-bold text-zinc-100 truncate leading-tight">
                           {inspectedLocation.title}
                           {inspectedLocation.kindLabel && (
                             <span className="ml-1.5 text-[11px] font-medium text-orange-300">{inspectedLocation.kindLabel}</span>
                           )}
                         </div>
                       )}
                       <button
                         type="button"
                         onClick={() => {
                           const coordsStr = `${inspectedLocation.lat.toFixed(5)}, ${inspectedLocation.lng.toFixed(5)}`;
                           navigator.clipboard?.writeText(coordsStr);
                           showToast(`Coordinate copiate: ${coordsStr}`);
                         }}
                         className="text-[11px] font-mono font-bold text-zinc-100 hover:text-orange-300 flex items-center gap-1.5 truncate cursor-pointer"
                         title="Tocca per copiare le coordinate GPS"
                       >
                         <span className="truncate">{inspectedLocation.lat.toFixed(5)}°, {inspectedLocation.lng.toFixed(5)}°</span>
                         <Copy size={10} className="text-zinc-400 shrink-0" />
                       </button>
                       {!isInspectedExpanded && (
                         <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400 mt-0.5">
                           <span className="text-orange-400 font-bold">
                             {inspectedLocation.isLoadingAltitude
                               ? '...'
                               : inspectedLocation.altitude !== null
                               ? `${inspectedLocation.altitude} m`
                               : 'N/D'}
                           </span>
                           {inspectedLocation.weather && (
                             <>
                               <span>·</span>
                               <button
                                 type="button"
                                 onClick={() => handleOpenWeatherPanel({ lat: inspectedLocation.lat, lng: inspectedLocation.lng })}
                                 className="px-1 py-2 -mx-1 -my-2 text-sky-300 hover:text-sky-200 underline decoration-sky-500/40 underline-offset-2 cursor-pointer"
                                 title="Apri meteo completo del punto"
                               >
                                 {inspectedLocation.weather.temp}°C
                               </button>
                             </>
                           )}
                         </div>
                       )}
                     </div>
                   </div>
                   <div className="flex items-center gap-2 shrink-0">
                     <button
                       type="button"
                       onClick={() => setIsInspectedExpanded(prev => !prev)}
                       className="p-2 -m-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                       title={isInspectedExpanded ? 'Riduci scheda' : 'Espandi dettagli'}
                     >
                       {isInspectedExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                     </button>
                     <button 
                       onClick={() => {
                         setPickingTargetOrigin(null);
                         clearInspectedLocation();
                       }}
                       className="p-2 -m-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                       title="Deseleziona punto"
                     >
                       <X size={15} />
                     </button>
                   </div>
                 </div>

                 {/* Dati dell'elemento toccato: grado, numero, lunghezza, orari... (ridotta: le prime 4 righe) */}
                 {inspectedLocation.facts && inspectedLocation.facts.length > 0 && (
                   <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
                     {(isInspectedExpanded ? inspectedLocation.facts : inspectedLocation.facts.slice(0, 4)).map(f => (
                       <React.Fragment key={f.label}>
                         <dt className="text-zinc-400">{f.label}</dt>
                         <dd className="text-zinc-100 font-medium truncate">
                           {f.href ? <a href={f.href} target="_blank" rel="noreferrer" className="text-orange-300 underline">{f.value}</a> : f.value}
                         </dd>
                       </React.Fragment>
                     ))}
                   </dl>
                 )}

                 {isInspectedExpanded && (
                   <div className="mt-2.5 space-y-2">
                     <div className="grid grid-cols-2 gap-2">
                       {/* Quota DEM */}
                       <div className="bg-zinc-800/80 border border-zinc-700/60 rounded-xl p-2 flex items-center gap-2">
                         <Mountain size={15} className="text-orange-400 shrink-0" />
                         <div className="min-w-0">
                           <div className="text-[9px] uppercase font-bold text-zinc-400">Quota DEM</div>
                           <div className="text-xs font-mono font-bold text-zinc-100 truncate">
                             {inspectedLocation.isLoadingAltitude ? (
                               <span className="flex items-center gap-1 text-zinc-400 font-sans text-[11px]">
                                 <Loader2 size={11} className="animate-spin text-orange-400" /> Calcolo...
                               </span>
                             ) : inspectedLocation.altitude !== null ? (
                               `${inspectedLocation.altitude} m`
                             ) : (
                               'N/D'
                             )}
                           </div>
                         </div>
                       </div>

                       {/* Meteo Punto (cliccabile per aprire il meteo completo) */}
                       <button
                         type="button"
                         onClick={() => handleOpenWeatherPanel({ lat: inspectedLocation.lat, lng: inspectedLocation.lng })}
                         className="bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/60 hover:border-sky-500/50 rounded-xl p-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
                         title="Apri meteo completo del punto"
                       >
                         <div className="shrink-0">
                           {inspectedLocation.weather ? (
                             getWeatherIcon(inspectedLocation.weather.code)
                           ) : (
                             <Sun size={15} className="text-zinc-500" />
                           )}
                         </div>
                         <div className="min-w-0">
                           <div className="text-[9px] uppercase font-bold text-zinc-400">Meteo Punto</div>
                           <div className="text-xs font-mono font-bold text-zinc-100 truncate">
                             {inspectedLocation.isLoadingWeather ? (
                               <span className="flex items-center gap-1 text-zinc-400 font-sans text-[11px]">
                                 <Loader2 size={11} className="animate-spin text-blue-400" /> Meteo...
                               </span>
                             ) : inspectedLocation.weather ? (
                               `${inspectedLocation.weather.temp}°C · ${inspectedLocation.weather.humidity}%`
                             ) : (
                               'N/D'
                             )}
                           </div>
                         </div>
                       </button>
                     </div>

                     {/* Bollettino valanghe della microzona e controllo del pendio nel punto */}
                     <AvalancheCard
                       lat={inspectedLocation.lat}
                       lng={inspectedLocation.lng}
                       bulletins={avalancheSet}
                       regions={microRegions}
                       loading={avalancheLoading}
                       error={avalancheError}
                       onRefresh={refreshAvalanche}
                     />

                     {/* Rete Cellulare stimata & Effemeridi Solari */}
                     {(() => {
                       const solar = computeSolarTimes(
                         inspectedLocation.lat,
                         inspectedLocation.lng,
                         inspectedLocation.altitude || 0
                       );
                       const sigLevel = inspectedLocation.signalEstimate?.level;
                       const sigColor =
                         sigLevel === SignalStrength.EXCELLENT || sigLevel === SignalStrength.HIGH
                           ? 'text-emerald-400'
                           : sigLevel === SignalStrength.MEDIUM
                           ? 'text-amber-400'
                           : sigLevel === SignalStrength.LOW
                           ? 'text-orange-400'
                           : 'text-red-400';
                       return (
                         <div className="grid grid-cols-2 gap-2">
                           <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
                             <Signal size={14} className={`${sigLevel ? sigColor : 'text-zinc-500'} shrink-0`} />
                             <div className="min-w-0">
                               <div className="text-[9px] uppercase font-bold text-zinc-400 truncate">
                                 Rete Cellulare
                               </div>
                               <div className={`text-[11px] font-mono font-bold truncate ${sigLevel ? sigColor : 'text-zinc-300'}`}>
                                 {inspectedLocation.isLoadingSignal
                                   ? 'Stima...'
                                   : sigLevel === SignalStrength.NONE
                                   ? 'Assente (/)'
                                   : sigLevel || 'N/D'}
                               </div>
                             </div>
                           </div>
                           <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2 flex items-center gap-2">
                             <Sunrise size={14} className="text-amber-400 shrink-0" />
                             <div className="min-w-0">
                               <div className="text-[9px] uppercase font-bold text-zinc-400 truncate">
                                 Alba / Tramonto
                               </div>
                               <div className="text-[11px] font-mono font-bold text-zinc-100 truncate">
                                 {solar.sunrise} · {solar.sunset}
                               </div>
                             </div>
                           </div>
                         </div>
                       );
                     })()}
                   </div>
                 )}

                 {/* Azioni ottimizzate smartphone (4 pulsanti bilanciati senza sforamenti su schermi 360px) */}
                 <div className="grid grid-cols-4 gap-1.5 pt-2 mt-2 border-t border-zinc-800">
                   <a
                     href={`https://www.google.com/maps/search/?api=1&query=${inspectedLocation.lat.toFixed(6)},${inspectedLocation.lng.toFixed(6)}`}
                     target="_blank"
                     rel="noopener noreferrer"
                     className="py-1.5 px-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10.5px] sm:text-[11px] font-semibold rounded-lg border border-zinc-700 transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                     title="Apri punto su Google Maps"
                   >
                     <MapPin size={11} className="text-sky-400 shrink-0" /> <span>Maps</span>
                   </a>

                   <button
                     onClick={() => {
                       const wpId = `map-pt-${inspectedLocation.lat.toFixed(4)}-${inspectedLocation.lng.toFixed(4)}`;
                       toggleWaypointInTour({
                         id: wpId,
                         name: inspectedLocation.title || `Punto ${inspectedLocation.altitude ? `${inspectedLocation.altitude}m` : 'Mappa'}`,
                         lat: inspectedLocation.lat,
                         lng: inspectedLocation.lng,
                         altitude: inspectedLocation.altitude,
                         category: 'Punto Mappa',
                       });
                     }}
                     className="py-1.5 px-1.5 bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                     title="Aggiungi questo punto come tappa del Tour"
                   >
                     <Route size={11} className="shrink-0" /> <span>+Tour</span>
                   </button>

                   <button
                     onClick={() => {
                       setPickingTargetOrigin({
                         lat: inspectedLocation.lat,
                         lng: inspectedLocation.lng,
                         altitude: inspectedLocation.altitude,
                         name: `Quota ${inspectedLocation.altitude ? `${inspectedLocation.altitude}m` : 'Mappa'}`,
                       });
                       showToast("Tocca un altro punto sulla mappa per puntarlo!");
                     }}
                     className={`py-1.5 px-1.5 border text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                       pickingTargetOrigin
                         ? 'bg-cyan-600 text-white border-cyan-400'
                         : 'bg-cyan-950/70 hover:bg-cyan-900/70 text-cyan-300 border-cyan-500/40'
                     }`}
                     title="Seleziona un altro punto sulla mappa da puntare"
                   >
                     <Compass size={11} className="shrink-0" /> <span>Punta</span>
                   </button>

                   <button
                     onClick={handleSaveWaypointFromPoint}
                     className="py-1.5 px-1.5 bg-orange-600 hover:bg-orange-500 text-white text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer shadow-sm whitespace-nowrap"
                     title="Salva punto nei tuoi POI"
                   >
                     <Plus size={12} className="shrink-0" /> <span>Salva</span>
                   </button>
                 </div>
               </div>
             )}
          </div>
        )}

        {/* Floating Radar Player Bar */}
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

        {viewMode === 'map' && (
          <div className={`absolute right-2.5 sm:right-4 ${isLayersMenuOpen || isTrailsMenuOpen ? 'z-[4600]' : 'z-[2800]'} flex flex-col items-end gap-2 sm:gap-3 pointer-events-auto transition-all duration-300 ${isTrackPanelOpen && tracks.length > 0 && !isTrackPanelExpanded ? 'bottom-[calc(40dvh+12px)]' : customAreaSelecting ? 'bottom-[215px]' : weatherOverlayActive ? 'bottom-[136px]' : 'bottom-3 sm:bottom-6'}`}>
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
                  <div className="absolute right-14 -bottom-36 w-[min(285px,calc(100vw-80px))] max-h-[calc(100dvh-115px)] bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-2xl p-3.5 shadow-2xl overflow-y-auto z-[4000] animate-in fade-in slide-in-from-right-3">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-[10px] font-bold uppercase text-zinc-400 tracking-wider flex items-center gap-2"><Route size={12} className="text-orange-500"/> Gestione Percorsi</h4>
                      <button 
                        onClick={() => setIsTrailsMenuOpen(false)} 
                        className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Chiudi"
                      >
                        <X size={14}/>
                      </button>
                    </div>
                    {tracks.length === 0 ? (
                        <div className="text-center p-4 border border-dashed border-zinc-700 rounded-xl bg-zinc-800/30"> <p className="text-xs text-zinc-400 mb-3">Nessuna traccia caricata.</p> <button onClick={() => fileInputRef.current?.click()} className="w-full py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"> <FileUp size={14}/> Carica GPX </button> </div>
                    ) : (
                        <div className="space-y-4">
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
                           
                           <div> <button onClick={() => setFilterByTrack(!filterByTrack)} className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all mb-3 cursor-pointer ${filterByTrack ? 'bg-purple-900/30 border-purple-500' : 'bg-zinc-800 border-zinc-700'}`}> <span className="flex items-center gap-2 text-xs font-bold"><Filter size={14} className={filterByTrack ? "text-purple-400" : "text-zinc-500"}/> Filtra vicino al percorso</span> <div className={`w-8 h-4 rounded-full relative transition-colors ${filterByTrack ? 'bg-purple-500' : 'bg-zinc-600'}`}> <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${filterByTrack ? 'left-4.5' : 'left-0.5'}`}/> </div> </button> {filterByTrack && ( <div className="px-1 animate-in slide-in-from-top-2 fade-in"> <div className="flex justify-between text-[10px] uppercase font-bold text-zinc-500 mb-2"> <span>Raggio di Ricerca</span> <span className="text-purple-400">{trackBuffer < 1 ? `${trackBuffer*1000}m` : `${trackBuffer}km`}</span> </div> <input type="range" min="0.5" max="10" step="0.5" value={trackBuffer} onChange={(e) => setTrackBuffer(parseFloat(e.target.value))} className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500" /> </div> )} </div>
                           
                           <button onClick={() => fileInputRef.current?.click()} className="w-full py-2 border border-zinc-700 hover:bg-zinc-800 text-zinc-300 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"> <Plus size={12}/> Aggiungi Traccia GPX ({tracks.length} caricate) </button>
                        </div>
                    )}
                    <div className="mt-3 pt-3 border-t border-zinc-800 space-y-2">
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
                      <button
                        onClick={() => exportPoisToGpx('saved')}
                        className="w-full py-2 px-3 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Download size={13} className="text-orange-400" /> Esporta Preferiti & Note (.GPX)
                      </button>
                    </div>
                  </div>
               )}
               <button data-tour="trails" onClick={() => { const next = !isTrailsMenuOpen; setIsTrailsMenuOpen(next); if (next) { setIsLayersMenuOpen(false); setIsTourPlannerOpen(false); } }} className={`w-11 h-11 sm:w-12 sm:h-12 bg-zinc-900 border ${isTrailsMenuOpen || tracks.length > 0 ? 'border-orange-500 text-orange-500' : 'border-zinc-700 text-zinc-300'} rounded-2xl flex items-center justify-center shadow-lg hover:bg-zinc-800 transition-all cursor-pointer`} title="Tracce GPX"> <Footprints size={20}/> </button>
             </div>
             
             <div ref={layersMenuRef} className="relative">
               {isLayersMenuOpen && (
                <div className="absolute right-14 -bottom-36 w-[min(268px,calc(100vw-80px))] max-h-[calc(100dvh-115px)] bg-zinc-900/95 backdrop-blur-md border border-zinc-800 rounded-2xl p-2.5 shadow-2xl overflow-y-auto z-[4000] animate-in fade-in slide-in-from-right-3">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800/80">
                    <span className="text-[11px] font-bold uppercase text-zinc-400 tracking-wider flex items-center gap-1.5">
                      <Layers size={13} className="text-orange-500" />
                      Mappa e Livelli
                    </span>
                    <button 
                      onClick={() => setIsLayersMenuOpen(false)} 
                      className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Chiudi"
                    >
                      <X size={13}/>
                    </button>
                  </div>

                  <div className="space-y-1 mb-2.5">
                    <button
                      onClick={() => {
                        setMapStyle('outdoor');
                        if (!outdoorArchive) {
                          showToast('Mappa OSM Montagna non ancora sul telefono: scaricala o importala');
                          setOfflineManagerTab('downloaded');
                          setIsOfflineManagerOpen(true);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'outdoor'
                          ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                      title="Mappa escursionistica dai dati OpenStreetMap, salvata sul telefono: funziona senza rete"
                    >
                      <span className="flex items-center gap-1.5">
                        <Mountain size={12} className="text-emerald-400" />
                        OSM Montagna
                        <span className={`text-[9px] font-bold uppercase px-1 rounded ${outdoorArchive ? 'bg-emerald-900/60 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                          {outdoorArchive ? 'offline' : 'da scaricare'}
                        </span>
                      </span>
                      {mapStyle === 'outdoor' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                    </button>
                    {mapStyle === 'outdoor' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-amber-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('standard')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'standard'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>OSM Standard</span>
                      {mapStyle === 'standard' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                    {mapStyle === 'standard' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello (isoipse) sulla mappa OSM Standard"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-amber-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('winter')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'winter'
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Snowflake size={12} className="text-cyan-400" />
                        Invernale / Neve (3D)
                      </span>
                      {mapStyle === 'winter' && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                    </button>
                    {mapStyle === 'winter' && (
                      <button
                        onClick={() => setShowContours(prev => !prev)}
                        className="w-full flex items-center justify-between pl-5 pr-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                        title="Mostra o nascondi le curve di livello sulla mappa Invernale"
                      >
                        <span className="flex items-center gap-2">
                          <Mountain size={12} className={showContours ? 'text-cyan-400' : 'text-zinc-500'} />
                          Curve di livello
                        </span>
                        <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showContours ? 'bg-cyan-500' : 'bg-zinc-700'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showContours ? 'left-4' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <button
                      onClick={() => setMapStyle('satellite')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'satellite'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>Satellite Puro</span>
                      {mapStyle === 'satellite' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                    <button
                      onClick={() => setMapStyle('hybrid')}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        mapStyle === 'hybrid'
                          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/30 font-medium'
                          : 'text-zinc-300 hover:bg-zinc-800/60 border border-transparent'
                      }`}
                    >
                      <span>Ibrida (Satellite + Sentieri)</span>
                      {mapStyle === 'hybrid' && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                    </button>
                  </div>

                  {/* --- [MODULAR FEATURE 8] SEZIONE INVERNO & SCIALPINISMO --- */}
                  <div className="pt-2 border-t border-zinc-800/80 mb-2.5 space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                        <Snowflake size={11} /> Inverno & Scialpinismo
                      </span>
                    </div>

                    {/* Preset Rapido 1-Tap Modalità Scialpinismo */}
                    {(() => {
                      const isSkimoActive =
                        mapStyle === 'winter' && showContours && showSlopeAngles && showSkiPistes;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSkimoActive) {
                              setMapStyle('standard');
                              setShowSlopeAngles(false);
                              setShowSkiPistes(false);
                              showToast('Modalità Scialpinismo disattivata');
                            } else {
                              setMapStyle('winter');
                              setShowContours(true);
                              setShowSlopeAngles(true);
                              setShowSkiPistes(true);
                              setShowAspect(false);
                              showToast('Modalità Scialpinismo attiva: Neve 3D + Pendenze >30° + OpenSnowMap');
                            }
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold border flex items-center justify-between transition-all cursor-pointer ${
                            isSkimoActive
                              ? 'bg-cyan-600/25 border-cyan-400 text-cyan-200 shadow'
                              : 'bg-cyan-950/40 hover:bg-cyan-900/40 border-cyan-500/35 text-cyan-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Snowflake size={12} />
                            Modalità Scialpinismo
                          </span>
                          <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-mono ${isSkimoActive ? 'bg-cyan-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'}`}>
                            {isSkimoActive ? 'ON' : '1-Tap'}
                          </span>
                        </button>
                      );
                    })()}

                    {/* Overlay Pendenze Valanghive >30° (mutuamente esclusivo con Esposizione Versanti) */}
                    <button
                      type="button"
                      onClick={() =>
                        setShowSlopeAngles(prev => {
                          const next = !prev;
                          if (next) setShowAspect(false);
                          return next;
                        })
                      }
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showSlopeAngles
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Activity size={13} className={showSlopeAngles ? 'text-amber-400' : 'text-zinc-500'} />
                        Pendenze &gt;30°
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showSlopeAngles ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showSlopeAngles ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showSlopeAngles && (
                      <div className="grid grid-cols-4 gap-1 px-1.5 pb-1 text-[9px] font-mono text-zinc-300">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-400" />30°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-orange-500" />35°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-500" />40°</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-purple-500" />45°+</span>
                      </div>
                    )}

                    {/* Overlay Esposizione Versanti (Aspect Map - mutuamente esclusivo con Pendenze >30°) */}
                    <button
                      type="button"
                      onClick={() =>
                        setShowAspect(prev => {
                          const next = !prev;
                          if (next) setShowSlopeAngles(false);
                          return next;
                        })
                      }
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showAspect
                          ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Compass size={13} className={showAspect ? 'text-indigo-400' : 'text-zinc-500'} />
                        Esposizione Versanti
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showAspect ? 'bg-indigo-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showAspect ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showAspect && (
                      <div className="grid grid-cols-4 gap-1 px-1.5 pb-1 text-[9px] font-mono text-zinc-300">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-600" />N</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-teal-500" />E</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-400" />S</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-violet-500" />O</span>
                      </div>
                    )}

                    {/* Overlay Piste, Skitour & Ciaspole (OpenSnowMap) */}
                    <button
                      type="button"
                      onClick={() => setShowSkiPistes(prev => !prev)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showSkiPistes
                          ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Route size={13} className={showSkiPistes ? 'text-sky-400' : 'text-zinc-500'} />
                        Skitour, Ciaspole & Piste
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showSkiPistes ? 'bg-sky-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showSkiPistes ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>

                    {/* Pericolo valanghe dal bollettino ufficiale (EAWS) */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAvalancheLayer(prev => !prev);
                        if (!avalancheSet && !avalancheLoading) refreshAvalanche();
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        showAvalancheLayer
                          ? 'bg-orange-500/15 text-orange-200 border border-orange-500/35'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle size={13} className={showAvalancheLayer ? 'text-orange-400' : 'text-zinc-500'} />
                        Pericolo valanghe (bollettino)
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${showAvalancheLayer ? 'bg-orange-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${showAvalancheLayer ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>
                    {showAvalancheLayer && (
                      <div className="px-1 space-y-1">
                        <div className="flex gap-0.5">
                          {([1, 2, 3, 4, 5] as DangerLevel[]).map(l => (
                            <span key={l} title={DANGER_LABELS[l]} className={`flex-1 h-3.5 rounded-sm text-[9px] font-black flex items-center justify-center ${l === 5 ? 'text-white' : 'text-black'}`} style={{ background: DANGER_COLORS[l] }}>
                              {l}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-snug">
                          {avalancheLoading
                            ? 'Scarico il bollettino...'
                            : avalancheError && !avalancheSet
                            ? `Bollettino non disponibile: ${avalancheError}`
                            : 'Tieni premuto su un punto per bollettino e controllo del pendio.'}
                        </p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const c = mapRef.current?.getCenter();
                        if (!c) return;
                        handleSelectMapPoint(c.lat, c.lng);
                        setIsInspectedExpanded(true);
                      }}
                      className="w-full py-1.5 px-2 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 border border-zinc-700/70 text-[11px] font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Snowflake size={12} className="text-sky-400 shrink-0" />
                      Bollettino e pendio al centro mappa
                    </button>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 mb-2.5 space-y-2">
                    <button 
                      onClick={() => {
                        const next = !weatherOverlayActive;
                        setWeatherOverlayActive(next);
                        if (next) {
                          setIsLayersMenuOpen(false);
                        }
                      }} 
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        weatherOverlayActive 
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30' 
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <CloudRain size={13} className={weatherOverlayActive ? 'text-blue-400' : 'text-zinc-500'} />
                        Radar precipitazioni
                      </span>
                      <span className={`w-7 h-3.5 rounded-full relative transition-colors ${weatherOverlayActive ? 'bg-blue-500' : 'bg-zinc-700'}`}>
                        <span className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${weatherOverlayActive ? 'left-4' : 'left-0.5'}`} />
                      </span>
                    </button>

                    {/* Rimosso controllo Orientamento Mappa da Mappa e Livelli come richiesto dall'utente */}
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                    <div className="flex items-center justify-between px-1 text-[10px] text-zinc-400">
                      <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 size={11} className="text-emerald-400" />
                        Mappe Offline ({savedOfflinePackages.length} salvate)
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        setIsLayersMenuOpen(false);
                        setCustomAreaSelecting(false);
                        setIsOfflineManagerOpen(true);
                      }}
                      className="w-full py-2 px-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-md cursor-pointer"
                    >
                      <Download size={13} /> Gestisci & Scarica Mappe Offline
                    </button>

                    <button 
                      disabled={isOffline || isDownloading} 
                      onClick={downloadMapArea} 
                      className="w-full py-1.5 px-2.5 bg-zinc-800/80 hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 text-zinc-300 transition-colors border border-zinc-700/60 cursor-pointer"
                    >
                      {isDownloading ? (
                        activeDownloadProgress ? (
                          <><Loader2 size={12} className="animate-spin text-orange-500"/> {activeDownloadProgress.percent}% ({activeDownloadProgress.completedTiles}/{activeDownloadProgress.totalTiles})</>
                        ) : (
                          <><Loader2 size={12} className="animate-spin text-orange-500"/> Scarico...</>
                        )
                      ) : (
                        <><MapPin size={12} className="text-emerald-400"/> Scarica rapido vista attuale</>
                      )}
                    </button>
                  </div>
                </div>
               )}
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
              <div className="text-[13px] font-bold text-zinc-100">Mappa aggiornata disponibile</div>
              <div className="text-[11.5px] text-zinc-400">
                Nuovi punti e dati per {outdoorStaleKinds.map(k => OUTDOOR_KIND_LABELS[k].split(' (')[0].toLowerCase()).join(', ')}. {formatBytes(outdoorStaleKinds.reduce((n, k) => n + OUTDOOR_LATEST_SIZES[k], 0))}, meglio in Wi-Fi.
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => { setIsOfflineManagerOpen(true); }}
                  className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white active:bg-orange-500"
                >
                  Aggiorna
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

      {isDrawingTour && (() => {
        const st = computedTourRoute && tourWaypoints.length >= 2 ? computedTourRoute.stats : null;
        const mins = st ? Math.round(st.totalTimeSeconds / 60) : 0;
        const time = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}`;
        const gaps = computedTourRoute?.gapLegs ?? 0;
        const btn = 'flex flex-col items-center justify-center gap-0.5 rounded-xl border border-zinc-700 bg-zinc-800/90 py-1.5 text-[10px] font-bold text-zinc-100 active:bg-zinc-700 disabled:opacity-40';
        return (
          <div
            data-tour="draw-bar"
            className="fixed left-2 right-2 bottom-2 z-[3600] rounded-2xl border border-emerald-500/50 bg-zinc-900/95 p-3 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
          >
            <div className="flex items-center justify-between gap-2 text-white min-h-[26px]">
              {st ? (
                <>
                  <span className="text-base font-black">{st.totalDistance < 1 ? `${Math.round(st.totalDistance * 1000)} m` : `${st.totalDistance.toFixed(1)} km`}</span>
                  <span className="text-base font-black">{time}</span>
                  <span className="text-sm font-bold text-emerald-300">↑ {st.elevationGain} m</span>
                  <span className="text-sm font-bold text-sky-300">↓ {st.elevationLoss} m</span>
                </>
              ) : (
                <span className="text-xs text-zinc-300">
                  {tourWaypoints.length === 0 ? 'Tocca la mappa per mettere la partenza.' : 'Tocca la mappa per la prossima tappa.'}
                </span>
              )}
              {isComputingTour && <Loader2 size={16} className="animate-spin text-emerald-400 shrink-0" />}
            </div>
            {gaps > 0 && !isComputingTour && (
              <div className="mt-1 text-[11px] leading-snug text-amber-300">
                {computedTourRoute?.routingSource === 'direct_trail'
                  ? 'Linea retta: per seguire i sentieri anche senza rete scarica la «Rete sentieri» dal Centro Mappe.'
                  : `${gaps === 1 ? 'Un tratto è' : `${gaps} tratti sono`} in linea retta: avvicina la tappa a un sentiero.`}
              </div>
            )}
            {st && computedTourRoute && computedTourRoute.points.length >= 2 && !isComputingTour && (
              <div data-tour="draw-profile-chart" className="mt-2">
                <RouteProfile
                  points={computedTourRoute.points}
                  segments={computedTourRoute.segments}
                  totalSeconds={st.totalTimeSeconds}
                  onHover={showProfilePointOnMap}
                />
              </div>
            )}
            <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              data-tour="draw-center"
              onClick={() => {
                const map = mapRef.current;
                if (!map || !crossPos) return;
                const r = map.getContainer().getBoundingClientRect();
                const pt = new maplibregl.Point(crossPos.x - r.left, crossPos.y - r.top);
                addTapWaypointRef.current(map.unproject(pt), pointsAt(map, pt));
              }}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-emerald-500/70 bg-emerald-950/60 py-2.5 text-[13px] font-black text-emerald-200 active:bg-emerald-900"
            >
              <Crosshair size={17} /> Tappa al mirino
            </button>
            <button
              type="button"
              data-tour="draw-mode"
              onClick={() => setDrawStraight(v => !v)}
              className={`shrink-0 w-[42%] flex flex-col items-center justify-center rounded-xl border py-1 text-[11px] font-black leading-tight ${
                drawStraight ? 'border-amber-500/70 bg-amber-950/50 text-amber-200' : 'border-zinc-700 bg-zinc-800/90 text-zinc-100'
              }`}
            >
              <span className="text-[9px] font-semibold text-zinc-400">Prossimi tratti</span>
              {drawStraight ? 'Linea retta' : 'Sui sentieri'}
            </button>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <button type="button" data-tour="draw-undo" className={btn} onClick={undoTourEdit} disabled={!tourHistoryLen}><Undo2 size={15} />Annulla</button>
              <button type="button" className={btn} onClick={reverseTourWaypoints} disabled={tourWaypoints.length < 2}><ArrowUpDown size={15} />Inverti</button>
              <button type="button" data-tour="draw-back" className={btn} onClick={outAndBackTour} disabled={tourWaypoints.length < 2}><ArrowLeftRight size={15} />Andata e ritorno</button>
              <button type="button" className={`${btn} ${tourLoopBack ? 'border-emerald-500 text-emerald-300' : ''}`} onClick={() => setTourLoopBack(v => !v)} disabled={tourWaypoints.length < 2}><Repeat size={15} />Anello</button>
              <button type="button" data-tour="draw-profile" className={btn} onClick={() => setTourProfile(p => (p === 'hike' ? 'alpine' : 'hike'))}><Mountain size={15} />{tourProfile === 'hike' ? 'Escursionismo' : 'Alpinismo'}</button>
              <button type="button" data-tour="draw-done" className={`${btn} border-emerald-500 bg-emerald-700 text-white`} onClick={finishDrawingTour}><Check size={15} />Fine</button>
            </div>
          </div>
        );
      })()}

      {tour && <AppTour steps={tour.steps} isNews={tour.isNews} onClose={() => setTour(null)} />}

      {tapChoices && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 px-6" onClick={() => setTapChoices(null)}>
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl" onClick={e => e.stopPropagation()}>
            {tapChoices.map(c => {
              const Icon = c.kind === 'rifugio' || c.kind === 'food' ? Home : c.kind === 'bivacco' || c.kind === 'camp' || c.kind === 'shelter' ? Tent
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

      {/* Hidden File Input for GPX Upload */}
      <input type="file" ref={fileInputRef} accept=".gpx" className="hidden" onChange={handleGpxUpload} />

      {/* GPX TRACK PANEL */}
      <div className={`fixed bottom-0 left-0 right-0 z-[5500] bg-zinc-900 border-t border-zinc-800 shadow-2xl transition-all duration-300 ease-out flex flex-col overflow-hidden ${isTrackPanelOpen && tracks.length > 0 ? (isTrackPanelExpanded ? 'h-full' : 'h-[40dvh]') : 'h-0 translate-y-full'}`}>
         
         {/* DRAG HANDLE & HEADER */}
         <div 
            className="w-full flex flex-col items-center pt-2 pb-1 bg-zinc-900 border-b border-zinc-800/50 cursor-grab active:cursor-grabbing touch-none shrink-0"
            onClick={() => setIsTrackPanelExpanded(!isTrackPanelExpanded)}
            onTouchStart={(e) => { touchStartRef.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { 
                if (touchStartRef.current !== null) {
                    const diff = touchStartRef.current - e.changedTouches[0].clientY;
                    if (diff > 50 && !isTrackPanelExpanded) setIsTrackPanelExpanded(true); // Swipe Up
                    else if (diff < -50) {
                        if (isTrackPanelExpanded) {
                            setIsTrackPanelExpanded(false); // Swipe Down (Expanded -> Collapsed)
                        } else {
                            setIsTrackPanelOpen(false); // Swipe Down (Collapsed -> Closed)
                            if (currentStatsTrack) centerOnTrack(currentStatsTrack, false); // Recenter map without offset
                        }
                    }
                    touchStartRef.current = null;
                }
            }}
         >
            <div className="w-12 h-1.5 bg-zinc-700 rounded-full mb-2"></div>
            <div className="w-full flex items-center justify-between px-4 pb-1">
                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar mask-linear-fade">
                    <Activity size={16} className="text-orange-500 shrink-0"/>
                    {tracks.length > 1 ? (
                        <div className="flex items-center gap-1">
                            {tracks.map(t => (
                                <button
                                    key={t.id}
                                    onClick={(e) => { 
                                        e.stopPropagation(); 
                                        setFocusedTrackId(t.id); 
                                        centerOnTrack(t, true); // Added offset centering
                                    }}
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold border transition-all whitespace-nowrap ${focusedTrackId === t.id ? 'bg-zinc-800 border-zinc-600 text-white shadow-sm' : 'bg-transparent border-transparent text-zinc-500 hover:bg-zinc-800/50'}`}
                                >
                                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                                    <span>{t.name}</span>
                                </button>
                            ))}
                        </div>
                    ) : (
                         <div className="flex items-center gap-2">
                             {currentStatsTrack && <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 truncate max-w-[200px]">{currentStatsTrack.name}</span>}
                             <button onClick={(e) => {
                                 e.stopPropagation();
                                 fileInputRef.current?.click();
                             }} className="p-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-400 hover:text-white transition-colors">
                                <Plus size={14} />
                             </button>
                         </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={(e) => { 
                        e.stopPropagation(); 
                        setIsTrackPanelOpen(false); 
                        if(currentStatsTrack) centerOnTrack(currentStatsTrack, false);
                    }} className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-full text-zinc-400">
                        <X size={16}/>
                    </button>
                </div>
            </div>
         </div>

         {/* CONTENT */}
         <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {currentStatsTrack && (
               <>
                 {/* GRID STATS - Optimized for Expanded/Collapsed */}
                 <div className={`grid grid-cols-4 ${isTrackPanelExpanded ? 'gap-2 mb-4' : 'gap-0 mb-1'} transition-all duration-300`}>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Distanza</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {currentStatsTrack.stats.totalDistance.toFixed(1)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">km</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Dislivello</span>
                        <span className={`font-bold text-emerald-400 transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            +{Math.round(currentStatsTrack.stats.elevationGain)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 border-r border-zinc-800/50 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>Tempo</span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                            {formatDuration(currentStatsTrack.stats.totalTimeSeconds || 0)}
                        </span>
                    </div>
                    <div className={`flex flex-col items-center justify-center transition-all ${isTrackPanelExpanded ? 'bg-zinc-800/50 p-3 rounded-xl border border-zinc-700/50' : 'p-0.5 last:border-0'}`}>
                        <span className={`text-zinc-500 uppercase font-bold transition-all flex items-center gap-1 ${isTrackPanelExpanded ? 'text-[10px] mb-1' : 'text-[9px]'}`}>
                          <span>Max Ele</span>
                          {gpxTrailAnalysis[currentStatsTrack.id]?.maxElevationSource === 'osm_peak' && (
                            <span className="text-[8px] px-1 py-0.2 rounded bg-orange-500/20 text-orange-400 border border-orange-500/40 font-mono" title={`Quota ufficiale Cima OSM: ${gpxTrailAnalysis[currentStatsTrack.id]?.summitName || 'Vetta'}`}>
                              ▲ OSM
                            </span>
                          )}
                        </span>
                        <span className={`font-bold text-white transition-all ${isTrackPanelExpanded ? 'text-lg' : 'text-xs'}`}>
                             {Math.round(currentStatsTrack.stats.maxElevation)}<span className="text-[9px] font-normal text-zinc-500 ml-0.5">m</span>
                        </span>
                        {isTrackPanelExpanded && gpxTrailAnalysis[currentStatsTrack.id]?.summitName && (
                          <span className="text-[9px] text-orange-400 font-medium truncate max-w-[110px] mt-0.5" title={gpxTrailAnalysis[currentStatsTrack.id]?.summitName}>
                            ▲ {gpxTrailAnalysis[currentStatsTrack.id]?.summitName}
                          </span>
                        )}
                    </div>
                 </div>

                 {/* EXTRA STATS (If Expanded) */}
                 {isTrackPanelExpanded && (
                     <div className="grid grid-cols-4 gap-2 animate-in fade-in slide-in-from-bottom-2">
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Pendenza Max</span>
                            <span className="text-sm font-bold text-orange-400">{currentStatsTrack.stats.maxGrade?.toFixed(1)}%</span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">VAM</span>
                            <span className="text-sm font-bold text-white">{currentStatsTrack.stats.vam || '-'}<span className="text-[10px] font-normal text-zinc-500">m/h</span></span>
                        </div>
                         <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Negativo</span>
                            <span className="text-sm font-bold text-red-400">-{Math.round(currentStatsTrack.stats.elevationLoss)}<span className="text-[10px] font-normal text-zinc-400">m</span></span>
                        </div>
                        <div className="bg-zinc-800/30 p-2 rounded-lg border border-zinc-700/30 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold">Avg Speed</span>
                            <span className="text-sm font-bold text-white">{currentStatsTrack.stats.avgSpeedKmh?.toFixed(1)}<span className="text-[10px] font-normal text-zinc-500">km/h</span></span>
                        </div>
                     </div>
                 )}
                 
                 {/* INTERACTIVE CHART (KOMOOT SLOPE-COLORED OR CLASSIC) */}
                 <div className="space-y-2 mt-2">
                   <div className="flex items-center justify-between px-0.5">
                     <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                       <TrendingUp size={12} className="text-orange-500" /> Profilo Altimetrico & Pendenze
                     </span>
                     <button
                       type="button"
                       onClick={() => setColorChartBySlope(prev => !prev)}
                       className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                         colorChartBySlope
                           ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                           : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                       }`}
                       title="Attiva/Disattiva colorazione per pendenza in stile Komoot"
                     >
                       {colorChartBySlope ? 'Colori Pendenza: ON' : 'Colore Unico'}
                     </button>
                   </div>

                   <div className={`w-full bg-zinc-900/50 rounded-xl border border-zinc-800 relative overflow-hidden select-none transition-all duration-300 ${isTrackPanelExpanded ? 'h-36' : 'h-20'}`}
                        onMouseMove={handleChartMouseMove}
                        onTouchMove={handleChartMouseMove}
                        onMouseLeave={handleChartMouseLeave}
                   >
                      <svg className="w-full h-full" preserveAspectRatio="none" viewBox={`0 0 1000 200`}>
                          {/* Gradient Definitions */}
                          <defs>
                              <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#ea580c" stopOpacity="0.4"/>
                                  <stop offset="100%" stopColor="#ea580c" stopOpacity="0.0"/>
                              </linearGradient>
                              <linearGradient id="slopeGradEasy" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.45"/>
                                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.03"/>
                              </linearGradient>
                              <linearGradient id="slopeGradMedium" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#eab308" stopOpacity="0.45"/>
                                  <stop offset="100%" stopColor="#eab308" stopOpacity="0.03"/>
                              </linearGradient>
                              <linearGradient id="slopeGradSteep" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.5"/>
                                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.04"/>
                              </linearGradient>
                              <linearGradient id="slopeGradExtreme" x1="0" x2="0" y1="0" y2="1">
                                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.55"/>
                                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.05"/>
                              </linearGradient>
                          </defs>

                          {colorChartBySlope && slopeChartData ? (
                            <>
                              {/* Segmenti Area Colorati per Pendenza */}
                              {slopeChartData.segments.map((seg, idx) => (
                                <path
                                  key={`area-${idx}`}
                                  d={`M${seg.x1.toFixed(1)},200 L${seg.x1.toFixed(1)},${seg.y1.toFixed(1)} L${seg.x2.toFixed(1)},${seg.y2.toFixed(1)} L${seg.x2.toFixed(1)},200 Z`}
                                  fill={`url(#${seg.gradId})`}
                                />
                              ))}
                              {/* Segmenti Linea Superiore Colorati per Pendenza */}
                              {slopeChartData.segments.map((seg, idx) => (
                                <line
                                  key={`line-${idx}`}
                                  x1={seg.x1.toFixed(1)}
                                  y1={seg.y1.toFixed(1)}
                                  x2={seg.x2.toFixed(1)}
                                  y2={seg.y2.toFixed(1)}
                                  stroke={seg.stroke}
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                />
                              ))}
                            </>
                          ) : (
                            <>
                              {/* Area Classica */}
                              <path 
                                 d={`M0,200 ${generateChartPath(currentStatsTrack.points, 1000, 200, currentStatsTrack.stats.minElevation - elePadding, chartMaxEle, currentStatsTrack.stats.totalDistance)} L1000,200Z`} 
                                 fill="url(#chartGradient)" 
                              />
                              {/* Line Classica */}
                              <path 
                                 d={`M0,200 ${generateChartPath(currentStatsTrack.points, 1000, 200, currentStatsTrack.stats.minElevation - elePadding, chartMaxEle, currentStatsTrack.stats.totalDistance)}`} 
                                 fill="none" 
                                 stroke="#ea580c" 
                                 strokeWidth="2"
                              />
                            </>
                          )}
                      </svg>

                      {/* Linea verticale e Pallino Circolare Perfetto (HTML Overlay non deformato da preserveAspectRatio="none") */}
                      {hoveredTrackPoint && hoveredTrackIndex !== null && currentStatsTrack.points.length > 0 && (() => {
                          const totalDist = currentStatsTrack.stats.totalDistance || 1;
                          const minEle = currentStatsTrack.stats.minElevation - elePadding;
                          const eleRange = (chartMaxEle - minEle) || 1;
                          const xPct = Math.max(0, Math.min(100, (hoveredTrackPoint.dist / totalDist) * 100));
                          const yPct = Math.max(0, Math.min(100, (1 - (hoveredTrackPoint.ele - minEle) / eleRange) * 100));
                          const dotColor =
                            colorChartBySlope && slopeChartData
                              ? getSlopeBandInfo(Math.abs(slopeChartData.pointGrades[hoveredTrackIndex] || 0)).stroke
                              : '#3b82f6';

                          return (
                            <>
                              <div
                                style={{ left: `${xPct}%` }}
                                className="absolute top-0 bottom-0 w-px border-l border-dashed border-white/85 pointer-events-none"
                              />
                              <div
                                style={{
                                  left: `${xPct}%`,
                                  top: `${yPct}%`,
                                  backgroundColor: dotColor,
                                }}
                                className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_8px_rgba(0,0,0,0.8)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                              />
                            </>
                          );
                      })()}
                      
                      {/* Hover Info Tooltip con Pendenza Istantanea Komoot-style */}
                      {hoveredTrackPoint && hoveredTrackIndex !== null && (
                          <div className="absolute top-2 left-2 bg-zinc-900/95 border border-zinc-700 px-2.5 py-1.5 rounded-lg text-[10px] font-mono shadow-xl pointer-events-none flex items-center gap-2.5">
                               <div>
                                 <div className="text-white font-bold">{Math.round(hoveredTrackPoint.ele)}m</div>
                                 <div className="text-zinc-400">{hoveredTrackPoint.dist.toFixed(1)}km</div>
                               </div>
                               {slopeChartData && (
                                 <div className="border-l border-zinc-700 pl-2">
                                   <div className="text-[9px] uppercase text-zinc-500 font-sans font-bold">Pendenza</div>
                                   <div className={`font-bold ${getSlopeBandInfo(Math.abs(slopeChartData.pointGrades[hoveredTrackIndex] || 0)).textClass}`}>
                                     {slopeChartData.pointGrades[hoveredTrackIndex] > 0 ? '+' : ''}
                                     {(slopeChartData.pointGrades[hoveredTrackIndex] || 0).toFixed(1)}%
                                   </div>
                                 </div>
                               )}
                               {(hoveredTrackPoint.hr || hoveredTrackPoint.temp) && (
                                 <div className="border-l border-zinc-700 pl-2">
                                   {hoveredTrackPoint.hr && <div className="text-red-400">♥ {Math.round(hoveredTrackPoint.hr)}</div>}
                                   {hoveredTrackPoint.temp && <div className="text-blue-400">{Math.round(hoveredTrackPoint.temp)}°C</div>}
                                 </div>
                               )}
                          </div>
                      )}
                   </div>

                   {/* --- [MODULAR FEATURE 1.1] LEGENDA CLASSI DI PENDENZA (SENZA BARRA COLORATA) --- */}
                   {colorChartBySlope && slopeChartData && (
                     <div className="mt-2 pt-1.5 border-t border-zinc-800/70 grid grid-cols-4 gap-1 text-[9px] font-mono text-zinc-400">
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                         <span className="truncate">&lt;6% ({slopeChartData.pctGentle}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                         <span className="truncate">6-12% ({slopeChartData.pctModerate}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                         <span className="truncate">12-20% ({slopeChartData.pctSteep}%)</span>
                       </div>
                       <div className="flex items-center gap-1">
                         <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                         <span className="truncate">&gt;20% ({slopeChartData.pctExtreme}%)</span>
                       </div>
                     </div>
                   )}
                 </div>

                 {/* --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] ANALISI TIPOLOGIA PERCORSO, SUPERFICIE, DIFFICOLTÀ SAC & CIME OSM --- */}
                 <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-3">
                   <div className="flex items-center justify-between gap-2 flex-wrap">
                     <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                       <Footprints size={13} className="text-orange-500" /> Analisi Fondo, Sentiero & Difficoltà SAC
                     </span>

                     <div className="flex items-center gap-1.5">
                       {gpxTrailAnalysis[currentStatsTrack.id] && (() => {
                         const analysis = gpxTrailAnalysis[currentStatsTrack.id];
                         const gradeColors =
                           analysis.overallSacScale === 'T1'
                             ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                             : analysis.overallSacScale === 'T2'
                             ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                             : analysis.overallSacScale === 'T3'
                             ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                             : 'bg-red-500/20 border-red-500/50 text-red-300';
                         return (
                           <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${gradeColors}`}>
                             CAI {analysis.overallCaiGrade} · SAC {analysis.overallSacScale}
                           </span>
                         );
                       })()}
                       <button
                         type="button"
                         onClick={() => runGpxTrailAnalysis(currentStatsTrack)}
                         disabled={isLoadingTrailAnalysis}
                         className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
                         title="Ricalcola analisi cartografica OSM di sentieri, superfici e cime"
                       >
                         {isLoadingTrailAnalysis ? '...' : 'Aggiorna'}
                       </button>
                     </div>
                   </div>

                   {isLoadingTrailAnalysis && !gpxTrailAnalysis[currentStatsTrack.id] ? (
                     <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                       <Loader2 size={14} className="animate-spin text-orange-500" />
                       <span>Analisi cartografica OSM di sentieri, superfici, grado SAC e cime...</span>
                     </div>
                   ) : gpxTrailAnalysis[currentStatsTrack.id] ? (() => {
                     const analysis = gpxTrailAnalysis[currentStatsTrack.id];
                     return (
                         <div className="space-y-3">
                           {/* Descrizione sintetica difficoltà + eventuale avviso Via Ferrata / Tratto Attrezzato */}
                           <div className="flex flex-col gap-1.5">
                             <div className="text-[11px] text-zinc-300 font-medium flex items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800/90 rounded-xl px-2.5 py-1.5">
                               <span>{analysis.overallDifficultyLabel}</span>
                               <div className="flex items-center gap-1 text-[9px] font-mono text-zinc-400 shrink-0">
                                 <span>T1:{analysis.sacDistribution.t1Pct}%</span>
                                 <span>·</span>
                                 <span>T2:{analysis.sacDistribution.t2Pct}%</span>
                                 <span>·</span>
                                 <span className="text-orange-400">T3:{analysis.sacDistribution.t3Pct}%</span>
                                 {analysis.sacDistribution.t4PlusPct > 0 && (
                                   <>
                                     <span>·</span>
                                     <span className="text-red-400 font-bold">T4+:{analysis.sacDistribution.t4PlusPct}%</span>
                                   </>
                                 )}
                               </div>
                             </div>

                             {analysis.hasViaFerrataOrAssisted && (
                               <div className="px-2.5 py-1.5 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-[11px] font-semibold flex items-center gap-2">
                                 <AlertCircle size={14} className="text-red-400 shrink-0" />
                                 <span>Attenzione: Rilevati tratti attrezzati / Via Ferrata sul percorso (richiesto kit ferrata/casco).</span>
                               </div>
                             )}
                           </div>

                           {/* Cime e Valichi Ufficiali OSM Rilevati lungo la Traccia (con Quota Cartografica Calibrata) */}
                           {analysis.detectedPeaks.length > 0 && (
                             <div className="space-y-1.5">
                               <div className="flex items-center justify-between text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
                                 <span className="flex items-center gap-1">
                                   <Mountain size={12} className="text-orange-400" /> Cime & Valichi Cartografici sul Percorso
                                 </span>
                                 <span className="text-[9px] font-mono text-emerald-400 normal-case">
                                   Quota allineata a mappa OSM
                                 </span>
                               </div>
                               <div className="flex flex-wrap gap-1.5">
                                 {analysis.detectedPeaks.map(pk => (
                                   <button
                                     key={pk.id}
                                     type="button"
                                     onClick={() => {
                                       setHoveredTrackIndex(pk.pointIndex);
                                       if (mapRef.current) {
                                         mapRef.current.panTo([pk.lng, pk.lat]);
                                       }
                                     }}
                                     className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-left transition-colors cursor-pointer flex items-center gap-2"
                                     title={`Tocca per centrare ${pk.name} (${pk.ele}m) su mappa e profilo altimetrico`}
                                   >
                                     <span className={`text-xs font-bold ${pk.kind === 'peak' ? 'text-orange-400' : 'text-cyan-400'}`}>
                                       {pk.kind === 'peak' ? '▲' : '⛌'}
                                     </span>
                                     <div>
                                       <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                                         <span>{pk.name}</span>
                                         <span className="font-mono text-orange-400">{pk.ele}m</span>
                                       </div>
                                       <div className="text-[9px] font-mono text-zinc-400">
                                         km {pk.distKm.toFixed(1)}
                                         {Math.abs(pk.ele - pk.rawGpxEle) >= 3 && (
                                           <span className="text-zinc-500 ml-1">
                                             (GPX grezzo: {pk.rawGpxEle}m → Mappa: {pk.ele}m)
                                           </span>
                                         )}
                                       </div>
                                     </div>
                                   </button>
                                 ))}
                               </div>
                             </div>
                           )}

                           {/* 1. Tipologia di Percorso (Waytypes Komoot) */}
                           <div className="space-y-1.5">
                             <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                               Tipologia di Percorso (Waytypes)
                             </div>
                             <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden flex">
                               {analysis.waytypes.alpinePathPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.alpinePathPct}%` }}
                                   className="bg-orange-500 h-full"
                                   title={`Sentiero Alpino / Singletrack: ${analysis.waytypes.alpinePathPct}% (${analysis.waytypes.alpinePathKm} km)`}
                                 />
                               )}
                               {analysis.waytypes.hikingPathPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.hikingPathPct}%` }}
                                   className="bg-emerald-500 h-full"
                                   title={`Sentiero Escursionistico / Mulattiera: ${analysis.waytypes.hikingPathPct}% (${analysis.waytypes.hikingPathKm} km)`}
                                 />
                               )}
                               {analysis.waytypes.forestTrackPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.forestTrackPct}%` }}
                                   className="bg-amber-500 h-full"
                                   title={`Strada Forestale / Carrareccia: ${analysis.waytypes.forestTrackPct}% (${analysis.waytypes.forestTrackKm} km)`}
                                 />
                               )}
                               {analysis.waytypes.pavedRoadPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.waytypes.pavedRoadPct}%` }}
                                   className="bg-sky-500 h-full"
                                   title={`Strada Asfaltata / Secondaria: ${analysis.waytypes.pavedRoadPct}% (${analysis.waytypes.pavedRoadKm} km)`}
                                 />
                               )}
                             </div>
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[9px] font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                                 <span className="truncate">Sent. Alpino {analysis.waytypes.alpinePathPct}% ({analysis.waytypes.alpinePathKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                 <span className="truncate">Sentiero {analysis.waytypes.hikingPathPct}% ({analysis.waytypes.hikingPathKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                 <span className="truncate">Forestale {analysis.waytypes.forestTrackPct}% ({analysis.waytypes.forestTrackKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                                 <span className="truncate">Asfalto {analysis.waytypes.pavedRoadPct}% ({analysis.waytypes.pavedRoadKm}km)</span>
                               </div>
                             </div>
                           </div>

                           {/* 2. Tipologia di Fondo / Superficie (Surfaces Komoot) */}
                           <div className="space-y-1.5">
                             <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                               Tipologia di Superficie (Fondo)
                             </div>
                             <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden flex">
                               {analysis.surfaces.rockScreePct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.rockScreePct}%` }}
                                   className="bg-rose-500 h-full"
                                   title={`Roccia / Pietraia / Ghiaione: ${analysis.surfaces.rockScreePct}% (${analysis.surfaces.rockScreeKm} km)`}
                                 />
                               )}
                               {analysis.surfaces.naturalEarthPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.naturalEarthPct}%` }}
                                   className="bg-emerald-500 h-full"
                                   title={`Fondo Naturale / Terra & Radici: ${analysis.surfaces.naturalEarthPct}% (${analysis.surfaces.naturalEarthKm} km)`}
                                 />
                               )}
                               {analysis.surfaces.gravelCompactedPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.gravelCompactedPct}%` }}
                                   className="bg-yellow-500 h-full"
                                   title={`Ghiaia / Sterrato Compatto: ${analysis.surfaces.gravelCompactedPct}% (${analysis.surfaces.gravelCompactedKm} km)`}
                                 />
                               )}
                               {analysis.surfaces.asphaltPavedPct > 0 && (
                                 <div
                                   style={{ width: `${analysis.surfaces.asphaltPavedPct}%` }}
                                   className="bg-indigo-400 h-full"
                                   title={`Asfalto / Lastricato: ${analysis.surfaces.asphaltPavedPct}% (${analysis.surfaces.asphaltPavedKm} km)`}
                                 />
                               )}
                             </div>
                             <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[9px] font-mono text-zinc-300">
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                 <span className="truncate">Roccia/Pietraia {analysis.surfaces.rockScreePct}% ({analysis.surfaces.rockScreeKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                 <span className="truncate">Terra/Sentiero {analysis.surfaces.naturalEarthPct}% ({analysis.surfaces.naturalEarthKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-yellow-500 shrink-0" />
                                 <span className="truncate">Sterrato/Ghiaia {analysis.surfaces.gravelCompactedPct}% ({analysis.surfaces.gravelCompactedKm}km)</span>
                               </div>
                               <div className="flex items-center gap-1.5 bg-zinc-900/70 px-2 py-1 rounded-lg border border-zinc-800/80">
                                 <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
                                 <span className="truncate">Asfalto/Pietra {analysis.surfaces.asphaltPavedPct}% ({analysis.surfaces.asphaltPavedKm}km)</span>
                               </div>
                             </div>
                           </div>
                         </div>
                       );
                     })() : (
                       <div className="flex items-center justify-between text-xs text-zinc-400 py-1.5">
                         <span>Tocca "Aggiorna" per avviare l'analisi del percorso.</span>
                         <button
                           type="button"
                           onClick={() => runGpxTrailAnalysis(currentStatsTrack)}
                           className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-bold cursor-pointer"
                         >
                           Analizza Percorso
                         </button>
                       </div>
                     )}
                   </div>

                 {/* --- [MODULAR FEATURE 1] GPX WEATHER WATCH PANEL (CON SELETTORE DATA E ORA DI PARTENZA + CACHE OFFLINE) --- */}
                 {(!isOffline || Boolean(gpxWeatherWatch[currentStatsTrack.id])) && (
                   <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                     <div className="flex items-center justify-between gap-2 flex-wrap">
                       <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                         <CloudSun size={13} className="text-orange-500" /> GPX Weather Watch (Meteo sul Tracciato)
                       </span>
                       {gpxWeatherWatch[currentStatsTrack.id] && (
                         <span className="text-[10px] font-mono text-blue-300 bg-blue-950/60 border border-blue-800/50 px-2 py-0.5 rounded-md">
                           0° Termico: {gpxWeatherWatch[currentStatsTrack.id].freezingLevel}m
                         </span>
                       )}
                     </div>

                     {/* Selettore Data e Ora di Partenza (layout compatto originario con input di testo per apertura tastiera come nella ricerca) */}
                     <div className="flex items-center justify-between gap-2 bg-zinc-900/80 border border-zinc-800/80 rounded-xl px-2.5 py-1.5 flex-wrap">
                       <div className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-300">
                         <Calendar size={12} className="text-orange-400 shrink-0" />
                         <span>Partenza:</span>
                       </div>
                       <div className="flex items-center gap-1.5 flex-wrap">
                         <input
                           type="text"
                           value={gpxDateDraft}
                           onChange={e => {
                             const val = e.target.value;
                             setGpxDateDraft(val);
                             const parsed = tryParseIsoDate(val);
                             if (parsed) {
                               setGpxWeatherDepartureDate(parsed);
                             }
                           }}
                           onBlur={e => commitGpxDateDraft(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               commitGpxDateDraft((e.target as HTMLInputElement).value);
                               (e.target as HTMLInputElement).blur();
                             }
                           }}
                           placeholder="GG/MM/AAAA"
                           className="w-[92px] bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-center"
                           title="Data di partenza (GG/MM/AAAA)"
                         />
                         <input
                           type="text"
                           value={gpxTimeDraft}
                           onChange={e => {
                             const val = e.target.value;
                             setGpxTimeDraft(val);
                             const match = val.trim().match(/^(\d{1,2}):(\d{2})$/);
                             if (match) {
                               const hh = parseInt(match[1], 10);
                               const mm = parseInt(match[2], 10);
                               if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
                                 setGpxWeatherDepartureTime(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
                               }
                             }
                           }}
                           onBlur={e => commitGpxTimeDraft(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               commitGpxTimeDraft((e.target as HTMLInputElement).value);
                               (e.target as HTMLInputElement).blur();
                             }
                           }}
                           placeholder="OO:MM"
                           className="w-[62px] bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-center"
                           title="Ora di partenza (OO:MM)"
                         />
                         <button
                           type="button"
                           onClick={() => {
                             const now = new Date();
                             setGpxWeatherDepartureDate(
                               `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                             );
                             setGpxWeatherDepartureTime(
                               `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
                             );
                           }}
                           className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold text-orange-400 border border-zinc-700 transition-colors cursor-pointer"
                           title="Imposta data e ora attuali"
                         >
                           Adesso
                         </button>
                       </div>
                     </div>

                     {isLoadingGpxWeather ? (
                       <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
                         <Loader2 size={14} className="animate-spin text-orange-500" />
                         <span>Calcolo meteo orario per Partenza, Quota Max e Arrivo...</span>
                       </div>
                     ) : gpxWeatherWatch[currentStatsTrack.id] ? (
                       <>
                         {/* Alert Badges */}
                         <div className="space-y-1">
                           {gpxWeatherWatch[currentStatsTrack.id].alerts.map((al, i) => (
                             <div
                               key={i}
                               className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${
                                 al.level === 'danger'
                                   ? 'bg-red-950/50 border-red-500/50 text-red-300'
                                   : al.level === 'warn'
                                   ? 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                                   : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                               }`}
                             >
                               <AlertCircle size={13} className="shrink-0" />
                               <span>{al.message}</span>
                             </div>
                           ))}
                         </div>

                         {/* 3 Key Checkpoints con Orario Stimato di Passaggio */}
                         <div className="grid grid-cols-3 gap-2">
                           {gpxWeatherWatch[currentStatsTrack.id].checkpoints.map((cp, idx) => (
                             <button
                               key={idx}
                               onClick={() => {
                                 setHoveredTrackIndex(cp.pointIndex);
                                 if (mapRef.current) {
                                   mapRef.current.panTo([cp.lng, cp.lat]);
                                 }
                               }}
                               className="bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 rounded-xl p-2 text-left transition-colors cursor-pointer"
                               title="Tocca per evidenziare questo punto sulla mappa e sul grafico"
                             >
                               <div className="flex items-center justify-between gap-1 mb-0.5">
                                 <span className="text-[9px] font-bold uppercase text-zinc-400 truncate">
                                   {cp.label}
                                 </span>
                                 <span className="text-[9px] font-mono text-orange-400">{cp.ele}m</span>
                               </div>
                               {cp.passageTime && (
                                 <div className="text-[9px] font-mono text-emerald-400/90 mb-1 flex items-center gap-1">
                                   <Clock size={9} className="shrink-0" />
                                   <span>ore {cp.passageTime}</span>
                                 </div>
                               )}
                               <div className="flex items-center gap-1.5">
                                 {getWeatherIcon(cp.weatherCode)}
                                 <span className="text-xs font-bold text-white">{cp.temp}°C</span>
                               </div>
                               <div className="text-[9px] font-mono text-zinc-400 mt-1 flex items-center justify-between">
                                 <span>Vento {cp.windGusts}km/h</span>
                                 {cp.precipProb > 0 && <span className="text-blue-400">{cp.precipProb}%</span>}
                               </div>
                             </button>
                           ))}
                         </div>
                       </>
                     ) : null}
                   </div>
                 )}
               </>
            )}
         </div>
      </div>
      
      {/* --- [LOCKED FEATURE] DETAIL PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      <div ref={detailPanelRef} className={`fixed inset-0 z-[6000] bg-zinc-950 transition-transform duration-300 ease-in-out flex flex-col ${isDetailPanelOpen && selectedPoi ? 'translate-x-0' : 'translate-x-full'}`}>
        
        {/* Full Page Sticky Header */}
        <div className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur border-b border-zinc-800 p-4 flex items-center justify-between gap-2">
            <button
                onClick={() => {
                    if (poiDetailHistory.length > 0) {
                        const prevPoi = poiDetailHistory[poiDetailHistory.length - 1];
                        setPoiDetailHistory(prev => prev.slice(0, -1));
                        setSelectedPoi(prevPoi);
                        if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
                    } else {
                        setIsDetailPanelOpen(false);
                    }
                }}
                className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-full text-white transition-colors border border-zinc-700 flex items-center gap-1.5 cursor-pointer max-w-[60%]"
                title={poiDetailHistory.length > 0 ? `Torna a ${poiDetailHistory[poiDetailHistory.length - 1].name}` : 'Chiudi dettagli'}
            >
                <ChevronLeft size={24} className="shrink-0"/>
                {poiDetailHistory.length > 0 && (
                    <span className="text-xs font-semibold pr-2 truncate text-zinc-200">
                        {poiDetailHistory[poiDetailHistory.length - 1].name}
                    </span>
                )}
            </button>
            <div className="flex gap-2">
                <button onClick={handleShowOnMap} className="p-2 bg-zinc-800 rounded-xl text-zinc-400 hover:text-white border border-zinc-700" title="Vedi su Mappa"><MapIcon size={20}/></button>
                <button onClick={handleShowInList} className="p-2 bg-zinc-800 rounded-xl text-zinc-400 hover:text-white border border-zinc-700" title="Vedi in Lista"><List size={20}/></button>
                <button onClick={(e) => selectedPoi && toggleFavorite(e, selectedPoi)} className={`p-2 bg-zinc-800 rounded-xl border border-zinc-700 ${selectedPoi && favorites.has(selectedPoi.id) ? 'text-red-500' : 'text-zinc-400 hover:text-white'}`}><Heart size={20} className={selectedPoi && favorites.has(selectedPoi.id) ? "fill-red-500" : ""}/></button>
            </div>
        </div>

        {/* Content */}
        <div ref={detailScrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 pb-20">
            {selectedPoi && (
                <>
                    {/* Header Info - Reorganized without Image */}
                    <div>
                        <h2 className="text-3xl font-bold text-white mb-3 leading-tight pt-2">{selectedPoi.name}</h2>
                        {selectedPoi.id.startsWith('reg-') && (
                            <div className="flex items-start gap-2 mb-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs leading-snug">
                                <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                                <span>Dato dal catalogo regionale dell'app, non verificato: posizione, quota, acqua e posti letto potrebbero essere errati. Controlla su fonti ufficiali (CAI, gestore) prima di partire.</span>
                            </div>
                        )}
                        {selectedPoi.source === 'OpenStreetMap' && (
                            <div className="text-[11px] text-zinc-500 mb-3">
                                Fonte: © OpenStreetMap{formatDataDate(selectedPoi.dataDate) ? ` · dati del ${formatDataDate(selectedPoi.dataDate)}` : ''}
                            </div>
                        )}
                        <div className="flex items-center flex-wrap gap-3 text-sm text-zinc-400 mb-6">
                            <span className={`font-bold uppercase tracking-wider px-2 py-1 rounded border ${selectedPoi.type === POIType.REFUGE ? 'text-rose-400 bg-rose-500/10 border-rose-500/30' : selectedPoi.type === POIType.FOUNTAIN ? 'text-sky-400 bg-sky-500/10 border-sky-500/30' : selectedPoi.type === POIType.PICNIC ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' : selectedPoi.type === POIType.VIEWPOINT ? 'text-purple-400 bg-purple-500/10 border-purple-500/30' : 'text-orange-500 bg-orange-500/10 border-orange-500/20'}`}>{selectedPoi.categoryLabel || selectedPoi.type}</span>
                            <span className="font-mono bg-zinc-900 border border-zinc-800 px-2 py-1 rounded text-zinc-300">{selectedPoi.altitude > 0 ? `${selectedPoi.altitude}m s.l.m.` : 'Rilevamento altitudine...'}</span>
                            <span>{selectedPoi.exposure}</span>
                            {/* HEADER SNOW/ICE BADGE */}
                            {geoAnalysis?.weather && (geoAnalysis.weather.snowDepth > 0 || (selectedPoi.altitude > geoAnalysis.weather.freezingLevel && geoAnalysis.weather.temp < 2)) && (
                                <span className={`flex items-center gap-1 font-bold uppercase tracking-wider px-2 py-1 rounded border animate-pulse ${geoAnalysis.weather.snowDepth > 0 ? 'bg-blue-500/20 text-blue-200 border-blue-500/30' : 'bg-cyan-500/20 text-cyan-200 border-cyan-500/30'}`}>
                                    <Snowflake size={12}/> {geoAnalysis.weather.snowDepth > 0 ? `Neve: ${geoAnalysis.weather.snowDepth}m` : 'Rischio Ghiaccio'}
                                </span>
                            )}
                        </div>
                        <p className="text-zinc-300 leading-relaxed text-lg">{selectedPoi.description}</p>

                        {/* Extended Technical Attributes Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
                            {selectedPoi.capacity ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <BedDouble size={18} className="text-orange-500 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Posti Letto</div>
                                        <div className="text-xs font-bold text-zinc-200">{selectedPoi.capacity} posti</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.operator ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Building size={18} className="text-blue-400 shrink-0"/>
                                    <div className="min-w-0">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Gestione</div>
                                        <div className="text-xs font-bold text-zinc-200 truncate">{selectedPoi.operator}</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.hikingDifficulty ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Footprints size={18} className="text-amber-500 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Difficoltà</div>
                                        <div className="text-xs font-bold text-zinc-200">{selectedPoi.hikingDifficulty.toUpperCase()}</div>
                                    </div>
                                </div>
                            ) : null}
                            {selectedPoi.material ? (
                                <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                    <Home size={18} className="text-zinc-400 shrink-0"/>
                                    <div>
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold">Materiale</div>
                                        <div className="text-xs font-bold text-zinc-200 capitalize">{selectedPoi.material}</div>
                                    </div>
                                </div>
                            ) : null}
                            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                <Droplets size={18} className={selectedPoi.hasWater ? "text-blue-400 shrink-0" : "text-zinc-600 shrink-0"}/>
                                <div>
                                    <div className="text-[10px] text-zinc-500 uppercase font-bold">Acqua</div>
                                    <div className="text-xs font-bold text-zinc-200">{selectedPoi.hasWater ? 'Presente' : 'Assente'}</div>
                                </div>
                            </div>
                            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl flex items-center gap-2.5">
                                <Flame size={18} className={selectedPoi.hasFireplace ? "text-yellow-500 shrink-0" : "text-zinc-600 shrink-0"}/>
                                <div>
                                    <div className="text-[10px] text-zinc-500 uppercase font-bold">Stufa/Riscaldamento</div>
                                    <div className="text-xs font-bold text-zinc-200">{selectedPoi.hasFireplace ? 'Disponibile' : 'Assente'}</div>
                                </div>
                            </div>
                        </div>

                        {/* Link Esterni, Pianificatore Tour, Navigazione Bussola & Export GPX */}
                        <div className="flex flex-wrap gap-2 pt-3">
                            <button
                                onClick={() => {
                                    toggleWaypointInTour({
                                        id: selectedPoi.id,
                                        name: selectedPoi.name,
                                        lat: selectedPoi.coordinates.lat,
                                        lng: selectedPoi.coordinates.lng,
                                        altitude: selectedPoi.altitude || null,
                                        category: selectedPoi.type,
                                    });
                                    setIsDetailPanelOpen(false);
                                    setViewMode('map');
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                    tourWaypoints.some(w => w.id === selectedPoi.id)
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-zinc-900 hover:bg-zinc-800 border-emerald-500/40 text-emerald-400 hover:text-emerald-300'
                                }`}
                            >
                                <Route size={14}/>
                                {tourWaypoints.some(w => w.id === selectedPoi.id)
                                    ? `Nel Tour (Tappa #${tourWaypoints.findIndex(w => w.id === selectedPoi.id) + 1} · Rimuovi)`
                                    : '+ Aggiungi al Tour (Pianifica)'}
                            </button>
                            <button onClick={openGoogleMapsReview} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer">
                                <Navigation size={14} className="text-orange-500"/> Apri in Google Maps
                            </button>
                            <button
                                onClick={() => {
                                    setTargetLock(prev => {
                                        if (prev?.id === selectedPoi.id) {
                                            showToast("Target Lock disattivato");
                                            return null;
                                        }
                                        showToast(`Target bloccato: ${selectedPoi.name}`);
                                        return {
                                            id: selectedPoi.id,
                                            name: selectedPoi.name,
                                            lat: selectedPoi.coordinates.lat,
                                            lng: selectedPoi.coordinates.lng,
                                            altitude: selectedPoi.altitude || null,
                                        };
                                    });
                                    setIsDetailPanelOpen(false);
                                    setViewMode('map');
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                    targetLock?.id === selectedPoi.id
                                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-cyan-400 hover:text-cyan-300'
                                }`}
                            >
                                <Compass size={14}/> {targetLock?.id === selectedPoi.id ? 'Target Bloccato (Attivo)' : 'Punta con Bussola (Target Lock)'}
                            </button>
                            <button
                                onClick={() => exportPoisToGpx('single', selectedPoi)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer"
                            >
                                <Download size={14} className="text-emerald-400"/> Scarica Waypoint .GPX
                            </button>
                            {selectedPoi.wikipediaLink && (
                                <a href={selectedPoi.wikipediaLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors">
                                    <BookOpen size={14} className="text-blue-400"/> Wikipedia
                                </a>
                            )}
                            {selectedPoi.website && (
                                <a href={selectedPoi.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition-colors">
                                    <Globe size={14} className="text-emerald-400"/> Sito Ufficiale
                                </a>
                            )}
                        </div>
                    </div>

                    {/* --- [MODULAR FEATURE 2] ORE DI LUCE & EFFEMERIDI SOLARI --- */}
                    {(() => {
                        const solar = computeSolarTimes(
                            selectedPoi.coordinates.lat,
                            selectedPoi.coordinates.lng,
                            selectedPoi.altitude || 0
                        );
                        return (
                            <div className="bg-zinc-900 rounded-3xl p-5 border border-zinc-800 space-y-4">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                                        <Sunrise size={16} className="text-amber-400"/> Ore di Luce & Effemeridi Quota
                                    </h3>
                                    <span className="text-xs font-mono font-semibold text-amber-300">{solar.remainingLightLabel}</span>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Alba</div>
                                        <div className="text-lg font-bold text-amber-300 font-mono">☀ {solar.sunrise}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Tramonto</div>
                                        <div className="text-lg font-bold text-orange-400 font-mono">☾ {solar.sunset}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800/70">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Fine Crepuscolo</div>
                                        <div className="text-lg font-bold text-indigo-300 font-mono">{solar.civilTwilightEnd}</div>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}

                    {/* NEAREST WATER SOURCES */}
                    {nearestWaterSources.length > 0 && (
                        <div>
                            <h3 className="text-sm font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2"><Droplets size={16}/> Fonti d'acqua vicine</h3>
                            <div className="space-y-3">
                                {nearestWaterSources.map(water => {
                                    const distKm = (water as any).distance as number;
                                    const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)}m` : `${distKm.toFixed(1)}km`;
                                    const brg = computeBearing(
                                        selectedPoi.coordinates.lat,
                                        selectedPoi.coordinates.lng,
                                        water.coordinates.lat,
                                        water.coordinates.lng
                                    );
                                    const hasBothAlts = water.altitude > 0 && selectedPoi.altitude > 0;
                                    const deltaH = hasBothAlts ? Math.round(water.altitude - selectedPoi.altitude) : null;
                                    const deltaLabel =
                                        deltaH !== null ? ` (${deltaH >= 0 ? `+${deltaH}m` : `${deltaH}m`})` : '';
                                    return (
                                        <div
                                            key={water.id}
                                            onClick={() => {
                                                if (selectedPoi) {
                                                    setPoiDetailHistory(prev => [...prev, selectedPoi]);
                                                }
                                                setSelectedPoi(water);
                                                if (detailScrollRef.current) detailScrollRef.current.scrollTop = 0;
                                            }}
                                            className="flex items-center justify-between p-4 bg-zinc-900/50 hover:bg-zinc-900 border border-zinc-800 rounded-2xl cursor-pointer transition-colors group"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-full bg-blue-900/20 text-blue-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors border border-blue-500/20">
                                                    <Droplets size={18}/>
                                                </div>
                                                <div>
                                                    <div className="text-base font-bold text-zinc-200">{water.name}</div>
                                                    <div className="text-xs text-zinc-400 font-mono">
                                                        {water.altitude > 0 ? `${water.altitude}m${deltaLabel}` : 'Quota...'} • {distLabel} {brg.cardinal}
                                                    </div>
                                                </div>
                                            </div>
                                            <ChevronRight size={20} className="text-zinc-600 group-hover:text-white transition-colors"/>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ENVIRONMENT ANALYSIS (PHYSICS BASED) */}
                    <div className="bg-zinc-900 rounded-3xl p-6 border border-zinc-800">
                        <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                            <Mountain size={16} className="text-zinc-500"/> Dati Ambientali & Meteo
                        </h3>
                        {isLoadingAnalysis ? (
                            <div className="flex flex-col items-center justify-center gap-3 text-zinc-500 py-8">
                                <Loader2 size={24} className="animate-spin text-orange-500"/> 
                                <p>Calcolo esposizione e meteo...</p>
                            </div>
                        ) : geoAnalysis ? (
                            <div className="space-y-6">
                                {/* Signal & Terrain */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/50">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-2">Segnale Cellulare</div>
                                        <div className={`text-2xl font-bold ${geoAnalysis.signalEstimate.level === SignalStrength.NONE ? 'text-red-400' : 'text-emerald-400'}`}>{geoAnalysis.signalEstimate.level}</div>
                                        <div className="text-xs text-zinc-500 leading-tight mt-1">{geoAnalysis.signalEstimate.reason}</div>
                                    </div>
                                    <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/50">
                                        <div className="text-[10px] text-zinc-500 uppercase font-bold mb-2">Morfologia</div>
                                        <div className="text-lg font-bold text-white leading-tight">{geoAnalysis.terrainType}</div>
                                        <div className="text-xs text-zinc-500 leading-tight mt-1">Esposizione: {geoAnalysis.exposure}</div>
                                    </div>
                                </div>

                                {/* Live Weather Data - Altitude Specific */}
                                {geoAnalysis.weather && (
                                    <div className="bg-gradient-to-br from-blue-950/40 to-zinc-950 p-5 rounded-2xl border border-blue-900/30">
                                        <div className="flex justify-between items-center mb-6">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                                                    {getWeatherIcon(geoAnalysis.weather.conditionCode)}
                                                </div>
                                                <div>
                                                    <span className="block text-lg font-bold text-zinc-100">{geoAnalysis.weather.description}</span>
                                                    <span className="text-xs text-blue-300 font-bold">Meteo a quota {selectedPoi.altitude}m</span>
                                                </div>
                                            </div>
                                            <div className="text-3xl font-bold text-white">{Math.round(geoAnalysis.weather.temp)}°</div>
                                        </div>
                                        
                                        {/* ENHANCED SNOW/ICE WIDGET */}
                                        {(geoAnalysis.weather.snowDepth > 0 || (selectedPoi.altitude > geoAnalysis.weather.freezingLevel && geoAnalysis.weather.temp < 2)) && (
                                            <div className={`p-4 rounded-2xl border mb-4 flex items-center justify-between ${
                                                geoAnalysis.weather.snowDepth > 0 
                                                ? 'bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border-blue-400/30' 
                                                : 'bg-cyan-900/20 border-cyan-500/30'
                                            }`}>
                                                <div className="flex items-center gap-3">
                                                    <div className={`p-2.5 rounded-full ${geoAnalysis.weather.snowDepth > 0 ? 'bg-white/10' : 'bg-cyan-500/20'}`}>
                                                        <Snowflake size={24} className={geoAnalysis.weather.snowDepth > 0 ? "text-white" : "text-cyan-400"} />
                                                    </div>
                                                    <div>
                                                        <h4 className="font-bold text-zinc-100 text-sm uppercase tracking-wide">
                                                            {geoAnalysis.weather.snowDepth > 0 ? 'Copertura Nevosa' : 'Rischio Ghiaccio'}
                                                        </h4>
                                                        <p className="text-xs text-zinc-400">
                                                            {geoAnalysis.weather.snowDepth > 0 
                                                                ? `Stimati ${geoAnalysis.weather.snowDepth} metri al suolo` 
                                                                : `Temperatura sotto zero (${Math.round(geoAnalysis.weather.temp)}°C)`}
                                                        </p>
                                                    </div>
                                                </div>
                                                {geoAnalysis.weather.snowDepth > 0 && (
                                                    <div className="text-right">
                                                        <span className="block text-2xl font-bold text-white leading-none">{geoAnalysis.weather.snowDepth}</span>
                                                        <span className="text-[10px] text-blue-200 uppercase">Metri</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* HOURLY FORECAST SCROLL (Timeline Style) */}
                                        {geoAnalysis.weather.hourly && geoAnalysis.weather.hourly.length > 0 && (
                                            <div className="mb-6">
                                                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3 pl-1 flex items-center gap-2">
                                                    <Clock size={12}/> Prossime 24 Ore
                                                </h4>
                                                <div className="flex overflow-x-auto pb-4 gap-3 hide-scrollbar snap-x">
                                                    {geoAnalysis.weather.hourly.map((h, i) => (
                                                        <div key={i} className="flex flex-col items-center min-w-[60px] p-2 bg-white/5 rounded-xl border border-white/5 snap-start">
                                                            <span className="text-[10px] text-zinc-400 font-mono mb-1">{h.time}</span>
                                                            <div className="mb-1">{getWeatherIcon(h.conditionCode)}</div>
                                                            <span className="text-sm font-bold text-white mb-1">{Math.round(h.temp)}°</span>
                                                            {h.precipProb > 0 ? (
                                                                <div className="flex flex-col items-center w-full">
                                                                    <div className="h-8 w-1.5 bg-zinc-800 rounded-full relative overflow-hidden">
                                                                        <div className="absolute bottom-0 w-full bg-blue-500 rounded-full" style={{ height: `${h.precipProb}%` }}></div>
                                                                    </div>
                                                                    <span className="text-[9px] text-blue-400 font-bold mt-1">{h.precipProb}%</span>
                                                                </div>
                                                            ) : (
                                                                <div className="h-12 w-full flex items-end justify-center">
                                                                    <span className="text-[9px] text-zinc-600">-</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        
                                        <div className="grid grid-cols-2 gap-3 text-center mb-3">
                                            <div className="bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/50">
                                                <div className="text-[10px] text-zinc-500 uppercase mb-1">Vento</div>
                                                <div className="text-sm font-bold text-white">{geoAnalysis.weather.windSpeed}</div>
                                                <div className="text-[10px] text-zinc-500">km/h {geoAnalysis.weather.windDirText}</div>
                                            </div>
                                            
                                            <div className={`bg-zinc-950/50 p-3 rounded-xl border border-zinc-800/50 ${selectedPoi.altitude > geoAnalysis.weather.freezingLevel ? 'border-blue-500/30 bg-blue-900/10' : ''}`}>
                                                <div className="text-[10px] text-zinc-500 uppercase mb-1">Zero Termico</div>
                                                <div className={`text-sm font-bold ${selectedPoi.altitude > geoAnalysis.weather.freezingLevel ? 'text-blue-300' : 'text-white'}`}>{geoAnalysis.weather.freezingLevel}m</div>
                                            </div>
                                        </div>

                                        {/* Meteoblue & Weather Provider Info */}
                                        <div className="mt-4 pt-3 border-t border-blue-900/40 flex flex-col gap-2">
                                            <div className="flex items-center justify-between text-[11px] text-zinc-400">
                                                <span className="flex items-center gap-1.5 text-zinc-300">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                                                    Dati Live: Open-Meteo (DWD ICON-D2 2.2km / ECMWF)
                                                </span>
                                            </div>
                                            <a 
                                                href={`https://www.meteoblue.com/it/tempo/settimana/${selectedPoi.coordinates.lat.toFixed(4)}N${selectedPoi.coordinates.lng.toFixed(4)}E`}
                                                target="_blank" 
                                                rel="noopener noreferrer"
                                                className="w-full py-2.5 px-3 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 hover:border-blue-400 text-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
                                            >
                                                <Globe size={14} className="text-blue-400"/>
                                                <span>Confronta con Meteoblue ({selectedPoi.coordinates.lat.toFixed(2)}°, {selectedPoi.coordinates.lng.toFixed(2)}°) ↗</span>
                                            </a>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-zinc-500 text-sm p-4 text-center border border-dashed border-zinc-800 rounded-xl">Dati offline non disponibili.</div>
                        )}
                    </div>

                    {/* Note Personali & Tag Rapidi da Campo */}
                    <div className="pb-8">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-wider">Le tue note da campo</h3>
                            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded-md">
                                Salvate Offline + Backup
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-3">
                            {[
                                'Acqua attiva',
                                'Fonte secca',
                                'Legna presente',
                                'Coperte presenti',
                                'Stufa funzionante',
                                'Sentiero agibile',
                            ].map(tag => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => {
                                        setUserNoteDraft(prev => {
                                            const clean = prev.trim();
                                            if (clean.includes(tag)) return prev;
                                            return clean ? `${clean} • ${tag}` : tag;
                                        });
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                                >
                                    + {tag}
                                </button>
                            ))}
                        </div>
                        <textarea 
                            value={userNoteDraft}
                            onChange={(e) => setUserNoteDraft(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-base text-zinc-200 focus:border-orange-500 outline-none min-h-[120px] resize-none"
                            placeholder="Scrivi qui appunti, condizioni sentiero, legna, stato fonte, ricordi..."
                        />
                        <div className="flex gap-2 mt-3">
                            <button onClick={saveUserNote} className="flex-1 bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold py-3 px-4 rounded-xl transition-colors cursor-pointer shadow">
                                Salva Nota Personale
                            </button>
                            {userNoteDraft.trim().length > 0 && (
                                <button
                                    onClick={() => exportPoisToGpx('single', { ...selectedPoi, userNote: userNoteDraft })}
                                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold py-3 px-4 rounded-xl transition-colors border border-zinc-700 flex items-center gap-1.5 cursor-pointer"
                                    title="Esporta questo Bivacco con la tua nota in formato GPX"
                                >
                                    <Download size={15} className="text-orange-400"/> .GPX
                                </button>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
      </div>

      {/* --- [LOCKED FEATURE] WEATHER PANEL (FULL SCREEN) --- */}
      {/* DO NOT MODIFY WITHOUT PERMISSION */}
      {isWeatherPanelOpen && (
        <div className="fixed inset-0 z-[6000] bg-zinc-950 flex flex-col animate-in fade-in slide-in-from-bottom-10 duration-300">
            {/* Header */}
            <div className="p-4 flex justify-between items-center bg-zinc-950/80 backdrop-blur z-10 sticky top-0 border-b border-zinc-900">
                <h2 className="font-bold text-xl flex items-center gap-3"><CloudSun size={24} className="text-blue-400"/> Meteo Area</h2>
                <button onClick={() => setIsWeatherPanelOpen(false)} className="p-2 bg-zinc-900 hover:bg-zinc-800 rounded-full text-zinc-400 transition-colors border border-zinc-800"><X size={24}/></button>
            </div>
            
            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 pb-20">
                {isLoadingAreaWeather ? (
                    <div className="flex flex-col items-center justify-center h-full gap-4 text-zinc-500">
                        <Loader2 size={48} className="animate-spin text-blue-500"/>
                        <p className="text-lg">Analisi meteo in corso...</p>
                    </div>
                ) : areaWeatherInfo?.weather ? (
                    <div className="space-y-6 max-w-lg mx-auto">
                        {/* Main Status */}
                        <div className="text-center py-6">
                            <div className="inline-flex items-center justify-center p-6 bg-blue-500/10 rounded-full mb-6 text-blue-400 ring-1 ring-blue-500/20 shadow-2xl shadow-blue-900/20">
                                {getWeatherIconLarge(areaWeatherInfo.weather.conditionCode)}
                            </div>
                            <h3 className="text-6xl font-bold text-white mb-2 tracking-tighter">{Math.round(areaWeatherInfo.weather.temp)}°</h3>
                            <p className="text-zinc-400 text-xl font-medium">{areaWeatherInfo.weather.description}</p>
                            <p className="text-sm text-zinc-500 mt-2">Percepita: {areaWeatherInfo.weather.apparentTemp}°C</p>
                        </div>

                        {/* HOURLY FORECAST (Weather Panel Version) */}
                        {areaWeatherInfo.weather.hourly && areaWeatherInfo.weather.hourly.length > 0 && (
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 mb-6">
                                <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2"><Clock size={14}/> Previsione Oraria</h4>
                                <div className="flex overflow-x-auto pb-2 gap-4 hide-scrollbar snap-x">
                                    {areaWeatherInfo.weather.hourly.map((h, i) => (
                                        <div key={i} className="flex flex-col items-center min-w-[50px] snap-start">
                                            <span className="text-xs text-zinc-400 font-mono mb-2">{h.time}</span>
                                            <div className="mb-2 scale-110">{getWeatherIcon(h.conditionCode)}</div>
                                            <span className="text-sm font-bold text-white mb-1">{Math.round(h.temp)}°</span>
                                            {h.precipProb > 0 && (
                                                <span className="text-[10px] text-blue-400 font-bold">{h.precipProb}%</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* EXPANDED GRID DETAILS */}
                        <div className="grid grid-cols-2 gap-3">
                            {/* Wind Extended */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><Wind size={14}/> Vento</span>
                                    <span className="text-xs font-mono text-zinc-400">{areaWeatherInfo.weather.windDirText}</span>
                                </div>
                                <div className="text-2xl font-bold text-white">{areaWeatherInfo.weather.windSpeed} <span className="text-sm font-normal text-zinc-500">km/h</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Raffiche: <span className="text-zinc-300">{areaWeatherInfo.weather.windGusts} km/h</span></div>
                            </div>

                            {/* Precipitation / Clouds */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><CloudRain size={14}/> Cielo</span>
                                    <span className="text-xs font-mono text-zinc-400">{areaWeatherInfo.weather.cloudCover}% Cop.</span>
                                </div>
                                <div className="text-2xl font-bold text-blue-400">{areaWeatherInfo.weather.precipProb}% <span className="text-sm font-normal text-zinc-500">Prob.</span></div>
                                {areaWeatherInfo.weather.snowDepth > 0 && (
                                    <div className="text-xs text-zinc-500 mt-1">Neve: <span className="text-white">{areaWeatherInfo.weather.snowDepth}m</span></div>
                                )}
                            </div>

                            {/* Atmosphere (Pressure + Vis) */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><Gauge size={14}/> Atmosfera</span>
                                </div>
                                <div className="text-xl font-bold text-white">{areaWeatherInfo.weather.pressure} <span className="text-sm font-normal text-zinc-500">hPa</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Visibilità: <span className="text-zinc-300">{(areaWeatherInfo.weather.visibility / 1000).toFixed(1)} km</span></div>
                            </div>

                            {/* Air (Hum + Dew) */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><Droplets size={14}/> Aria</span>
                                </div>
                                <div className="text-xl font-bold text-white">{areaWeatherInfo.weather.humidity}% <span className="text-sm font-normal text-zinc-500">Umid.</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Dew Point: <span className="text-zinc-300">{areaWeatherInfo.weather.dewPoint}°</span></div>
                            </div>

                            {/* AQI + UV */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><Leaf size={14}/> Qualità</span>
                                </div>
                                <div className="flex items-end justify-between">
                                    <div>
                                        <div className="text-xl font-bold text-white">AQI {areaWeatherInfo.aqi}</div>
                                        <div className="text-xs text-zinc-500 mt-1">UV Index: <span className={areaWeatherInfo.weather.uvIndex > 6 ? "text-orange-400" : "text-zinc-300"}>{areaWeatherInfo.weather.uvIndex}</span></div>
                                    </div>
                                </div>
                            </div>

                            {/* Zero Termico */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 uppercase flex items-center gap-2"><ThermometerSun size={14}/> 0° Termico</span>
                                </div>
                                <div className="text-2xl font-bold text-white">{areaWeatherInfo.weather.freezingLevel} <span className="text-sm font-normal text-zinc-500">m</span></div>
                            </div>
                        </div>

                        {/* Sun Cycle */}
                        <div className="bg-zinc-900 p-6 rounded-3xl border border-zinc-800 flex justify-between items-center">
                            <div className="flex flex-col items-center">
                                <Sunrise size={28} className="text-orange-400 mb-2"/>
                                <span className="text-xs text-zinc-500 uppercase font-bold">Alba</span>
                                <span className="text-xl font-bold text-white">{areaWeatherInfo.weather.sunrise}</span>
                            </div>
                            <div className="h-12 w-px bg-zinc-800"></div>
                            <div className="flex flex-col items-center">
                                <Sunset size={28} className="text-purple-400 mb-2"/>
                                <span className="text-xs text-zinc-500 uppercase font-bold">Tramonto</span>
                                <span className="text-xl font-bold text-white">{areaWeatherInfo.weather.sunset}</span>
                            </div>
                        </div>

                        {/* Meteoblue & Weather Provider Reference */}
                        <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 space-y-2.5">
                            <div className="text-left">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Fonti Previsioni</span>
                                <p className="text-xs text-zinc-300 font-medium">Open-Meteo (DWD ICON-D2 2.2km / ECMWF) & Radar RainViewer</p>
                            </div>
                            <a 
                                href={`https://www.meteoblue.com/it/tempo/settimana/${(mapRef.current ? mapRef.current.getCenter().lat : 46.2).toFixed(4)}N${(mapRef.current ? mapRef.current.getCenter().lng : 11.4).toFixed(4)}E`}
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="w-full py-2.5 px-3 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 hover:border-blue-400 text-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                            >
                                <Globe size={14} className="text-blue-400"/>
                                <span>Apri Meteogramma Meteoblue per quest'area ↗</span>
                            </a>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-zinc-500">
                        <WifiOff size={48} className="mb-4 opacity-50"/>
                        <p className="text-lg">Nessun dato meteo disponibile.</p>
                        <p className="text-sm opacity-60 mt-2">Controlla la connessione internet.</p>
                    </div>
                )}
            </div>
        </div>
      )}


      {/* --- [MODULAR FEATURE 5] MIRINO INTERATTIVO SELEZIONE RIQUADRO AREA PERSONALIZZATA (STILE OSMAND / KOMOOT) --- */}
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
      {isOfflineManagerOpen && (
        <div className="fixed inset-0 z-[7500] w-full h-full bg-zinc-950 flex flex-col overflow-hidden animate-in fade-in duration-150">
          {/* Top Navigation Bar a Pagina Intera */}
          <header className="border-b border-zinc-800 bg-zinc-900/90 backdrop-blur-md shrink-0">
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsOfflineManagerOpen(false)}
                  className="p-2 sm:px-3.5 sm:py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
                  title="Torna alla Mappa"
                >
                  <ChevronLeft size={18} className="text-orange-400" />
                  <span className="hidden sm:inline">Torna alla Mappa</span>
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-xl font-bold text-white truncate">
                      Centro Mappe Offline
                    </h1>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border ${
                        isOffline
                          ? 'bg-orange-950/60 border-orange-500/50 text-orange-300'
                          : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      {isOffline ? 'Modalità Offline Attiva' : 'Online · Turbo Download'}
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
                  Salvate: <strong className="text-white">{savedOfflinePackages.length}</strong>
                </span>
                <span className="text-zinc-700">|</span>
                <span className="text-zinc-300">
                  Spazio:{" "}
                  <strong className="text-emerald-400">
                    {(
                      savedOfflinePackages.reduce((acc, p) => acc + (p.sizeBytes || 0), 0) /
                      (1024 * 1024)
                    ).toFixed(1)}{" "}
                    MB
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
                          Download Turbo in corso: {activeDownloadProgress.packageName}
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

            {/* Sotto-barra Schede Pagina (Scaricate / Regioni & Zone Alpine / Seleziona Riquadro) */}
            <div className="border-t border-zinc-800/80 bg-zinc-950/90">
              <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setOfflineManagerTab('downloaded')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                      offlineManagerTab === 'downloaded'
                        ? 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <CheckCircle2 size={15} className="text-emerald-400" />
                    <span>Mappe Scaricate ({savedOfflinePackages.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfflineManagerTab('regions')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                      offlineManagerTab === 'regions'
                        ? 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <Mountain size={15} className="text-orange-400" />
                    <span>Regioni & Zone Alpine ({PREDEFINED_ALPINE_REGIONS.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfflineManagerTab('custom')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                      offlineManagerTab === 'custom'
                        ? 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <Maximize2 size={15} className="text-sky-400" />
                    <span>Riquadro Manuale su Mappa</span>
                  </button>
                </div>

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
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-900/70 text-emerald-300">consigliata</span>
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
                            <div className="text-[11px] font-bold text-orange-300">Aggiornamento disponibile ({formatBytes(OUTDOOR_LATEST_SIZES[kind])})</div>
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
                        {outdoorStaleKinds.length > 0
                          ? `Aggiorna (${formatBytes(outdoorStaleKinds.reduce((n, k) => n + OUTDOOR_LATEST_SIZES[k], 0))}, meglio in Wi-Fi)`
                          : outdoorInfo.vector && outdoorInfo.terrain && outdoorInfo.trails ? 'Tutto scaricato' : outdoorInfo.vector ? 'Scarica quello che manca' : 'Scarica (~580 MB, meglio in Wi-Fi)'}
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
                            setIsOfflineManagerOpen(false);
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

              {offlineManagerTab === 'downloaded' && (
                <>
                  {savedOfflinePackages.length === 0 ? (
                    <div className="py-20 px-6 text-center border border-dashed border-zinc-800 rounded-3xl bg-zinc-900/30 max-w-2xl mx-auto my-6">
                      <Download size={42} className="mx-auto mb-3.5 text-zinc-600" />
                      <h3 className="text-base font-bold text-zinc-100 mb-1.5">
                        Nessun pacchetto mappa scaricato
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto mb-6 leading-relaxed">
                        Apri il catalogo delle Regioni e Zone Alpine per scaricare in pochi secondi la tua area in formato OSM Topografica, Satellite Puro o Ibrida + Sentieri CAI.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setOfflineManagerTab('regions')}
                          className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer shadow-md"
                        >
                          Sfoglia Regioni & Zone Alpine
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsOfflineManagerOpen(false);
                            setViewMode('map');
                            setCustomAreaSelecting(true);
                          }}
                          className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                        >
                          Seleziona Riquadro su Mappa
                        </button>
                      </div>
                    </div>
                  ) : (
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
                            const sizeMB = (pkg.sizeBytes / (1024 * 1024)).toFixed(1);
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

                                  {/* Azione rapida per aggiungere anche gli altri stili mappa per la stessa zona */}
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <span className="text-[11px] text-zinc-500">Altri formati:</span>
                                    {otherStyles.map(otherSt => {
                                      const otherMeta = getOfflineMapStyleMeta(otherSt);
                                      const otherPkgId = buildRegionPackageId(baseRegId, otherSt);
                                      const alreadyHasOther = savedOfflinePackages.some(
                                        item => item.id === otherPkgId
                                      );
                                      return alreadyHasOther ? (
                                        <span
                                          key={otherSt}
                                          className="text-[11px] text-emerald-400 font-medium"
                                        >
                                          ✓ {otherMeta.shortLabel}
                                        </span>
                                      ) : (
                                        <button
                                          key={otherSt}
                                          type="button"
                                          disabled={isOffline || isDownloading}
                                          onClick={() =>
                                            startOfflinePackageDownload({
                                              id: otherPkgId,
                                              baseRegionId: baseRegId,
                                              name: pkg.name,
                                              subtitle: pkg.subtitle,
                                              regionGroup: pkg.regionGroup,
                                              bounds: pkg.bounds,
                                              style: otherSt,
                                              isCustomArea: pkg.isCustomArea,
                                            })
                                          }
                                          className="text-[11px] font-semibold text-orange-400 hover:text-orange-300 underline underline-offset-2 disabled:opacity-40 cursor-pointer"
                                        >
                                          + Scarica {otherMeta.shortLabel}
                                        </button>
                                      );
                                    })}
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
                                    disabled={isOffline || isDownloading}
                                    onClick={() =>
                                      startOfflinePackageDownload({
                                        id: pkg.id,
                                        baseRegionId: baseRegId,
                                        name: pkg.name,
                                        subtitle: pkg.subtitle,
                                        regionGroup: pkg.regionGroup,
                                        bounds: pkg.bounds,
                                        style: pkg.mapStyle,
                                        isCustomArea: pkg.isCustomArea,
                                      })
                                    }
                                    className="py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                                    title="Aggiorna tasselli e POI di questo pacchetto"
                                  >
                                    <RefreshCw size={14} />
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
              )}

              {offlineManagerTab === 'regions' && (
                <div className="space-y-5">
                  {/* Barra Filtri per Macro-Zona Alpina & Ricerca Valli/Gruppi */}
                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={regionSearchFilter}
                          onChange={(e) => setRegionSearchFilter(e.target.value)}
                          placeholder="Cerca zona, gruppo montuoso o cima (es. Tofane, Brenta, Lagorai, Pasubio, Ortles)..."
                          className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-9 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 outline-none"
                        />
                        {regionSearchFilter && (
                          <button
                            type="button"
                            onClick={() => setRegionSearchFilter('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {(
                          [
                            'Tutte',
                            'Dolomiti & Veneto',
                            'Trentino & Alto Adige',
                            'Friuli & Est',
                            'Lombardia & Ovest',
                          ] as AlpineMacroZone[]
                        ).map(zone => (
                          <button
                            key={zone}
                            type="button"
                            onClick={() => setSelectedMacroZone(zone)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              selectedMacroZone === zone
                                ? 'bg-orange-600 text-white'
                                : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                            }`}
                          >
                            {zone}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Griglia a Pagina Intera (fino a 3 colonne su Desktop) per le Regioni e Zone Alpine */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {PREDEFINED_ALPINE_REGIONS.filter(reg => {
                      const matchesZone =
                        selectedMacroZone === 'Tutte' || reg.macroZone === selectedMacroZone;
                      const q = regionSearchFilter.trim().toLowerCase();
                      const matchesQuery =
                        !q ||
                        reg.name.toLowerCase().includes(q) ||
                        reg.subtitle.toLowerCase().includes(q) ||
                        reg.regionGroup.toLowerCase().includes(q) ||
                        reg.maxPeakName.toLowerCase().includes(q);
                      return matchesZone && matchesQuery;
                    }).map((region: PredefinedAlpineRegion) => {
                      const areaKm2 = estimateOfflinePackageStats(region.bounds, 'standard').areaKm2;
                      const regionPackages = savedOfflinePackages.filter(
                        p => p.baseRegionId === region.id || p.id === region.id || p.id.startsWith(`${region.id}__`)
                      );

                      return (
                        <div
                          key={region.id}
                          className={`bg-zinc-900 border rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                            regionPackages.length > 0
                              ? 'border-emerald-500/40'
                              : 'border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div>
                                <div className="text-[11px] text-zinc-400 mb-0.5">
                                  {region.regionGroup} · {region.maxPeakName} ({region.maxPeakElevation}m)
                                </div>
                                <h4 className="text-base font-bold text-white leading-snug">
                                  {region.name}
                                </h4>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsOfflineManagerOpen(false);
                                  setViewMode('map');
                                  setTimeout(() => {
                                    if (!mapRef.current) return;
                                    mapRef.current.fitBounds(
                                      [
                                        [region.bounds.west, region.bounds.south],
                                        [region.bounds.east, region.bounds.north],
                                      ],
                                      { padding: 40, maxZoom: toMapZoom(13) }
                                    );
                                    showToast(`Inquadrata zona: ${region.name}`);
                                  }, 80);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-zinc-300 hover:text-white shrink-0 cursor-pointer flex items-center gap-1"
                                title="Visualizza quest'area sulla mappa"
                              >
                                <MapIcon size={12} className="text-orange-400" /> Vedi
                              </button>
                            </div>

                            <p className="text-xs text-zinc-400 mb-2">{region.subtitle}</p>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums mb-3">
                              Area ~{areaKm2} km² · Include Bivacchi/POI + Quote DEM + Sentieri CAI
                            </div>

                            {/* Matrice chiara dei 3 Tipi di Mappa disponibili per questa Regione */}
                            <div className="space-y-2 pt-2.5 border-t border-zinc-800/80">
                              <div className="text-[11px] font-semibold text-zinc-300">
                                Scegli il tipo di mappa da scaricare:
                              </div>

                              {(['standard', 'winter', 'satellite', 'hybrid'] as const).map(styleKey => {
                                const stMeta = getOfflineMapStyleMeta(styleKey);
                                const stEst = estimateOfflinePackageStats(region.bounds, styleKey);
                                const pkgId = buildRegionPackageId(region.id, styleKey);
                                const savedForStyle = savedOfflinePackages.find(
                                  p =>
                                    p.id === pkgId ||
                                    (p.id === region.id && p.mapStyle === styleKey)
                                );
                                const isDownloadingThis =
                                  activeDownloadProgress?.packageId === pkgId ||
                                  (activeDownloadProgress?.packageId === region.id &&
                                    activeDownloadProgress?.mapStyle === styleKey);

                                return (
                                  <div
                                    key={styleKey}
                                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                                      savedForStyle
                                        ? 'bg-emerald-950/25 border-emerald-500/40'
                                        : 'bg-zinc-950/80 border-zinc-800'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`text-xs font-bold ${stMeta.accentText}`}>
                                          {stMeta.shortLabel}
                                        </span>
                                        <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                                          · ~{stEst.sizeMB} MB ({stEst.tileCount} tile)
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-zinc-400 truncate">
                                        {styleKey === 'standard'
                                          ? 'OSM Standard + Curve di livello (isoipse)'
                                          : styleKey === 'winter'
                                          ? 'Base Neve 3D + Curve + DEM Pendenze >30° + Piste OpenSnowMap'
                                          : styleKey === 'satellite'
                                          ? 'Ortofoto Satellitare pura + Toponimi vette'
                                          : 'Ortofoto Satellitare + Tracciati Sentieri CAI'}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {savedForStyle ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => focusOfflinePackageOnMap(savedForStyle)}
                                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                            title="Apri questa mappa sulla vista principale"
                                          >
                                            <CheckCircle2 size={12} /> Apri
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteOfflinePackage(savedForStyle)}
                                            className="p-1.5 bg-zinc-900 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 rounded-lg border border-zinc-800 cursor-pointer"
                                            title="Rimuovi questo formato"
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isOffline || isDownloading}
                                          onClick={() =>
                                            startOfflinePackageDownload({
                                              id: pkgId,
                                              baseRegionId: region.id,
                                              name: region.name,
                                              subtitle: region.subtitle,
                                              regionGroup: region.regionGroup,
                                              bounds: region.bounds,
                                              style: styleKey,
                                              isCustomArea: false,
                                            })
                                          }
                                          className="px-3 py-1.5 bg-zinc-800 hover:bg-orange-600 disabled:opacity-40 text-zinc-100 hover:text-white border border-zinc-700 hover:border-orange-500 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                                        >
                                          {isDownloadingThis ? (
                                            <>
                                              <Loader2 size={12} className="animate-spin text-orange-400" />
                                              <span>{activeDownloadProgress?.percent}%</span>
                                            </>
                                          ) : (
                                            <>
                                              <Download size={12} />
                                              <span>Scarica</span>
                                            </>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {offlineManagerTab === 'custom' && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-3xl mx-auto space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-white mb-1">
                      Selettore Riquadro su Mappa (Stile OsmAnd / Komoot)
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                      Inquadra liberamente sulla mappa qualsiasi valle, parco naturale o gruppo montuoso. Il pacchetto includerà automaticamente i tasselli cartografici multi-zoom, tutti i Bivacchi, Rifugi e Fontane dell'area, le quote DEM e il grafo dei sentieri CAI per il calcolo itinerari offline.
                    </p>
                  </div>

                  {(() => {
                    const est = estimateOfflinePackageStats(currentViewportBounds, offlineDownloadStyle);
                    return (
                      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                        <div>
                          <div className="text-[11px] text-zinc-500">Estensione</div>
                          <div className="text-sm font-mono font-bold text-white tabular-nums">
                            ~{est.areaKm2} km²
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">Tasselli Mappa</div>
                          <div className="text-sm font-mono font-bold text-orange-400 tabular-nums">
                            {est.tileCount} tile
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">Livelli Zoom</div>
                          <div className="text-sm font-mono font-bold text-sky-400 tabular-nums">
                            Z{est.minZoom}–Z{est.maxNativeZoom} (+Z19)
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">Peso Stimato</div>
                          <div className="text-sm font-mono font-bold text-emerald-400 tabular-nums">
                            ~{est.sizeMB} MB
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-zinc-300">
                      Nome personalizzato per l'area (opzionale)
                    </label>
                    <input
                      type="text"
                      value={customAreaNameDraft}
                      onChange={(e) => setCustomAreaNameDraft(e.target.value)}
                      placeholder="Es. Escursione Pale di San Martino / Val Canali"
                      className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 outline-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOfflineManagerOpen(false);
                        setViewMode('map');
                        setCustomAreaSelecting(true);
                      }}
                      className="flex-1 py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Maximize2 size={15} className="text-orange-400" />
                      Posiziona Mirino sulla Mappa
                    </button>
                    <button
                      type="button"
                      disabled={isOffline || isDownloading}
                      onClick={downloadMapArea}
                      className="flex-1 py-3 px-4 bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg"
                    >
                      <Download size={15} />
                      Scarica Subito Inquadratura Attuale
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hidden File Input for Full Backup JSON Import */}
      <input
        type="file"
        ref={backupFileInputRef}
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFullBackupJson}
      />

      {/* --- [MODULAR FEATURE 6] PAGINA INTERA DEDICATA "IMPOSTAZIONI UTENTE & CONFIGURAZIONE APP" --- */}
      {isSettingsOpen && (() => {
        const refCoords = userLocation || mapViewState.current.center;
        const coordSourceLabel: 'GPS' | 'Centro Mappa' = userLocation ? 'GPS' : 'Centro Mappa';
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

        return (
          <div className="fixed inset-0 z-[7600] bg-zinc-950 flex flex-col animate-in fade-in duration-200">
            {/* Sticky Full-Page Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-800 transition-colors cursor-pointer shrink-0"
                  title="Torna alla Mappa"
                >
                  <ChevronLeft size={20} />
                </button>
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
                  <Settings size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                    Impostazioni Utente & Configurazione App
                  </h2>
                  <p className="text-xs text-zinc-400 truncate">
                    Profilo Passo CAI, Emergenza SOS 112, Modalità Offline Forzata e Backup Completo JSON
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="hidden sm:flex px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-800 text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <MapIcon size={14} className="text-orange-400" />
                <span>Torna alla Mappa</span>
              </button>
            </div>

            {/* Body Scrollable a Pagina Intera */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 pb-12">
                {/* Guida dell'app: si può riaprire tutta o per un solo menu */}
                <section className="lg:col-span-2 bg-zinc-900 border border-orange-500/40 rounded-2xl p-4 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white">Guida dell'app</h3>
                      <p className="text-xs text-zinc-400">Hai dimenticato come funziona qualcosa? Riapri la guida.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setIsSettingsOpen(false); setViewMode('map'); resetSectionTours(); setTour({ steps: TOUR_STEPS, isNews: false }); }}
                      className="shrink-0 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white active:bg-orange-500"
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
                </section>

                {/* 1. MODULO EMERGENZA SOS 112 CON QUOTA E POSIZIONE ESATTA */}
                <section className="bg-zinc-900 border border-red-500/40 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                        <ShieldAlert size={20} />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                          <span>Strumento Rapido Coordinate SOS 112</span>
                          <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40 text-[10px] font-mono uppercase">
                            Soccorso Alpino
                          </span>
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Posizione attiva ({coordSourceLabel}): pronta da dettare o copiare per il 112
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Riquadro Coordinate DD + DMS + Quota */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2.5">
                        <div className="text-[10px] font-bold uppercase text-zinc-500">
                          Gradi Decimali (WGS84 DD)
                        </div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-white mt-0.5 select-all">
                          {refCoords.lat.toFixed(6)}°N, {refCoords.lng.toFixed(6)}°E
                        </div>
                      </div>
                      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2.5">
                        <div className="text-[10px] font-bold uppercase text-zinc-500">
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
                          <div className="text-[10px] font-bold uppercase text-zinc-500">Quota Altimetrica</div>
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
                        <div className="text-[10px] font-bold uppercase text-zinc-500">Punto d'Appoggio Vicino</div>
                        {nearestShelterInfo ? (
                          <div className="text-xs font-bold text-zinc-200 truncate" title={nearestShelterInfo.name}>
                            {nearestShelterInfo.name}{' '}
                            <span className="font-mono text-orange-400">
                              ({nearestShelterInfo.distanceKm.toFixed(2)} km · {nearestShelterInfo.bearingCardinal})
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-zinc-500">Nessun ricovero in memoria</div>
                        )}
                      </div>
                    </div>
                  </div>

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
                      className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
                    >
                      <Copy size={15} />
                      <span>Copia Scheda Completa SOS 112</span>
                    </button>
                    <a
                      href="tel:112"
                      className="py-2.5 px-4 bg-zinc-950 hover:bg-zinc-800 text-red-300 border border-red-500/50 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <PhoneCall size={15} />
                      <span>Chiama 112</span>
                    </a>
                  </div>
                </section>

                {/* 2. PROFILO PASSO CAI & PARAMETRI FISICI (PESO E ZAINO) */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
                      <User size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        Profilo Passo CAI & Parametri Fisici
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Calibra i tempi di percorrenza (Formula Munter/CAI) per tracce GPX, Target Lock e Tour
                      </p>
                    </div>
                  </div>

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
                            {cfg.horizSpeedKmh}km/h · +{cfg.ascentSpeedMh}m/h
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Slider Velocità Orizzontale, Salita e Discesa */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-400 font-medium">Velocità Orizzontale su Sentiero</span>
                        <span className="font-mono font-bold text-orange-400">
                          {userSettings.horizSpeedKmh.toFixed(1)} km/h
                        </span>
                      </div>
                      <input
                        type="range"
                        min="2.0"
                        max="8.0"
                        step="0.5"
                        value={userSettings.horizSpeedKmh}
                        onChange={e =>
                          updateUserSettings({
                            pacePreset: 'custom',
                            horizSpeedKmh: parseFloat(e.target.value),
                          })
                        }
                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-400 font-medium">Velocità Verticale Salita (VAM)</span>
                        <span className="font-mono font-bold text-emerald-400">
                          +{userSettings.ascentSpeedMh} m/h
                        </span>
                      </div>
                      <input
                        type="range"
                        min="200"
                        max="900"
                        step="25"
                        value={userSettings.ascentSpeedMh}
                        onChange={e =>
                          updateUserSettings({
                            pacePreset: 'custom',
                            ascentSpeedMh: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-400 font-medium">Velocità Verticale Discesa</span>
                        <span className="font-mono font-bold text-sky-400">
                          -{userSettings.descentSpeedMh} m/h
                        </span>
                      </div>
                      <input
                        type="range"
                        min="300"
                        max="1000"
                        step="50"
                        value={userSettings.descentSpeedMh}
                        onChange={e =>
                          updateUserSettings({
                            pacePreset: 'custom',
                            descentSpeedMh: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
                      />
                    </div>
                  </div>

                  {/* Peso Corporeo & Peso Zaino */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">
                        Peso Corporeo (kg)
                      </label>
                      <input
                        type="number"
                        min={35}
                        max={160}
                        value={userSettings.bodyWeightKg}
                        onChange={e =>
                          updateUserSettings({
                            bodyWeightKg: Math.max(35, Math.min(160, Number(e.target.value) || 75)),
                          })
                        }
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-white outline-none focus:border-orange-500"
                      />
                    </div>

                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">
                        Peso Zaino (kg)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={45}
                        value={userSettings.backpackWeightKg}
                        onChange={e =>
                          updateUserSettings({
                            backpackWeightKg: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-orange-400 outline-none focus:border-orange-500"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1 bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-col justify-center">
                      <div className="text-[10px] font-bold uppercase text-zinc-500">Dispendio Stimato</div>
                      <div className="text-sm font-mono font-bold text-emerald-400 mt-0.5">
                        ~{approxKcalPerHourAscent} kcal/h
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        Carico tot: {totalWeightKg} kg
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. MODALITÀ OFFLINE FORZATA & BACKUP COMPLETO JSON */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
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

                  {/* Riepilogo Dati Salvati nel Dispositivo */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-zinc-500">Preferiti</div>
                      <div className="text-sm font-mono font-bold text-red-400">{favorites.size}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-zinc-500">Tracce GPX</div>
                      <div className="text-sm font-mono font-bold text-orange-400">{tracks.length}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-zinc-500">Mappe Offline</div>
                      <div className="text-sm font-mono font-bold text-emerald-400">
                        {savedOfflinePackages.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-zinc-500">Punti in DB</div>
                      <div className="text-sm font-mono font-bold text-sky-400">{allPois.length}</div>
                    </div>
                  </div>

                  {/* Pulsanti Esporta / Importa Backup JSON */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportFullBackupJson}
                      className="flex-1 py-2.5 px-4 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
                    >
                      <Download size={15} />
                      <span>Esporta Backup Completo (.JSON)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => backupFileInputRef.current?.click()}
                      className="flex-1 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload size={15} />
                      <span>Importa / Ripristina Backup (.JSON)</span>
                    </button>
                  </div>
                </section>

                {/* 4. PREFERENZE AVVIO MAPPA, FILTRI & FORMATO COORDINATE */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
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

                  {/* Prova della nuova mappa MapLibre (GPU, 3D): pagina separata, non tocca la mappa attuale */}
                  <button
                    onClick={() => { window.location.href = `${window.location.pathname}?maplibre=1`; }}
                    className="w-full py-2.5 px-3 bg-zinc-950 border border-emerald-700/60 hover:bg-zinc-900 text-emerald-300 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>Prova la nuova mappa (più fluida, con 3D)</span>
                    <span className="text-[10px] font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400">PROVA</span>
                  </button>

                  {/* Stile Mappa Predefinito & Formato Coordinate */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                      <div className="text-[10px] font-bold uppercase text-zinc-500">
                        Livello Mappa Predefinito
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: 'outdoor', label: 'Montagna' },
                            { id: 'standard', label: 'OSM' },
                            { id: 'winter', label: 'Neve 3D' },
                            { id: 'satellite', label: 'Satellite' },
                            { id: 'hybrid', label: 'Ibrida' },
                          ] as const
                        ).map(st => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              updateUserSettings({ defaultMapStyle: st.id });
                              setMapStyle(st.id);
                            }}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              userSettings.defaultMapStyle === st.id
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
                      <div className="text-[10px] font-bold uppercase text-zinc-500">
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
                </section>
              </div>
            </div>
          </div>
        );
      })()}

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
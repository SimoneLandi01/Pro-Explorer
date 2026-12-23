// Menu Mappe (22/12/2026, docs/stili-mappe.md «Nuovo menu delle mappe»): pannello dal basso con le quattro mappe
// (Montagna, Satellite, Neve, Neve satellite), neve stimata, foto Sentinel-2 e itinerari di scialpinismo.
// Nell'app pubblicata dalla 1.3.0. Gli itinerari sono in components/dati/scialp.json.
// Neve e foto arrivano ogni giorno dalla rete (services/snowData.ts).
// Le chiavi «prova» restano: contengono le scelte salvate.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MlMap } from 'maplibre-gl';
import type { PMTiles } from 'pmtiles';
import { Check, Snowflake, X } from 'lucide-react';
import { MAP_CONTENT_ITEMS, WINTER_CONTENT_ITEMS, type MapContent, type WinterContent } from '../services/mapContent.ts';
import { currentSnow, freshSnow, onSnowChange, refreshSnow, registerSnowProtocol, savedSnow, saveSnow, snowAge, type SnowManifest } from '../services/snowData.ts';
import { checkSnowProblem, SNOW_ACTIONS_PAGE, snowProblemText, takeSnowToast, type SnowProblem } from '../services/snowStatus.ts';
import { loadWebcams, type Webcam } from '../services/webcams.ts';
import { COVERAGE_COLORS, syncCoverage } from '../services/coverageLayer.ts';
import { NETWORKS, type NetworkId } from '../services/signalModel.ts';
import { syncWebcams, WebcamCard, webcamsAt } from './WebcamCard.tsx';
import toursUrl from './dati/scialp.json?url';
import thumbMontagna from './miniature/montagna.webp';
import thumbSatellite from './miniature/satellite.webp';
import thumbNeve from './miniature/neve.webp';
import thumbNevesat from './miniature/nevesat.webp';
import { allBulletinsExpired, DANGER_COLORS, DANGER_LABELS, type DangerLevel } from '../services/avalancheService.ts';

type MapId = 'montagna' | 'satellite' | 'neve' | 'nevesat';
/** Proprietà di un tratto in dati/scialp.json (creato da maps-build/neve/scialp.py). */
export interface SkiTour {
  id: string; nome: string; grado: string; sci: string; espo: string; liv: number; disl: number; km: number;
  min: number; max: number; vers: string; fonte: 'c2c' | 'osm';
}
/** Quello che App.tsx passa a applyBaseVisibility al posto delle scelte del vecchio menu. */
export interface MapsView { outdoor: MapContent; snowSat: WinterContent | null; snowOnPhoto: boolean; outOfZone: boolean }

const SNOW = 'ov-prova-neve';
const PHOTO = 'ov-prova-foto';
const TOURS = 'ov-scialp';
const TOUR_LAYERS = [`${TOURS}-sel`, `${TOURS}-casing`, `${TOURS}-line`, `${TOURS}-giu`, `${TOURS}-frecce`];
/** Livelli degli itinerari che rispondono alla pressione lunga. */
export const TOUR_TAP_LAYERS = [`${TOURS}-line`, `${TOURS}-giu`];
const LEVELS = [
  { name: 'non indicata', color: '#8e44ad' }, { name: 'facile', color: '#1e8e3e' }, { name: 'media', color: '#1565c0' },
  { name: 'difficile', color: '#d32f2f' }, { name: 'molto difficile', color: '#18181b' },
];
const KEY = 'mountpro_prova_mappe_v2';
const DEFAULTS = {
  snowSat: false,
  opacity: 1,
  neveSnow: true,
  satSnow: true,
  satPhoto: false,
  webcams: false,
  coverage: false,
  /** '' = la rete scelta nel profilo */
  coverageNet: '' as NetworkId | '',
  outdoor: { trails: true, points: true, roads: true, names: true, lifts: false, contours: true } as MapContent,
  sat: { pistes: false, lifts: false, skitour: true, hike: false, contours: false, trails: false, points: true, roads: false, names: true } as WinterContent,
};
type Prefs = typeof DEFAULTS;
function loadPrefs(): Prefs {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {};
    return { ...DEFAULTS, ...s, outdoor: { ...DEFAULTS.outdoor, ...s.outdoor }, sat: { ...DEFAULTS.sat, ...s.sat } };
  } catch { return DEFAULTS; }
}

/** Due colonne; dense: la voce dopo un riquadro largo riempie il posto vuoto. */
const GRID = 'grid grid-flow-row-dense grid-cols-2 gap-2';

const day = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const span = (a: string, b: string) => (a === b ? `del ${day(a)}` : `dal ${day(a)} al ${day(b)}`);

/** tiles contiene la versione dei dati: quando cambia, la mappa ricarica i tasselli. */
function syncTiles(map: MlMap, id: string, tiles: string, zoom: [number, number], bounds: SnowManifest['bounds'] | undefined, on: boolean, below?: string) {
  if (on && bounds) {
    const old = map.getSource(id) as any;
    if (old && old.tiles?.[0] !== tiles) {
      // Neve azzurra e neve disegnata hanno zoom diversi: si rifà la sorgente
      if (map.getLayer(id)) map.removeLayer(id);
      map.removeSource(id);
    }
    if (!map.getSource(id)) map.addSource(id, { type: 'raster', tileSize: 256, tiles: [tiles], bounds, minzoom: zoom[0], maxzoom: zoom[1] });
    if (!map.getLayer(id)) map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0 } }, below);
  }
  if (!map.getLayer(id)) return;
  // Dopo un cambio di stile i livelli dell'app finiscono in cima: tornano al loro posto
  if (below) map.moveLayer(id, below);
  map.setLayoutProperty(id, 'visibility', on && bounds ? 'visible' : 'none');
}

/** Sulla neve disegnata sopra la foto le curve hanno anche un bordo chiaro, per leggerle nel bosco scuro. */
const CONTOUR_CASING = 'prova-contour-casing';
function syncContourCasing(map: MlMap, on: boolean) {
  if (on && map.getLayer('contour') && !map.getLayer(CONTOUR_CASING)) {
    map.addLayer({
      id: CONTOUR_CASING, type: 'line', source: 'contours', 'source-layer': 'contours', minzoom: 11,
      paint: { 'line-color': '#ffffff', 'line-opacity': ['match', ['get', 'level'], 1, 0.5, 0.25], 'line-width': ['match', ['get', 'level'], 1, 3, 1.8] },
    }, 'contour');
  }
  if (!map.getLayer(CONTOUR_CASING)) return;
  if (map.getLayer('contour')) map.moveLayer(CONTOUR_CASING, 'contour');
  map.setLayoutProperty(CONTOUR_CASING, 'visibility', on ? 'visible' : 'none');
}

function syncTours(map: MlMap, on: boolean, selected: string) {
  if (on && !map.getSource(TOURS)) map.addSource(TOURS, { type: 'geojson', data: new URL(toursUrl, location.href).href });
  const below = ['label-aerialway', 'label-peak'].find(id => map.getLayer(id));
  if (on && !map.getLayer(TOUR_LAYERS[0])) {
    const width = (a: number, b: number, c: number) => ['interpolate', ['linear'], ['zoom'], 9, a, 12, b, 15, c] as any;
    const color = ['match', ['get', 'liv'], 1, LEVELS[1].color, 2, LEVELS[2].color, 3, LEVELS[3].color, 4, LEVELS[4].color, LEVELS[0].color] as any;
    const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
    const down = ['==', ['get', 'verso'], 'discesa'] as any;
    map.addLayer({ id: TOUR_LAYERS[0], type: 'line', source: TOURS, layout: round, filter: ['==', ['get', 'id'], ''], paint: { 'line-color': '#facc15', 'line-width': width(8, 12, 18) } }, below);
    map.addLayer({ id: TOUR_LAYERS[1], type: 'line', source: TOURS, layout: round, paint: { 'line-color': '#ffffff', 'line-width': width(3, 5.5, 9) } }, below);
    map.addLayer({ id: TOUR_LAYERS[2], type: 'line', source: TOURS, layout: round, filter: ['!', down], paint: { 'line-color': color, 'line-width': width(1.6, 3, 5) } }, below);
    map.addLayer({ id: TOUR_LAYERS[3], type: 'line', source: TOURS, filter: down, paint: { 'line-color': color, 'line-width': width(1.6, 3, 5), 'line-dasharray': [2, 1.2] } }, below);
    // Le frecce seguono il verso della linea: in su per le salite, in giù per le discese
    map.addLayer({
      id: TOUR_LAYERS[4], type: 'symbol', source: TOURS, minzoom: 12,
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 90, 'text-field': '»', 'text-font': ['Noto Sans Medium'], 'text-size': 20, 'text-keep-upright': false, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': color, 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
    }, below);
  }
  if (!map.getLayer(TOUR_LAYERS[0])) return;
  for (const id of TOUR_LAYERS) {
    if (below) map.moveLayer(id, below);
    map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
  map.setFilter(TOUR_LAYERS[0], ['==', ['get', 'id'], selected]);
}

/** Ritagli veri delle quattro mappe: Passo Pordoi, stesso ingrandimento, senza scritte. Le foto sono Sentinel-2
 *  (19/09/2025 e 15/12/2026), non Esri, perché la licenza Copernicus permette di includerle nell'app. */
const THUMBS: Record<MapId, { name: string; img: string }> = {
  montagna: { name: 'Montagna', img: thumbMontagna },
  satellite: { name: 'Satellite', img: thumbSatellite },
  neve: { name: 'Neve', img: thumbNeve },
  nevesat: { name: 'Neve satellite', img: thumbNevesat },
};

/** Voce da toccare per intero: accesa = riquadro arancione con la spunta. wide: tutta la larghezza, per le note lunghe. */
function Tile({ label, note, on, onToggle, wide }: { key?: React.Key; label: string; note?: string; on: boolean; onToggle: () => void; wide?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle} className={`flex min-h-12 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${wide ? 'col-span-2' : ''} ${on ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800/60 text-zinc-300'}`}>
      <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-orange-500 bg-orange-500 text-white' : 'border-zinc-500'}`}>
        {on && <Check className="h-4 w-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] leading-tight">{label}</span>
        {note && <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{note}</span>}
      </span>
    </button>
  );
}

const openActions = () => { window.open(SNOW_ACTIONS_PAGE, '_blank', 'noopener'); };

interface Props {
  mapRef: React.MutableRefObject<MlMap | null>;
  isMapReady: boolean;
  styleEpoch: number;
  mapStyle: string;
  setMapStyle: (v: any) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  outdoorArchive: PMTiles | null;
  askOutdoor: () => void;
  satelliteContent: MapContent;
  setSatelliteContent: React.Dispatch<React.SetStateAction<MapContent>>;
  winterContent: WinterContent;
  setWinterContent: React.Dispatch<React.SetStateAction<WinterContent>>;
  showContours: boolean;
  setShowContours: (v: boolean) => void;
  showSlopeAngles: boolean;
  setShowSlopeAngles: (v: boolean) => void;
  showAspect: boolean;
  setShowAspect: (v: boolean) => void;
  weatherOverlayActive: boolean;
  setWeatherOverlayActive: (v: boolean) => void;
  showAvalancheLayer: boolean;
  setShowAvalancheLayer: (v: boolean) => void;
  avalancheSet: any;
  avalancheLoading: boolean;
  avalancheError: any;
  refreshAvalanche: () => void;
  inspectCenter: () => void;
  showToast: (msg: string, action?: { label: string; run: () => void }) => void;
  onView: (v: MapsView) => void;
  skiTour: SkiTour | null;
  setSkiTour: (v: SkiTour | null) => void;
  /** Webcam toccate (più di una se sono vicine); webcamTapRef risponde ai tocchi sulla mappa. */
  webcams: Webcam[] | null;
  mobileOperator: NetworkId | '';
  setWebcams: (v: Webcam[] | null) => void;
  webcamTapRef: React.MutableRefObject<(pt: { x: number; y: number }) => 'scheda' | 'gruppo' | null>;
}

export default function MapsSheet(p: Props) {
  const { mapRef, isMapReady, styleEpoch, mapStyle, setMapStyle, open, setOpen, outdoorArchive, onView, skiTour, setSkiTour } = p;
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const patch = (v: Partial<Prefs>) => setPrefs(prev => ({ ...prev, ...v }));
  const [snowInfo, setSnowInfo] = useState<SnowManifest | null>(currentSnow);
  const [reload, setReload] = useState(0);
  const [snowProblem, setSnowProblem] = useState<SnowProblem | null>(null);
  const [saved, setSaved] = useState(() => savedSnow()?.neve.file ?? '');
  const [saving, setSaving] = useState<number | null>(null);
  const saveAbort = useRef<AbortController | null>(null);
  const [outOfZone, setOutOfZone] = useState(false);
  const [full, setFull] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);

  const photoBase = mapStyle === 'satellite' || mapStyle === 'hybrid';
  const current: MapId = mapStyle === 'winter' ? 'neve' : photoBase ? (prefs.snowSat ? 'nevesat' : 'satellite') : 'montagna';
  const snowOn = current === 'neve' ? prefs.neveSnow : current === 'nevesat' && prefs.satSnow;
  const photoOn = current === 'nevesat' && prefs.satPhoto;
  const toursOn = current === 'neve' ? p.winterContent.skitour : current === 'nevesat' && prefs.sat.skitour;

  // Stima nuova: all'avvio, quando si torna nell'app e quando torna la rete
  useEffect(() => {
    let alive = true;
    registerSnowProtocol();
    const show = (v: SnowManifest | null) => { if (alive) setSnowInfo(old => (old?.neve.file === v?.neve.file && old?.creato === v?.creato ? old : v)); };
    // Calcolo fermo su GitHub? Si chiede solo se l'indice è appena arrivato dalla rete
    const whyOld = async () => {
      const f = freshSnow();
      const problem = f && await checkSnowProblem(f.stima, snowAge(f.stima));
      if (alive && f) setSnowProblem(problem);
    };
    const check = () => { if (document.visibilityState === 'visible') void refreshSnow().then(v => { show(v); return whyOld(); }); };
    // Tasselli falliti senza rete: MapLibre non li richiede da solo
    const back = () => { check(); if (alive) setReload(n => n + 1); };
    check();
    const off = onSnowChange(() => show(currentSnow()));
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', back);
    window.addEventListener('offline', check);
    return () => {
      alive = false;
      saveAbort.current?.abort();
      document.removeEventListener('visibilitychange', check);
      off();
      window.removeEventListener('online', back);
      window.removeEventListener('offline', check);
    };
  }, []);
  // Anche fuori dal menu. Con il menu aperto basta la riga sotto «Neve stimata»
  useEffect(() => {
    const f = freshSnow();
    if (!snowProblem || !f || !isMapReady || open || !takeSnowToast(snowOn)) return;
    p.showToast(snowProblemText(snowProblem, snowAge(f.stima)), { label: 'Apri GitHub', run: openActions });
  }, [snowProblem, snowOn, isMapReady, open]);
  const saveOffline = async () => {
    if (saving !== null) { saveAbort.current?.abort(); return; }
    const stop = new AbortController();
    saveAbort.current = stop;
    setSaving(0);
    try {
      await saveSnow(setSaving, stop.signal);
      setSaved(savedSnow()?.neve.file ?? '');
      p.showToast('Neve salvata: si vede anche senza rete');
    } catch (e: any) {
      if (e?.name !== 'AbortError') p.showToast(e?.message || 'Neve non salvata: riprova con una connessione stabile');
    } finally { setSaving(null); }
  };
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} }, [prefs]);
  // OSM Standard non è più in elenco: chi l'aveva scelta passa a Montagna, che ripiega da sola su OSM online
  useEffect(() => { if (mapStyle === 'standard' || mapStyle === 'topo') setMapStyle('outdoor'); }, [mapStyle]);
  useEffect(() => { onView({ outdoor: prefs.outdoor, snowSat: prefs.snowSat ? prefs.sat : null, snowOnPhoto: snowOn && photoBase || photoOn, outOfZone }); }, [prefs, outOfZone, snowOn, photoOn, photoBase]);

  // Fuori dalla zona della mappa Montagna si usa OSM online
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !outdoorArchive) { setOutOfZone(false); return; }
    let stop = () => {};
    let alive = true;
    void outdoorArchive.getHeader().then(h => {
      if (!alive) return;
      const check = () => {
        const c = map.getCenter();
        setOutOfZone(c.lng < h.minLon || c.lng > h.maxLon || c.lat < h.minLat || c.lat > h.maxLat);
      };
      check();
      map.on('moveend', check);
      stop = () => map.off('moveend', check);
    }).catch(() => {});
    return () => { alive = false; stop(); };
  }, [outdoorArchive, isMapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !map.getStyle()) return;
    // Subito sopra la foto e sotto le curve: pendenze, esposizione, valanghe e tracce restano sopra la neve
    const below = ['contour', 'sat-track-casing', 'road-casing'].find(id => map.getLayer(id));
    // Prima la foto, poi la neve: tutte e due vanno prima dello stesso livello, quindi la neve resta sopra
    const url = (kind: string, file = '') => `neve://${kind}/{z}/{x}/{y}?v=${file}&r=${reload}`;
    syncTiles(map, PHOTO, url('foto', snowInfo?.foto.file), [snowInfo?.foto.minzoom ?? 7, snowInfo?.foto.maxzoom ?? 14], snowInfo?.bounds, photoOn, below);
    // Sulla foto la neve è disegnata con luci e ombre (fino allo zoom 16), sulla mappa chiara è un velo azzurro
    syncTiles(map, SNOW, url(photoBase ? 'sat' : 'mappa', snowInfo?.neve.file), [snowInfo?.neve.minzoom ?? 7, photoBase ? 16 : snowInfo?.neve.maxzoom ?? 13], snowInfo?.bounds, snowOn, below);
    if (map.getLayer(SNOW)) map.setPaintProperty(SNOW, 'raster-opacity', photoBase ? prefs.opacity : prefs.opacity * 0.4);
    syncContourCasing(map, (photoOn || snowOn) && photoBase && prefs.sat.contours);
    // La foto aerea è estiva: con la neve accesa i boschi verde vivo stonano
    if (map.getLayer('satellite')) map.setPaintProperty('satellite', 'raster-saturation', snowOn && photoBase ? -0.3 : -0.1);
    syncTours(map, toursOn, skiTour?.id ?? '');
  }, [isMapReady, styleEpoch, snowInfo, reload, snowOn, photoOn, toursOn, prefs.opacity, prefs.sat.contours, photoBase, skiTour]);
  useEffect(() => { if (!toursOn && skiTour) setSkiTour(null); }, [toursOn]);

  const coverageNet: NetworkId = prefs.coverageNet || p.mobileOperator || 'tim';
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !map.getStyle()) return;
    syncCoverage(map, prefs.coverage ? coverageNet : null).catch(() => p.showToast('Copertura non letta: spegnila e riaccendila'));
  }, [isMapReady, styleEpoch, prefs.coverage, coverageNet]);

  const [camList, setCamList] = useState<Webcam[]>([]);
  useEffect(() => {
    if (!prefs.webcams) { p.setWebcams(null); return; }
    const load = () => loadWebcams(setCamList).catch(() => p.showToast('Elenco delle webcam non disponibile: serve la rete'));
    void load();
    window.addEventListener('online', load);
    return () => window.removeEventListener('online', load);
  }, [prefs.webcams]);
  useEffect(() => {
    const map = mapRef.current;
    if (map && isMapReady && map.getStyle()) syncWebcams(map, prefs.webcams, camList);
  }, [isMapReady, styleEpoch, prefs.webcams, camList]);
  p.webcamTapRef.current = pt => {
    const map = mapRef.current;
    const found = map && prefs.webcams ? webcamsAt(map, pt, camList) : null;
    if (found?.length) p.setWebcams(found);
    return found && (found.length ? 'scheda' : 'gruppo');
  };

  // Con il pannello aperto il centro della mappa sale nel pezzo che resta visibile, poi torna al suo posto
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady || !open) return;
    const pad = (bottom: number) => map.easeTo({ padding: { top: 0, left: 0, right: 0, bottom }, duration: 250 });
    pad(Math.round(window.innerHeight * 0.7));
    return () => { pad(0); };
  }, [open, isMapReady]);
  useEffect(() => { if (!open) { setFull(false); setDragY(null); } }, [open]);

  const choose = (id: MapId) => {
    if (id === 'montagna' && !outdoorArchive) p.askOutdoor();
    if (id === 'satellite' || id === 'nevesat') patch({ snowSat: id === 'nevesat' });
    setMapStyle(id === 'montagna' ? 'outdoor' : id === 'neve' ? 'winter' : 'satellite');
  };

  const snowNote = snowInfo ? `Al ${day(snowInfo.stima)} · foto satellite ${span(snowInfo.fotoDa, snowInfo.fotoA)}` : 'Dati non ancora scaricati: serve la rete';
  const age = snowInfo ? snowAge(snowInfo.stima) : 0;
  const snowRow = (on: boolean, set: (v: boolean) => void) => (
    <React.Fragment key="snow">
      <Tile wide label="Neve stimata" note={snowNote} on={on} onToggle={() => set(!on)} />
      {on && (
        <div className="col-span-2 px-1 pb-1">
          <label className="flex items-center gap-3 text-[11px] text-zinc-400">
            Intensità
            <input type="range" min={0.3} max={1} step={0.05} value={prefs.opacity} onChange={e => patch({ opacity: Number(e.target.value) })} className="h-6 flex-1 accent-orange-500" />
          </label>
          {age > 2 && <p className="pb-1 text-[11px] font-semibold leading-snug text-amber-300">Stima di {age} giorni fa: la neve può essere cambiata.{snowProblem && ` ${snowProblemText(snowProblem, age)}`}</p>}
          {age > 2 && snowProblem && (
            <button type="button" onClick={openActions} className="mb-2 min-h-11 w-full rounded-xl border border-amber-500/60 bg-zinc-800 text-xs font-semibold text-amber-200">
              {snowProblem === 'sospeso' ? 'Apri GitHub per riattivarlo' : 'Apri GitHub per vedere perché'}
            </button>
          )}
          {snowInfo && (saved === snowInfo.neve.file && saving === null
            ? <p className="pb-1 text-[11px] text-emerald-300">Salvata: sulla mappa Neve si vede anche senza rete.</p>
            : (
              <button type="button" onClick={saveOffline} className="mb-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-semibold">
                {saving === null ? `Salva la neve per l'uso senza rete (${Math.round(snowInfo.neve.byte / 1e6)} MB)` : `Annulla: scaricato ${Math.round(saving * 100)}%`}
              </button>
            ))}
          <p className="text-[11px] leading-snug text-amber-200">Stima: può sbagliare, soprattutto nel bosco. Non dice nulla sulle valanghe.</p>
        </div>
      )}
    </React.Fragment>
  );
  const winterRows = (content: WinterContent, toggle: (id: keyof WinterContent) => void) =>
    WINTER_CONTENT_ITEMS.map(({ id, label }) => (
      <React.Fragment key={id}>
        <Tile label={id === 'skitour' ? 'Scialpinismo: salite e discese' : label} on={content[id]} onToggle={() => toggle(id)} />
        {id === 'skitour' && content.skitour && (
          <div className="col-span-2 px-1 pb-1 text-[11px] text-zinc-300">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {[1, 2, 3, 4, 0].map(l => (
                <span key={l} className="flex items-center gap-1.5"><span className="h-1.5 w-5 rounded-full ring-1 ring-white" style={{ background: LEVELS[l].color }} />{LEVELS[l].name}</span>
              ))}
            </div>
            <p className="mt-1 leading-snug text-zinc-400">Linea piena: salita (di solito si scende dalla stessa parte). Tratteggiata: solo discesa. Le frecce danno il verso. Tieni premuto su una linea per i dettagli.</p>
          </div>
        )}
      </React.Fragment>
    ));

  const height = dragY ?? (full ? window.innerHeight : Math.round(window.innerHeight * 0.74));
  const endDrag = (y: number) => {
    const d = drag.current;
    drag.current = null;
    setDragY(null);
    if (!d) return;
    const dy = y - d.y;
    if (Math.abs(dy) < 8) setFull(!full);
    else if (dy < -40) setFull(true);
    else if (dy > 40) { if (full && dy < window.innerHeight * 0.4) setFull(false); else setOpen(false); }
  };

  const sheet = open && (
    <div data-maps-sheet role="dialog" aria-label="Mappe" style={{ height }} className={`fixed inset-x-0 bottom-0 z-[4700] mx-auto flex max-w-xl flex-col border-t border-zinc-700 bg-zinc-900 text-zinc-100 shadow-2xl ${dragY === null ? 'transition-[height] duration-200' : ''} ${full ? 'pt-[env(safe-area-inset-top)]' : 'rounded-t-2xl'}`}>
      <div className="flex items-center">
        <button
          type="button"
          data-tour="maps-drag"
          aria-label={full ? 'Riduci e mostra la mappa' : 'Apri a schermo intero'}
          className="flex-1 touch-none px-4 pb-2 pt-2 text-left"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, h: height }; }}
          onPointerMove={e => { if (drag.current && Math.abs(e.clientY - drag.current.y) > 8) setDragY(Math.min(window.innerHeight, Math.max(120, drag.current.h - (e.clientY - drag.current.y)))); }}
          onPointerUp={e => endDrag(e.clientY)}
          onPointerCancel={() => { drag.current = null; setDragY(null); }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setFull(!full); }}
        >
          <span className="mx-auto mb-2 block h-1 w-10 translate-x-6 rounded-full bg-zinc-600" />
          <span className="text-base font-bold">Mappe</span>
        </button>
        <button type="button" aria-label="Chiudi mappe" onClick={() => setOpen(false)} className="p-4 text-zinc-400"><X className="h-5 w-5" /></button>
      </div>
      <div data-tour="maps-four" className="grid shrink-0 grid-cols-4 gap-2 px-4 pb-3">
        {(Object.keys(THUMBS) as MapId[]).map(id => {
          const t = THUMBS[id];
          const on = id === current;
          return (
            <button key={id} type="button" aria-label={`Mappa ${t.name}`} aria-pressed={on} onClick={() => choose(id)} className={`text-[11px] leading-tight ${on ? 'font-bold text-white' : 'text-zinc-300'}`}>
              <img src={t.img} alt="" width={240} height={240} draggable={false} className={`mb-1 block aspect-square h-auto w-full rounded-xl border-[3px] object-cover ${on ? 'border-orange-500' : 'border-zinc-700'}`} />
              {t.name}
            </button>
          );
        })}
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <h3 data-tour="maps-show" className="pb-2 pt-1 text-xs text-zinc-400">Cosa mostrare su {THUMBS[current].name}</h3>
        <div className={GRID}>
        {current === 'montagna' && MAP_CONTENT_ITEMS.map(({ id, label }) => (id === 'contours'
          ? <Tile key={id} label={label} on={p.showContours} onToggle={() => p.setShowContours(!p.showContours)} />
          : <Tile key={id} label={label} on={prefs.outdoor[id]} onToggle={() => patch({ outdoor: { ...prefs.outdoor, [id]: !prefs.outdoor[id] } })} />))}
        {current === 'satellite' && MAP_CONTENT_ITEMS.map(({ id, label }) => (
          <Tile key={id} label={label} on={p.satelliteContent[id]} onToggle={() => p.setSatelliteContent(prev => ({ ...prev, [id]: !prev[id] }))} />
        ))}
        {current === 'neve' && [
          snowRow(prefs.neveSnow, v => patch({ neveSnow: v })),
          ...winterRows(p.winterContent, id => p.setWinterContent(prev => ({ ...prev, [id]: !prev[id] }))),
        ]}
        {current === 'nevesat' && [
          snowRow(prefs.satSnow, v => patch({ satSnow: v, satPhoto: v ? false : prefs.satPhoto })),
          snowInfo && <Tile wide key="photo" label="Foto vera dal satellite" note={`Sentinel-2 ${span(snowInfo.foto.da, snowInfo.foto.a)}. Un punto ogni 10 metri: da vicino è sfocata`} on={prefs.satPhoto} onToggle={() => patch({ satPhoto: !prefs.satPhoto, satSnow: prefs.satPhoto })} />,
          ...winterRows(prefs.sat, id => patch({ sat: { ...prefs.sat, [id]: !prefs.sat[id] } })),
        ]}
        </div>

        <h3 data-tour="maps-all" className="pb-2 pt-4 text-xs text-zinc-400">Per tutte le mappe</h3>
        <div className={GRID}>
        <Tile label="Pendenze oltre 30°" on={p.showSlopeAngles} onToggle={() => { if (!p.showSlopeAngles) p.setShowAspect(false); p.setShowSlopeAngles(!p.showSlopeAngles); }} />
        {p.showSlopeAngles && <Legend items={[['30°', '#facc15'], ['35°', '#f97316'], ['40°', '#ef4444'], ['45° e oltre', '#a855f7']]} />}
        <Tile label="Esposizione dei versanti" on={p.showAspect} onToggle={() => { if (!p.showAspect) p.setShowSlopeAngles(false); p.setShowAspect(!p.showAspect); }} />
        {p.showAspect && <Legend items={[['Nord', '#2563eb'], ['Est', '#14b8a6'], ['Sud', '#facc15'], ['Ovest', '#8b5cf6']]} />}
        <Tile wide label="Webcam" note={prefs.webcams ? 'Tocca una webcam sulla mappa. Piena: foto qui; bianca: si apre il suo sito' : 'Meteo, neve e terreno dal vivo. Serve la rete'} on={prefs.webcams} onToggle={() => patch({ webcams: !prefs.webcams })} />
        <Tile wide label="Copertura del telefono" note={prefs.coverage ? 'Stima dalle antenne vere, con montagne e boschi in mezzo. Non è una misura' : 'Dove prende la tua rete. Anche senza rete'} on={prefs.coverage} onToggle={() => patch({ coverage: !prefs.coverage })} />
        {prefs.coverage && (
          <>
            <div role="radiogroup" aria-label="Rete" className="col-span-2 grid grid-cols-4 gap-1.5">
              {NETWORKS.map(n => (
                <button key={n.id} type="button" role="radio" aria-checked={n.id === coverageNet} onClick={() => patch({ coverageNet: n.id })} className={`min-h-11 rounded-xl border text-xs font-bold ${n.id === coverageNet ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 text-zinc-300'}`}>{n.name}</button>
              ))}
            </div>
            <Legend items={[...COVERAGE_COLORS].reverse().map(c => [c.label, c.color] as [string, string])} />
          </>
        )}
        <Tile label="Radar precipitazioni" on={p.weatherOverlayActive} onToggle={() => { p.setWeatherOverlayActive(!p.weatherOverlayActive); if (!p.weatherOverlayActive) setOpen(false); }} />
        <Tile label="Pericolo valanghe (bollettino)" on={p.showAvalancheLayer} onToggle={() => {
          p.setShowAvalancheLayer(!p.showAvalancheLayer);
          if (!p.avalancheSet && !p.avalancheLoading) p.refreshAvalanche();
        }} />
        {p.showAvalancheLayer && (
          <>
            <Legend items={([1, 2, 3, 4, 5] as DangerLevel[]).map(l => [`${l} ${DANGER_LABELS[l]}`, DANGER_COLORS[l]] as [string, string])} />
            <p className="col-span-2 px-1 pb-1 text-[11px] leading-snug text-zinc-400">
              {p.avalancheLoading ? 'Scarico il bollettino...'
                : p.avalancheError && !p.avalancheSet ? `Bollettino non disponibile: ${p.avalancheError}`
                : allBulletinsExpired(p.avalancheSet) ? 'Bollettini scaduti: zone in grigio. Servono rete e un nuovo scaricamento.'
                : 'Tieni premuto su un punto per bollettino e controllo del pendio.'}
            </p>
          </>
        )}
        </div>
        <button type="button" onClick={() => { setOpen(false); p.inspectCenter(); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-semibold">
          <Snowflake className="h-4 w-4 text-sky-400" /> Bollettino e pendio al centro mappa
        </button>
        <p className="pt-3 text-[10px] leading-snug text-zinc-500">
          Dati mappa © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a> (ODbL). Foto aeree © Esri, Maxar, Earthstar Geographics. Neve: contiene dati Copernicus Sentinel modificati {snowInfo?.stima.slice(0, 4) ?? new Date().getFullYear()}, meteo <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer" className="underline">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener noreferrer" className="underline">CC BY 4.0</a>), miniature: contengono dati Copernicus Sentinel modificati 2025–2026, bosco e laghi © <a href="https://esa-worldcover.org" target="_blank" rel="noopener noreferrer" className="underline">ESA WorldCover</a> 2021 (CC BY 4.0). Antenne: Provincia di Bolzano (CC0), APPA Trento, ARPAV (<a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener noreferrer" className="underline">CC BY 4.0</a>). Scialpinismo: © <a href="https://www.camptocamp.org" target="_blank" rel="noopener noreferrer" className="underline">Camptocamp</a> (CC BY-SA) e OpenStreetMap; verso e dislivello calcolati da noi. Webcam: elenchi di Open Data Hub Alto Adige, ARPAV, Meteotrentino, Provincia di Trento, ARPA FVG, foto-webcam.eu e Panomax; le foto sono dei rispettivi gestori.
        </p>
      </div>
    </div>
  );

  const card = skiTour && !open && (
    <div role="dialog" aria-label="Itinerario di scialpinismo" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-[4500] mx-auto max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-4 text-zinc-100 shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold leading-snug">{skiTour.nome}</h3>
        <button type="button" onClick={() => setSkiTour(null)} aria-label="Chiudi itinerario" className="-m-3 p-3 text-zinc-400"><X className="h-5 w-5" /></button>
      </div>
      <p className="mt-1 flex items-center gap-2 text-xs text-zinc-300">
        <span className="h-3 w-3 rounded-full ring-1 ring-white" style={{ background: LEVELS[skiTour.liv].color }} />
        Difficoltà {LEVELS[skiTour.liv].name}{[skiTour.grado, skiTour.sci && `sci ${skiTour.sci}`, skiTour.espo && `esposizione ${skiTour.espo}`].filter(Boolean).map(x => ` · ${x}`).join('')}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[['Salita', `${skiTour.disl} m`], ['Tracciato', `${String(skiTour.km).replace('.', ',')} km`], ['Quote', `${skiTour.min}–${skiTour.max} m`]].map(([k, v]) => (
          <div key={k}><div className="text-sm font-bold">{v}</div><div className="text-[11px] text-zinc-400">{k}</div></div>
        ))}
      </div>
      {skiTour.vers && <p className="mt-2 text-[11px] text-zinc-400">Versanti: {skiTour.vers.replace(/W/g, 'O')}</p>}
      <p className="mt-2 text-[11px] leading-snug text-amber-200">Traccia indicativa, non dice se oggi è sicura: guarda il bollettino valanghe.</p>
      <p className="mt-1 text-[11px] text-zinc-400">
        Fonte: {skiTour.fonte === 'c2c'
          ? <a href={`https://www.camptocamp.org/routes/${skiTour.id.slice(1)}`} target="_blank" rel="noopener noreferrer" className="underline">Camptocamp, descrizione completa</a>
          : 'OpenStreetMap'}
      </p>
    </div>
  );
  return createPortal(<>{sheet}{card}{p.webcams && !open && <WebcamCard cams={p.webcams} onClose={() => p.setWebcams(null)} />}</>, document.body);
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-1 text-[11px] text-zinc-300 col-span-2">
      {items.map(([label, color]) => <span key={label} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: color }} />{label}</span>)}
    </div>
  );
}

import { applyMapTheme, MAP_THEMES, MapTheme } from '../services/mapThemes';
// Pagina di prova (aprire con ?maplibre=1): mappa OSM Montagna con MapLibre GL, rilievo e 3D,
// per misurare la fluidità sul telefono prima di sostituire Leaflet.
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getOfflineArchiveInfo, openOfflineArchive } from '../services/offlineVectorStore';
import { registerLocalProtocols } from '../services/maplibreProtocols';
import { buildOutdoorStyle, SATELLITE_LAYER, VECTOR_FILL_LAYERS } from '../services/maplibreStyle';
import mlcontour from 'maplibre-contour';
import { loadSavedMapStartupState } from '../services/settingsService';
import PlannerSpike from './PlannerSpike';
import { attachMapImages, prepareMapImages } from '../services/mapImages';

export default function MapLibreSpike() {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [is3d, setIs3d] = useState(false);
  const [isSat, setIsSat] = useState(false);
  const satRestore = useRef<Record<string, [unknown, unknown]>>({});
  const styleOpts = useRef<Parameters<typeof buildOutdoorStyle>[0] | null>(null);
  const [theme, setTheme] = useState<MapTheme>(() => (localStorage.getItem('pro_map_theme') as MapTheme) || 'classica');
  // Cambia solo i colori dei livelli esistenti: terreno 3D, satellite e planner restano
  const switchTheme = () => {
    const map = (window as any).__mlMap as maplibregl.Map | undefined;
    const next = MAP_THEMES[(MAP_THEMES.findIndex(t => t.id === theme) + 1) % MAP_THEMES.length].id;
    setTheme(next);
    localStorage.setItem('pro_map_theme', next);
    if (!map || !styleOpts.current) return;
    for (const l of applyMapTheme(buildOutdoorStyle(styleOpts.current), next).layers as any[]) {
      if (!map.getLayer(l.id) || !l.paint) continue;
      for (const [k, v] of Object.entries(l.paint)) {
        if (satRestore.current[l.id] && (k === 'text-color' || k === 'text-halo-color')) continue;
        map.setPaintProperty(l.id, k as any, v);
      }
    }
  };
  const [status, setStatus] = useState('Apro i file della mappa…');
  const [mapReady, setMapReady] = useState<maplibregl.Map | null>(null);

  useEffect(() => {
    let map: maplibregl.Map | null = null;
    (async () => {
      const [outdoor, terrain, terrainInfo] = await Promise.all([
        openOfflineArchive('vector'), openOfflineArchive('terrain'), getOfflineArchiveInfo('terrain'),
      ]);
      if (!outdoor) { setStatus('Manca la mappa OSM Montagna: scaricala dal Centro Mappe Offline.'); return; }
      registerLocalProtocols(outdoor, terrain);
      const demMaxZoom = terrainInfo?.maxZoom ?? 12;
      // Curve di livello calcolate dal rilievo nel telefono: maplibre-contour chiede le tessere
      // con getTile, che qui legge l'archivio PMTiles invece di scaricarle.
      let contourUrl: string | undefined;
      if (terrain) {
        const dem = new mlcontour.DemSource({ url: 'dem-local://terrain/{z}/{x}/{y}', encoding: 'terrarium', maxzoom: demMaxZoom, worker: false });
        (dem as any).manager.getTile = async (url: string, ac: AbortController) => {
          const m = url.match(/(\d+)\/(\d+)\/(\d+)$/)!;
          const tile = await terrain.getZxy(+m[1], +m[2], +m[3], ac.signal);
          if (!tile?.data) throw Object.assign(new Error('nessuna tessera'), { status: 404 });
          return { data: new Blob([tile.data], { type: 'image/png' }) };
        };
        dem.setupMaplibre(maplibregl as any);
        contourUrl = dem.contourProtocolUrl({
          multiplier: 1,
          thresholds: { 11: [100, 500], 12: [50, 250], 13: [20, 100], 14: [10, 50], 15: [10, 50] },
          elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours',
        });
      }
      await prepareMapImages();
      const saved = loadSavedMapStartupState();
      map = new maplibregl.Map({
        container: ref.current!,
        style: applyMapTheme(buildOutdoorStyle(styleOpts.current = { origin: location.origin, demMaxZoom, hillshade: !!terrain, contourUrl }), theme),
        center: saved ? [saved.lng, saved.lat] : [11.35, 46.5],
        zoom: saved?.zoom ?? 12,
        maxPitch: 75,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      attachMapImages(map);
      (window as any).__mlMap = map;
      mapRef.current = map;
      map.on('load', () => {
        setStatus('');
        setMapReady(map);
        // Cielo e foschia all'orizzonte quando la mappa è inclinata
        map!.setSky({
          'sky-color': '#9cc3e6', 'horizon-color': '#e8eef3', 'fog-color': '#eef1f2',
          'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.85,
        } as any);
      });
      map.on('error', e => console.warn('MapLibre:', e.error?.message));
    })().catch(e => setStatus(`Errore: ${e.message}`));
    return () => { map?.remove(); };
  }, []);

  const toggle3d = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !is3d;
    if (next) {
      map.setTerrain({ source: 'dem', exaggeration: 1.3 });
      map.easeTo({ pitch: 60, duration: 800 });
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, duration: 600 });
    }
    setIs3d(next);
  };

  const toggleSat = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !isSat;
    map.setLayoutProperty(SATELLITE_LAYER, 'visibility', next ? 'visible' : 'none');
    for (const id of VECTOR_FILL_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', next ? 'none' : 'visible');
    // Sulle foto aeree le scritte si leggono meglio bianche con il bordo scuro
    for (const l of map.getStyle().layers) {
      if (l.type !== 'symbol') continue;
      if (next) {
        satRestore.current[l.id] = [map.getPaintProperty(l.id, 'text-color'), map.getPaintProperty(l.id, 'text-halo-color')];
        map.setPaintProperty(l.id, 'text-color', '#ffffff');
        map.setPaintProperty(l.id, 'text-halo-color', 'rgba(20,20,20,0.85)');
      } else if (satRestore.current[l.id]) {
        map.setPaintProperty(l.id, 'text-color', satRestore.current[l.id][0]);
        map.setPaintProperty(l.id, 'text-halo-color', satRestore.current[l.id][1]);
      }
    }
    setIsSat(next);
  };

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      <button
        onClick={toggle3d}
        style={{ position: 'absolute', left: 12, top: 12, zIndex: 5, padding: '10px 16px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700 }}
      >
        {is3d ? '2D' : '3D'}
      </button>
      <button
        onClick={toggleSat}
        style={{ position: 'absolute', left: 84, top: 12, zIndex: 5, padding: '10px 16px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700 }}
      >
        {isSat ? 'Mappa' : 'Satellite'}
      </button>
      <button
        onClick={switchTheme}
        style={{ position: 'absolute', left: 12, top: 72, zIndex: 5, padding: '10px 16px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700 }}
      >
        Stile: {MAP_THEMES.find(t => t.id === theme)?.label}
      </button>
      <button
        onClick={() => { window.location.href = window.location.pathname; }}
        style={{ position: 'absolute', left: 12, bottom: 56, zIndex: 5, padding: '10px 16px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700 }}
      >
        Torna all'app
      </button>
      {mapReady && <PlannerSpike map={mapReady} />}
      {status && (
        <div style={{ position: 'absolute', left: 12, right: 12, top: 64, zIndex: 5, padding: 12, borderRadius: 12, background: '#18181bee', color: '#fff' }}>{status}</div>
      )}
    </div>
  );
}

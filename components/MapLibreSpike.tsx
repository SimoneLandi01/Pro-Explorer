// Pagina di prova (aprire con ?maplibre=1): mappa OSM Montagna con MapLibre GL, rilievo e 3D,
// per misurare la fluidità sul telefono prima di sostituire Leaflet.
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getOfflineArchiveInfo, openOfflineArchive } from '../services/offlineVectorStore';
import { registerLocalProtocols } from '../services/maplibreProtocols';
import { buildOutdoorStyle } from '../services/maplibreStyle';
import { loadSavedMapStartupState } from '../services/settingsService';

export default function MapLibreSpike() {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [is3d, setIs3d] = useState(false);
  const [status, setStatus] = useState('Apro i file della mappa…');

  useEffect(() => {
    let map: maplibregl.Map | null = null;
    (async () => {
      const [outdoor, terrain, terrainInfo] = await Promise.all([
        openOfflineArchive('vector'), openOfflineArchive('terrain'), getOfflineArchiveInfo('terrain'),
      ]);
      if (!outdoor) { setStatus('Manca la mappa OSM Montagna: scaricala dal Centro Mappe Offline.'); return; }
      registerLocalProtocols(outdoor, terrain);
      const saved = loadSavedMapStartupState();
      map = new maplibregl.Map({
        container: ref.current!,
        style: buildOutdoorStyle({ origin: location.origin, demMaxZoom: terrainInfo?.maxZoom ?? 12, hillshade: !!terrain }),
        center: saved ? [saved.lng, saved.lat] : [11.35, 46.5],
        zoom: saved?.zoom ?? 12,
        maxPitch: 75,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      (window as any).__mlMap = map;
      mapRef.current = map;
      map.on('load', () => setStatus(''));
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
        onClick={() => { window.location.href = window.location.pathname; }}
        style={{ position: 'absolute', left: 12, bottom: 56, zIndex: 5, padding: '10px 16px', borderRadius: 12, background: '#18181b', color: '#fff', fontWeight: 700 }}
      >
        Torna all'app
      </button>
      {status && (
        <div style={{ position: 'absolute', left: 12, right: 12, top: 64, zIndex: 5, padding: 12, borderRadius: 12, background: '#18181bee', color: '#fff' }}>{status}</div>
      )}
    </div>
  );
}

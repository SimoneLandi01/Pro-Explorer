// Webcam sulla mappa e scheda con la foto (solo in prova, dentro MapsSheet). Dati: services/webcams.ts
import React, { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { Camera, ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from 'lucide-react';
import { CloseButton, PANEL_TITLE } from './PanelUi.tsx';
import SiteLink from './SiteLink.tsx';
import { useOnline } from '../hooks/useOnline.ts';
import { loadWebcamPhoto, photoAge, type Webcam, type WebcamPhoto } from '../services/webcams.ts';

const SRC = 'ov-webcam';
const GROUP = `${SRC}-gruppi`, COUNT = `${SRC}-numeri`, ICON = `${SRC}-icone`;

/** Pallino con la macchina fotografica: pieno se la foto si vede nell'app, chiaro se si apre il sito. */
function drawIcon(full: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 84;
  const g = c.getContext('2d')!;
  g.scale(3, 3);
  g.beginPath(); g.arc(14, 14, 12, 0, 7); g.fillStyle = full ? '#0f766e' : '#ffffff'; g.fill();
  g.lineWidth = 2; g.strokeStyle = full ? '#ffffff' : '#0f766e'; g.stroke();
  const ink = full ? '#ffffff' : '#0f766e';
  g.fillStyle = ink; g.beginPath(); g.roundRect(7, 10, 14, 9.5, 2); g.fill(); g.fillRect(11, 8, 6, 3);
  g.fillStyle = full ? '#0f766e' : '#ffffff'; g.beginPath(); g.arc(14, 14.8, 3, 0, 7); g.fill();
  return c;
}
const icon = (full: boolean) => drawIcon(full).getContext('2d')!.getImageData(0, 0, 84, 84);
/** La stessa icona per la Legenda */
export const webcamIconUrl = (full: boolean) => drawIcon(full).toDataURL();

export function syncWebcams(map: MlMap, on: boolean, cams: Webcam[]) {
  if (on && cams.length) {
    const data = { type: 'FeatureCollection', features: cams.map((c, i) => ({ type: 'Feature', properties: { i, foto: c.img ? 1 : 0 }, geometry: { type: 'Point', coordinates: [c.lo, c.la] } })) } as any;
    const src = map.getSource(SRC) as GeoJSONSource | undefined;
    if (!src) map.addSource(SRC, { type: 'geojson', data, cluster: true, clusterMaxZoom: 11, clusterRadius: 38 });
    else if ((src as any).__cams !== cams) src.setData(data);
    (map.getSource(SRC) as any).__cams = cams;
    for (const full of [true, false]) if (!map.hasImage(`webcam-${full}`)) map.addImage(`webcam-${full}`, icon(full), { pixelRatio: 3 });
    if (!map.getLayer(ICON)) {
      const font = map.getLayer('label-peak') ? map.getLayoutProperty('label-peak', 'text-font') : undefined;
      map.addLayer({ id: GROUP, type: 'circle', source: SRC, filter: ['has', 'point_count'], paint: { 'circle-radius': ['step', ['get', 'point_count'], 12, 10, 15, 40, 18], 'circle-color': '#0f766e', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
      map.addLayer({ id: COUNT, type: 'symbol', source: SRC, filter: ['has', 'point_count'], layout: { 'text-field': ['to-string', ['get', 'point_count']], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true, ...(font ? { 'text-font': font as any } : {}) }, paint: { 'text-color': '#ffffff' } });
      map.addLayer({ id: ICON, type: 'symbol', source: SRC, filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['case', ['==', ['get', 'foto'], 1], 'webcam-true', 'webcam-false'], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'foto'] } });
    }
  }
  // Sotto i nomi di cime e paesi, e senza occupare posto: prima un'icona vicina faceva sparire il nome (es. «Canazei»).
  // Dopo un cambio di stile i livelli dell'app finiscono in cima: si rimettono al loro posto.
  const below = map.getLayer('label-peak') ? 'label-peak' : undefined;
  for (const id of [GROUP, COUNT, ICON]) {
    if (!map.getLayer(id)) continue;
    if (below) map.moveLayer(id, below);
    map.setLayoutProperty(id, 'visibility', on && cams.length ? 'visible' : 'none');
  }
}

/** Webcam sotto il dito (prima quelle con la foto). Un gruppo si apre avvicinando la mappa. null = niente qui. */
export function webcamsAt(map: MlMap, pt: { x: number; y: number }, cams: Webcam[]): Webcam[] | null {
  if (!map.getLayer(ICON) || map.getLayoutProperty(ICON, 'visibility') === 'none') return null;
  const hits = map.queryRenderedFeatures([[pt.x - 14, pt.y - 14], [pt.x + 14, pt.y + 14]], { layers: [GROUP, ICON] });
  if (!hits.length) return null;
  const single = [...new Set(hits.filter(f => f.layer.id === ICON).map(f => f.properties.i as number))].map(i => cams[i]).filter(Boolean);
  if (single.length) return single.sort((a, b) => Number(!!b.img) - Number(!!a.img));
  const center = (hits[0].geometry as any).coordinates;
  void (map.getSource(SRC) as GeoJSONSource).getClusterExpansionZoom(hits[0].properties.cluster_id)
    .then(zoom => map.easeTo({ center, zoom: Math.min(zoom + 0.3, 14), duration: 400 })).catch(() => {});
  return [];
}

export function WebcamCard({ cams, onClose }: { cams: Webcam[]; onClose: () => void }) {
  const online = useOnline();
  const [at, setAt] = useState(0);
  const [photo, setPhoto] = useState<WebcamPhoto | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const cam = cams[at] ?? cams[0];
  useEffect(() => { setAt(0); }, [cams]);
  useEffect(() => {
    let alive = true;
    setPhoto(null); setFailed(false);
    // Il sito può riscrivere il file proprio mentre lo si legge: un secondo tentativo dopo poco
    const load = () => loadWebcamPhoto(cam).then(async p => { const i = new Image(); i.src = p.src; await i.decode(); return p; });
    if (cam.img) load().catch(async () => { await new Promise(r => setTimeout(r, 2000)); if (!alive) throw new Error('chiusa'); return load(); })
      .then(p => { if (alive) setPhoto(p); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [cam, again]);
  const age = photo && photoAge(cam, photo.taken);
  const image = photo && (
    <img src={photo.src} alt={`Webcam ${cam.nome}`} onError={() => { setPhoto(null); setFailed(true); }}
      // Le panoramiche larghe si scorrono con il dito, partendo dal centro
      onLoad={e => { const i = e.currentTarget, wide = i.naturalWidth > i.naturalHeight * 2.2; i.className = wide ? 'h-56 w-auto max-w-none' : 'max-h-[45vh] w-full object-contain'; const b = box.current; if (b) b.scrollLeft = wide ? (b.scrollWidth - b.clientWidth) / 2 : 0; }}
      className="max-h-[45vh] w-full object-contain" />
  );
  return (
    // Un po' più larga dei pulsanti della mappa (10 px dal bordo): li copre invece di lasciarli spuntare ai lati (25/12/2026)
    <div role="dialog" aria-label={`Webcam ${cam.nome}`} data-webcam-card className="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+8px)] z-[4500] mx-auto sm:max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-4 text-zinc-100 shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <h3 className={`${PANEL_TITLE} min-w-0 leading-snug`}><span>{cam.nome}{cam.quota ? <span className="font-normal text-zinc-400"> · {cam.quota} m</span> : null}</span></h3>
        <CloseButton label="Chiudi webcam" onClick={onClose} className="-m-3" />
      </div>
      {cam.img ? (
        <div ref={box} className="mt-3 flex min-h-40 items-center overflow-x-auto rounded-xl bg-black">
          {/* Toccando la foto si apre il sito: è la condizione di foto-webcam.eu per mostrarla */}
          {image ? (cam.pagina && online ? <a href={cam.pagina} target="_blank" rel="noopener noreferrer" className="block w-full">{image}</a> : image)
            : <p className="w-full p-4 text-center text-xs text-zinc-400">{failed ? 'La webcam non risponde. Serve la rete; se c’è, riprova tra poco.' : 'Carico la foto...'}</p>}
        </div>
      ) : <p className="mt-3 text-xs leading-snug text-zinc-300">Questa webcam si guarda solo sul suo sito.</p>}
      {age && <p className={`mt-2 text-xs ${age.old ? 'text-amber-300' : 'text-zinc-200'}`}>{age.text}</p>}
      <p className="mt-1 text-[11px] text-zinc-400">Webcam di {cam.credito}</p>
      <div className="mt-3 flex items-center gap-2 text-xs font-semibold">
        {cams.length > 1 && (
          <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-800">
            <button type="button" aria-label="Webcam precedente" onClick={() => setAt((at + cams.length - 1) % cams.length)} className="flex touch h-9 w-11 items-center justify-center"><ChevronLeft className="h-5 w-5" /></button>
            <span>{at + 1} di {cams.length}</span>
            <button type="button" aria-label="Webcam successiva" onClick={() => setAt((at + 1) % cams.length)} className="flex touch h-9 w-11 items-center justify-center"><ChevronRight className="h-5 w-5" /></button>
          </div>
        )}
        {cam.img && <button type="button" aria-label="Aggiorna la foto" onClick={() => setAgain(n => n + 1)} className="flex touch-all h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800"><RefreshCw className="h-4 w-4" /></button>}
        {cam.pagina && <SiteLink href={cam.pagina} className="flex touch min-h-9 flex-1 flex-wrap content-center items-center justify-center gap-x-2 rounded-xl border border-zinc-700 bg-zinc-800 px-2 py-1.5"><ExternalLink className="h-4 w-4 shrink-0" /> Apri il sito</SiteLink>}
      </div>
    </div>
  );
}

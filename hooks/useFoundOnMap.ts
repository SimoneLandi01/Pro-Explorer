// Una categoria cercata mostrata tutta sulla mappa: «bagni», «farmacie», ma anche «rifugi» (richiesta 49).
import { useEffect, useRef, useState, type RefObject } from 'react';
import * as maplibregl from 'maplibre-gl';
import { featureAt, featureCollection, OVERLAY, setOverlayData } from '../services/mainMap.ts';
import { kindImage, loadKindImages } from '../services/mapImages.ts';
import type { POI } from '../types.ts';
import { listKind } from '../utils/placeKind.ts';

/** pois: dal più vicino a chi cerca. kind: il simbolo della categoria */
export interface Found { label: string; kind: string; pois: POI[] }
/** Quanti dei più vicini stanno di sicuro nell'inquadratura */
const IN_VIEW = 5;

export function useFoundOnMap(mapRef: RefObject<maplibregl.Map | null>, ready: boolean, styleEpoch: number) {
  const [found, setFound] = useState<Found | null>(null);
  const byId = useRef(new Map<string, POI>());
  useEffect(() => {
    byId.current = new Map((found?.pois ?? []).map((p): [string, POI] => [p.id, p]));
    const map = mapRef.current;
    if (!map || !ready) return;
    let off = false;
    const kinds = new Map<string, string>((found?.pois ?? []).map((p): [string, string] => [p.id, listKind(p)]));
    void loadKindImages(map, [...new Set(kinds.values())]).catch(() => undefined).then(() => {
      if (off) return;
      setOverlayData(map, OVERLAY.found, featureCollection((found?.pois ?? []).map((p, order) => ({
        type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
        properties: { id: p.id, image: kindImage(kinds.get(p.id)!), order, name: p.name === p.categoryLabel ? '' : p.name },
      }))));
    });
    return () => { off = true; };
  }, [found, ready, styleEpoch]);

  const show = (f: Found, from: { lat: number; lng: number }) => {
    setFound(f);
    const map = mapRef.current;
    if (!map || !f.pois.length) return;
    const box = new maplibregl.LngLatBounds([from.lng, from.lat], [from.lng, from.lat]);
    f.pois.slice(0, IN_VIEW).forEach(p => box.extend([p.coordinates.lng, p.coordinates.lat]));
    // Dopo che la ricerca e la tastiera si sono chiuse: prima l'altezza della mappa sarebbe sbagliata
    window.setTimeout(() => map.fitBounds(box, { padding: { top: 110, bottom: 110, left: 60, right: 60 }, maxZoom: 15, duration: 500 }), 450);
  };
  /** Il posto cercato sotto il dito */
  const at = (point: { x: number; y: number }): POI | null => {
    const map = mapRef.current, id = map && byId.current.size ? featureAt(map, point as maplibregl.Point, ['ov-found'], 14)?.properties?.id : null;
    return (id && byId.current.get(id)) || null;
  };
  return { found, show, clear: () => setFound(null), at };
}

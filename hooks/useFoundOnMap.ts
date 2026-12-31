// Una categoria cercata mostrata sulla mappa: «bagni», «farmacie», ma anche «rifugi» (richiesta 49). Si vedono i posti della mappa
// visibile e cambiano spostandola: cercare una categoria è come cercare la sua icona (proprietario, 31/12/2026).
import { useEffect, useRef, useState, type RefObject } from 'react';
import * as maplibregl from 'maplibre-gl';
import { featureAt, featureCollection, OVERLAY, setOverlayData } from '../services/mainMap.ts';
import { type Box, inBox, type KindView, screenAt } from '../services/kindPlaces.ts';
import { kindImage, loadKindImages } from '../services/mapImages.ts';
import type { POI } from '../types.ts';
import { listKind } from '../utils/placeKind.ts';

/** near: i più vicini a chi cerca. kind: il simbolo della categoria. inside: tutti quelli di un riquadro */
export interface Found { label: string; kind: string; near: POI[]; inside: (box: Box) => Promise<KindView | null> }
/** La parte di mappa che si vede */
export const viewBox = (map: maplibregl.Map | null | undefined): Box | null => {
  if (!map) return null;
  const b = map.getBounds(), box: Box = { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, bearing = map.getBearing(), pitch = map.getPitch();
  if (!bearing && !pitch) return box;
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return { ...box, at: screenAt({ ...map.getCenter(), zoom: map.getZoom(), bearing, pitch, fov: map.getVerticalFieldOfView(), width, height }) };
};
/** Quanti dei più vicini stanno di sicuro nell'inquadratura */
const IN_VIEW = 5;

export function useFoundOnMap(mapRef: RefObject<maplibregl.Map | null>, ready: boolean, styleEpoch: number) {
  const [found, setFound] = useState<Found | null>(null);
  const byId = useRef(new Map<string, POI>());
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let turn = 0;
    const draw = async (pois: POI[], mine: number) => {
      const kinds = new Map<string, string>(pois.map((p): [string, string] => [p.id, listKind(p)]));
      await loadKindImages(map, [...new Set(kinds.values())]).catch(() => undefined);
      if (mine !== turn) return;
      byId.current = new Map(pois.map((p): [string, POI] => [p.id, p]));
      setOverlayData(map, OVERLAY.found, featureCollection(pois.map((p, order) => ({
        type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.coordinates.lng, p.coordinates.lat] },
        properties: { id: p.id, image: kindImage(kinds.get(p.id)!), order, name: p.name === p.categoryLabel ? '' : p.name },
      }))));
    };
    // Ogni spostamento supera quello prima: una risposta in ritardo non rimette i posti di dove si era
    const load = async () => {
      const mine = ++turn, box = found && viewBox(map), view = box ? await found.inside(box).catch(() => null) : null;
      if (mine === turn) await draw(view?.pois ?? [], mine);
    };
    void load();
    if (found) map.on('moveend', load);
    return () => { turn = -1; map.off('moveend', load); };
  }, [found, ready, styleEpoch]);

  const show = (f: Found, from: { lat: number; lng: number }) => {
    setFound(f);
    const map = mapRef.current;
    // Se nella mappa visibile ce n'è già qualcuno si resta lì; se no si va dai più vicini
    const seen = viewBox(map);
    if (!map || !f.near.length || (seen && f.near.some(p => inBox(seen, p.coordinates)))) return;
    const box = new maplibregl.LngLatBounds([from.lng, from.lat], [from.lng, from.lat]);
    f.near.slice(0, IN_VIEW).forEach(p => box.extend([p.coordinates.lng, p.coordinates.lat]));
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

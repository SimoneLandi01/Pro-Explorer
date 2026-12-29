// Zona inquadrata dalla mappa: le quattro coordinate agli angoli dello schermo.
// getBounds non basta: con la mappa ruotata o inclinata è un riquadro più grande di quello che si vede.
// Il conto è sul piano, non con map.unproject: in 3D quello si ferma alla prima montagna e taglierebbe la valle dietro.
import type { Map as MapLibreMap } from 'maplibre-gl';

type LatLng = { lat: number; lng: number };
export type MapView = LatLng[];
type Camera = Pick<MapLibreMap, 'getContainer' | 'getCenter' | 'getZoom' | 'getBearing' | 'getPitch' | 'getVerticalFieldOfView'>;
const RAD = Math.PI / 180;

export function mapView(map: Camera | null): MapView | null {
  if (!map) return null;
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  if (!w || !h) return null;
  const pitch = map.getPitch() * RAD, bearing = map.getBearing() * RAD, world = 512 * 2 ** map.getZoom(), center = map.getCenter();
  const camera = h / 2 / Math.tan((map.getVerticalFieldOfView() * RAD) / 2); // distanza dal centro, in pixel
  const x0 = (center.lng + 180) / 360, y0 = 0.5 - Math.log(Math.tan(Math.PI / 4 + (center.lat * RAD) / 2)) / (2 * Math.PI);
  /** Dallo schermo (pixel a destra e sopra il centro) al terreno */
  const ground = (right: number, up: number): LatLng => {
    const ahead = (up * camera) / (camera * Math.cos(pitch) - up * Math.sin(pitch)), side = right * (1 + (ahead * Math.sin(pitch)) / camera);
    const x = x0 + (side * Math.cos(bearing) + ahead * Math.sin(bearing)) / world, y = y0 - (ahead * Math.cos(bearing) - side * Math.sin(bearing)) / world;
    return { lat: (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD, lng: x * 360 - 180 };
  };
  // Mappa molto inclinata: in alto c'è il cielo, si parte da sotto l'orizzonte
  const top = pitch > 0 ? Math.min(h / 2, (0.8 * camera) / Math.tan(pitch)) : h / 2;
  return [ground(-w / 2, top), ground(w / 2, top), ground(w / 2, -h / 2), ground(-w / 2, -h / 2)];
}

/** Il punto sta dentro la zona inquadrata? (quadrilatero convesso: sempre dalla stessa parte dei lati) */
export function inView(view: MapView, p: LatLng): boolean {
  let side = 0;
  return view.every((a, i) => {
    const b = view[(i + 1) % view.length];
    const s = Math.sign((b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng));
    if (!s) return true;
    side ||= s;
    return s === side;
  });
}

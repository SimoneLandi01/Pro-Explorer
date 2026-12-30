// Cime, passi, rifugi, bivacchi e acqua lungo un percorso del pianificatore: gli stessi punti della scheda GPX.
import { useEffect, useMemo, useState } from 'react';
import type { ComputedTourRoute } from '../services/osmService.ts';
import { candidatesNear, placesAlong, type ProfilePlace } from '../services/profilePlaces.ts';
import type { POI } from '../types.ts';

const NONE: ProfilePlace[] = [];
/** Quote non note: NaN, mai uno zero che sembra vero */
export const useRoutePoints = (route: ComputedTourRoute | null | undefined) =>
  useMemo(() => (!route ? [] : route.profileUnknown ? route.points.map(p => ({ ...p, ele: NaN })) : route.points), [route]);

export function useRoutePlaces(points: { lat: number; lng: number; ele: number; dist: number }[], pois: POI[]): ProfilePlace[] {
  const [found, setFound] = useState<{ points: unknown; places: ProfilePlace[] }>({ points: null, places: NONE });
  useEffect(() => {
    if (points.length < 2) return;
    let stale = false;
    candidatesNear(points, pois).then(near => { if (!stale) setFound({ points, places: placesAlong(points, near) }); })
      .catch(err => console.warn('Punti lungo il percorso:', err));
    return () => { stale = true; };
  }, [points, pois]);
  // I punti del percorso di prima starebbero ai chilometri sbagliati
  return found.points === points ? found.places : NONE;
}

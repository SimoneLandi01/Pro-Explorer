// Pendenza, versante e quota di un punto dal rilievo. null: niente da guardare.
import { useEffect, useState } from 'react';
import { ASPECT_LABELS } from '../services/avalancheService.ts';
import { sampleTerrainAt, type TerrainSample } from '../services/contourLayer.ts';

export function useTerrain(at: { lat: number; lng: number } | null): { terrain: TerrainSample | null; loading: boolean } {
  const [got, setGot] = useState<{ key: string; terrain: TerrainSample | null } | null>(null);
  const key = at ? `${at.lat},${at.lng}` : '';
  useEffect(() => {
    if (!at) return;
    let live = true;
    sampleTerrainAt(at.lat, at.lng).catch(() => null).then(terrain => { if (live) setGot({ key, terrain }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { terrain: got?.key === key ? got.terrain : null, loading: !!at && got?.key !== key };
}

export const slopeText = (t: TerrainSample) => `Pendio di ${t.slopeDeg}°${t.aspect ? `, esposto a ${ASPECT_LABELS[t.aspect]}` : ', quasi piano'}`;

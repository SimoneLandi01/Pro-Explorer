// Tratti di un percorso su pendii ripidi con quota ed esposizione indicate dal bollettino (richiesta 63).
import {
  type BulletinSet, type DangerLevel, type MicroRegionBulletin, type MicroRegionFeature, checkSlopeAgainstBulletin, findMicroRegionId, isBulletinExpired,
} from './avalancheService.ts';
import type { TerrainSample } from './contourLayer.ts';

export interface RoutePoint { lat: number; lng: number; dist: number }
export interface CriticalStretch { fromKm: number; toKm: number; maxSlope: number; danger: DangerLevel; problems: string[]; at: { lat: number; lng: number } }
export interface RouteCheck {
  stretches: CriticalStretch[];
  /** Grado più alto alla quota del percorso */
  danger: DangerLevel;
  /** Chilometri senza un bollettino che valga all'ora del passaggio */
  noBulletinKm: number;
  /** Chilometri dove manca il rilievo: lì la pendenza non si sa */
  noTerrainKm: number;
  totalKm: number;
}

/** Il rilievo ha un dato ogni 15-30 metri: passi più fitti non direbbero altro */
const STEP_KM = 0.03;
/** Due tratti così vicini sono lo stesso pendio */
const JOIN_KM = 0.15;

/** Un punto ogni 30 metri, anche dove la linea ne ha pochi */
export function spread(points: RoutePoint[], step = STEP_KM): RoutePoint[] {
  const out: RoutePoint[] = [], total = points.at(-1)?.dist ?? 0;
  for (let km = 0, i = 0; km <= total && points.length > 1; km += step) {
    while (i < points.length - 2 && points[i + 1].dist < km) i++;
    const a = points[i], b = points[i + 1], t = b.dist > a.dist ? Math.min(1, Math.max(0, (km - a.dist) / (b.dist - a.dist))) : 0;
    out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, dist: km });
  }
  return out;
}

/** Il bollettino che vale in quel momento; null se non è ancora uscito o è scaduto */
export const bulletinAt = (set: BulletinSet | null, zoneId: string, when: Date): MicroRegionBulletin | null =>
  set?.byRegion[zoneId]?.find(b => Date.parse(b.validFrom) <= when.getTime() && Date.parse(b.validTo) > when.getTime() && !isBulletinExpired(b)) ?? null;

export async function checkRoute(
  points: RoutePoint[], set: BulletinSet | null, regions: MicroRegionFeature[], whenAt: (km: number) => Date,
  terrainAt: (lat: number, lng: number) => Promise<TerrainSample | null>,
): Promise<RouteCheck> {
  const line = spread(points), out: RouteCheck = { stretches: [], danger: 0, noBulletinKm: 0, noTerrainKm: 0, totalKm: points.at(-1)?.dist ?? 0 };
  let zone: MicroRegionFeature | undefined;
  // A gruppi: le tessere del rilievo restano in memoria, ma non si fanno mille richieste insieme
  for (let i = 0; i < line.length; i += 50) {
    const part = line.slice(i, i + 50), terrain = await Promise.all(part.map(p => terrainAt(p.lat, p.lng).catch(() => null)));
    part.forEach((p, k) => {
      // Quasi sempre è la zona del punto prima
      const id = (zone && findMicroRegionId([zone], p.lat, p.lng)) || findMicroRegionId(regions, p.lat, p.lng);
      zone = id ? regions.find(r => r.properties.id === id) : undefined;
      const b = id ? bulletinAt(set, id, whenAt(p.dist)) : null, t = terrain[k];
      if (!b) { out.noBulletinKm += STEP_KM; return; }
      if (!t) { out.noTerrainKm += STEP_KM; return; }
      const c = checkSlopeAgainstBulletin(b, t);
      if (c.danger > out.danger) out.danger = c.danger;
      if (t.slopeDeg < 30 || !c.matchingProblems.length) return;
      const types = c.matchingProblems.map(x => x.type), last = out.stretches.at(-1), end = Math.min(p.dist + STEP_KM, out.totalKm);
      if (last && p.dist - last.toKm <= JOIN_KM) {
        last.toKm = end;
        if (c.danger > last.danger) last.danger = c.danger;
        if (t.slopeDeg > last.maxSlope) { last.maxSlope = t.slopeDeg; last.at = { lat: p.lat, lng: p.lng }; }
        for (const x of types) if (!last.problems.includes(x)) last.problems.push(x);
      } else out.stretches.push({ fromKm: p.dist, toKm: end, maxSlope: t.slopeDeg, danger: c.danger, problems: [...new Set(types)], at: { lat: p.lat, lng: p.lng } });
    });
  }
  return out;
}

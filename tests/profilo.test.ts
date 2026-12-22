import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { profileData, SLOPE_BANDS, slopeBand } from '../services/elevationProfile';

/** Un punto ogni 10 m, con la pendenza data (in %) per ogni tratto di 1 km. */
const ramp = (...grades: number[]) => {
  const pts = [{ lat: 46, lng: 11, dist: 0, ele: 1000 }];
  for (const g of grades) for (let i = 0; i < 100; i++) {
    const p = pts[pts.length - 1];
    pts.push({ lat: 46, lng: 11, dist: p.dist + 0.01, ele: p.ele + g / 10 });
  }
  return pts;
};

describe('profilo altimetrico', () => {
  it('soglie 10/20/30%, uguali in salita e in discesa', () => {
    expect([0, 9.9, 10, 19.9, 20, 29.9, 30, 80].map(slopeBand)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect([-15, -35].map(slopeBand)).toEqual([1, 3]);
  });

  it('divide il percorso in tratti e somma i chilometri per classe', () => {
    const d = profileData(ramp(5, 15, -25, 40), 3600)!;
    expect([...new Set(d.runs.map(r => r.band))].sort()).toEqual([0, 1, 2, 3]);
    d.pct.forEach(p => expect(Math.abs(p - 25)).toBeLessThanOrEqual(5));
    expect(d.runs[0].from).toBe(0);
    d.runs.slice(1).forEach((r, i) => expect(r.from).toBe(d.runs[i].to));
    expect(d.secs[d.secs.length - 1]).toBeCloseTo(3600, 3);
  });

  it('con le ore registrate usa quelle', () => {
    const pts = ramp(5).map((p, i) => ({ ...p, time: 1e12 + i * 2000 }));
    expect(profileData(pts, 9999)!.secs[50]).toBe(100);
  });

  it('un solo profilo in tutta l\'app: nessun altro file disegna classi di pendenza', () => {
    const files = ['App.tsx', ...readdirSync('components').filter(f => /Panel|Bar|Profile/.test(f)).map(f => `components/${f}`)];
    const users = files.filter(f => readFileSync(f, 'utf8').includes('<RouteProfile'));
    expect(users.sort()).toEqual(['components/DrawRouteBar.tsx', 'components/TourPlannerPanel.tsx', 'components/TrackPanel.tsx']);
    for (const f of files) if (!f.endsWith('RouteProfile.tsx')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/slopeGrad|gradeColor\(|getSlopeBand/);
    expect(SLOPE_BANDS).toHaveLength(4);
  });
});

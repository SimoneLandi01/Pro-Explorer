// Confini delle microzone dei bollettini valanghe (EAWS, licenza CC0) per la zona dell'app.
// Scarica i GeoJSON ufficiali, tiene le zone nel riquadro, semplifica i bordi (~100 m) e scrive
// public/data/avalanche-regions.json. Uso: npm run data:avalanche
import fs from 'node:fs/promises';

const REGIONS = ['IT-32-TN', 'IT-32-BZ', 'IT-34', 'IT-25', 'IT-36'];
const BBOX = [10.25, 44.75, 13.25, 47.25]; // come i dati POI e la mappa offline
const TOLERANCE = 0.001; // gradi, ~100 m
const OUT = new URL('../public/data/avalanche-regions.json', import.meta.url);

const sqSegDist = (p, a, b) => {
  let [x, y] = a;
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx || dy) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) [x, y] = b;
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
};
const simplify = (pts, tol) => {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = sqSegDist(pts[i], pts[s], pts[e]);
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol * tol) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const round = p => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4];
const bboxOf = coords => {
  const b = [180, 90, -180, -90];
  for (const poly of coords) for (const ring of poly) for (const [x, y] of ring) {
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
  }
  return b;
};

const features = [];
for (const r of REGIONS) {
  const url = `https://regions.avalanches.org/micro-regions/${r}_micro-regions.geojson.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const fc = await res.json();
  for (const f of fc.features) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const b = bboxOf(polys);
    if (b[2] < BBOX[0] || b[0] > BBOX[2] || b[3] < BBOX[1] || b[1] > BBOX[3]) continue;
    const out = polys
      .map(poly => poly.map(ring => simplify(ring, TOLERANCE).map(round)).filter(ring => ring.length >= 4))
      .filter(poly => poly.length);
    features.push({ type: 'Feature', properties: { id: f.properties.id }, geometry: { type: 'MultiPolygon', coordinates: out } });
  }
  console.log(r, 'ok');
}
features.sort((a, b) => a.properties.id.localeCompare(b.properties.id));
const data = {
  type: 'FeatureCollection',
  source: 'EAWS micro-regions, regions.avalanches.org (CC0)',
  generatedAt: new Date().toISOString(),
  features,
};
await fs.writeFile(OUT, JSON.stringify(data));
console.log(`Scritte ${features.length} microzone in ${OUT.pathname} (${Math.round((await fs.stat(OUT)).size / 1024)} KB)`);

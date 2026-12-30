// Confini veri di regioni e province dal file OpenStreetMap, semplificati a circa 100 m (richiesta 47: Montagna divisa per zone).
// Uso: node maps-build/confini.mjs maps-build/data/nord-est-latest.osm.pbf maps-build/out/confini.json
import fs from 'node:fs';
import { readOsm } from './pbf.mjs';
const [pbf, out] = process.argv.slice(2);
const rules = [{ type: 'relation', key: 'admin_level', values: ['6'] }];
const { ways, routes, nodes } = await readOsm(pbf, rules, rs => rs.filter(r => r.tags.boundary === 'administrative' && r.tags.name));

/** Le vie di un confine sono pezzi sparsi: si attaccano per gli estremi finché l'anello si chiude */
const rings = rel => {
  const parts = rel.members.filter(m => m.type === 'way' && m.role !== 'inner').map(m => ways.get(m.ref)?.refs).filter(Boolean).map(r => [...r]), done = [];
  while (parts.length) {
    const ring = parts.pop();
    for (let grew = true; grew && ring[0] !== ring.at(-1);) {
      grew = false;
      const i = parts.findIndex(p => p[0] === ring.at(-1) || p.at(-1) === ring.at(-1));
      if (i >= 0) { const p = parts.splice(i, 1)[0]; ring.push(...(p[0] === ring.at(-1) ? p : p.reverse()).slice(1)); grew = true; }
    }
    done.push({ closed: ring[0] === ring.at(-1), pts: ring.map(n => nodes.get(n)).filter(Boolean) });
  }
  return done;
};
/** Douglas-Peucker, tolleranza in gradi */
const thin = (pts, tol) => {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
    let best = tol, at = 0;
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay); if (d > best) { best = d; at = i; } }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const zones = {};
for (const r of routes) {
  const all = rings(r), ok = all.filter(x => x.closed && x.pts.length > 3);
  if (!ok.length) { console.log('non chiuso:', r.tags.name, all.length, 'pezzi'); continue; }
  zones[r.tags.name] = ok.map(x => thin(x.pts, 0.001).map(p => p.map(v => +v.toFixed(5))));
  console.log(r.tags.name, r.tags['ISO3166-2'] ?? r.tags.ref ?? '', zones[r.tags.name].map(x => x.length).join('+'), all.length > ok.length ? `(${all.length - ok.length} pezzi aperti)` : '');
}
fs.writeFileSync(out, JSON.stringify(zones));

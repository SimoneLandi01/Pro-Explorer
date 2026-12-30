// Zone della mappa Montagna (richiesta 47): quali byte dei file pubblicati servono a ogni zona. Scrive services/mapZones.json.
// Nessun file nuovo da pubblicare: il telefono scarica quei tratti dagli stessi file. Rilanciarlo ogni volta che esce una mappa o un rilievo nuovo:
//   node maps-build/confini.mjs maps-build/data/nord-est-latest.osm.pbf maps-build/out/confini.json   (15 secondi)
//   npm run maps:zone
import fs from 'node:fs';
import { PMTiles, tileIdToZxy } from 'pmtiles';

const [vector, terrain] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(new URL('./out/confini.json', import.meta.url), 'utf8'));
const ZONES = { bz: ['Bolzano - Bozen'], tn: ['Provincia di Trento'], bl: ['Belluno'], vn: ['Verona', 'Vicenza', 'Treviso'] };
/** Fino a qui tutta la mappa sta in ogni zona: pesa 3 MB e la vista d'insieme non ha buchi */
const WHOLE = 9;
/** Riquadri (1,7 km) oltre il confine: un giro vicino al bordo non resta senza mappa */
const MARGIN = 1;
/** Due tratti vicini diventano uno: costa meno scaricare il buco che fare un'altra richiesta */
const GAP = 65536;
/** pmtiles legge sempre così l'inizio del file */
const HEAD = 16384;

const N = 2 ** 14, X = lon => (lon + 180) / 360 * N, Y = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N;
const inside = (rings, x, y) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };

/** Riquadri dello zoom 14 che toccano la zona, più il margine, e tutti quelli che li contengono agli zoom sotto */
const tilesOf = names => {
  const rings = names.flatMap(n => C[n] ?? (() => { throw new Error(`confine mancante: ${n}`); })()).map(r => r.map(([lon, lat]) => [X(lon), Y(lat)]));
  const xs = rings.flat().map(p => p[0]), ys = rings.flat().map(p => p[1]), base = [], set = new Set();
  for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) if (inside(rings, x + .5, y + .5)) base.push([x, y]);
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    const [ax, ay] = r[i - 1], [bx, by] = r[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4) || 1;
    for (let k = 0; k <= n; k++) base.push([Math.floor(ax + (bx - ax) * k / n), Math.floor(ay + (by - ay) * k / n)]);
  }
  for (const [x, y] of base) for (let i = -MARGIN; i <= MARGIN; i++) for (let j = -MARGIN; j <= MARGIN; j++) for (let z = 14; z > WHOLE; z--) set.add(`${z}/${(x + i) >> (14 - z)}/${(y + j) >> (14 - z)}`);
  return set;
};

const sets = Object.fromEntries(Object.entries(ZONES).map(([id, names]) => [id, tilesOf(names)])), out = {};
const MB = n => (n / 1048576).toFixed(0);
for (const [kind, file] of Object.entries({ vector, terrain })) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  const src = { getKey: () => file, getBytes: async (o, l) => { const b = Buffer.alloc(l); fs.readSync(fd, b, 0, l, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; } };
  const pm = new PMTiles(src), h = await pm.getHeader(), tiles = [];
  const walk = async (o, l) => { for (const e of await pm.cache.getDirectory(src, o, l, h)) if (e.runLength === 0) await walk(h.leafDirectoryOffset + e.offset, e.length); else for (let i = 0; i < e.runLength; i++) { const [z, x, y] = tileIdToZxy(e.tileId + i); tiles.push([z, `${z}/${x}/${y}`, h.tileDataOffset + e.offset, e.length]); } };
  await walk(h.rootDirectoryOffset, h.rootDirectoryLength);
  // Intestazione, indice e metadati: stanno prima o dopo le tessere, secondo chi ha scritto il file
  const index = [['inizio', 0, HEAD], ['indice', h.rootDirectoryOffset, h.rootDirectoryLength], ['foglie', h.leafDirectoryOffset, h.leafDirectoryLength ?? 0], ['metadati', h.jsonMetadataOffset, h.jsonMetadataLength]].map(([k, o, l]) => [0, k, o, l]);
  out[kind] = { size, zones: {} };
  for (const [id, set] of Object.entries(sets)) {
    const mine = [...index, ...tiles.filter(([z, k]) => z <= WHOLE || set.has(k))].sort((a, b) => a[2] - b[2]), ranges = [];
    for (const [, , o, l] of mine) {
      const last = ranges.at(-1), end = last ? last[0] + last[1] : -Infinity;
      if (o - end <= GAP) last[1] = Math.max(end, o + l) - last[0]; else ranges.push([o, l]);
    }
    // Controllo: ogni tessera della zona sta tutta dentro un tratto
    for (const [, k, o, l] of mine) if (!ranges.some(([a, n]) => o >= a && o + l <= a + n)) throw new Error(`tessera ${k} fuori dai tratti di ${id}`);
    out[kind].zones[id] = ranges;
    console.log(kind, id, `${mine.length - index.length} tessere, ${ranges.length} tratti, ${MB(ranges.reduce((s, r) => s + r[1], 0))} MB`);
  }
  fs.closeSync(fd);
}
fs.writeFileSync(new URL('../services/mapZones.json', import.meta.url), JSON.stringify(out) + '\n');

// Quanto pesa una zona della mappa e in quanti pezzi contigui sta dentro il file pubblicato (richiesta 47).
// Uso: node maps-build/misura-zone.mjs mappa=maps-build/out/sentieri/montagna-nordest.pmtiles rilievo=maps-build/out/rilievo/rilievo-nordest.pmtiles
import fs from 'node:fs';
import { PMTiles, tileIdToZxy } from 'pmtiles';
// Riquadri approssimati, non i confini veri: si sovrappongono
const Z = { 'Alto Adige': [10.38, 46.22, 12.48, 47.1], Trentino: [10.45, 45.67, 11.97, 46.54], Belluno: [11.67, 45.85, 12.75, 46.68] };
for (const [name, file] of process.argv.slice(2).map(a => a.split('='))) {
  const fd = fs.openSync(file, 'r'), src = { getKey: () => file, getBytes: async (o, l) => { const b = Buffer.alloc(l); fs.readSync(fd, b, 0, l, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; } };
  const pm = new PMTiles(src), h = await pm.getHeader(), tiles = [];
  const walk = async (o, l) => { for (const e of await pm.cache.getDirectory(src, o, l, h)) if (e.runLength === 0) await walk(h.leafDirectoryOffset + e.offset, e.length); else { const [z, x, y] = tileIdToZxy(e.tileId); tiles.push([z, x, y, h.tileDataOffset + e.offset, e.length]); } };
  await walk(h.rootDirectoryOffset, h.rootDirectoryLength);
  console.log(name, 'zoom', h.minZoom, h.maxZoom, tiles.length, 'tessere, in ordine:', h.clustered, 'indice', ((h.rootDirectoryLength + h.leafDirectoryLength) / 1048576).toFixed(2), 'MB');
  for (const [zn, b] of Object.entries(Z)) for (const maxZ of name === 'rilievo' ? [12, 13, 14] : [h.maxZoom]) {
    const X = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), Y = (lat, z) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
    const mine = tiles.filter(([z, x, y]) => z <= maxZ && (z <= 9 || (x >= X(b[0], z) && x <= X(b[2], z) && y >= Y(b[3], z) && y <= Y(b[1], z)))).sort((a, c) => a[3] - c[3]);
    const net = mine.reduce((s, t) => s + t[4], 0); const out = [];
    for (const gap of [0, 65536, 524288]) { let n = 0, bytes = 0, end = -1; for (const t of mine) { const e = t[3] + t[4]; if (end >= 0 && t[3] - end <= gap) { if (e > end) { bytes += e - end; end = e; } } else { n++; bytes += t[4]; end = e; } } out.push(`${n} tratti ${(bytes / 1048576).toFixed(0)} MB`); }
    console.log(' ', zn, 'z' + maxZ, (net / 1048576).toFixed(0), 'MB utili | buchi 0 / 64 KB / 512 KB:', out.join(' | '));
  }
}

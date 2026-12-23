// Livello «Copertura del telefono»: stima già calcolata per ogni rete (scripts/antenne/copertura.mjs), dentro l'app.
import type * as maplibregl from 'maplibre-gl';
import { COVERAGE, COVERAGE_CORNERS } from './coverageGrid';
import { readGzip } from './gzip';
import { NETWORKS, type NetworkId } from './signalModel';

const ID = 'ovl-coverage';

/** Dal peggiore al migliore, stessi colori delle tacche nella scheda di un punto. */
export const COVERAGE_COLORS = [
  { label: 'Assente', color: '#3f3f46', alpha: 0.6 },
  { label: 'Molto debole', color: '#f97316', alpha: 0.55 },
  { label: 'Debole', color: '#fbbf24', alpha: 0.5 },
  { label: 'Buono', color: '#34d399', alpha: 0.5 },
] as const;

/** Colori (RGBA) di una rete. Fuori dalla zona dei catasti resta trasparente: lì non si sa. */
export const coveragePixels = (file: Uint8Array, network: NetworkId): Uint8ClampedArray => {
  const n = COVERAGE.cols * COVERAGE.rows, shift = 2 * NETWORKS.findIndex(x => x.id === network);
  const palette = COVERAGE_COLORS.map(({ color, alpha }) => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(Math.round(alpha * 255)));
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) if (file[n + (i >> 3)] & (1 << (i & 7))) out.set(palette[(file[i] >> shift) & 3], i * 4);
  return out;
};

let file: Promise<Uint8Array> | null = null;
let shown: { network: NetworkId; url: string } | null = null;

const imageUrl = async (network: NetworkId): Promise<string> => {
  if (shown?.network === network) return shown.url;
  file ||= readGzip('/data/copertura.dat');
  const data = await file.catch(e => { file = null; throw e; });
  const canvas = new OffscreenCanvas(COVERAGE.cols, COVERAGE.rows);
  canvas.getContext('2d')!.putImageData(new ImageData(coveragePixels(data, network) as Uint8ClampedArray<ArrayBuffer>, COVERAGE.cols), 0, 0);
  const url = URL.createObjectURL(await canvas.convertToBlob({ type: 'image/png' }));
  if (shown) URL.revokeObjectURL(shown.url);
  shown = { network, url };
  return url;
};

let wanted: NetworkId | null = null;

/** Mostra la copertura di una rete, o la toglie (null). Da richiamare quando cambia lo stile della mappa. */
export async function syncCoverage(map: maplibregl.Map, network: NetworkId | null): Promise<void> {
  wanted = network;
  if (!network) {
    if (map.getLayer(ID)) map.removeLayer(ID);
    if (map.getSource(ID)) map.removeSource(ID);
    return;
  }
  const url = await imageUrl(network);
  if (wanted !== network || !map.getStyle()) return; // nel frattempo la scelta è cambiata
  const source = map.getSource(ID) as maplibregl.ImageSource | undefined;
  if (source) { source.updateImage({ url, coordinates: COVERAGE_CORNERS }); return; }
  map.addSource(ID, { type: 'image', url, coordinates: COVERAGE_CORNERS });
  map.addLayer({ id: ID, type: 'raster', source: ID, paint: { 'raster-fade-duration': 0 } }, map.getLayer('ovl-slope') ? 'ovl-slope' : undefined);
}

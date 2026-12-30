// Rilievo (DEM Terrarium) per la mappa principale MapLibre:
// - tessere di pendenza (>30°) ed esposizione dei versanti, disegnate nel telefono e servite
//   alla mappa con i protocolli slope:// e aspect:// (vedi services/mainMap.ts);
// - analisi di un punto (quota, pendenza, esposizione).
// Le quote arrivano dal rilievo salvato nel telefono (PMTiles) o, in mancanza, dalla rete (vedi demOnline.ts).
import { fetchOnlineDem, ONLINE_DEM_MAX_ZOOM } from './demOnline';

const TILE = 256;
const MAX_SOURCE_ZOOM = ONLINE_DEM_MAX_ZOOM;
// Pendenze: al massimo il rilievo a 13 m (zoom 13), vicino ai 10 m delle carte valanghe svizzere. Quello a 6,6 m
// colorerebbe ogni gradino di roccia
const MAX_LOCAL_ZOOM = 13;
const MIN_SOURCE_ZOOM = 10; // sotto c'è la vista generale, che ogni zona salvata contiene per intero
// Dove il rilievo giusto manca si usa al massimo quello di uno zoom sopra (oltre 12 la rete non ne ha). Uno più grossolano
// spiana i pendii e i versanti ripidi sembrerebbero sicuri: meglio non colorare niente
const COARSER = 1;

// Cache in memoria (LRU semplice) dei tasselli DEM decodificati in metri
const demCache = new Map<string, Promise<Float32Array | null>>();
const DEM_CACHE_MAX = 160;

const decodeTerrarium = async (blob: Blob): Promise<Float32Array | null> => {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, TILE, TILE).data;
  const out = new Float32Array(TILE * TILE);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    out[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
  }
  return out;
};

// Rilievo offline (file PMTiles salvato nel telefono, vedi offlineVectorStore.ts).
// Se presente viene letto per primo; la rete resta il ripiego (e dà più dettaglio oltre il suo zoom massimo).
export interface LocalDemSource {
  minZoom: number;
  maxZoom: number;
  getTile: (z: number, x: number, y: number) => Promise<ArrayBuffer | null>;
}
let localDem: LocalDemSource | null = null;

export const setLocalDemSource = (src: LocalDemSource | null) => {
  if (src === localDem) return;
  localDem = src;
  demCache.clear();
};

// Con il rilievo salvato si usa sempre quello: tutte le tessere hanno la stessa risoluzione
// (niente cuciture tra tessere locali e di rete) e non serve la rete. Lo zoom 12 corrisponde
// già alla risoluzione dei dati d'origine (~30 m); oltre si interpola.
const maxSourceZoom = (): number => (localDem ? Math.min(MAX_LOCAL_ZOOM, localDem.maxZoom) : MAX_SOURCE_ZOOM);

const loadDemTile = (z: number, x: number, y: number): Promise<Float32Array | null> => {
  const key = `${z}/${x}/${y}`;
  const hit = demCache.get(key);
  if (hit) return hit;
  const p = (async () => {
    try {
      if (localDem && z >= localDem.minZoom && z <= localDem.maxZoom) {
        const buf = await localDem.getTile(z, x, y).catch(() => null);
        if (buf && buf.byteLength > 0) return await decodeTerrarium(new Blob([buf], { type: 'image/png' }));
      }
      const net = await fetchOnlineDem(z, x, y);
      return net ? await decodeTerrarium(new Blob([net], { type: 'image/png' })) : null;
    } catch {
      return null;
    }
  })();
  demCache.set(key, p);
  if (demCache.size > DEM_CACHE_MAX) {
    const firstKey = demCache.keys().next().value;
    if (firstKey) demCache.delete(firstKey);
  }
  p.then(v => {
    if (!v) demCache.delete(key); // riprova al prossimo passaggio se la rete torna disponibile
  });
  return p;
};


// Ricava una griglia di quote (n+1 x n+1) per il tassello richiesto, anche oltre lo zoom nativo del DEM
export const buildElevationGrid = async (
  z: number,
  x: number,
  y: number,
  n: number
): Promise<Float32Array | null> => {
  const best = Math.min(z, maxSourceZoom());
  for (let sz = best; sz >= Math.max(MIN_SOURCE_ZOOM, best - COARSER); sz--) {
    const d = z - sz;
    const sx = x >> d;
    const sy = y >> d;
    const dem = await loadDemTile(sz, sx, sy);
    if (!dem) continue;

    const scale = 1 << d; // quante volte il tassello sorgente è ingrandito
    const span = TILE / scale; // pixel sorgente coperti dal tassello richiesto
    const ox = (x - (sx << d)) * span;
    const oy = (y - (sy << d)) * span;
    const grid = new Float32Array((n + 1) * (n + 1));

    for (let j = 0; j <= n; j++) {
      const syf = Math.min(TILE - 1, Math.max(0, oy + (j / n) * span - 0.5));
      const y0 = Math.floor(syf);
      const y1 = Math.min(TILE - 1, y0 + 1);
      const fy = syf - y0;
      for (let i = 0; i <= n; i++) {
        const sxf = Math.min(TILE - 1, Math.max(0, ox + (i / n) * span - 0.5));
        const x0 = Math.floor(sxf);
        const x1 = Math.min(TILE - 1, x0 + 1);
        const fx = sxf - x0;
        const a = dem[y0 * TILE + x0];
        const b = dem[y0 * TILE + x1];
        const c = dem[y1 * TILE + x0];
        const e = dem[y1 * TILE + x1];
        grid[j * (n + 1) + i] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
      }
    }
    return grid;
  }
  return null;
};

// Calcola la dimensione metrica reale di una cella del tassello (z, y) alla sua latitudine
const getCellMeters = (z: number, y: number, n: number): number => {
  const nTiles = Math.pow(2, z);
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / nTiles)));
  const metersPerTilePx = (156543.03392 * Math.cos(latRad)) / nTiles;
  return metersPerTilePx * (TILE / n);
};

// Colori RGBA per ogni pixel della griglia: null = trasparente
type PixelColor = (dzdx: number, dzdy: number) => readonly [number, number, number, number] | null;

const SLOPE_COLORS = {
  y: [250, 204, 21, 132], // Giallo 30-34°
  o: [249, 115, 22, 148], // Arancio 35-39°
  r: [239, 68, 68, 165], // Rosso 40-44°
  v: [168, 85, 247, 178], // Viola >=45°
} as const;

/** Pendenze valanghive >30° (stile White Risk / Swisstopo / FATMAP). */
const slopeColor: PixelColor = (dzdx, dzdy) => {
  const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;
  if (slopeDeg < 30) return null;
  if (slopeDeg < 35) return SLOPE_COLORS.y;
  if (slopeDeg < 40) return SLOPE_COLORS.o;
  if (slopeDeg < 45) return SLOPE_COLORS.r;
  return SLOPE_COLORS.v;
};

export const ASPECT_COLORS = [
  [37, 99, 235, 122], // N (Blu freddo)
  [56, 189, 248, 108], // NE (Azzurro)
  [20, 184, 166, 92], // E (Verde acqua)
  [245, 158, 11, 108], // SE (Ambra)
  [250, 204, 21, 120], // S (Giallo sole)
  [251, 146, 60, 108], // SO (Arancio)
  [139, 92, 246, 96], // O (Viola)
  [99, 102, 241, 112], // NO (Indaco)
] as const;

/** Esposizione dei versanti con inclinazione >=12° (blu freddi a Nord, caldi a Sud). */
const aspectColor: PixelColor = (dzdx, dzdy) => {
  if (Math.hypot(dzdx, dzdy) < 0.212) return null; // < ~12° (fondovalle/pianura trasparente)
  // Direzione di massima discesa in gradi geografici (0°=N, 90°=E, 180°=S, 270°=O)
  const aspectDeg = ((Math.atan2(-dzdx, dzdy) * 180) / Math.PI + 360) % 360;
  return ASPECT_COLORS[Math.round(aspectDeg / 45) % 8];
};

const renderTerrainTile = async (z: number, x: number, y: number, color: PixelColor): Promise<HTMLCanvasElement | null> => {
  if (z < 10) return null;
  const n = 128;
  const grid = await buildElevationGrid(z, x, y, n);
  if (!grid) return null;
  const cellM = Math.max(0.5, getCellMeters(z, y, n));
  const off = document.createElement('canvas');
  off.width = n;
  off.height = n;
  const octx = off.getContext('2d');
  if (!octx) return null;
  const img = octx.createImageData(n, n);
  const d = img.data;
  const w = n + 1;
  for (let j = 0; j < n; j++) {
    const jm = Math.max(0, j - 1);
    const jp = Math.min(n, j + 1);
    const dySpan = (jp - jm) * cellM;
    for (let i = 0; i < n; i++) {
      const im = Math.max(0, i - 1);
      const ip = Math.min(n, i + 1);
      const dxSpan = (ip - im) * cellM;
      const dzdx = (grid[j * w + ip] - grid[j * w + im]) / dxSpan;
      const dzdy = (grid[jp * w + i] - grid[jm * w + i]) / dySpan;
      const c = color(dzdx, dzdy);
      if (!c) continue;
      const p = (j * n + i) * 4;
      d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = c[3];
    }
  }
  octx.putImageData(img, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, TILE, TILE);
  return canvas;
};

/** Tessera 256 px delle pendenze >30° (null: nessun dato o zoom troppo basso). */
export const renderSlopeTile = (z: number, x: number, y: number) => renderTerrainTile(z, x, y, slopeColor);
/** Tessera 256 px dell'esposizione dei versanti. */
export const renderAspectTile = (z: number, x: number, y: number) => renderTerrainTile(z, x, y, aspectColor);


// --- ANALISI DI UN PUNTO: quota, pendenza ed esposizione dal DEM (offline se c'è il rilievo salvato) ---

export interface TerrainSample {
  elevation: number;
  slopeDeg: number;
  /** Direzione verso cui guarda il pendio, in gradi (0 = Nord, 90 = Est). null se quasi piano. */
  aspectDeg: number | null;
  /** Settore EAWS: N, NE, E, SE, S, SW, W, NW (null se quasi piano). */
  aspect: string | null;
  /** Zoom del DEM usato: 12 ≈ 30 m per pixel. */
  sourceZoom: number;
}

const ASPECT_SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const aspectSectorOf = (deg: number): string => ASPECT_SECTORS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/**
 * Quota, pendenza (metodo di Horn su 3×3 pixel) ed esposizione nel punto.
 * Legge le stesse tessere usate da curve di livello e pendenze, quindi funziona offline con il
 * rilievo salvato. La pendenza è media su ~30 m (zoom 12): i salti di roccia più piccoli non si vedono.
 */
export const sampleTerrainAt = async (lat: number, lng: number): Promise<TerrainSample | null> => {
  const z = Math.min(maxSourceZoom(), 13);
  const n = Math.pow(2, z);
  const latRad = (lat * Math.PI) / 180;
  const fx = ((lng + 180) / 360) * n * TILE;
  const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE;
  const px = Math.floor(fx);
  const py = Math.floor(fy);
  const tiles = new Map<string, Float32Array | null>();
  const at = async (gx: number, gy: number): Promise<number | null> => {
    const tx = Math.floor(gx / TILE);
    const ty = Math.floor(gy / TILE);
    const key = `${tx}/${ty}`;
    if (!tiles.has(key)) tiles.set(key, await loadDemTile(z, tx, ty));
    const t = tiles.get(key);
    if (!t) return null;
    return t[(gy - ty * TILE) * TILE + (gx - tx * TILE)];
  };
  const g: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const v = await at(px + dx, py + dy);
      if (v === null || !Number.isFinite(v)) return null;
      g.push(v);
    }
  }
  const [a, b, c, d, e, f, gg, h, i] = g;
  const cell = (156543.03392 * Math.cos(latRad)) / n; // metri per pixel
  const dzdx = ((c + 2 * f + i) - (a + 2 * d + gg)) / (8 * cell); // verso Est
  const dzdy = ((gg + 2 * h + i) - (a + 2 * b + c)) / (8 * cell); // verso Sud (righe crescenti)
  const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;
  let aspectDeg: number | null = null;
  if (slopeDeg >= 2) {
    // Il pendio guarda in discesa: direzione opposta al gradiente
    const east = -dzdx;
    const north = dzdy;
    aspectDeg = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
  }
  return {
    elevation: Math.round(e),
    slopeDeg: Math.round(slopeDeg),
    aspectDeg: aspectDeg === null ? null : Math.round(aspectDeg),
    aspect: aspectDeg === null ? null : aspectSectorOf(aspectDeg),
    sourceZoom: z,
  };
};

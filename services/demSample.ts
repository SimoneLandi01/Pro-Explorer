// Quote di molti punti lette dalle tessere del rilievo (Terrarium) del file salvato nel telefono,
// con la rete come ripiego (getDemTile). Serve al profilo del percorso senza rete: le quote stimate
// punto per punto erano troppo grossolane.
import { getDemTile } from './maplibreProtocols';

type Tile = { data: Uint8ClampedArray; size: number } | null;
const cache = new Map<string, Promise<Tile>>();

async function loadTile(z: number, x: number, y: number): Promise<Tile> {
  const buf = await getDemTile(z, x, y);
  if (!buf) return null;
  try {
    const bmp = await createImageBitmap(new Blob([buf]));
    const size = bmp.width;
    const height = bmp.height; // da leggere prima di close(): dopo vale 0 e getImageData falliva sempre
    const canvas = new OffscreenCanvas(size, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    return { data: ctx.getImageData(0, 0, size, height).data, size };
  } catch {
    return null;
  }
}

const tile = (z: number, x: number, y: number) => {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (!p) {
    if (cache.size > 64) cache.delete(cache.keys().next().value as string);
    p = loadTile(z, x, y);
    cache.set(key, p);
    // Una tessera non letta (rete assente un attimo) non si ricorda: la prossima volta si riprova
    p.then(t => { if (!t && cache.get(key) === p) cache.delete(key); });
  }
  return p;
};

const terrarium = (d: Uint8ClampedArray, i: number) => d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;

let demZoom = 12, fineZoom = 12;
/** Zoom massimo del rilievo salvato (dal Centro Mappe): oltre non ci sono tessere. */
export function setDemSampleZoom(z: number) {
  cache.clear(); // il file può essere cambiato: via le tessere di quello di prima
  demZoom = Math.max(8, Math.min(12, Math.round(z)));
  fineZoom = Math.max(demZoom, Math.min(14, Math.round(z)));
}

// Punti singoli (scheda, pendenza, punti senza quota): il rilievo più fine, lo stesso delle curve di livello.
// Profili dei percorsi: a 26 m, perché un sentiero disegnato pochi metri di lato aggiungerebbe salite che non esistono.
// Sceglie chi chiama, non il numero di punti: lo stesso tratto darebbe salite diverse.
export const profileDemZoom = () => demZoom;

/** Quota (m) di ogni punto, o null dove il rilievo non c'è. z = zoom delle tessere del rilievo. */
export async function elevationsFromDem(points: { lat: number; lng: number }[], z = fineZoom): Promise<(number | null)[]> {
  const n = 2 ** z;
  return Promise.all(points.map(async ({ lat, lng }) => {
    const fx = ((lng + 180) / 360) * n;
    const s = Math.sin((lat * Math.PI) / 180);
    const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    const tx = Math.floor(fx), ty = Math.floor(fy);
    const t = await tile(z, tx, ty);
    if (!t) return null;
    // Interpolazione tra i 4 pixel vicini (dentro la tessera)
    const px = Math.min(t.size - 1.001, Math.max(0, (fx - tx) * t.size - 0.5));
    const py = Math.min(t.size - 1.001, Math.max(0, (fy - ty) * t.size - 0.5));
    const x0 = Math.floor(px), y0 = Math.floor(py), ax = px - x0, ay = py - y0;
    const at = (x: number, y: number) => terrarium(t.data, (y * t.size + x) * 4);
    const e = at(x0, y0) * (1 - ax) * (1 - ay) + at(x0 + 1, y0) * ax * (1 - ay)
      + at(x0, y0 + 1) * (1 - ax) * ay + at(x0 + 1, y0 + 1) * ax * ay;
    return e > -500 && e < 9000 ? Math.round(e) : null;
  }));
}

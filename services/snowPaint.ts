// Disegna la neve stimata sulla foto satellitare (docs/prova-neve.md, sezione 8). La foto estiva dà le forme:
// alberi e pareti restano scuri, prati e ghiaioni diventano neve con le loro ondulazioni. Il rilievo dà sole e ombra.
// Funzione pura: la usa snowPaint.worker.ts e si può provare con Node.

/** Pixel presi dai tasselli vicini, per non far vedere i bordi tra un tassello e l'altro. */
export const MARGIN = 28;
const TILE = 256;
export const SIDE = TILE + 2 * MARGIN;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Passaggio morbido da 0 a 1 tra a e b. */
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Media su un quadrato di lato 2r+1 (somme scorrevoli: il costo non dipende da r). */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[o + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[o + x] = sum / n; sum += src[o + Math.min(x + r + 1, w - 1)] - src[o + Math.max(x - r, 0)]; }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[clamp(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = sum / n; sum += tmp[Math.min(y + r + 1, h - 1) * w + x] - tmp[Math.max(y - r, 0) * w + x]; }
  }
  return out;
}

/** Luce del sole basso d'inverno (sud-sud-ovest) e luce del cielo da nord-ovest, per ogni punto del rilievo. */
export function shade(dem: Float32Array, w: number, h: number, metersPerPixel: number) {
  const sun = new Float32Array(w * h), sky = new Float32Array(w * h), rock = new Float32Array(w * h);
  const rad = Math.PI / 180;
  const dir = (az: number, el: number) => [Math.sin(az * rad) * Math.cos(el * rad), Math.cos(az * rad) * Math.cos(el * rad), Math.sin(el * rad)];
  const a = dir(205, 32), b = dir(315, 45);
  const z = boxBlur(dem, w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = Math.max(x - 1, 0), r = Math.min(x + 1, w - 1), u = Math.max(y - 1, 0), d = Math.min(y + 1, h - 1);
    const gx = (z[y * w + r] - z[y * w + l]) / ((r - l) * metersPerPixel), gy = (z[d * w + x] - z[u * w + x]) / ((d - u) * metersPerPixel);
    const n = Math.sqrt(1 + gx * gx + gy * gy);
    // Pareti: la neve non si ferma. Il rilievo ha celle da 25 m e le addolcisce, quindi si parte da 43 gradi
    rock[y * w + x] = smooth(43, 54, Math.acos(1 / n) / rad);
    sun[y * w + x] = clamp((-gx * a[0] + gy * a[1] + a[2]) / n / a[2], 0, 1.9);
    sky[y * w + x] = clamp((-gx * b[0] + gy * b[1] + b[2]) / n / b[2], 0, 1.4);
  }
  return { sun, sky, rock };
}

/**
 * photo: foto RGBA di lato SIDE (tassello più margine); snow: neve da 0 a 1; forest: bosco da 0 a 1 (ESA WorldCover);
 * sun, sky e rock: luci e pareti di shade(). Tutti della stessa misura. Il bosco viene dalla sua mappa, non dalla foto:
 * un versante nero d'ombra e un bosco nella foto si somigliano troppo.
 * Restituisce il solo strato di neve, RGBA 256×256, da mettere sopra la foto.
 */
export function paintSnow(photo: Uint8ClampedArray | Uint8Array, snow: Float32Array, forest: Float32Array, sun: Float32Array, sky: Float32Array, rock: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const n = SIDE * SIDE;
  const lum = new Float32Array(n), blue = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = photo[i * 4] / 255, g = photo[i * 4 + 1] / 255, b = photo[i * 4 + 2] / 255, l = 0.3 * r + 0.59 * g + 0.11 * b;
    lum[i] = l; blue[i] = (b - g) / (l + 0.02);
  }
  const near = boxBlur(lum, SIDE, SIDE, 4), wide = boxBlur(lum, SIDE, SIDE, 14), blueSoft = boxBlur(blue, SIDE, SIDE, 2);

  const out = new Uint8ClampedArray(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const i = (y + MARGIN) * SIDE + x + MARGIN, o = (y * TILE + x) * 4, s = snow[i];
    if (s < 0.02) continue;
    const l = lum[i], r = photo[i * 4] / 255, g = photo[i * 4 + 1] / 255;
    // Nelle zone nere la foto non ha dettagli veri: lì contano solo le forme del rilievo
    const seen = smooth(0.05, 0.16, wide[i]);
    const fine = clamp((l - near[i]) / (near[i] + 0.12), -0.6, 0.6) * seen, mid = clamp((near[i] - wide[i]) / (wide[i] + 0.12), -0.6, 0.6) * seen;
    const shadow = Math.max(smooth(-0.02, 0.16, blueSoft[i]) * (1 - smooth(0.2, 0.34, wide[i])), 1 - smooth(0.06, 0.2, wide[i]));
    const relief = 0.26 * fine + 0.2 * mid;
    const lit = clamp(0.88 + 0.17 * (Math.min(sun[i], 1.55) - 1) + relief, 0.42, 0.985);
    const shaded = clamp(0.3 + 0.38 * sky[i] + 0.08 * sun[i] + relief, 0.3, 1);
    const v = lit * (1 - shadow) + shaded * shadow;
    // Nel bosco resta la foto, tranne le radure chiare; fuori dal bosco tutto è neve
    const clearing = smooth(0.2, 0.34, l + 0.3 * Math.max(r - g, 0));
    const open = 1 - smooth(0.35, 0.65, forest[i] - 0.25 * fine) * (1 - clearing);
    const cover = smooth(0.3, 0.7, s + 0.35 * fine) * open * (1 - 0.85 * smooth(0.3, 0.7, rock[i] - 0.5 * fine - 0.3 * mid));
    // Sotto gli alberi la foto si schiarisce appena, come neve tra i tronchi
    const under = 0.16 * s * (1 - cover), alpha = cover + under, k = (255 * 1.02) / Math.max(alpha, 1e-4);
    out[o] = (Math.pow(v, 1.35) * cover + 0.62 * under) * k; out[o + 1] = (Math.pow(v, 1.14) * cover + 0.7 * under) * k; out[o + 2] = (Math.pow(v, 0.9) * cover + 0.78 * under) * k; out[o + 3] = alpha * 255;
  }
  return out;
}

/** Legge un punto di un campo più grande con interpolazione, per ingrandire neve e rilievo senza gradini. */
export function resample(src: Float32Array, sw: number, sh: number, x0: number, y0: number, step: number): Float32Array {
  const out = new Float32Array(SIDE * SIDE);
  for (let y = 0; y < SIDE; y++) {
    const fy = clamp(y0 + y * step, 0, sh - 1.001), iy = Math.floor(fy), v = fy - iy;
    for (let x = 0; x < SIDE; x++) {
      const fx = clamp(x0 + x * step, 0, sw - 1.001), ix = Math.floor(fx), u = fx - ix, k = iy * sw + ix;
      out[y * SIDE + x] = (src[k] * (1 - u) + src[k + 1] * u) * (1 - v) + (src[k + sw] * (1 - u) + src[k + sw + 1] * u) * v;
    }
  }
  return out;
}

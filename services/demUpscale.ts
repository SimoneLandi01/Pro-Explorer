// Rilievo fine solo dove serve: il file ha lo zoom 14 (6,6 m) nei monti, altrove si ferma allo zoom 13 (13 m).
// Dove manca, la tessera si ricava da quella sopra. Lo stesso calcolo decide in maps-build/build-terrain.mjs quali
// tessere lasciare fuori: così al bordo tra una tessera vera e una ricavata il salto resta piccolo.
const N = 256;

/** Un quarto (sx, sy = 0 o 1) di una tessera di quote 256x256, ingrandito a 256x256 con interpolazione lineare */
export function upscaleQuarter(src: Float32Array, sx: number, sy: number): Float32Array {
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = Math.min(N - 1, Math.max(0, sy * (N / 2) + (y + 0.5) / 2 - 0.5)), y0 = Math.min(N - 2, Math.floor(fy)), v = fy - y0;
    for (let x = 0; x < N; x++) {
      const fx = Math.min(N - 1, Math.max(0, sx * (N / 2) + (x + 0.5) / 2 - 0.5)), x0 = Math.min(N - 2, Math.floor(fx)), u = fx - x0;
      const i = y0 * N + x0;
      out[y * N + x] = (src[i] * (1 - u) + src[i + 1] * u) * (1 - v) + (src[i + N] * (1 - u) + src[i + N + 1] * u) * v;
    }
  }
  return out;
}

/** Quote in metri -> pixel Terrarium RGBA opachi */
export function terrariumPixels(ele: Float32Array): Uint8ClampedArray {
  const px = new Uint8ClampedArray(ele.length * 4);
  for (let i = 0; i < ele.length; i++) {
    const v = ele[i] + 32768, m = Math.floor(v);
    px[i * 4] = m >> 8; px[i * 4 + 1] = m & 255; px[i * 4 + 2] = Math.floor((v - m) * 256); px[i * 4 + 3] = 255;
  }
  return px;
}

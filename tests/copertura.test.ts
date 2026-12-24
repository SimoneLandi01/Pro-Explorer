import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { COVERAGE, COVERAGE_CORNERS, cellCenter } from '../services/coverageGrid';
import { COVERAGE_COLORS, coveragePixels } from '../services/coverageLayer';
import { NETWORKS } from '../services/signalModel';

const N = COVERAGE.cols * COVERAGE.rows;
const cellAt = (lat: number, lng: number) => {
  let best = 0, col = 0, row = 0;
  for (let c = 0, d = 9; c < COVERAGE.cols; c++) { best = Math.abs(cellCenter(c, 0).lng - lng); if (best < d) { d = best; col = c; } }
  for (let r = 0, d = 9; r < COVERAGE.rows; r++) { best = Math.abs(cellCenter(0, r).lat - lat); if (best < d) { d = best; row = r; } }
  return row * COVERAGE.cols + col;
};

describe('copertura del telefono sulla mappa', () => {
  it('ogni rete legge i propri due bit, fuori zona resta trasparente', () => {
    const file = new Uint8Array(N + Math.ceil(N / 8));
    file[0] = 0b11_10_01_00; // TIM assente, Vodafone molto debole, WindTre debole, Iliad buono
    file[1] = 0xff;
    file[N] = 0b01; // solo la prima cella è dentro la zona
    NETWORKS.forEach((n, level) => {
      const px = coveragePixels(file, n.id), { color, alpha } = COVERAGE_COLORS[level];
      expect([...px.slice(0, 4)], n.name).toEqual([1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(Math.round(alpha * 255)));
      expect(px[7], `${n.name} fuori zona`).toBe(0);
    });
  });

  it("gli angoli dell'immagine combaciano con le celle", () => {
    const [[west, north], , [east, south]] = COVERAGE_CORNERS;
    const a = cellCenter(0, 0), b = cellCenter(COVERAGE.cols - 1, COVERAGE.rows - 1);
    expect(a.lng - west).toBeCloseTo((east - west) / COVERAGE.cols / 2, 6);
    expect(east - b.lng).toBeCloseTo((east - west) / COVERAGE.cols / 2, 6);
    expect(north).toBeGreaterThan(a.lat); expect(south).toBeLessThan(b.lat);
  });

  it('il file dell\'app: Canazei coperta, Val Lasties no, Austria e Lombardia fuori zona', () => {
    expect(existsSync('public/data/copertura.dat')).toBe(true);
    const file = new Uint8Array(gunzipSync(readFileSync('public/data/copertura.dat')));
    expect(file.length).toBe(N + Math.ceil(N / 8));
    const inside = (i: number) => !!(file[N + (i >> 3)] & (1 << (i & 7)));
    const town = cellAt(46.4769, 11.7706), valley = cellAt(46.503, 11.79);
    expect(inside(town)).toBe(true); expect(inside(valley)).toBe(true);
    expect(file[town] >> 6).toBe(3); // Iliad buono
    expect(file[valley] >> 6).toBe(0); // Iliad assente
    expect(inside(cellAt(47.1, 11.2))).toBe(false); expect(inside(cellAt(45.6, 10.4))).toBe(false);
  });

  // Difetto 100: dopo il rilievo nuovo, neve e copertura restavano calcolate su quello vecchio
  it('neve e copertura usano lo stesso rilievo che scarica l\'app', () => {
    const app = readFileSync('services/appShared.ts', 'utf8');
    const release = app.match(/OUTDOOR_RELEASE = '[^']*\/(mappe-[^']+)'/)![1], bytes = Number(app.match(/terrain: (\d+),/)![1]);
    expect(readFileSync('scripts/neve/comune.py', 'utf8')).toContain(`/${release}/rilievo-nordest.pmtiles`);
    const made = JSON.parse(readFileSync('scripts/antenne/copertura-fatta.json', 'utf8'));
    expect(made.rilievoByte).toBe(bytes);
    expect(made.copertura).toBe(createHash('sha256').update(readFileSync('public/data/copertura.dat')).digest('hex'));
  });
});

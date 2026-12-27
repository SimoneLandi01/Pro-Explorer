// Il lettore GPX sta in App.tsx ed è marcato «LOCKED FEATURE»: non va spostato senza il permesso del proprietario.
// Il test prende quella riga così com'è e la esegue con un ambiente finto, quindi prova il codice vero.
import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { transformSync } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { ascentSeconds, climbAlong } from '../utils/climb';
import { getDistance } from '../utils/geo';
import type { LoadedTrack } from '../services/trackTypes';
import { KM_PER_DEG } from './helpers';

const line = readFileSync('App.tsx', 'utf8').split(/\r?\n/).find(l => l.includes('const handleGpxUpload ='))!;
const code = transformSync(line, { loader: 'ts' }).code;

// xmldom non ha querySelector: basta la ricerca per nome locale, come fa il browser con «hr» su <gpxtpx:hr>
class Parser {
  parseFromString(text: string) {
    // Il browser non lancia errori sui file tagliati: tiene la parte letta e aggiunge <parsererror>.
    // xmldom invece si ferma, quindi qui si chiudono i tag rimasti aperti.
    const open: string[] = [];
    for (const [, end, tag, self] of text.matchAll(/<(\/?)([\w:]+)[^<>]*?(\/?)>/g)) { if (end) open.pop(); else if (!self) open.push(tag); }
    const closed = open.length ? text + open.reverse().map((n, i) => (i === open.length - 1 ? '<parsererror/>' : '') + `</${n}>`).join('') : text;
    const doc: any = new DOMParser({ onError: () => {} } as any).parseFromString(closed, 'text/xml');
    for (const el of Array.from(doc.getElementsByTagName('extensions')) as any[]) {
      el.querySelector = (sel: string) => {
        const names = sel.split(',').map(s => s.trim()).filter(s => !s.startsWith('*'));
        return (Array.from(el.getElementsByTagName('*')) as any[]).find(n => names.includes(n.localName)) ?? null;
      };
    }
    return doc;
  }
}

const read = (text: string, name = 'giro.gpx') => {
  let tracks: LoadedTrack[] = [];
  const toasts: string[] = [];
  const nop = () => {};
  const env: Record<string, unknown> = {
    DOMParser: Parser, getDistance, climbAlong, ascentSeconds, showToast: (m: string) => toasts.push(m), tracks: [], TRACK_COLORS: ['#f00'],
    userSettingsRef: { current: { horizSpeedKmh: 4, ascentSpeedMh: 300 } },
    setTracks: (f: (p: LoadedTrack[]) => LoadedTrack[]) => { tracks = f(tracks); },
    FileReader: class { onload: any; readAsText(f: any) { this.onload({ target: { result: f.text } }); } },
    console: { error: nop },
    ...Object.fromEntries(['setFocusedTrackId', 'setFilterByTrack', 'setIsTrackPanelOpen', 'setIsTrackPanelExpanded',
      'setIsTrailsMenuOpen', 'setIsSidebarOpen', 'setIsDetailPanelOpen', 'centerOnTrack'].map(k => [k, nop])),
  };
  const fn = new Function(...Object.keys(env), `${code}\nreturn handleGpxUpload;`)(...Object.values(env));
  fn({ target: { files: [{ name, text }], value: 'x' } });
  return { track: tracks[0], toasts };
};
const gpx = (pts: string) => `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://t"><trk><trkseg>${pts}</trkseg></trk></gpx>`;
const pt = (lat: number, ele: number | string, extra = '') => `<trkpt lat="${lat}" lon="11"><ele>${ele}</ele>${extra}</trkpt>`;

describe('lettura GPX', () => {
  it('distanza, salita, discesa, quote e nome senza estensione', () => {
    const { track: t } = read(gpx(pt(46, 1000) + pt(46.01, 1200) + pt(46.02, 1100)), 'Giro del Sella.GPX');
    expect(t.name).toBe('Giro del Sella');
    expect(t.latlngs).toEqual([[46, 11], [46.01, 11], [46.02, 11]]);
    expect(t.eles).toEqual([1000, 1200, 1100]);
    expect(t.stats.totalDistance).toBeCloseTo(0.02 * KM_PER_DEG, 4);
    expect([t.stats.elevationGain, t.stats.elevationLoss, t.stats.maxElevation]).toEqual([200, 100, 1200]);
  });
  it('con le ore usa il tempo vero, senza lo stima', () => {
    const at = (h: string) => `<time>2026-07-01T${h}:00Z</time>`;
    const timed = read(gpx(pt(46, 1000, at('08:00')) + pt(46.01, 1300, at('09:30')))).track;
    expect(timed.stats.totalTimeSeconds).toBe(5400);
    expect(timed.stats.isEstimatedTime).toBe(false);
    const est = read(gpx(pt(46, 1000) + pt(46.01, 1300))).track;
    expect(est.stats.isEstimatedTime).toBe(true);
    expect(est.stats.totalTimeSeconds).toBeCloseTo((0.01 * KM_PER_DEG / 4 + 1) * 3600, 1);
  });
  it('legge battito dalle estensioni e quote con la virgola', () => {
    const hr = (n: number) => `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${n}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`;
    const { track: t } = read(gpx(pt(46, '1000,5', hr(120)) + pt(46.01, 1100, hr(140))));
    expect([t.stats.avgHr, t.stats.maxHr]).toEqual([130, 140]);
    expect(t.eles![0]).toBe(1000.5);
  });
  it('traccia lunga: tiene tutti i punti e riduce solo il profilo', () => {
    const { track: t } = read(gpx(Array.from({ length: 5000 }, (_, i) => pt(46 + i * 1e-5, 1000 + (i === 2501 ? 900 : 0))).join('')));
    expect(t.latlngs.length).toBe(5000);
    expect(t.points.length).toBeLessThanOrEqual(404);
    expect(Math.max(...t.points.map(p => p.ele))).toBe(1900); // la cima non si perde nel profilo
  });
  it('quote rumorose: la salita non si gonfia (difetto 120)', () => {
    // 600 punti ogni 10 m, 1000 → 1300 → 1000 m, con ±2 m alternati: salita vera 300, sommando ogni punto circa 900
    const { track: t } = read(gpx(Array.from({ length: 601 }, (_, i) => pt(46 + i * 0.00009, 1300 - Math.abs(300 - i) + (i % 600 ? (i % 2 ? 2 : -2) : 0))).join('')));
    expect(Math.abs(t.stats.elevationGain - 300)).toBeLessThan(10);
    expect(t.stats.elevationGain).toBeCloseTo(t.stats.elevationLoss, 6);
  });
  it('file tagliato a metà: tiene i punti interi e avvisa', () => {
    // il taglio cade dentro l'ultima quota: «10» al posto di 1020
    const cut = gpx(pt(46, 1000) + pt(46.01, 1010) + pt(46.02, 1020)).split('20</ele>')[0];
    const { track: t, toasts } = read(cut);
    expect(t.eles).toEqual([1000, 1010]);
    expect(t.stats.elevationLoss).toBe(0);
    expect(toasts.join()).toMatch(/incompleto.*primi 2 punti/);
  });
  it('quota non numerica o mancante: prende quella vicina', () => {
    const { track: t, toasts } = read(gpx(pt(46, 'abc') + pt(46.01, 1000) + pt(46.02, 'NaN') + '<trkpt lat="46.03" lon="11"/>' + pt(46.04, 1100)));
    expect(t.eles).toEqual([1000, 1000, 1000, 1000, 1100]);
    expect([t.stats.elevationGain, t.stats.elevationLoss, t.stats.minElevation]).toEqual([100, 0, 1000]);
    expect(toasts.join()).toMatch(/danneggiato.*quote sbagliate corrette: 2/);
  });
  it('punti senza coordinate valide: saltati con avviso', () => {
    const { track: t, toasts } = read(gpx(pt(46, 1000) + '<trkpt><ele>1</ele></trkpt><trkpt lat="x" lon="11"/><trkpt lat="146" lon="11"/>' + pt(46.01, 1100)));
    expect(t.latlngs).toEqual([[46, 11], [46.01, 11]]);
    expect(t.stats.totalDistance).toBeCloseTo(0.01 * KM_PER_DEG, 4);
    expect(toasts.join()).toMatch(/saltati: 3/);
  });
  it('ora e battito non validi non rovinano le statistiche', () => {
    const x = '<time>boh</time><extensions><gpxtpx:hr>--</gpxtpx:hr></extensions>';
    const { track: t } = read(gpx(pt(46, 1000, x) + pt(46.01, 1100, x)));
    expect(t.stats.isEstimatedTime).toBe(true);
    expect(t.stats.avgHr).toBeUndefined();
    expect(t.times).toBeUndefined();
  });
  it('file a posto, anche senza quote: nessun avviso', () => {
    expect(read(gpx(pt(46, 1000) + pt(46.01, 1100))).toasts).toEqual([]);
    const flat = read(gpx('<trkpt lat="46" lon="11"/><trkpt lat="46.01" lon="11"/>'));
    expect(flat.toasts).toEqual([]);
    expect(flat.track.eles).toEqual([0, 0]);
  });
  it('senza punti o non XML: messaggio e nessuna traccia', () => {
    const empty = read(gpx(''));
    expect(empty.track).toBeUndefined();
    expect(empty.toasts).toHaveLength(1);
    const broken = read('questo non è un gpx');
    expect(broken.track).toBeUndefined();
    expect(broken.toasts).toHaveLength(1);
  });
});

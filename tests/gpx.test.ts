// Il lettore GPX sta in App.tsx ed è marcato «LOCKED FEATURE»: non va spostato senza il permesso del proprietario.
// Il test prende quella riga così com'è e la esegue con un ambiente finto, quindi prova il codice vero.
import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { transformSync } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { ascentSeconds, climbAlong } from '../utils/climb';
import { activityName, buildGpx, MAX_WAYPOINTS, readGpxInfo, readWaypoints, trackToGpx, waypointSummits } from '../services/gpxFile';
import { applySummits } from '../services/summitCalibration';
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
    DOMParser: Parser, MAX_WAYPOINTS, readGpxInfo, readWaypoints, waypointSummits, applySummits, getDistance, climbAlong, ascentSeconds, showToast: (m: string) => toasts.push(m), tracks: [], TRACK_COLORS: ['#f00'],
    userSettingsRef: { current: { horizSpeedKmh: 4, ascentSpeedMh: 300 } },
    setTracks: (f: (p: LoadedTrack[]) => LoadedTrack[]) => { tracks = f(tracks); },
    FileReader: class { onload: any; readAsText(f: any) { this.onload({ target: { result: f.text } }); } },
    console: { error: nop },
    ...Object.fromEntries(['setFocusedTrackId', 'setFilterByTrack', 'setIsTrackPanelOpen', 'setIsTrackPanelExpanded',
      'setIsTrailsMenuOpen', 'setIsSettingsOpen', 'setIsSidebarOpen', 'setIsDetailPanelOpen', 'centerOnTrack'].map(k => [k, nop])),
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
  // --- Punti dentro il file (richiesta 34) ---
  const withWpts = (wpts: string, pts = pt(46, 1000) + pt(46.001, 1050) + pt(46.002, 1100) + pt(46.003, 1050)) =>
    gpx(pts).replace('<trk>', `${wpts}<trk>`);
  it('tiene i punti del file con nome, quota, tipo e descrizione', () => {
    const { track: t } = read(withWpts('<wpt lat="46.001" lon="11"><ele>1051</ele><name>Fonte &amp; prato</name><desc>&lt;p&gt;Acqua buona&lt;/p&gt;</desc><sym>Drinking Water</sym></wpt><wpt lat="x" lon="11"><name>rotto</name></wpt>'));
    expect(t.waypoints).toHaveLength(1);
    expect(t.waypoints![0]).toMatchObject({ name: 'Fonte & prato', altitude: 1051, type: 'Fontana', description: 'Acqua buona', coordinates: { lat: 46.001, lng: 11 } });
    expect(read(gpx(pt(46, 1000) + pt(46.01, 1100))).track.waypoints).toBeUndefined();
  });
  it('un punto più alto lì vicino non crea un dente falso nel profilo (difetto 134)', () => {
    // 100 m di lato e 400 m più in alto: è sopra il percorso, non sul percorso
    const far = read(withWpts('<wpt lat="46.002" lon="11.0013"><ele>1500</ele><name>Cima</name><type>Cima</type></wpt>')).track;
    expect(far.eles).toEqual([1000, 1050, 1100, 1050]);
    expect([far.stats.maxElevation, Math.round(far.stats.elevationGain)]).toEqual([1100, 100]);
    // cima raggiunta: quota ufficiale, sfumata sui punti vicini
    const top = read(withWpts('<wpt lat="46.002" lon="11.0001"><ele>1110</ele><name>Cima</name><type>Cima</type></wpt>')).track;
    expect(top.stats.maxElevation).toBe(1110);
    expect(top.eles![1]).toBeGreaterThan(1050);
    // un parcheggio non è una cima: le quote della linea non cambiano
    expect(read(withWpts('<wpt lat="46.002" lon="11.0001"><ele>1110</ele><name>P</name><type>Parcheggio</type></wpt>')).track.eles).toEqual([1000, 1050, 1100, 1050]);
  });
  it('il simbolo si tiene anche con un tipo generico, e dopo esportazione e rilettura', () => {
    const w = (n: string, x: string) => `<wpt lat="46.00${n}" lon="11"><name>${n}</name>${x}</wpt>`;
    const a = read(withWpts(w('1', '<sym>Drinking Water</sym><type>user</type>') + w('2', '<sym>Summit</sym>') + w('3', '<type>Sorgente</type>') + w('4', '<type>Acqua potabile</type>'))).track;
    const kinds = (t: LoadedTrack) => t.waypoints!.map(p => [p.type, p.mapKind]);
    expect(kinds(a)).toEqual([['Fontana', undefined], ['Punto Panoramico', 'peak'], ['Fontana', 'spring'], ['Fontana', 'drinking']]);
    expect(kinds(read(trackToGpx(a)).track)).toEqual(kinds(a));
  });
  it('accenti e apostrofi scritti in codice si leggono normali', () => {
    const t = read(withWpts('<wpt lat="46.001" lon="11"><name>A</name><desc><![CDATA[<p>pi&ugrave; ripida, l&#8217;acqua &#xE8; l&igrave;</p>]]></desc></wpt>')).track;
    expect(t.waypoints![0].description).toBe('più ripida, l’acqua è lì');
  });
  it('due punti nello stesso posto: i doppioni diventano uno, nomi diversi restano', () => {
    const w = (n: string) => `<wpt lat="46.001" lon="11"><name>${n}</name></wpt>`;
    const got = read(withWpts(w('A') + w('A') + w('B'))).track.waypoints!;
    expect(got.map(x => x.name)).toEqual(['A', 'B']);
    expect(new Set(got.map(x => x.id)).size).toBe(2);
  });
  it('esportata e ricaricata: stessa linea, stessi numeri, stessi punti', () => {
    const at = (m: number) => `<time>2026-07-01T08:${String(m).padStart(2, '0')}:00.000Z</time>`;
    const src = withWpts('<wpt lat="46.001" lon="11"><ele>1051</ele><name>A &lt;b&gt; &amp; "c"</name><type>Rifugio</type></wpt><wpt lat="46.5" lon="11"><name>Lontano</name><type>Panchina</type></wpt>',
      pt(46, 1000, at(0)) + pt(46.001, 1050.4, at(9)) + pt(46.002, 1100, at(20)));
    const a = read(src).track, b = read(trackToGpx(a), 'proexplorer_giro.gpx').track;
    expect(b.latlngs).toEqual(a.latlngs);
    expect(b.eles).toEqual(a.eles);
    expect(b.times).toEqual(a.times);
    expect(b.stats).toEqual(a.stats);
    expect(b.waypoints!.map(w => [w.id, w.name, w.type, w.mapKind])).toEqual(a.waypoints!.map(w => [w.id, w.name, w.type, w.mapKind]));
    expect(b.waypoints![1].mapKind).toBe('bench');
  });
  it('senza quote vere non ne scrive', () => {
    expect(trackToGpx(read(gpx('<trkpt lat="46" lon="11"/><trkpt lat="46.01" lon="11"/>')).track)).not.toContain('<ele>');
  });
  it('un nome con «&» non rovina il file esportato (difetto 135)', () => {
    const doc = new DOMParser({ onError: (l: string, m: string) => { throw new Error(`${l} ${m}`); } } as any).parseFromString(buildGpx({ name: 'Bar <Neve> & "Sole"\u0007', points: [{ lat: 46, lng: 11, name: 'a & b' }] }), 'text/xml');
    expect(doc.getElementsByTagName('name')[0].textContent).toBe('Bar <Neve> & "Sole"');
  });
  it('descrizione, attività e pagina del percorso', () => {
    const doc = gpx(pt(46, 1000) + pt(46.01, 1100)).replace('<trk>', '<metadata><link href="https://esempio.it/giri/12"/><author><link href="https://esempio.it/autore"/></author></metadata><trk><name>x</name><desc>Bel &lt;b&gt;giro&lt;/b&gt;</desc><type>hikingTourTrail</type>');
    expect(read(doc).track.info).toEqual({ desc: 'Bel giro', type: 'hikingTourTrail', link: 'https://esempio.it/giri/12' });
    expect(activityName('hikingTourTrail')).toBe('Escursionismo');
    expect(activityName('mountaineering')).toBe('Alpinismo');
    expect(activityName('boh')).toBeUndefined();
    // la pagina iniziale del sito e gli indirizzi non web non servono
    for (const bad of ['https://esempio.it', 'https://esempio.it/', 'javascript:alert(1)', 'testo']) expect(read(doc.replace('https://esempio.it/giri/12', bad)).track.info!.link).toBeUndefined();
    expect(read(gpx(pt(46, 1000) + pt(46.01, 1100))).track.info).toBeUndefined();
  });
});

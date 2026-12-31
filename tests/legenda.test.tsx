// La legenda deve dire il vero: ogni simbolo e ogni linea della mappa c'è, con i colori dello stile (richiesta 31).
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.mock('../components/WebcamCard', () => ({ webcamIconUrl: (full: boolean) => `webcam-${full}` })); // il canvas non c'è in Node

import { LegendContent } from '../components/LegendPage';
import { CONTENT_LAYERS, mapIdOf, WINTER_LAYERS, type MapId } from '../services/mapContent';
import { ASPECT_LEGEND, DANGER_LEGEND, mapLegend, styleValue, type Stroke } from '../services/mapLegend';
import { buildOutdoorStyle } from '../services/maplibreStyle';
import { HIKE_COLOR, NORDIC_COLOR } from '../services/winterStyle';

const MAPS: MapId[] = ['montagna', 'satellite', 'neve', 'nevesat'];
const items = (m: MapId | 'all') => mapLegend(m).flatMap(s => s.items);
const strokes = (m: MapId | 'all', label: string) => (items(m).find(i => i.label === label)!.sample as { strokes: Stroke[] }).strokes;
const layers = buildOutdoorStyle({ origin: '', demMaxZoom: 12, contourUrl: 'x' }).layers as any[];

describe('legenda', () => {
  it('ogni simbolo disegnato sulla mappa ha la sua voce', () => {
    const drawn = ['poi-detail', 'poi-minor', 'poi-main'].flatMap(id => {
      const f = layers.find(l => l.id === id).filter;
      return (f[0] === 'all' ? f[1] : f)[2][1] as string[];
    });
    expect(drawn.length).toBeGreaterThan(20);
    for (const m of MAPS) {
      const kinds = items(m).flatMap(i => (i.sample.type === 'icon' ? [i.sample.kind] : []));
      // water: solo nelle mappe vecchie, stesso rubinetto di drinking; la nota della voce lo dice
      expect(drawn.filter(k => !kinds.includes(k) && k !== 'water'), m).toEqual([]);
      expect(kinds).toEqual(expect.arrayContaining(['rifugio', 'bivacco']));
    }
  });
  it('ogni linea che si può accendere nel menu Mappe ha la sua voce', () => {
    const source = fs.readFileSync('services/mapLegend.ts', 'utf8');
    const lines = [...Object.values(CONTENT_LAYERS).flat(), ...WINTER_LAYERS.pistes, ...WINTER_LAYERS.hike].filter(id => !/^(label-|sat-|poi-|ov-)|-label$/.test(id));
    expect(lines.filter(id => !source.includes(`'${id}'`) && id !== 'trail-hit')).toEqual([]);
  });
  it('colori e tratteggi sono quelli dello stile', () => {
    const t1 = layers.find(l => l.id === 'path-t1').paint;
    expect(strokes('montagna', 'T1 · turistico')).toEqual([expect.objectContaining({ color: t1['line-color'], dash: t1['line-dasharray'], width: 1.6 })]);
    expect(strokes('neve', 'Pista da fondo')[1].color).toBe(NORDIC_COLOR);
    expect(strokes('neve', 'Ciaspole e passeggiate')[1].color).toBe(HIKE_COLOR);
    expect(strokes('neve', 'Forestale, fondo compatto')[0].color).toBe('#a99a89');
    expect(new Set(['montagna', 'satellite', 'neve', 'nevesat'].map(m => strokes(m as MapId, 'Curve di livello')[0].color)).size).toBe(4);
    for (const m of [...MAPS, 'all'] as const) for (const i of items(m)) if (i.sample.type === 'line') for (const s of i.sample.strokes) {
      expect(s.color, `${m} ${i.label}`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(s.width, `${m} ${i.label}`).toBeGreaterThan(0);
      expect(s.opacity, `${m} ${i.label}`).toBeGreaterThan(0);
    }
  });
  it('con la neve le curve sono più marcate, sulla foto col bordo bianco', () => {
    const c = (m: MapId) => strokes(m, 'Curve di livello').map(s => [s.color, s.width, s.opacity]);
    expect(c('montagna')).toEqual([['#a0784f', 1, 0.55], ['#a0784f', 0.5, 0.3]]);
    expect(c('neve')).toEqual([['#4a6592', 1.3, 0.85], ['#4a6592', 0.7, 0.5]]);
    expect(c('nevesat')).toHaveLength(4);
  });
  it('esposizione: tutte e otto le direzioni disegnate', () => {
    expect(ASPECT_LEGEND).toHaveLength(8);
    expect(ASPECT_LEGEND[0]).toEqual(['Nord', 'rgb(37 99 235)']);
    expect(ASPECT_LEGEND[4]).toEqual(['Sud', 'rgb(250 204 21)']);
  });
  it('in «Tutte le mappe» le voci solo invernali lo dicono', () => {
    expect(items('all').find(i => i.label === 'Fuoripista')!.note).toMatch(/solo/i);
    expect(items('neve').find(i => i.label === 'Fuoripista')!.note).toBeUndefined();
  });
  it('sulla foto sentieri e forestali hanno il bordo chiaro della mappa', () => {
    expect(strokes('satellite', 'Via ferrata')).toHaveLength(2);
    expect(strokes('montagna', 'Via ferrata')).toHaveLength(1);
  });
  it('ogni mappa mostra solo ciò che disegna', () => {
    const has = (m: MapId, label: string) => items(m).some(i => i.label === label);
    expect(MAPS.map(m => has(m, 'Bosco'))).toEqual([true, false, true, false]);
    expect(MAPS.map(m => has(m, 'Solo discesa'))).toEqual([false, false, true, true]);
    expect(MAPS.map(m => has(m, 'Pista facile'))).toEqual([true, true, true, true]);
  });
  it('«Tutte le mappe» non ha doppioni e contiene ogni voce', () => {
    const all = items('all').map(i => i.label);
    expect(new Set(all).size).toBe(all.length);
    for (const m of MAPS) for (const i of items(m)) expect(all).toContain(i.label);
  });
  it('un\'espressione dello stile non prevista si nota', () => {
    expect(() => styleValue(['boh', 1], {})).toThrow('boh');
    expect(styleValue(['interpolate', ['linear'], ['zoom'], 14, 1, 16, 3], {})).toBe(2);
  });
  it('valanghe: il numero del grado una volta sola (difetto 149)', () => {
    expect(DANGER_LEGEND.map(([l]) => l)).toEqual(['1 - Debole', '2 - Moderato', '3 - Marcato', '4 - Forte', '5 - Molto forte']);
  });
  it('riconosce la mappa accesa', () => {
    expect([['outdoor', true], ['satellite', false], ['hybrid', true], ['winter', true]].map(([s, n]) => mapIdOf(s as string, n as boolean))).toEqual(['montagna', 'satellite', 'nevesat', 'neve']);
  });
  it('la pagina parte dalla mappa accesa e avvisa se la mappa non è scaricata', () => {
    const html = (map: MapId, hasOutdoor: boolean) => renderToStaticMarkup(<LegendContent map={map} theme="classica" hasOutdoor={hasOutdoor} backLabel="Torna" onClose={() => {}} />);
    expect(html('neve', true)).toMatch(/Simboli della mappa Neve.*aria-checked="false"[^>]*>Tutte le mappe</);
    expect(html('neve', true)).not.toContain('simboli diversi');
    expect(html('montagna', false)).toContain('simboli diversi');
  });
});

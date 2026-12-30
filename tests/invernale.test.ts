import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/maplibreProtocols', () => ({ getDemTile: () => null })); // qui serve solo la logica dei livelli

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

import { applyBaseVisibility, SAVED_DETAIL, SAVED_PHOTO, type BaseVisibility } from '../services/mainMap';
import { buildOutdoorStyle } from '../services/maplibreStyle';
import { loadSatelliteContent, loadWinterContent, saveWinterContent, WINTER_LAYERS } from '../services/mapContent';
import { WINTER_LABELS, WINTER_LINES, WINTER_PAINT } from '../services/winterStyle';

/** Mappa finta: solo livelli, visibilità e colori. */
function fakeMap() {
  const layers: any[] = structuredClone([
    ...buildOutdoorStyle({ origin: '', demMaxZoom: 12, hillshade: true, contourUrl: 'c' } as any).layers, ...WINTER_LINES, ...WINTER_LABELS,
    { id: 'base-osm', type: 'raster', source: 'osm', paint: {} },
  ]);
  layers.splice(layers.findIndex(l => l.id === 'satellite'), 0, ...[SAVED_PHOTO, SAVED_DETAIL].map(id => ({ id, type: 'raster', source: id, paint: {} })) as any[]);
  const get = (id: string) => layers.find(l => l.id === id);
  return {
    layers,
    getStyle: () => ({ layers }), getLayer: get, getLayersOrder: () => layers.map(l => l.id),
    moveLayer: (id: string, before: string) => { const [l] = layers.splice(layers.indexOf(get(id)), 1); layers.splice(layers.indexOf(get(before)), 0, l); },
    setLayoutProperty: (id: string, k: string, v: unknown) => { (get(id).layout ??= {})[k] = v; },
    getPaintProperty: (id: string, k: string) => get(id).paint?.[k],
    setPaintProperty: (id: string, k: string, v: unknown) => { const p = (get(id).paint ??= {}); if (v === undefined) delete p[k]; else p[k] = v; },
  };
}
const view = (style: BaseVisibility['style'], extra: Partial<BaseVisibility> = {}): BaseVisibility => ({
  style, hasOutdoor: true, contours: true, slope: false, aspect: false,
  satellite: loadSatelliteContent(), winter: loadWinterContent(), ...extra,
});
const visible = (m: ReturnType<typeof fakeMap>, id: string) => m.layers.find(l => l.id === id).layout?.visibility !== 'none';

beforeEach(() => store.clear());

describe('mappa Invernale', () => {
  it('parte con piste, impianti, scialpinismo e curve accesi, sentieri spenti', () => {
    const m = fakeMap();
    applyBaseVisibility(m as any, view('winter'));
    for (const id of ['win-piste', 'win-nordic', 'win-skitour', 'win-hike', 'aerialway', 'contour', 'landcover', 'road']) expect(visible(m, id), id).toBe(true);
    for (const id of ['path-t1', 'path-t2-3', 'path-t4', 'path-unknown', 'ferrata', 'piste', 'base-osm']) expect(visible(m, id), id).toBe(false);
  });

  it('scelte salvate prima delle ciaspole: la voce nuova parte accesa', () => {
    store.set('mountpro_content_winter_v1', JSON.stringify({ skitour: false }));
    expect(loadWinterContent()).toMatchObject({ skitour: false, hike: true });
    const m = fakeMap();
    applyBaseVisibility(m as any, view('winter', { winter: { ...loadWinterContent(), hike: false } }));
    for (const id of WINTER_LAYERS.hike) expect(visible(m, id), id).toBe(false);
  });

  it('ogni voce spegne solo i suoi livelli', () => {
    const m = fakeMap();
    applyBaseVisibility(m as any, view('winter', { winter: { ...loadWinterContent(), skitour: false } }));
    for (const id of WINTER_LAYERS.skitour) expect(visible(m, id), id).toBe(false);
    for (const id of WINTER_LAYERS.pistes) expect(visible(m, id), id).toBe(true);
  });

  it('cambiando mappa più volte Montagna torna identica', () => {
    const m = fakeMap();
    applyBaseVisibility(m as any, view('outdoor'));
    const before = JSON.stringify(m.layers);
    for (const s of ['winter', 'satellite', 'winter', 'standard', 'winter', 'outdoor'] as const) applyBaseVisibility(m as any, view(s));
    expect(JSON.stringify(m.layers)).toBe(before);
    for (const l of m.layers.filter(l => l.id.startsWith('win-'))) expect(visible(m, l.id), l.id).toBe(false);
  });

  it('foto salvata: sotto quella della rete e sopra i disegni del terreno; senza rete resta solo lei', () => {
    const m = fakeMap(), at = (id: string) => m.layers.findIndex(l => l.id === id);
    applyBaseVisibility(m as any, view('satellite', { hasSavedPhoto: true, offline: false }));
    expect([visible(m, SAVED_PHOTO), visible(m, 'satellite')]).toEqual([true, true]);
    expect(at('water')).toBeLessThan(at(SAVED_PHOTO)); expect(at(SAVED_PHOTO)).toBeLessThan(at('satellite'));
    applyBaseVisibility(m as any, view('satellite', { hasSavedPhoto: true, offline: true }));
    expect([visible(m, SAVED_PHOTO), visible(m, 'satellite')]).toEqual([true, false]);
    expect(visible(m, SAVED_DETAIL)).toBe(false);
    applyBaseVisibility(m as any, view('satellite', { hasSavedPhoto: true, hasSavedDetail: true, offline: true }));
    expect(visible(m, SAVED_DETAIL)).toBe(true); expect(at(SAVED_PHOTO)).toBeLessThan(at(SAVED_DETAIL)); expect(at(SAVED_DETAIL)).toBeLessThan(at('satellite'));
    applyBaseVisibility(m as any, view('satellite', { hasSavedDetail: true, offline: true }));
    expect(visible(m, 'satellite')).toBe(false);
    // Senza il file scaricato tutto come prima, anche senza rete
    applyBaseVisibility(m as any, view('satellite', { offline: true }));
    expect([visible(m, SAVED_PHOTO), visible(m, 'satellite')]).toEqual([false, true]);
    applyBaseVisibility(m as any, view('outdoor', { hasSavedPhoto: true, hasSavedDetail: true, offline: true }));
    expect([visible(m, SAVED_PHOTO), visible(m, SAVED_DETAIL)]).toEqual([false, false]);
  });

  it('senza la mappa scaricata usa OSM online', () => {
    const m = fakeMap();
    applyBaseVisibility(m as any, view('winter', { hasOutdoor: false }));
    expect(visible(m, 'base-osm')).toBe(true);
    expect(visible(m, 'landcover')).toBe(false);
    expect(visible(m, 'win-piste')).toBe(false);
  });

  it('OpenStreetMap al posto della Montagna è chiara, mai a colori invertiti (difetto 201)', () => {
    for (const style of ['outdoor', 'standard'] as const) {
      const m = fakeMap();
      applyBaseVisibility(m as any, view(style, { hasOutdoor: false }));
      const paint = (prop: string) => (m as any).getPaintProperty('base-osm', prop);
      expect(visible(m, 'base-osm')).toBe(true);
      expect(paint('raster-brightness-min')).toBeLessThan(paint('raster-brightness-max'));
    }
  });

  it('i colori da neve riguardano livelli che esistono', () => {
    const ids = new Set(fakeMap().layers.map(l => l.id));
    for (const [id] of WINTER_PAINT) expect(ids.has(id), id).toBe(true);
    for (const id of Object.values(WINTER_LAYERS).flat()) expect(ids.has(id), id).toBe(true);
  });

  it('le scelte restano salvate e non toccano il Satellite', () => {
    saveWinterContent({ ...loadWinterContent(), trails: true, contours: false });
    expect(loadWinterContent()).toMatchObject({ trails: true, contours: false, pistes: true });
    expect(loadSatelliteContent().contours).toBe(false);
    expect(loadSatelliteContent().trails).toBe(true);
  });
});

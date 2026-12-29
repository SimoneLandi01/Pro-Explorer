// Richiesta 44, Lista: prima i punti stavano nell'ordine dell'archivio, vuota senza tipi scelti, con schede mezze vuote («Posti n.d.»)
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import PoiList, { byDistance, LIST_PAGE } from '../components/PoiList';
import { POIType } from '../types';
import { inView, mapView } from '../utils/mapView';
import { fmtKm } from '../utils/poiText';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
beforeEach(() => store.clear());

const HERE = { lat: 46.48, lng: 11.77 };
const poi = (id: string, dLat: number, more = {}): any => ({ id, name: `Punto ${id}`, type: POIType.REFUGE, altitude: 2000.4, coordinates: { lat: HERE.lat + dLat, lng: HERE.lng }, description: '', categoryLabel: 'Rifugio', locality: 'Canazei', ...more });
const pois = [poi('lontano', 0.5), poi('vicino', 0.001), poi('medio', -0.05)];
const page = (more = {}) => renderToStaticMarkup(<PoiList {...{ pois, position: null, center: HERE, mapShape: () => null, first: null, orderOpen: false, setOrderOpen: () => {}, anyType: false, favorites: new Set(['medio']), highlightedId: null, onOpen: () => {}, toggleFavorite: () => {}, openFilters: () => {}, ...more }} />);
const ids = (html: string) => [...html.matchAll(/id="poi-card-([^"]+)"/g)].map(m => m[1]);

describe('ordine (difetto 179)', () => {
  it('dal più vicino, senza toccare l\'elenco di partenza', () => {
    expect(byDistance(pois, HERE).map(p => p.id)).toEqual(['vicino', 'medio', 'lontano']); expect(pois[0].id).toBe('lontano');
    expect(ids(page())).toEqual(['vicino', 'medio', 'lontano']);
  });
  it('parte da dove sei, se si sa; la testata dice da dove', () => {
    expect(page()).toContain('Distanze dal centro della mappa');
    const html = page({ position: { lat: HERE.lat + 0.5, lng: HERE.lng } });
    expect(html).toContain('Distanze da dove sei'); expect(ids(html)[0]).toBe('lontano');
  });
  it('il punto chiesto sta in cima una volta sola, anche fuori dai filtri', () => {
    expect(ids(page({ first: pois[0] }))).toEqual(['lontano', 'vicino', 'medio']);
    expect(ids(page({ first: poi('altro', 0.2) }))).toEqual(['altro', 'vicino', 'medio', 'lontano']);
  });
  it('mille punti: se ne disegnano pochi alla volta', () => {
    const many = Array.from({ length: 1000 }, (_, i) => poi(`p${i}`, i / 1000)), html = page({ pois: many, first: many[999] });
    expect(ids(html)).toHaveLength(LIST_PAGE); expect(html).toContain('1000 punti'); expect(html).toContain('Carico altri punti');
  });
});

describe('prima i punti in mappa (richiesta del 29/12/2026)', () => {
  const box = (d: number, lat = HERE.lat) => [[d, -d], [d, d], [-d, d], [-d, -d]].map(([a, b]) => ({ lat: lat + a, lng: HERE.lng + b }));
  const groups = (html: string) => [...html.matchAll(/data-list-group="([^"]*)"/g)].map(m => m[1]);
  it('prima quelli inquadrati, poi gli altri; in ogni gruppo dal più vicino', () => {
    // Mappa spostata lontano da te: i punti inquadrati passano davanti a quelli vicini a te
    const html = page({ position: HERE, mapShape: () => box(0.1, HERE.lat + 0.5) });
    expect(ids(html)).toEqual(['lontano', 'vicino', 'medio']); expect(groups(html)).toEqual(['Nella vista della mappa', 'Fuori dalla vista della mappa']);
    expect(html).toContain('Nella vista della mappa: 1'); expect(html).toContain('Fuori dalla vista della mappa: 2');
  });
  it('«Dal più vicino», ricordato, li ordina tutti insieme', () => {
    store.set('mountpro_list_order_v1', 'near'); const html = page({ position: HERE, mapShape: () => box(0.1, HERE.lat + 0.5) });
    expect(ids(html)).toEqual(['vicino', 'medio', 'lontano']); expect(html).toContain('aria-label="Ordine: Dal più vicino"'); expect(html).not.toContain('role="menu"');
    const open = page({ orderOpen: true, mapShape: () => box(1) }); expect(open).toMatch(/aria-checked="true"[^>]*>Dal più vicino/); expect(open).toMatch(/aria-checked="false"[^>]*>Prima in mappa/);
  });
  it('gruppi vuoti non scritti; il punto chiesto resta sopra a tutti, una volta sola', () => {
    expect(groups(page({ mapShape: () => box(2) }))).toEqual(['Nella vista della mappa']);
    const html = page({ first: pois[0], mapShape: () => box(0.01) }); expect(ids(html)).toEqual(['lontano', 'vicino', 'medio']); expect(groups(html)[0]).toBe('Punto scelto');
    // Fuori dai filtri non si conta, e se i filtri tolgono tutto lo si dice lo stesso
    expect(page({ first: poi('altro', 0.2) })).toContain('3 punti'); const none = page({ pois: [], first: poi('altro', 0.2) }); expect(none).toContain('Nessun punto con questi filtri'); expect(ids(none)).toEqual(['altro']);
  });
  it('mille punti in due gruppi: se ne disegnano sempre pochi alla volta', () => {
    const many = Array.from({ length: 1000 }, (_, i) => poi(`p${i}`, i / 1000)), html = page({ pois: many, mapShape: () => box(0.0405) });
    expect(ids(html)).toHaveLength(LIST_PAGE); expect(ids(html).slice(39, 42)).toEqual(['p39', 'p40', 'p41']); expect(html).toContain('Fuori dalla vista della mappa: 959');
  });
  it('mappa ruotata: conta quello che si vede, non il riquadro che la contiene', () => {
    const turned = [{ lat: 1, lng: 0 }, { lat: 0, lng: 1 }, { lat: -1, lng: 0 }, { lat: 0, lng: -1 }];
    expect(inView(turned, { lat: 0.4, lng: 0.4 })).toBe(true); expect(inView(turned, { lat: 0.9, lng: 0.9 })).toBe(false); expect(inView([...turned].reverse(), { lat: 0.4, lng: 0.4 })).toBe(true);
  });
  const camera = (more = {}): any => { const c = { pitch: 0, bearing: 0, zoom: 13, w: 400, h: 800, ...more }; return { getContainer: () => ({ clientWidth: c.w, clientHeight: c.h }), getCenter: () => HERE, getZoom: () => c.zoom, getBearing: () => c.bearing, getPitch: () => c.pitch, getVerticalFieldOfView: () => 36.87 }; };
  const north = (km: number) => ({ lat: HERE.lat + km / 111.19, lng: HERE.lng }), east = (km: number) => ({ lat: HERE.lat, lng: HERE.lng + km / (111.19 * Math.cos((HERE.lat * Math.PI) / 180)) });
  it('mappa dritta: misure giuste (zoom 13, 400 × 800: circa 2,6 × 5,3 km)', () => {
    const view = mapView(camera())!;
    expect([inView(view, north(2.5)), inView(view, north(2.8)), inView(view, east(1.2)), inView(view, east(1.5)), inView(view, north(-2.5)), inView(view, north(-2.8))]).toEqual([true, false, true, false, true, false]);
    const turned = mapView(camera({ bearing: 90 }))!; expect([inView(turned, east(2.5)), inView(turned, north(1.5))]).toEqual([true, false]);
  });
  it('mappa inclinata: si vede molto più lontano davanti, mai all\'infinito; nascosta o assente: niente gruppi', () => {
    const view = mapView(camera({ pitch: 60 }))!; // a mano: 3,3 km dietro, 12,4 davanti
    expect([inView(view, north(-3)), inView(view, north(-3.6)), inView(view, north(12)), inView(view, north(13)), inView(view, { lat: north(5).lat, lng: east(2).lng })]).toEqual([true, false, true, false, true]);
    for (const c of mapView(camera({ pitch: 75 }))!) expect(Math.abs(c.lat - HERE.lat)).toBeLessThan(1);
    expect(mapView(camera({ w: 0, h: 0 }))).toBeNull(); expect(mapView(null)).toBeNull();
  });
});

describe('righe', () => {
  it('distanza, quota intera, tipo e comune; dei dati solo quelli che si sanno', () => {
    const html = page({ pois: [poi('a', 0.01, { capacity: 40, hasWater: true, userNote: 'legna finita' })] });
    for (const t of ['1,1 km', '2000 m', 'Rifugio · Canazei', 'Posti letto: 40', 'Acqua: Presente', 'Nota: legna finita', '1 punto<']) expect(html).toContain(t);
    // Senza nome: il tipo una volta sola
    const plain = page({ pois: [poi('b', 0.01, { name: 'Fontana Senza Nome', categoryLabel: 'Fontana / Sorgente' })] });
    expect(plain).toContain('>Fontana<'); expect(plain).toContain('>Canazei<'); expect(plain).not.toMatch(/Senza Nome|Sorgente/);
    expect(page({ pois: Array.from({ length: 12345 }, (_, i) => poi(`p${i}`, 0.01)) })).toContain('12.345 punti');
    expect(page()).not.toMatch(/n\.d\.|Non indicat|Rilevamento/);
  });
  it('testi da 12, pulsanti da 44, cuore acceso per i preferiti', () => {
    const html = page(); expect(html).not.toMatch(/text-\[(8|9|10|11)(\.5)?px\]/);
    expect([...html.matchAll(/<button\b[^>]*class="([^"]*)"/g)].filter(m => !/\bh-11 w-11\b|min-h-1[12]|\btouch\b/.test(m[1]))).toEqual([]);
    expect(html.match(/aria-pressed="true" aria-label="Preferito"/g)).toHaveLength(1);
  });
  it('vuota: dice che sono i filtri; senza tipi scelti dice che ci sono tutti', () => {
    expect(page({ pois: [] })).toMatch(/Nessun punto con questi filtri.*Apri i Filtri/); expect(page({ anyType: true })).toContain('Ci sono tutti i tipi');
  });
});

it('distanza scritta uguale ovunque', () => {
  expect([0, 0.35, 0.9996, 1, 4.24, 99.94, 99.96, 128.4].map(fmtKm)).toEqual(['0 m', '350 m', '1,0 km', '1,0 km', '4,2 km', '99,9 km', '100 km', '128 km']);
});

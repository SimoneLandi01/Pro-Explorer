// «Escursionismo» evita le ferrate solo con la rete dei sentieri nel telefono: se risponde un servizio in rete la barra lo dice (difetto 162).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Leg = { coords: [number, number][]; lengthM: number; upM: number; downM: number; seconds: number; parts: [] } | null;
let graph: { snapped: []; legs: Leg[] } | null = null;
vi.mock('../services/demSample', () => ({ profileDemZoom: () => 12, elevationsFromDem: async (p: unknown[]) => p.map(() => 1500) }));
vi.mock('../services/trailRouting', () => ({ routeOnTrailGraph: async () => graph }));
const { computeHikingTourRoute } = await import('../services/osmService');
const { default: DrawRouteBar } = await import('../components/DrawRouteBar');

const stops = [46.48, 46.49, 46.5].map((lat, i) => ({ id: `t${i}`, name: `Tappa ${i}`, lat, lng: 11.8, altitude: null }));
const leg = (i: number): Leg => ({ coords: [[stops[i].lat, 11.8], [stops[i + 1].lat, 11.8]], lengthM: 1112, upM: 0, downM: 0, seconds: 900, parts: [] });
const coordinates = Array.from({ length: 30 }, (_, i) => [11.8, 46.48 + (0.02 * i) / 29, 1500]);
let online = true;
const route = () => computeHikingTourRoute(stops, false, 'hike');
const bar = async (tourProfile = 'hike', isComputingTour = false) => {
  const props = { computedTourRoute: await route(), tourWaypoints: stops, isDrawingTour: true, tourProfile, isComputingTour, addTapWaypointRef: {}, mapRef: {}, tourHistoryLen: 0 };
  return renderToStaticMarkup(<DrawRouteBar {...(props as unknown as Parameters<typeof DrawRouteBar>[0])} />);
};

describe('avviso «Escursionismo»', () => {
  beforeEach(() => {
    online = true; graph = null;
    vi.stubGlobal('navigator', { get onLine() { return online; } });
    vi.stubGlobal('fetch', async (u: unknown) => {
      if (!/brouter/.test(String(u))) throw new Error('senza rete');
      return new Response(JSON.stringify({ features: [{ geometry: { coordinates } }] }));
    });
  });
  it('senza la mappa Montagna dice di scaricarla', async () => {
    expect((await route())!.profileIgnored).toBe('no-map');
    expect(await bar()).toMatch(/non evita ferrate e tratti difficili: scarica la mappa Montagna/);
  });
  it('con una tappa non collegata ai sentieri dice perché', async () => {
    graph = { snapped: [], legs: [leg(0), null] };
    expect((await route())!.profileIgnored).toBe('no-link');
    expect(await bar()).toMatch(/non evita ferrate e tratti difficili: la mappa Montagna non ha sentieri/);
  });
  it('tace con i sentieri del telefono, con «Alpinismo» e durante il calcolo', async () => {
    expect(await bar('alpine')).not.toMatch(/data-profile-ignored/);
    expect(await bar('hike', true)).not.toMatch(/data-profile-ignored/);
    graph = { snapped: [], legs: [leg(0), leg(1)] };
    expect((await route())!.profileIgnored).toBeUndefined();
    expect(await bar()).not.toMatch(/data-profile-ignored/);
  });
  it('senza rete resta solo l\'avviso della linea retta', async () => {
    online = false; vi.stubGlobal('fetch', async () => { throw new Error('senza rete'); });
    const html = await bar();
    expect(html).toMatch(/Linea retta/);
    expect(html).not.toMatch(/data-profile-ignored/);
  });
});

import fs from 'node:fs';
import Supercluster from 'supercluster';
import { describe, expect, it } from 'vitest';
import { countByType, createClusterIcon, groupZoom, POI_COLORS, POI_COLORS_ON_DARK, type TypeCounts } from '../services/mapIcons';
import { mapIdsOf } from '../utils/mapPoint';
import { POIType, type POI } from '../types';

const poi = (type: POIType, i: number) => ({ type: 'Feature' as const, properties: { poi: { id: `${i}`, type } as POI }, geometry: { type: 'Point' as const, coordinates: [11.77 + i * 1e-5, 46.47] } });

describe('gruppi di punti (difetto 91)', () => {
  it('conta i punti per tipo, senza mescolare i gruppi tra uno zoom e l\'altro', () => {
    const types = [POIType.REFUGE, POIType.REFUGE, POIType.BIVOUAC, POIType.FOUNTAIN, POIType.FOUNTAIN, POIType.FOUNTAIN];
    const sc = new Supercluster<{ poi: POI }, TypeCounts>({ radius: 72, maxZoom: 15, minPoints: 2, ...countByType });
    sc.load(types.map(poi));
    for (const zoom of [15, 12, 8, 3]) {
      const [c] = sc.getClusters([-180, -85, 180, 85], zoom);
      expect((c.properties as unknown as TypeCounts).byType).toEqual({ Rifugio: 2, Bivacco: 1, Fontana: 3 });
    }
  });
  it('un pallino nero per tipo, col numero e il bordo del suo colore', () => {
    const { html } = createClusterIcon({ byType: { Fontana: 1200, Rifugio: 7 } });
    const dots = html.match(/<span data-cluster-type.*?<\/span>/g)!;
    expect(dots).toHaveLength(2);
    expect(dots[0]).toMatch(/Rifugio.*bg-zinc-950.*>7</); expect(dots[0]).toContain(POI_COLORS_ON_DARK.Rifugio);
    expect(dots[1]).toMatch(/Fontana.*bg-zinc-950.*>999\+</); expect(dots[1]).toContain(POI_COLORS_ON_DARK.Fontana);
  });
  it('da lontano, con più tipi accesi, i gruppi sono di meno', () => {
    expect([1, 2, 5].map(types => groupZoom(9, types))).toEqual([9, 8, 7]);
    expect([1, 2, 5].map(types => groupZoom(12, types))).toEqual([12, 12, 12]);
    for (const types of [1, 2, 5]) for (let z = 1; z < 18; z++) expect(groupZoom(z + 1, types)).toBeGreaterThanOrEqual(groupZoom(z, types)); // ingrandendo non si riuniscono
  });
  it('ogni tipo ha un colore diverso', () => {
    for (const colors of [POI_COLORS, POI_COLORS_ON_DARK]) {
      expect(Object.keys(colors).sort()).toEqual(Object.values(POIType).sort());
      expect(new Set(Object.values(colors)).size).toBe(5);
    }
  });
});

describe('icona piccola sotto la goccia (difetto 90)', () => {
  it('numero del punto nella mappa dal suo id OSM', () => {
    expect(mapIdsOf('osm-123')).toEqual([1231, 1232]);
    expect(mapIdsOf('osm-r123')).toEqual([1233]);
    expect(mapIdsOf('photon-9')).toEqual([]);
  });
  it('tutti i livelli dei punti si spengono quando il punto è scelto', () => {
    const style = fs.readFileSync('services/maplibreStyle.ts', 'utf8');
    for (const id of ['poi-detail', 'poi-minor', 'poi-lake', 'poi-main']) expect(style.slice(style.indexOf(`id: '${id}'`)).split("\n      {")[0], id).toContain("'icon-opacity': UNLESS_PICKED");
    expect(style.slice(style.indexOf("id: 'peak-dot'")).split("\n      {")[0]).toContain("'circle-opacity': UNLESS_PICKED");
  });
});

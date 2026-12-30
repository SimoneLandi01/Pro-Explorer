// Difetto 150: la mappa metteva insieme fontane qualsiasi e acqua potabile. Quella nuova le separa; chi ha ancora quella vecchia non deve leggere che si beve
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { makeWaypoint, readWaypoints, trackToGpx } from '../services/gpxFile';
import { describeFeature } from '../services/mapInspect';
import { mapLegend } from '../services/mapLegend';
import { buildOutdoorStyle } from '../services/maplibreStyle';
import { MAP_POI_LABELS } from '../services/mapPoiLabels';
import type { LoadedTrack } from '../services/trackTypes';
import { POIType } from '../types';

const OLD = 'Fontana o acqua potabile';
const KINDS = ['drinking', 'fountain', 'water'];
const card = (kind: string, name?: string) => describeFeature({ sourceLayer: 'pois', properties: { kind, name }, geometry: { type: 'Point', coordinates: [11.77, 46.47] } } as never, { lat: 46.47, lng: 11.77 } as never)!;
const read = (type: string) => readWaypoints(new DOMParser().parseFromString(`<gpx><wpt lat="46" lon="11"><name>F</name><type>${type}</type></wpt></gpx>`, 'text/xml') as unknown as Document)[0];

describe('fontane della mappa', () => {
  it('mappa nuova: acqua potabile e fontana sono due cose', () => {
    expect(card('drinking').title).toBe('Acqua potabile');
    expect(card('fountain').title).toBe('Fontana (acqua non garantita)');
    expect(card('fountain', 'Fontana Vecchia')).toMatchObject({ title: 'Fontana Vecchia', kindLabel: 'Fontana (acqua non garantita)' });
  });
  it('mappa vecchia: la scheda non promette che l\'acqua si beva', () => {
    expect(card('water')).toMatchObject({ title: OLD, kindLabel: OLD });
  });
  it('tutti e tre i tipi si disegnano', () => {
    const filter = JSON.stringify((buildOutdoorStyle({ origin: '', demMaxZoom: 12 }).layers.find(l => l.id === 'poi-main') as any).filter);
    for (const k of KINDS) expect(filter).toContain(`"${k}"`);
  });
  it('scheda e legenda usano lo stesso nome, e la legenda avvisa chi ha la mappa vecchia', () => {
    const items = mapLegend('montagna').flatMap(s => s.items).filter(i => i.sample.type === 'icon' && KINDS.includes(i.sample.kind));
    expect(items.map(i => i.label)).toEqual(['Acqua potabile', 'Fontana (acqua non garantita)']);
    expect(items[0].note).toMatch(/mappa vecchia/);
  });
  it('esportati in un GPX e riletti tengono nome, tipo e simbolo', () => {
    for (const mapKind of KINDS) {
      const label = MAP_POI_LABELS[mapKind];
      const point = makeWaypoint({ lat: 46, lng: 11, name: 'F', label, type: POIType.FOUNTAIN, mapKind });
      const gpx = trackToGpx({ id: 't', name: 'G', waypoints: [point], latlngs: [[46, 11], [46.001, 11]], stats: {}, points: [{ lat: 46, lng: 11, ele: 1000 }, { lat: 46.001, lng: 11, ele: 1010 }] } as unknown as LoadedTrack);
      expect(gpx).toContain(`<type>${label}</type>`);
      expect(read(label), mapKind).toMatchObject({ type: 'Fontana', mapKind });
    }
  });
});

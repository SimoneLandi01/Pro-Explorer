// Difetto 150: la mappa mette insieme fontane qualsiasi e acqua potabile, quindi l'app non può dire che si beve
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { makeWaypoint, readWaypoints, trackToGpx } from '../services/gpxFile';
import { describeFeature } from '../services/mapInspect';
import { mapLegend } from '../services/mapLegend';
import type { LoadedTrack } from '../services/trackTypes';
import { POIType } from '../types';

const NAME = 'Fontana o acqua potabile';
const feature = (name?: string) => ({ sourceLayer: 'pois', properties: { kind: 'water', name }, geometry: { type: 'Point', coordinates: [11.77, 46.47] } }) as never;
const card = (name?: string) => describeFeature(feature(name), { lat: 46.47, lng: 11.77 } as never)!;
const read = (type: string) => readWaypoints(new DOMParser().parseFromString(`<gpx><wpt lat="46" lon="11"><name>F</name><type>${type}</type></wpt></gpx>`, 'text/xml') as unknown as Document)[0];

describe('fontane della mappa', () => {
  it('la scheda non promette che l\'acqua si beva', () => {
    expect(card()).toMatchObject({ title: NAME, kindLabel: NAME });
    expect(card('Fontana Vecchia')).toMatchObject({ title: 'Fontana Vecchia', kindLabel: NAME });
  });
  it('scheda e legenda usano lo stesso nome', () => {
    const labels = mapLegend('montagna').flatMap(s => s.items).filter(i => i.sample.type === 'icon' && i.sample.kind === 'water').map(i => i.label);
    expect(labels).toEqual([NAME]);
  });
  it('i GPX già esportati con «Acqua potabile» tengono lo stesso simbolo, quelli nuovi anche', () => {
    expect(read('Acqua potabile')).toMatchObject({ type: 'Fontana', mapKind: 'water' });
    const point = makeWaypoint({ lat: 46, lng: 11, name: 'F', label: NAME, type: POIType.FOUNTAIN, mapKind: 'water' });
    const gpx = trackToGpx({ id: 't', name: 'G', waypoints: [point], latlngs: [[46, 11], [46.001, 11]], stats: {}, points: [{ lat: 46, lng: 11, ele: 1000 }, { lat: 46.001, lng: 11, ele: 1010 }] } as unknown as LoadedTrack);
    expect(gpx).toContain(`<type>${NAME}</type>`);
    expect(read(NAME)).toMatchObject({ type: 'Fontana', mapKind: 'water' });
  });
});

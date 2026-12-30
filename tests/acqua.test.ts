// L'acqua ha lo stesso tipo, simbolo, nome e scheda ovunque (proprietario, 30/12/2026): mappa, Filtri, Lista, scheda, GPX
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { poiToGpxPoint } from '../services/gpxFile';
import { poiGlyph } from '../services/mapImages';
import { createCustomIcon } from '../services/mapIcons';
import { describeFeature } from '../services/mapInspect';
import { processOsmElements } from '../services/osmService';
import { POIType, type POI } from '../types';
import { mapIdsOf, poiIdOf, poiToPoint } from '../utils/mapPoint';
import { listKind } from '../utils/placeKind';
import { matchesPoiFilter } from '../utils/poiFilter';
import { mergeDownloaded } from '../utils/poiMerge';
import { nameText } from '../utils/water';

const poi = (tags: Record<string, string>, id = 7): POI => processOsmElements([{ type: 'node', id, lat: 46.47, lon: 11.77, tags }], 'All')[0];
const EMPTY_FILTERS = { types: [] as POIType[], minAltitude: 0, maxAltitude: 4810, exposures: [], water: null, drinkable: false, roof: false, minCapacity: 0, fireplace: false, fee: false, open: false };
const TAP = { amenity: 'drinking_water' }, BASIN = { amenity: 'fountain' }, SPRING = { natural: 'spring' };
const onMap = (kind: string) => describeFeature({ id: 71, sourceLayer: 'pois', properties: { kind }, geometry: { type: 'Point', coordinates: [11.77, 46.47] } } as never, { lat: 46.47, lng: 11.77 } as never)!;

describe('acqua uguale ovunque', () => {
  it.each([['drinking', TAP], ['fountain', BASIN], ['spring', SPRING], ['drinking', { ...BASIN, drinking_water: 'yes' }]])('%s: tipo, simbolo e nome della mappa', (kind, tags) => {
    const p = poi(tags as Record<string, string>), card = poiToPoint(p, null, false);
    expect(p.type).toBe(POIType.FOUNTAIN);
    expect([card.title, card.kindLabel]).toEqual([onMap(kind).title, onMap(kind).kindLabel]);
    expect(listKind(p)).toBe(kind);
    for (const selected of [false, true]) {
      const html = createCustomIcon(p, selected, false).html as string;
      expect(html).toContain(poiGlyph(kind).paths);
      expect(html).toContain(`data-kind="${kind}"`);
    }
    expect(poiToGpxPoint(p).type).toBe(card.kindLabel);
  });
  it('un rubinetto con scritto «non potabile» non sembra potabile', () => {
    const p = poi({ ...TAP, drinking_water: 'no' });
    expect(p).toMatchObject({ waterKind: 'fountain', drinkable: false });
    expect(poiToPoint(p, null, false).facts).toContainEqual({ label: 'Acqua', value: 'Non potabile' });
  });
  it('potabile, non potabile e non si sa sono tre risposte diverse, anche nella scheda piccola', () => {
    const water = (tags: Record<string, string>) => poiToPoint(poi({ ...SPRING, ...tags }), null, false).facts!.find(f => f.label === 'Acqua')?.value;
    expect([water({ drinking_water: 'yes' }), water({ drinking_water: 'no' }), water({})]).toEqual(['Potabile', 'Non potabile', 'Non si sa se è potabile']);
  });
  it('dal numero della mappa si torna al punto dell\'elenco', () => {
    for (const id of ['osm-123', 'osm-r45']) for (const n of mapIdsOf(id)) expect(poiIdOf(n)).toBe(id);
  });
  it('«solo potabili» tocca solo fontane e sorgenti', () => {
    const f = { ...EMPTY_FILTERS, types: Object.values(POIType), drinkable: true };
    const passes = [TAP, BASIN, SPRING, { ...SPRING, drinking_water: 'yes' }, { ...TAP, drinking_water: 'no' }, { tourism: 'viewpoint' }].map(t => matchesPoiFilter(poi(t as Record<string, string>), f));
    expect(passes).toEqual([true, false, false, true, false, true]);
    expect(matchesPoiFilter(poi(BASIN), { ...f, drinkable: false })).toBe(true);
  });
  it('sotto il livello del mare un punto resta, se la quota minima non è scelta', () => {
    const low = { ...poi(TAP), altitude: -2 }, f = { ...EMPTY_FILTERS, types: [POIType.FOUNTAIN] };
    expect([matchesPoiFilter(low, f), matchesPoiFilter(low, { ...f, minAltitude: 50 })]).toEqual([true, false]);
  });
  it('un punto salvato da una versione vecchia riceve il tipo di acqua e tiene la nota', () => {
    const { waterKind, ...old } = { ...poi(SPRING), drinkable: false, userNote: 'fresca' };
    const { all, changed } = mergeDownloaded([old], [poi(SPRING)]);
    expect(waterKind).toBe('spring');
    expect(all[0]).toMatchObject({ waterKind: 'spring', drinkable: undefined, userNote: 'fresca' });
    expect(changed).toHaveLength(1);
    expect(mergeDownloaded(all, [poi(SPRING)]).changed).toHaveLength(0);
    expect(createCustomIcon(old, false, false).html).toContain(poiGlyph('app-fountain').paths); // finché non arriva il dato
  });
  it('nell\'archivio dell\'app ci sono le vasche e ogni punto d\'acqua ha il suo tipo', () => {
    const all = processOsmElements(JSON.parse(readFileSync('public/data/poi-nordest.json', 'utf8')).elements, [POIType.FOUNTAIN]);
    const count = (k?: string) => all.filter(p => p.waterKind === k).length;
    expect(count('fountain')).toBeGreaterThan(1000);
    expect(count('drinking')).toBeGreaterThan(14000);
    expect(count('spring')).toBeGreaterThan(2000);
    expect(count(undefined)).toBe(0);
    expect(all.some(p => / senza nome$/i.test(nameText(p)))).toBe(false);
  });
});

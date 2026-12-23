import { describe, expect, it } from 'vitest';
import { createCustomIcon, createSelectedPin } from '../services/mapIcons';
import { poiGlyph } from '../services/mapImages';
import { MAP_POI_LABELS } from '../services/mapInspect';
import { POIType, type POI } from '../types';

// Difetto 90: solo rifugi e bivacchi diventavano una goccia grande, gli altri punti restavano un'icona o un tondo
const DROP = 'M12 2C7.58 2 4 5.58 4 10C4 15.2';

describe('punto scelto', () => {
  it('ogni punto della mappa diventa una goccia grande col suo simbolo', () => {
    const unknown = poiGlyph('mai-visto').paths;
    for (const kind of [...Object.keys(MAP_POI_LABELS), 'peak', 'saddle']) {
      const icon = createSelectedPin(kind), glyph = poiGlyph(kind);
      expect(icon.iconSize, kind).toEqual([44, 44]);
      expect(icon.html, kind).toContain(DROP);
      expect(icon.html, kind).toContain(glyph.paths);
      expect(glyph.paths, `${kind}: manca il simbolo`).not.toBe(unknown);
    }
  });
  it('anche i punti dei Filtri: tutti goccia quando scelti', () => {
    for (const type of [POIType.REFUGE, POIType.BIVOUAC, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT]) {
      const poi = { id: 'x', name: 'Prova', type, coordinates: { lat: 46.4, lng: 11.8 }, altitude: 2000 } as POI;
      const icon = createCustomIcon(poi, true, false);
      expect(icon.html, type).toContain(DROP);
      expect(icon.iconSize, type).toEqual([44, 44]);
    }
  });
});

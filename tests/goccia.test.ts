import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCustomIcon, createSelectedPin } from '../services/mapIcons';
import { poiGlyph } from '../services/mapImages';
import { MAP_POI_LABELS } from '../services/mapPoiLabels';
import { enrichPoiWithOsmAndMeta } from '../services/localSearch';
import { NAME_KIND_INFO } from '../services/osmService';
import { POIType, type POI } from '../types';
import { FILTER_LABELS, placeKind } from '../utils/placeKind';

// Difetto 90: solo rifugi e bivacchi diventavano una goccia grande, gli altri punti restavano un'icona o un tondo
const DROP = 'M12 2C7.58 2 4 5.58 4 10C4 15.2';

describe('punto scelto', () => {
  it('grotte e pozzi hanno il loro simbolo, non quello della cima', () => {
    expect(placeKind({ id: 'nam-1', categoryLabel: 'Grotta' })).toBe('cave');
    const cave = poiGlyph('cave').paths;
    for (const other of ['peak', 'saddle', 'valley', 'mai-visto']) expect(cave, other).not.toBe(poiGlyph(other).paths);
  });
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

// Difetto 112: cime, paesi, alberghi scelti nella ricerca avevano la goccia viola dei punti panoramici
describe('punto scelto dalla ricerca', () => {
  const found = (categoryLabel: string | undefined, name = 'Prova', type = POIType.VIEWPOINT) =>
    ({ id: 'nam-x', name, type, categoryLabel, coordinates: { lat: 46.4, lng: 11.8 }, altitude: 2000 }) as POI;
  it('ogni tipo della ricerca ha il suo simbolo, anche quelli trovati in rete', () => {
    const src = fs.readFileSync('services/osmService.ts', 'utf8');
    const start = src.indexOf('export const classifyOsmSearchFeature'), body = src.slice(start, src.indexOf('// --- HELPER', start));
    const online = [...body.matchAll(/'([A-ZÀ-Ü][a-zà-ü]+(?: (?:\/ )?[A-Za-zà-ü']+)*)'/g)].map(m => m[1]);
    const labels = new Set([...Object.values(NAME_KIND_INFO).map(v => v[1]), ...online]);
    expect(labels.size).toBeGreaterThan(30);
    const unknown = poiGlyph('mai-visto').paths;
    for (const label of labels) {
      if (FILTER_LABELS.includes(label)) continue;
      const kind = placeKind({ id: 'nam-x', categoryLabel: label });
      expect(kind, `«${label}» senza simbolo`).not.toBeNull();
      if (kind !== 'place') expect(poiGlyph(kind!).paths, label).not.toBe(unknown);
      const icon = createCustomIcon(found(label), true, false);
      expect(icon.html, label).toContain(`data-kind="${kind}"`);
      expect(icon.html, label).toContain(poiGlyph(kind!).color);
      expect(icon.html, label).not.toContain(poiGlyph('viewpoint').paths); // il punto panoramico viola
    }
  });
  it('conta il tipo, non una parola nel nome', () => {
    expect(createCustomIcon(found('Frazione', 'Fontanazzo'), true, false).html).toContain('data-kind="hamlet"');
    expect(createCustomIcon(found('Albergo', 'Rifugio Prova'), true, false).html).toContain('data-kind="hotel"');
  });
  it('un punto dell\'app tiene il suo tipo anche se il nome ne ricorda un altro o l\'etichetta salvata è vecchia', () => {
    const own = (name: string, type: POIType, categoryLabel?: string) => ({ ...found(categoryLabel, name, type), id: 'osm-1' });
    expect(enrichPoiWithOsmAndMeta(own('Val Bertone', POIType.PICNIC)).categoryLabel).toBe('Area picnic');
    expect(enrichPoiWithOsmAndMeta(own('Rio Bianco', POIType.FOUNTAIN)).categoryLabel).toBe('Fontana / Sorgente');
    expect(placeKind(own('Belvedere', POIType.VIEWPOINT, 'Picco montuoso'))).toBeNull();
  });
  it('un punto panoramico vero resta viola e la ricerca non lo chiama più «Picco montuoso»', () => {
    const p = enrichPoiWithOsmAndMeta({ ...found(undefined, 'Belvedere'), id: 'osm-2' });
    expect(p.categoryLabel).toBe('Punto panoramico');
    expect(createCustomIcon(p, true, false).html).toContain(poiGlyph('viewpoint').paths); // il binocolo, come sulla mappa
  });
});

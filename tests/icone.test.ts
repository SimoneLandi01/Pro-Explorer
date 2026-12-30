import { describe, expect, it } from 'vitest';
import { GLYPH_KINDS, poiGlyph } from '../services/mapImages';
import { MAP_POI_LABELS } from '../services/mapPoiLabels';
import { listKind } from '../utils/placeKind';
import { classifyOsmSearchFeature } from '../services/osmService';
import { createCustomIcon } from '../services/mapIcons';

// Difetto 118: cima, passo, valle e cresta avevano la stessa montagna; bivacco e campeggio la stessa tenda...
describe('un tipo, un simbolo', () => {
  // Lo stesso disegno solo dove il tipo è lo stesso: i punti dell'app usano i disegni della mappa, l'acqua delle mappe vecchie il rubinetto
  const SAME = [['drinking', 'water'], ['spring', 'app-fountain'], ['picnic', 'app-picnic'], ['viewpoint', 'app-viewpoint']];
  it('nessun tipo di punto usa il disegno di un altro', () => {
    const seen = new Map<string, string>(), twins: string[][] = [];
    for (const k of [...new Set([...GLYPH_KINDS, ...Object.keys(MAP_POI_LABELS)])]) {
      const p = poiGlyph(k).paths, other = seen.get(p);
      if (other) twins.push([other, k]); else seen.set(p, k);
    }
    expect(twins).toEqual(SAME);
  });
  it('solo linee, nessun pieno: è lo stile scelto dal proprietario', () => {
    for (const k of GLYPH_KINDS) expect(poiGlyph(k).paths, k).not.toMatch(/fill="(?!none)/);
  });
  it('ogni tipo della mappa, dei sentieri e degli impianti ha un simbolo suo, non il segnaposto generico', () => {
    const generic = poiGlyph('place').paths;
    for (const k of [...Object.keys(MAP_POI_LABELS), 'rifugio', 'bivacco', 'peak', 'saddle', 'ferrata', 'path', 'track', 'lift', 'aerialway', 'piste']) expect(poiGlyph(k).paths, k).not.toBe(generic);
  });
  it('nei risultati della ricerca il simbolo è quello del punto', () => {
    const k = (id: string, type: string, categoryLabel?: string) => listKind({ id, type, categoryLabel } as any);
    expect(k('nam-saddle-1', 'Punto Panoramico', 'Passo montano')).toBe('saddle');
    expect(k('nam-path-1', 'Punto Panoramico', 'Sentiero')).toBe('path');
    expect(k('osm-1', 'Bivacco')).toBe('bivacco');
    expect(k('osm-2', 'Rifugio', 'Rifugio')).toBe('rifugio');
  });
  it('un luogo trovato in rete ha il suo tipo, non «Luogo»', () => {
    const label = (key: string, value: string, name: string) => classifyOsmSearchFeature({ name, [key]: value }, key, value, name).categoryLabel;
    expect(label('tourism', 'hotel', 'Hotel Passo Pordoi')).toBe('Albergo');
    expect(label('tourism', 'camp_site', 'Camping Marmolada')).toBe('Campeggio');
    expect(label('amenity', 'restaurant', 'Malga Prova')).toBe('Ristorante');
    expect(label('amenity', 'place_of_worship', 'San Floriano')).toBe('Chiesa');
    expect(label('natural', 'cave_entrance', 'Grotta Prova')).toBe('Grotta');
    expect(label('aerialway', 'chair_lift', 'Seggiovia Prova')).toBe('Impianto di risalita');
    expect(label('aerialway', 'station', 'Funivia Prova')).toBe('Stazione impianto');
    expect(label('tourism', 'alpine_hut', 'Rifugio Prova')).toBe('Rifugio');
  });
  it('area picnic, punto panoramico e acqua: lo stesso simbolo ovunque (difetti 119 e 128)', () => {
    for (const [type, kind] of [['Area Picnic', 'picnic'], ['Punto Panoramico', 'viewpoint'], ['Fontana', 'app-fountain']]) {
      const paths = poiGlyph(kind).paths, poi = { id: 'osm-4', name: 'Prova', type, coordinates: { lat: 46.4, lng: 11.8 }, altitude: 0 } as any;
      expect(poiGlyph(listKind(poi)).paths, 'ricerca').toBe(paths);
      expect(createCustomIcon(poi, true, false).html, 'goccia').toContain(paths);
      expect(createCustomIcon(poi, false, false).html, 'segnaposto').toContain(paths);
    }
  });
  it('nessun segnaposto ha il simbolo pieno: l\'acqua lo aveva (difetto 128)', () => {
    for (const type of ['Fontana', 'Rifugio', 'Bivacco', 'Area Picnic', 'Punto Panoramico']) for (const drop of [false, true]) {
      const html = createCustomIcon({ id: 'osm-5', name: 'Prova', type, coordinates: { lat: 46.4, lng: 11.8 }, altitude: 0 } as any, false, false, drop).html as string;
      expect(html.match(/<g [^>]*>/g)!.filter(t => !/fill="none"/.test(t)), type).toEqual([]);
    }
  });
  it('la goccia segue il tipo, non una parola del nome', () => {
    const pin = (type: string, name: string) => createCustomIcon({ id: 'osm-3', name, type, coordinates: { lat: 46.4, lng: 11.8 }, altitude: 0 } as any, true, false).html;
    expect(pin('Area Picnic', 'Fontana Santa')).toBe(pin('Area Picnic', 'Prato'));
    expect(pin('Fontana', 'Rifugio Prova')).toBe(pin('Fontana', 'Prato'));
  });
});

// Richiesta 44, Filtri: dalla Lista dicevano «Esporta i punti filtrati (0)» con 26.144 punti in vista (difetto 186)
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Choice, Tile } from '../components/PanelUi';
import SideMenu from '../components/SideMenu';
import { NO_FILTERS } from '../services/sportPresets';
import { Exposure, POIType } from '../types';
import { altitudeText, equipmentCount, otherFilterCount } from '../utils/poiFilter';

const menu = (more = {}) => renderToStaticMarkup(<SideMenu {...{ ...NO_FILTERS, homeMaxKm: 0, home: null, isSidebarOpen: true, count: 0, inList: false, nearTrackKm: null, ...more } as any} />);
const note = (html: string) => [...html.matchAll(/data-filter-note[^>]*>([^<]*)/g)].map(m => m[1]).join(' ');
const gpxOff = (html: string) => /<button[^>]*aria-label="Scarica GPX[^>]*disabled=""|<button[^>]*disabled=""[^>]*aria-label="Scarica GPX/.test(html);

describe('menu Filtri', () => {
  it('nella Lista senza tipi: tutti i punti, da vedere e da scaricare', () => {
    const html = menu({ inList: true, count: 26144 });
    expect(html).toContain('Mostra 26.144 punti'); expect(html).toContain('Scarica GPX, 26.144 punti'); expect(gpxOff(html)).toBe(false);
    expect(note(html)).toBe('Nessun tipo scelto: la Lista li mostra tutti.');
  });
  it('sulla mappa senza tipi non promette punti; se ci sono altri filtri dice perché non valgono', () => {
    const html = menu(); expect(html).toContain('Torna alla mappa'); expect(gpxOff(html)).toBe(true); expect(note(html)).toMatch(/simboli piccoli/);
    expect(note(menu({ minAltitude: 2000 }))).toMatch(/^Scegli almeno un tipo/);
  });
  it('nessun punto passa: lo dice; uno solo è «1 punto»', () => {
    expect(note(menu({ selectedTypes: [POIType.REFUGE] }))).toBe('Nessun punto passa questi filtri.');
    expect(note(menu({ inList: true, showFavoritesOnly: true }))).toBe('Nessun punto passa questi filtri.');
    expect(menu({ selectedTypes: [POIType.REFUGE], count: 1 })).toContain('Mostra 1 punto<');
  });
  it('«Filtra vicino al percorso» si vede e si può azzerare; senza filtri «Azzera» non c\'è', () => {
    expect(menu()).not.toMatch(/Azzera|vicino al percorso/);
    const html = menu({ nearTrackKm: 2.5 }); expect(html).toContain('Filtra vicino al percorso'); expect(html).toContain('Entro 2,5 km'); expect(html).toContain('Azzera');
  });
  it('testi da 12 px in su', () => expect(menu({ nearTrackKm: 2.5, minAltitude: 2000, filterWater: true, selectedExposures: [Exposure.NORTH] })).not.toMatch(/text-\[(9|10|11)px\]/));
  it('pulsanti bassi da vedere, ma il dito li prende su almeno 44 px', () => {
    for (const el of [<Tile label="a" on onToggle={() => {}} />, <Choice label="a" on onPick={() => {}} />]) {
      const [, cls] = renderToStaticMarkup(el).match(/<button[^>]*class="([^"]*)"/)!, high = Number(cls.match(/min-h-(\d+)/)![1]) * 4;
      expect(high).toBeLessThanOrEqual(40); expect(high + (/after:-inset-y-\[5px\]/.test(cls) ? 8 : 0)).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('quanti filtri sono accesi', () => {
  it('quota in parole', () => expect([[0, 4810], [2000, 4810], [0, 1500], [1500, 2500]].map(([a, b]) => altitudeText(a, b))).toEqual([null, 'da 2000 m', 'fino a 1500 m', '1500–2500 m']));
  it('ogni gruppo conta; la distanza solo se c\'è la casa', () => {
    expect(otherFilterCount(NO_FILTERS, true, false)).toBe(0);
    const f = { ...NO_FILTERS, minAltitude: 1000, filterWater: true, minCapacity: 4, selectedExposures: [Exposure.NORTH, Exposure.SOUTH], showFavoritesOnly: true, homeMaxKm: 20 };
    expect(equipmentCount(f)).toBe(2); expect(otherFilterCount(f, true, true)).toBe(7); expect(otherFilterCount(f, false, false)).toBe(5);
  });
});

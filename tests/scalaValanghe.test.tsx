// Scala della mappa (difetto 239) e pulsante del bollettino valanghe (31/12/2026)
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
import AvalancheButton from '../components/AvalancheButton';
import { DangerSign } from '../components/AvalanchePage';
import { ScaleRuler } from '../components/ScaleBar';

const html = (e: React.ReactElement) => renderToStaticMarkup(e);

describe('scala', () => {
  it('l\'unità segue il numero, anche a tre cifre, e resta dietro', () => {
    for (const full of ['5', '20', '200']) expect(html(<ScaleRuler widthPx={80} full={full} half="1" unit="m" />)).toMatch(new RegExp(`left:80px"><span class="absolute left-full pl-\\[3px\\]">m</span><span class="relative">${full}</span></span>`));
  });
  it('righello corto: la metà non si scrive, toccherebbe il totale', () => {
    expect(html(<ScaleRuler widthPx={40} full="200" half="100" unit="m" />)).not.toContain('>100<');
    expect(html(<ScaleRuler widthPx={80} full="200" half="100" unit="m" />)).toContain('>100<');
  });
});

describe('pulsante del bollettino', () => {
  it('trattini accesi quanto il grado; senza grado un trattino e niente colore', () => {
    for (const n of [1, 3, 5] as const) { const h = html(<DangerSign level={n} />); expect(h).toContain(`>${n}</text>`); expect(h.match(/<rect[^>]*fill="#fff"/g) ?? []).toHaveLength(5 - n); }
    expect(html(<DangerSign level={0} />)).toContain('>–</text>');
  });
  it('il grado vale solo nelle sue ore: né prima né dopo si vede come attuale (246)', () => {
    const square = { type: 'MultiPolygon', coordinates: [[[[11, 46], [12, 46], [12, 47], [11, 47], [11, 46]]]] }, hour = 3_600_000;
    const button = (from: number, to: number) => {
      const b = { regionId: 'IT-34-BL', validFrom: new Date(Date.now() + from).toISOString(), validTo: new Date(Date.now() + to).toISOString(), maxDanger: 3, ratings: [] };
      const avalanche = { set: { byRegion: { 'IT-34-BL': [b] } }, regions: [{ type: 'Feature', properties: { id: 'IT-34-BL' }, geometry: square }], open: () => {} } as never;
      return html(<AvalancheButton mapRef={{ current: { getCenter: () => ({ lat: 46.5, lng: 11.5 }) } } as never} avalanche={avalanche} />);
    };
    expect(button(-hour, hour)).toContain('grado 3');
    expect(button(-2 * hour, -hour)).toContain('scaduto'); expect(button(-2 * hour, -hour)).not.toContain('>3</text>');
    expect(button(hour, 2 * hour)).toContain('non ancora in vigore'); expect(button(hour, 2 * hour)).not.toContain('>3</text>');
  });
  it('fuori dalle zone non c\'è; mentre si sistemano i pulsanti sì', () => {
    const avalanche = { set: null, regions: [], loading: false, error: null, refresh: async () => {}, open: () => {} } as never, mapRef = { current: null };
    expect(html(<AvalancheButton mapRef={mapRef} avalanche={avalanche} />)).toBe('');
    expect(html(<AvalancheButton mapRef={mapRef} avalanche={avalanche} always />)).toContain('data-tour="avalanche"');
  });
});

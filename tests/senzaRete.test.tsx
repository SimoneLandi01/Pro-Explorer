// Richiesta 24: ciò che senza rete non mostra niente resta al suo posto, grigio e con il motivo scritto.
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { NEEDS_NET, Tile } from '../components/PanelUi';
import SiteLink from '../components/SiteLink';

afterEach(() => { vi.unstubAllGlobals(); });
const net = (onLine: boolean) => vi.stubGlobal('navigator', { onLine });
const tile = (on: boolean, off: boolean) => renderToStaticMarkup(<Tile label="Webcam" note="Dal vivo" info="snow" off={off} on={on} onToggle={() => {}} />);

it('voce spenta: dice il motivo al posto della nota e non si accende; la «i» resta premibile', () => {
  const html = tile(false, true), [voce, info] = html.match(/<button[^>]*>/g)!;
  expect(html).toContain(NEEDS_NET);
  expect(html).not.toContain('Dal vivo');
  expect(voce).toContain('disabled=""');
  expect(info).toContain('data-info="snow"');
  expect(info).not.toContain('disabled');
});

it('se era accesa si può ancora spegnere, ma non è più arancione', () => {
  const html = tile(true, true);
  expect(html).toContain('aria-checked="true"');
  expect(html).not.toMatch(/disabled=|orange/);
  expect(html).toContain(NEEDS_NET);
});

it('con la rete la voce è quella di sempre', () => {
  expect(tile(false, false)).toContain('Dal vivo');
  expect(tile(false, false)).not.toMatch(new RegExp(`disabled=|${NEEDS_NET}`));
});

it('link a un sito: con la rete si apre, senza resta grigio con il motivo e non porta da nessuna parte', () => {
  const link = () => renderToStaticMarkup(<SiteLink href="https://example.org/" className="border">Sito</SiteLink>);
  net(true);
  expect(link()).toBe('<a href="https://example.org/" target="_blank" rel="noopener noreferrer" class="border">Sito</a>');
  net(false);
  expect(link()).toContain('Sito');
  expect(link()).toContain(NEEDS_NET);
  expect(link()).toContain('aria-disabled="true"');
  expect(link()).not.toMatch(/href|<a /);
});

it('ogni link a un sito passa da SiteLink; ogni voce solo online è collegata alla rete', () => {
  const files = ['App.tsx', ...fs.readdirSync('components').filter(f => f.endsWith('.tsx')).map(f => `components/${f}`)];
  const found = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(l => /target="_blank"|window\.open\(/.test(l)).map(l => `${f}: ${l.trim().slice(0, 40)}`));
  expect(found).toEqual([
    'components/MapsSheet.tsx: const openActions = () => { window.open(', // pulsante dell'avviso, che senza rete non compare
    'components/MapsSheet.tsx: Dati mappa © <a href="https://www.openst', // note di licenza
    'components/SiteLink.tsx: if (useOnline()) return <a {...link} tar',
    'components/WebcamCard.tsx: {image ? (cam.pagina && online ? <a href', // la foto stessa
  ]);
  const menu = fs.readFileSync('components/MapsSheet.tsx', 'utf8');
  for (const label of ['Neve stimata', 'Foto vera dal satellite', 'Webcam', 'Radar precipitazioni', 'Pericolo valanghe (bollettino)']) {
    expect(menu.split('\n').find(l => l.includes('<Tile') && l.includes(`label="${label}"`)), label).toMatch(/ off=\{offline/);
  }
  expect(menu).toMatch(/if \(offline \|\| !snowProblem/);
});

it('bollettino mai scaricato, senza rete: si dice che serve la rete, non che per la zona non esiste', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  const { default: AvalanchePage } = await import('../components/AvalanchePage');
  const square = [[[11, 46], [12, 46], [12, 47], [11, 47], [11, 46]]];
  const regions = [{ type: 'Feature', properties: { id: 'IT-32-BZ-01' }, geometry: { type: 'MultiPolygon', coordinates: [square] } }] as any;
  const card = () => renderToStaticMarkup(<AvalanchePage spot={{ lat: 46.5, lng: 11.5 }} onClose={() => {}} avalanche={{ set: null, regions, loading: false, error: null, refresh() {}, open() {} }} />);
  net(true);
  expect(card()).toContain('Nessun bollettino per questa zona');
  net(false);
  expect(card()).toContain('mai scaricato');
  expect(card()).not.toContain('Nessun bollettino');
  expect(card()).toMatch(/disabled=""[^>]*aria-label="Aggiorna bollettino|aria-label="Aggiorna bollettino[^>]*disabled=""|disabled=""[^>]*title="Aggiorna/);
});

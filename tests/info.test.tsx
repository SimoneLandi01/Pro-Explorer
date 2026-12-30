import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { InfoCard } from '../components/InfoSheet';
import MenuGroup from '../components/MenuGroup';
import { Tile } from '../components/PanelUi';
import { closeInfo, currentInfo, INFO_TEXTS, openInfo, subscribeInfo, type InfoId } from '../services/infoTexts';
import { WATER_METERS } from '../utils/nearWater';

// Pulsanti «i» (docs/info-funzioni.md): 16 funzioni, un testo solo per ognuna, sempre in tre parti
const ids = Object.keys(INFO_TEXTS) as InfoId[];
const files = ['App.tsx', ...fs.readdirSync('components').filter(f => f.endsWith('.tsx')).map(f => `components/${f}`)];
const source = files.map(f => ({ f, text: fs.readFileSync(f, 'utf8') }));
const sentences = (t: string) => t.split(/[.!?](?:\s|$)/).filter(Boolean).length;

describe('testi dei pulsanti «i»', () => {
  it('sono i 16 approvati più registrazione, avvisi meteo, bassi consumi e widget, con tre parti brevi', () => {
    expect(ids).toHaveLength(20);
    for (const id of ids) {
      const t = INFO_TEXTS[id];
      for (const part of [t.use, t.source, t.limits]) {
        expect(part.length, id).toBeGreaterThan(20);
        expect(part.length, id).toBeLessThan(230);
        expect(sentences(part), `${id}: ${part}`).toBeLessThanOrEqual(2);
        expect(part, id).toMatch(/\.$/);
      }
    }
  });
  it('ogni testo ha il suo pulsante nell\'app', () => {
    const used = (id: string) => source.filter(s => new RegExp(`<InfoButton id="${id}"|<(Tile|MenuGroup) [^>]*\\binfo="${id}"`).test(s.text)).length;
    expect(ids.filter(id => used(id) === 0)).toEqual([]);
  });
  it('i numeri scritti sono quelli del codice', () => {
    expect(INFO_TEXTS.equipment.source).toContain(`${WATER_METERS} metri`);
    expect(fs.readFileSync('services/trackEdit.ts', 'utf8')).toMatch(/maxPoints = 12\b/);
    expect(INFO_TEXTS.editPoints.source).toContain('al massimo 12');
  });
  it('la «i» di lucide si usa solo per spiegare e per «Dettagli»', () => {
    const icons = source.filter(s => /<Info /.test(s.text)).map(s => s.f).sort();
    expect(icons).toEqual(ICONS);
  });
});

const ICONS = ['components/InspectedPointCard.tsx', 'components/PanelUi.tsx'];

describe('pulsante e scheda', () => {
  const nested = (html: string) => {
    let depth = 0;
    for (const m of html.matchAll(/<(\/?)button\b/g)) { depth += m[1] ? -1 : 1; if (depth > 1) return true; }
    return false;
  };
  it('nelle caselle e nei gruppi non sta dentro un altro pulsante', () => {
    const tile = renderToStaticMarkup(<Tile label="Neve stimata" info="snow" on={false} onToggle={() => {}} wide />);
    const group = renderToStaticMarkup(<MenuGroup id="x" title="Dotazioni" info="equipment">ciao</MenuGroup>);
    for (const html of [tile, group]) {
      expect(html).toContain('data-info=');
      expect(nested(html)).toBe(false);
    }
    expect(tile).toContain('Spiegazione: Neve stimata');
  });
  it('la scheda mostra titolo e tre parti', () => {
    const html = renderToStaticMarkup(<InfoCard info={INFO_TEXTS.snow} />);
    for (const t of ['Neve stimata', 'A cosa serve', 'Da dove viene', 'Cosa non dice', 'Chiudi spiegazione']) expect(html).toContain(t);
  });
  it('una scheda per volta, e chi ascolta viene avvisato', () => {
    const seen = vi.fn();
    const stop = subscribeInfo(seen);
    openInfo('snow'); openInfo('pace');
    expect(currentInfo()).toBe('pace');
    closeInfo(); stop(); openInfo('snow'); closeInfo();
    expect(currentInfo()).toBeNull();
    expect(seen).toHaveBeenCalledTimes(3);
  });
});

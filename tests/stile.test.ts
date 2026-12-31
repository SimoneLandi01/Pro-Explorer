// Stile scelto dal proprietario il 31/12/2026 (docs/regole-interazione.md, «Stile scelto»; richiesta 65).
// Una misura, un colore o una testata fuori dalla tabella non si pubblica: qui si vede subito dove sta.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import config from '../tailwind.config.js';

const files = ['App.tsx', ...readdirSync('components').map(f => `components/${f}`), ...readdirSync('services').map(f => `services/${f}`)].filter(f => /\.tsx?$/.test(f));
/** Classi trovate da `re` che `ok` non accetta, col file e la riga. */
const strays = (re: RegExp, ok: (cls: string) => boolean) => files.flatMap(f => readFileSync(f, 'utf8').split('\n').flatMap((row, i) =>
  [...row.matchAll(re)].map(m => m[1]).filter(c => !ok(c)).map(c => `${f}:${i + 1} ${c}`)));
const START = '(?<=["\'`\\s:!])', END = '(?=["\'`\\s])';

describe('stile unico', () => {
  it('cinque grandezze di testo, nessuna scritta a mano', () => {
    expect(Object.keys(config.theme.fontSize)).toEqual(['2xs', 'xs', 'sm', 'base', 'lg']);
    expect(strays(new RegExp(`${START}(text-(?:\\[[\\d.]+(?:px|rem|em)\\]|\\d?xs|sm|base|lg|\\d?xl))${END}`, 'g'), c => /^text-(2xs|xs|sm|base|lg)$/.test(c))).toEqual([]);
  });

  it('tre angoli, più quello delle caselle', () => {
    expect(Object.keys(config.theme.borderRadius)).toEqual(['none', 'md', 'xl', '2xl', 'full']);
    expect(strays(new RegExp(`${START}(rounded(?:-[a-z0-9[\\]._]+)*)${END}`, 'g'), c => /^rounded(-(t|b|l|r|tl|tr|bl|br))?-(none|md|xl|2xl|full)$/.test(c))).toEqual([]);
  });

  it('arancione e verde: pieno, premuto, testo, bordo e sfondo leggero', () => {
    const ok = ['text-orange-400', 'border-orange-500', 'border-orange-500/50', 'bg-orange-500', 'bg-orange-500/15', 'bg-orange-600', 'bg-orange-700',
      'text-emerald-400', 'border-emerald-500', 'border-emerald-500/50', 'bg-emerald-600', 'bg-emerald-700', 'bg-emerald-950/60'];
    expect(strays(new RegExp(`${START}((?:text|bg|border(?:-[tblr])?)-(?:orange|emerald|green)-\\d+(?:/\\d+)?)${END}`, 'g'), c => ok.includes(c.replace(/^border-[tblr]-/, 'border-')))).toEqual([]);
  });

  it('nessun pulsante per «tutti», «nessuno» o «entrambi»: una scelta si spegne ritoccandola', () => {
    // «Tutti»/«Nessuno» nei Filtri è un comando solo che cambia nome, non una scelta
    expect(strays(/<Choice[^>]*label=(\{?['"`{][^>]*)/g, x => !/Tutt[ieo]['"`]|Nessun|Entramb|Spento|Senza |Indifferente|Qualsiasi/.test(x))).toEqual([]);
    expect(strays(/\['?\w*'?, '((?:Tutt[ieo]|Entramb[ie]|Nessuno|Spento|Indifferente))'\]/g, () => false)).toEqual([]);
  });
  it('una testata sola per le schede che si trascinano: barretta e zona di tocco stanno in SheetHeader', () => {
    expect(files.filter(f => /sheet-grip|data-sheet-handle/.test(readFileSync(f, 'utf8')))).toEqual(['components/PanelUi.tsx']);
    const ui = readFileSync('components/PanelUi.tsx', 'utf8');
    expect(ui).toMatch(/data-sheet-handle className="[^"]*absolute left-1\/2[^"]*-ml-5[^"]*w-10/);
    expect(files.filter(f => /<SheetHeader/.test(readFileSync(f, 'utf8'))).sort()).toEqual(['components/InspectedPointCard.tsx', 'components/MapsSheet.tsx', 'components/PlannerBar.tsx', 'components/TrackPanel.tsx']);
  });

  it('grandezza dei testi: tre misure crescenti, la piccola è quella di partenza', () => {
    const css = readFileSync('index.css', 'utf8');
    const sizes = [':root', 'html.testi-medi', 'html.testi-grandi'].map(sel => {
      const body = css.split('}').filter(b => new RegExp(`(^|\\n)\\s*${sel.replace('.', '\\.')}\\s*\\{`).test(b)).join('');
      return [1, 2, 3, 4, 5].map(n => Number(body.match(new RegExp(`--testo-${n}: (\\d+)px`))?.[1]));
    });
    expect(sizes).toEqual([[11, 12, 13, 15, 18], [12, 13, 14, 16, 20], [13, 14, 16, 18, 22]]);
  });
});

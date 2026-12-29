import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fmtDuration, fmtMax, fmtNum } from '../utils/poiText';

// Regole di docs/regole-interazione.md, «Aspetto uguale» (difetti 86 e 87)
const files = ['App.tsx', ...fs.readdirSync('components').filter(f => f.endsWith('.tsx') && !/Spike|CustomArea/.test(f)).map(f => `components/${f}`)];
const lines = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').map((text, i) => ({ at: `${f}:${i + 1}`, f, text })));
const where = (re: RegExp, skip: (l: (typeof lines)[number]) => boolean = () => false) => lines.filter(l => re.test(l.text) && !skip(l)).map(l => `${l.at} ${l.text.trim().slice(0, 90)}`);

describe('formati', () => {
  it('durata sempre «3 h 14 min»', () => {
    expect([0, 27, 59.6, 60, 179.7, 194].map(fmtDuration)).toEqual(['0 min', '27 min', '1 h', '1 h', '3 h', '3 h 14 min']);
  });
  it('numeri con la virgola; un dato che manca non diventa 0', () => {
    expect([fmtNum(10.2), fmtNum(12345, 0), fmtNum(null), fmtNum(undefined, 0), fmtMax(2), fmtMax(1.5)]).toEqual(['10,2', '12345', '–', '–', '2', '1,5']);
  });
  it('nessuna durata o decimale scritto a mano', () => {
    expect(where(/\}h \$\{|\}h\{|\)\}m\b/)).toEqual([]);
    expect(where(/toFixed\([12]\)\} ?(km|kg|MB|GB|m\b)/)).toEqual([]);
  });
});

describe('elementi uguali in tutta l\'app', () => {
  it('una X sola, in PanelUi: le altre non chiudono, tolgono qualcosa', () => {
    // App: svuota la casella di ricerca. SearchOverlay: cancella il testo. TourPlannerPanel: toglie la tappa. DrawRouteBar: rifiuta il luogo
    const allowed = ['App.tsx', 'components/PanelUi.tsx', 'components/SearchOverlay.tsx', 'components/TourPlannerPanel.tsx', 'components/DrawRouteBar.tsx'];
    const found = lines.filter(l => /<X /.test(l.text)).map(l => l.f);
    expect(found.sort()).toEqual([...allowed].sort());
  });
  it('salita arancione e discesa azzurra', () => {
    expect(where(/elevationGain\}|elevationGain\)\}/).length).toBeGreaterThan(2);
    // Il colore sta sulla riga del numero o su quella prima (l'elemento che lo contiene)
    const wrong = (what: RegExp, color: RegExp) => lines.filter((l, i) => what.test(l.text) && /text-/.test(l.text) && !color.test(l.text) && !color.test(lines[i - 1].text)).map(l => l.at);
    expect(wrong(/elevationGain/, /text-orange-400/)).toEqual([]);
    expect(wrong(/elevationLoss/, /text-sky-400/)).toEqual([]);
  });
  it('solo la parola «percorso», mai «Tour» o «Giro»', () => {
    expect(where(/TOUR PLANNER|\+Tour|(dal|al|del|il|singolo|questo|Svuota|Esporta|Pianificatore) Tour|Inverti Giro|Target Lock (dis)?attivato/)).toEqual([]);
  });
  it('titoli senza MAIUSCOLO spaziato', () => {
    expect(where(/className=.*\buppercase\b/, l => /AppTour/.test(l.f))).toEqual([]);
  });
  it('pulsanti bassi da vedere, comodi da toccare: chi è sotto i 44 px ha la zona di tocco più ampia (29/12/2026)', () => {
    expect(fs.readFileSync('index.css', 'utf8')).toMatch(/\.touch::after, \.touch-all::after \{[^}]*inset: -5px 0;/);
    const LEGEND_ROW = 'flex min-h-9 items-center gap-2'; // riga della legenda, non si tocca
    const small = fs.readdirSync('components').filter(f => f.endsWith('.tsx')).flatMap(f =>
      [...fs.readFileSync(`components/${f}`, 'utf8').matchAll(/["'`]([^"'`\n]*\b(?:min-h-(?:9|10)|h-9 w-(?:9|11))\b[^"'`\n]*)["'`]/g)].map(m => m[1])
        .filter(c => c !== LEGEND_ROW && !/(?<![\w-])touch(-all)?(?![\w-])/.test(c)).map(c => `${f}: ${c}`));
    expect(small).toEqual([]);
    // E la zona ampia basta solo da 36 px in su
    expect(fs.readFileSync('index.css', 'utf8')).toMatch(/\.touch-all::after \{ inset: -5px; \}/);
    const low = fs.readdirSync('components').filter(f => f.endsWith('.tsx')).flatMap(f =>
      [...fs.readFileSync(`components/${f}`, 'utf8').matchAll(/["'`]([^"'`\n]*(?<![\w-])touch(?:-all)?(?![\w-])[^"'`\n]*)["'`]/g)].map(m => m[1])
        .filter(c => !(Number(c.match(/\b(?:min-h|h)-(\d+)\b/)?.[1]) >= 9)).map(c => `${f}: ${c}`));
    expect(low).toEqual([]);
  });
  it('Filtri con le caselle del menu Mappe', () => {
    const menu = fs.readFileSync('components/SideMenu.tsx', 'utf8') + fs.readFileSync('components/FilterGroups.tsx', 'utf8');
    expect((menu.match(/<Tile /g) ?? []).length).toBeGreaterThanOrEqual(7);
    expect(menu).not.toMatch(/bg-(red|blue|yellow|emerald)-900/);
  });
  it('il fumetto sopra la mappa non torna: scheda in basso per tutti i punti', () => {
    const icons = fs.readFileSync('services/mapIcons.ts', 'utf8');
    expect(icons).not.toMatch(/onclick=|Dettagli/);
  });
});

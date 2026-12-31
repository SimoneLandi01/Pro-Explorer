// App configurabile (richieste 62 e 66): nessuna scelta deve chiudere fuori da un menu, e chi non sceglie vede l'app di sempre.
import { nextPlace } from '../components/Arranger';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

import { arrangeTo, cleanLayout, DEFAULT_LAYOUT, dropTop, isDefault, openNumbers, placeTop, putTop, shown, smallNumbers, toggled, TOP_BUTTONS, TOP_PLACES, TRACK_NUMBERS, type TopButton } from '../services/layoutChoices';
import { loadUserSettings } from '../services/settingsService';

const app = readFileSync('App.tsx', 'utf8').replace(/\r\n/g, '\n');
const at = (off: TopButton[], order: readonly TopButton[] = TOP_BUTTONS) => placeTop(order, x => !off.includes(x));

describe('scelte salvate', () => {
  it('senza scelte tutto è come prima', () => {
    store.clear();
    expect(loadUserSettings().layout).toEqual(DEFAULT_LAYOUT);
    expect(at([])).toEqual({ next: 'search', under: 'sport', inner: 'view3d', corner: 'filters', below: 'trails' });
    expect(smallNumbers(DEFAULT_LAYOUT.track)).toEqual(['distance', 'up', 'time', 'max', 'min']);
    expect(openNumbers(DEFAULT_LAYOUT.track)).toEqual(['distance', 'up', 'time', 'max', 'slope', 'vam', 'down', 'speed']);
  });
  it('dati rovinati, doppi o di un\'altra versione: l\'app resta usabile', () => {
    for (const bad of [null, 3, 'x', [], { top: null }, { top: { order: 'x', off: 7 } }]) expect(cleanLayout(bad)).toEqual(DEFAULT_LAYOUT);
    const got = cleanLayout({ top: { order: ['trails', 'trails', 'boh', 'search'], off: ['boh', 'sport', 'sport'] }, side: { off: ['layers', 'locate', 'zoom'] }, hand: 'su', start: 'list' });
    expect(got.top).toEqual({ order: ['trails', 'search', 'sport', 'view3d', 'filters'], off: ['sport'] });
    expect(got.side.off).toEqual(['zoom']); // Mappe e Posizione non si tolgono, nemmeno da un file
    expect([got.hand, got.start]).toEqual(['right', 'list']);
    expect([cleanLayout({ scale: 'boh' }).scale, cleanLayout({ scale: 'across' }).scale]).toEqual(['under', 'across']);
    store.set('mountpro_user_settings_v1', JSON.stringify({ textSize: 'large', layout: { top: 5 } }));
    expect(loadUserSettings()).toMatchObject({ textSize: 'large', layout: DEFAULT_LAYOUT });
    expect(app).toContain('layout: cleanLayout(parsed.userSettings'); // anche dal backup
  });
  it('spegnere e riaccendere rimette al posto di prima; spostare non perde voci', () => {
    const off = toggled(DEFAULT_LAYOUT.top, 'view3d');
    expect(shown(off)).toEqual(['search', 'sport', 'filters', 'trails']);
    expect(isDefault(toggled(off, 'view3d'), DEFAULT_LAYOUT.top)).toBe(true);
    expect(arrangeTo(DEFAULT_LAYOUT.top, 'trails', 'search').order).toEqual(['trails', 'sport', 'view3d', 'filters', 'search']);
    expect(DEFAULT_LAYOUT.top.order).toEqual([...TOP_BUTTONS]); // le scelte di partenza non cambiano mai
  });
});

describe('posti in alto', () => {
  it('togliendone uno gli altri restano fermi, tranne chi riempie l\'angolo', () => {
    expect(at(['view3d'])).toEqual({ next: 'search', under: 'sport', corner: 'filters', below: 'trails' });
    expect(at(['filters'])).toEqual({ next: 'search', under: 'sport', inner: 'view3d', corner: 'trails' });
    expect(at(['trails'])).toEqual({ next: 'search', under: 'sport', inner: 'view3d', corner: 'filters' });
    expect(at(['search'])).toEqual({ under: 'sport', inner: 'view3d', corner: 'filters', below: 'trails' });
    expect(at(['filters', 'trails'])).toEqual({ next: 'search', under: 'sport', corner: 'view3d' });
  });
  it('ogni combinazione di ordine e pulsanti: chi è acceso ha un posto, uno solo', () => {
    const orders = (xs: TopButton[]): TopButton[][] => (xs.length ? xs.flatMap(x => orders(xs.filter(y => y !== x)).map(o => [x, ...o])) : [[]]);
    for (const order of orders([...TOP_BUTTONS])) for (let m = 0; m < 32; m++) {
      const off = TOP_BUTTONS.filter((_, i) => m & (1 << i)), placed = Object.values(at(off, order));
      expect([...placed].sort()).toEqual(TOP_BUTTONS.filter(x => !off.includes(x)).sort());
    }
  });
});

describe('trascinare un pulsante', () => {
  it('su un altro pulsante: si scambiano e nessun altro si muove, con ogni ordine e ogni pulsante tolto', () => {
    const orders: TopButton[][] = [[...TOP_BUTTONS], [...TOP_BUTTONS].reverse(), ['trails', 'view3d', 'search', 'sport', 'filters']];
    for (const order of orders) for (let m = 0; m < 32; m++) {
      const off = TOP_BUTTONS.filter((_, i) => m & (1 << i)), a = { order, off }, now = at(off, order);
      for (const from of TOP_PLACES) for (const to of TOP_PLACES) {
        const id = now[from], there = now[to]; if (!id) continue;
        const next = dropTop(a, id, to);
        if (from === to) { expect(next).toBeNull(); continue; }
        if (there) expect(at(off, next!.order)).toEqual({ ...now, [to]: id, [from]: there });
        else if (next) { expect(at(off, next.order)[to]).toBe(id); expect([...next.order].sort()).toEqual([...TOP_BUTTONS].sort()); }
      }
    }
  });
  it('un pulsante tolto, trascinato in un posto, torna proprio lì', () => {
    for (let m = 1; m < 32; m++) {
      const off = TOP_BUTTONS.filter((_, i) => m & (1 << i)), a = { order: [...TOP_BUTTONS], off };
      for (const id of off) for (const p of TOP_PLACES) { const next = putTop(a, id, p); if (next) { expect(placeTop(next.order, x => !next.off.includes(x))[p]).toBe(id); expect(next.off).toEqual(off.filter(x => x !== id)); } }
      for (const id of off) expect(TOP_PLACES.some(p => putTop(a, id, p))).toBe(true);
    }
  });
  it('in un posto vuoto ci va davvero, o il posto non si offre', () => {
    const noTrails = { order: [...TOP_BUTTONS], off: ['trails' as const] };
    expect(at(['trails'], dropTop(noTrails, 'search', 'below')!.order)).toEqual({ under: 'sport', inner: 'view3d', corner: 'filters', below: 'search' });
    expect(dropTop({ order: [...TOP_BUTTONS], off: ['search', 'sport', 'filters', 'trails'] }, 'view3d', 'below')).toBeNull();
  });
});

describe('un pulsante tolto non chiude un menu', () => {
  it('Sport, 3D, Percorsi, Valanghe e Meteo si aprono dalla Lista; Cerca e Filtri lì ci sono già', () => {
    expect(app).toContain("[...layout.top.order.filter(id => id !== 'search' && id !== 'filters'), 'avalanche' as const, 'weather' as const].filter(id => !isOn(id))");
    expect(app).toMatch(/\{inList \? topButton\('search', 'left-0'\)/);
    expect(app).toMatch(/\{inList \? topButton\('filters', 'right-0'\)/);
    expect(app).toContain('top={<RemovedButtons ids={removedButtons} sport={sport.current} onOpen={openRemoved} />}');
  });
  it('ogni voce della mappa che si sistema ha il suo elemento vero da muovere', () => {
    const screens = readFileSync('components/ArrangeScreens.tsx', 'utf8'), code = app + ['ScaleBar', 'AvalancheButton'].map(f => readFileSync(`components/${f}.tsx`, 'utf8')).join('');
    for (const k of [...screens.matchAll(/\[data-tour="([\w-]+)"\]/g)].map(m => m[1])) expect(code, k).toContain(`data-tour="${k}"`);
    expect(code).toContain('data-zoom'); expect(code).toContain('aria-label={`Scala:');
  });
  it('Lista, SOS, Mappe, Posizione e Impostazioni ci sono sempre', () => {
    for (const x of ['list', 'sos']) expect(app).toContain(`data-tour="${x}"`);
    expect(app).toMatch(/\{inList \? settingsButton/);
    expect(cleanLayout({ side: { off: ['layers', 'locate'] } }).side.off).toEqual([]);
  });
});

it('numeri: i primi cinque nella scheda ridotta, spegnerli tutti non rompe niente', () => {
  const min = arrangeTo(toggled(DEFAULT_LAYOUT.track, 'vam'), 'vam', 'distance'); // da tolto: torna e prende quel posto
  expect(smallNumbers(min)).toEqual(['vam', 'distance', 'up', 'time', 'max']);
  expect(openNumbers(min)).toHaveLength(9); // chi sceglie vede quello che ha scelto, quota minima compresa
  expect(smallNumbers({ order: [...TRACK_NUMBERS], off: [...TRACK_NUMBERS] })).toEqual([]);
});

it('discesa zero si scrive «0 m», non «-0 m»', () => {
  expect(readFileSync('components/TrackPanel.tsx', 'utf8')).toContain("${Math.round(v) ? sign : ''}");
});

describe('correzioni della revisione (difetti 242-250)', () => {
  it('frecce: si passa da ogni posto, uno alla volta, senza rimbalzare (242)', () => {
    const at = (i: number) => TRACK_NUMBERS.map((key, k) => ({ key, here: k === i }));
    TRACK_NUMBERS.forEach((_, i) => { expect(nextPlace(at(i), 1)).toBe(TRACK_NUMBERS[i + 1]); expect(nextPlace(at(i), -1)).toBe(TRACK_NUMBERS[i - 1]); });
    expect([nextPlace(at(-1), 1), nextPlace(at(-1), -1)]).toEqual([TRACK_NUMBERS[0], TRACK_NUMBERS.at(-1)]); // da tolto entra da un capo
  });
  it('colonna di Mappe: su e giù nella fila, di lato si scambiano le colonne una volta sola (242)', () => {
    const column = [{ key: 'layers' }, { key: 'locate' }, { key: 'zoom', here: true }, { key: 'lato', way: -1 as const }];
    expect([nextPlace(column, 1, false), nextPlace(column, -1, false), nextPlace(column, -1), nextPlace(column, 1)]).toEqual([undefined, 'locate', 'lato', undefined]);
    expect(nextPlace(column.map(t => ({ ...t, here: undefined })), -1)).toBe('zoom'); // tolto: rientra in fila, senza scambiare i lati
    expect([nextPlace([{ key: 'lato', way: 1 }], 1), nextPlace([{ key: 'lato', way: 1 }], 1, false)]).toEqual(['lato', undefined]);
  });
  it('mentre si sistema la mappa vera non risponde, neanche a TalkBack, e l\'avviso di download non copre i pulsanti (243, 244)', () => {
    expect(app).toContain('<main inert={!!arranging}');
    expect(app).toContain('!customAreaSelecting && !arranging && activeDownloadProgress');
  });
  it('«Più ripido» non sparisce togliendo il numero della pendenza (245)', () => {
    expect(readFileSync('components/TrackPanel.tsx', 'utf8')).toContain("const showSlope = isTrackPanelExpanded || numbers.includes('slope')");
  });
});

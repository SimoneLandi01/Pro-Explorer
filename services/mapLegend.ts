// Dati della legenda (components/LegendPage.tsx). Colori, tratteggi e simboli si leggono dallo stile vero della mappa:
// cambiando lo stile cambia anche la legenda. Qui si scrivono solo i nomi e su quali mappe si vede ogni voce.
import type { LayerSpecification } from 'maplibre-gl';
import { DANGER_COLORS, DANGER_EXPIRED, DANGER_LABELS, type DangerLevel } from './avalancheService.ts';
import { ASPECT_COLORS } from './contourLayer.ts';
import { COVERAGE_COLORS } from './coverageLayer.ts';
import { CONTOUR_ON, CONTOUR_SNOWY, SAT_CASING } from './mainMap.ts';
import type { MapId } from './mapContent.ts';
import { buildOutdoorStyle } from './maplibreStyle.ts';
import { MAP_POI_LABELS } from './mapPoiLabels.ts';
import { applyMapTheme, type MapTheme } from './mapThemes.ts';
import { WINTER_LINES, WINTER_PAINT } from './winterStyle.ts';

/** Difficoltà degli itinerari di scialpinismo, come le disegna il menu Mappe. L'indice è il campo `liv` dei dati. */
export const TOUR_LEVELS = [
  { name: 'non indicata', color: '#8e44ad' }, { name: 'facile', color: '#1e8e3e' }, { name: 'media', color: '#1565c0' },
  { name: 'difficile', color: '#d32f2f' }, { name: 'molto difficile', color: '#18181b' },
];
/** Tratteggio di chi è solo discesa */
export const TOUR_DOWN_DASH = [2, 1.2];

type Colors = [label: string, color: string][];
export const SLOPE_LEGEND: Colors = [['30°', '#facc15'], ['35°', '#f97316'], ['40°', '#ef4444'], ['45° e oltre', '#a855f7']];
export const ASPECT_LEGEND: Colors = ['Nord', 'Nord-est', 'Est', 'Sud-est', 'Sud', 'Sud-ovest', 'Ovest', 'Nord-ovest'].map((name, i) => [name, `rgb(${ASPECT_COLORS[i].slice(0, 3).join(' ')})`]);
export const COVERAGE_LEGEND: Colors = [...COVERAGE_COLORS].reverse().map(c => [c.label, c.color]);
/** Il numero è già nell'etichetta: «1 - Debole» */
export const DANGER_LEGEND: Colors = ([1, 2, 3, 4, 5] as DangerLevel[]).map(l => [DANGER_LABELS[l], DANGER_COLORS[l]]);
export const EXPIRED_LEGEND: Colors = [['Bollettino scaduto', DANGER_EXPIRED]];

export interface Stroke { color: string; width: number; opacity: number; dash?: number[]; round: boolean; /** Spostata in su o in giù: linee vicine, non una sull'altra */ dy?: number }
export type Sample =
  | { type: 'line'; strokes: Stroke[] }
  | { type: 'area'; color: string; texture?: string }
  | { type: 'icon'; kind: string }
  | { type: 'name'; text: string; color: string; italic?: boolean; dot?: string }
  | { type: 'marks'; marks: ('types' | 'favorite' | 'picked' | 'group' | 'webcam-photo' | 'webcam-site' | 'webcam-group')[] };
export interface LegendItem { label: string; note?: string; bg: string; sample: Sample }
export interface LegendSection { id: string; title: string; note?: string; oneColumn?: boolean; items: LegendItem[] }

type Props = Record<string, string>;
/** Zoom della mappa a cui si disegnano gli esempi: abbastanza vicino da riconoscere i tratteggi */
const ZOOM = 15;

/** Calcola un valore dello stile. Solo le espressioni che usano le voci della legenda: una nuova fa fallire la prova. */
export function styleValue(e: unknown, props: Props, zoom = ZOOM): any {
  if (!Array.isArray(e) || typeof e[0] !== 'string') return e;
  const [op, ...a] = e as [string, ...any[]];
  const v = (x: unknown) => styleValue(x, props, zoom);
  switch (op) {
    case 'get': return props[a[0]];
    case 'zoom': return zoom;
    case 'coalesce': return a.map(v).find(x => x !== undefined && x !== null);
    case '+': return a.map(v).reduce((x, y) => x + y, 0);
    case '*': return a.map(v).reduce((x, y) => x * y, 1);
    case 'max': return Math.max(...a.map(v));
    case 'match': {
      const x = v(a[0]);
      for (let i = 1; i < a.length - 1; i += 2) if ([a[i]].flat().includes(x)) return v(a[i + 1]);
      return v(a[a.length - 1]);
    }
    case 'interpolate': {
      const x = v(a[1]), s = a.slice(2);
      if (x <= s[0]) return v(s[1]);
      for (let i = 2; i < s.length; i += 2) {
        if (x > s[i]) continue;
        const from = v(s[i - 1]), to = v(s[i + 1]);
        return from + (to - from) * (x - s[i - 2]) / (s[i] - s[i - 2]);
      }
      return v(s[s.length - 1]);
    }
    default: throw new Error(`Legenda: espressione «${op}» non prevista`);
  }
}

const ALL: MapId[] = ['montagna', 'satellite', 'neve', 'nevesat'];
const SNOW: MapId[] = ['neve', 'nevesat'];
/** Dove il terreno è disegnato e non fotografato */
const DRAWN: MapId[] = ['montagna', 'neve'];
const isPhoto = (map: MapId) => map === 'satellite' || map === 'nevesat';

/** snowOnly: in «Tutte le mappe» dice che la voce vale solo sulle mappe con la neve */
interface Def { label: string; note?: string; snowOnly?: boolean; maps: MapId[]; sample: (map: MapId) => Sample }
/** oneColumn: voci con note o nomi lunghi */
interface SectionDef { id: string; title: string; note?: string; oneColumn?: boolean; defs: Def[] }

function build(theme: MapTheme) {
  const layers = [...applyMapTheme(buildOutdoorStyle({ origin: '', demMaxZoom: 12, contourUrl: 'contours://' }), theme).layers, ...WINTER_LINES];
  const layer = (id: string) => {
    const l = layers.find(x => x.id === id);
    if (!l) throw new Error(`Legenda: livello «${id}» non trovato`);
    return l as LayerSpecification & { paint: Record<string, unknown>; layout?: Record<string, unknown> };
  };
  /** Colore o misura di un livello su una mappa: la Neve ne cambia alcuni */
  const paint = (map: MapId, id: string, prop: string, props: Props = {}) => {
    const winter = map === 'neve' ? WINTER_PAINT.find(([l, p]) => l === id && p === prop) : undefined;
    return styleValue(winter ? winter[2] : layer(id).paint[prop], props);
  };
  const stroke = (map: MapId, id: string, props: Props): Stroke => ({
    color: paint(map, id, 'line-color', props), width: paint(map, id, 'line-width', props), opacity: paint(map, id, 'line-opacity', props) ?? 1,
    dash: paint(map, id, 'line-dasharray', props), round: layer(id).layout?.['line-cap'] === 'round',
  });
  /** casing: bordo chiaro che la mappa aggiunge sulla foto */
  const line = (label: string, ids: string[], props: Props = {}, { maps = ALL, note, casing }: { maps?: MapId[]; note?: string; casing?: keyof typeof SAT_CASING } = {}): Def => ({
    label, note, maps,
    sample: map => {
      const strokes = ids.map(id => stroke(map, id, props));
      if (casing && isPhoto(map)) {
        const c = SAT_CASING[casing];
        strokes.unshift({ color: c['line-color'], width: styleValue(c['line-width'], {}), opacity: c['line-opacity'], round: true });
      }
      return { type: 'line', strokes };
    },
  });
  const icon = (kind: string, label: string, note?: string): Def => ({ label, note, maps: ALL, sample: () => ({ type: 'icon', kind }) });
  const area = (label: string, kind: string, texture?: string): Def => ({
    label, maps: DRAWN, sample: map => ({ type: 'area', color: paint(map, 'landcover', 'fill-color', { kind }), texture }),
  });
  const tour = (label: string, liv: number, dash?: number[], note?: string): Def => ({
    label, note, maps: SNOW,
    sample: () => ({ type: 'line', strokes: [{ color: '#ffffff', width: 9, opacity: 1, round: true }, { color: TOUR_LEVELS[liv].color, width: 5, opacity: 1, dash, round: !dash }] }),
  });
  const marks = (label: string, which: Extract<Sample, { type: 'marks' }>['marks'], note?: string): Def => ({ label, note, maps: ALL, sample: () => ({ type: 'marks', marks: which }) });
  const piste = { kind: 'downhill' }, path = { casing: 'path' } as const, track = { casing: 'track' } as const;

  const sections: SectionDef[] = [
    {
      id: 'sentieri', oneColumn: true, title: 'Sentieri e ferrate', note: 'T1–T6 è la scala svizzera, usata da OpenStreetMap. Non è quella del CAI (T, E, EE).',
      defs: [
        line('T1 · turistico', ['path-t1'], {}, path),
        line('T2 e T3 · escursionistico', ['path-t2-3'], {}, { ...path, note: 'Nel T3 ci possono essere tratti esposti' }),
        line('T4 e oltre · alpinistico', ['path-t4'], {}, { ...path, note: 'Solo per esperti' }),
        line('Difficoltà non indicata', ['path-unknown'], {}, { ...path, note: 'Può essere facile o difficile: informati prima' }),
        line('Via ferrata', ['ferrata'], {}, path),
        {
          label: 'Segnavia del sentiero', note: 'Lo stesso dipinto sul posto, da vicino con il numero o la sigla. Tieni premuto sulla linea: si colora tutto il sentiero e leggi salita, tempo e profilo', maps: ALL,
          sample: () => ({ type: 'icon', kind: 'trail-sign' }),
        },
        line('Stradina, marciapiede o ciclabile', ['path-town-casing', 'path-town']),
        line('Scalinata', ['path-town-casing', 'path-town', 'path-town-steps']),
      ],
    },
    {
      id: 'piste', oneColumn: true, title: 'Impianti e piste',
      defs: [
        line('Funivia, cabinovia o seggiovia', ['aerialway', 'aerialway-dash'], { kind: 'gondola' }, { note: 'Uguale per teleferiche merci e zip line: tieni premuto per sapere cos\'è' }),
        line('Skilift o tappeto', ['aerialway'], { kind: 'drag_lift' }),
        ...([['Pista facile', 'easy'], ['Pista media', 'intermediate'], ['Pista difficile', 'advanced']] as const).flatMap(([label, difficulty]) => {
          const props = { ...piste, difficulty };
          return [
            line(label, ['piste'], props, { maps: ['montagna', 'satellite'], note: difficulty === 'advanced' ? 'Su Montagna e Satellite anche fuoripista e piste senza difficoltà indicata' : undefined }),
            line(label, ['win-piste-casing', 'win-piste'], props, { maps: SNOW }),
          ];
        }),
        ...[
          line('Fuoripista', ['win-piste-casing', 'win-piste'], { ...piste, difficulty: 'freeride' }, { maps: SNOW }),
          line('Pista senza difficoltà indicata', ['win-piste-casing', 'win-piste'], piste, { maps: SNOW }),
          line('Pista da fondo', ['win-nordic-casing', 'win-nordic'], {}, { maps: SNOW }),
          line('Ciaspole e passeggiate', ['win-hike-casing', 'win-hike'], {}, { maps: SNOW }),
        ].map(d => ({ ...d, snowOnly: true })),
      ],
    },
    {
      id: 'scialpinismo', oneColumn: true, title: 'Scialpinismo', note: 'Le frecce » danno il verso. Tieni premuto su una linea per i dettagli.',
      defs: [
        ...[1, 2, 3, 4, 0].map(liv => tour(liv ? `Salita ${TOUR_LEVELS[liv].name}` : 'Salita, difficoltà non indicata', liv)),
        tour('Solo discesa', 2, TOUR_DOWN_DASH, 'Tratteggiata, con gli stessi colori della salita'),
      ],
    },
    {
      id: 'punti', title: 'Punti e rifugi',
      defs: [
        icon('rifugio', 'Rifugio'), icon('bivacco', 'Bivacco'),
        // il lago sta con le acque
        ...Object.entries(MAP_POI_LABELS).filter(([k]) => k !== 'lake' && k !== 'water')
          .map(([k, label]) => (k === 'drinking' ? icon(k, label, 'Con la mappa vecchia può essere una fontana qualsiasi') : k === 'food' ? icon(k, label, 'Malghe con caffè o bar') : icon(k, label))),
      ],
    },
    {
      id: 'segnaposto', oneColumn: true, title: 'Segnaposto più grandi',
      defs: [
        marks('Tipi scelti nei Filtri', ['types'], 'Rifugio, bivacco, fontana, area picnic, punto panoramico. L\'acqua ha il simbolo della mappa: rubinetto, vasca o sorgente'),
        marks('Punto aperto', ['picked'], 'Quello della scheda in basso'),
        marks('Preferito', ['favorite']),
        marks('Più punti vicini', ['group'], 'Tocca per ingrandire'),
        marks('Webcam con foto', ['webcam-photo'], 'Si apre nell\'app'),
        marks('Webcam sul suo sito', ['webcam-site']),
        marks('Più webcam vicine', ['webcam-group'], 'Tocca per ingrandire'),
      ],
    },
    {
      id: 'strade', oneColumn: true, title: 'Strade e forestali',
      defs: [
        line('Autostrada o superstrada', ['road-casing', 'road'], { kind: 'highway' }),
        line('Strada principale', ['road-casing', 'road'], { kind: 'major' }),
        line('Strada secondaria', ['road-casing', 'road'], { kind: 'medium' }),
        line('Strada locale', ['road-casing', 'road'], { kind: 'minor' }),
        line('Forestale, fondo compatto', ['track-grade1'], {}, track),
        line('Forestale, ghiaia compatta', ['track-grade2'], {}, track),
        line('Forestale, sterrato o erba', ['track'], {}, { ...track, note: 'Anche quando il fondo non è indicato' }),
        line('Ferrovia', ['rail']),
      ],
    },
    {
      id: 'terreno', title: 'Cime, acque e terreno',
      defs: [
        { label: 'Cima, con la quota', maps: ALL, sample: map => ({ type: 'name', text: '3152', color: paint(map, 'label-peak', 'text-color'), dot: paint(map, 'peak-dot', 'circle-color') }) },
        { label: 'Passo o forcella', maps: ALL, sample: map => ({ type: 'name', text: '2239', color: paint(map, 'label-peak', 'text-color'), dot: paint(map, 'peak-dot', 'circle-color'), italic: true }) },
        icon('lake', 'Lago'),
        line('Fiume', ['river'], {}, { maps: DRAWN }),
        line('Torrente', ['stream'], {}, { maps: DRAWN }),
        {
          label: 'Curve di livello', maps: ALL,
          sample: map => {
            return { type: 'line', strokes: [0, 1].flatMap(i => contour(map, i)) };
          },
        },
        line('Parete o salto di roccia', ['cliff'], {}, { maps: DRAWN }),
        line('Cresta', ['ridge'], {}, { maps: DRAWN }),
        area('Roccia', 'rock', 'tex-rock'), area('Ghiaione', 'scree', 'tex-scree'), area('Ghiacciaio', 'glacier'),
        area('Bosco', 'wood'), area('Arbusti e mughi', 'scrub'), area('Prati e pascoli', 'grass'),
        area('Zona umida', 'wetland'), area('Centro abitato', 'urban'),
      ],
    },
  ];
  // Curve: una ogni tanto (i = 0) è più marcata. Sulle altre mappe cambiano come in applyBaseVisibility
  function contour(map: MapId, i: number): Stroke[] {
    const base = layer('contour').paint, snowy = map === 'neve' || map === 'nevesat';
    const at = (prop: string) => (base[prop] as any[])[3 + i] as number;
    const color = { montagna: base['line-color'] as string, satellite: CONTOUR_ON.photo, neve: CONTOUR_ON.winter, nevesat: CONTOUR_ON.snowPhoto }[map];
    const line = { color, opacity: snowy ? CONTOUR_SNOWY.opacity[i] : at('line-opacity'), width: snowy ? CONTOUR_SNOWY.width[i] : at('line-width'), round: false, dy: i ? 5 : -4 };
    const { casing } = CONTOUR_SNOWY;
    return map === 'nevesat' ? [{ ...line, color: '#ffffff', opacity: casing.opacity[i], width: casing.width[i] }, line] : [line];
  }
  const bg: Record<MapId, string> = {
    montagna: paint('montagna', 'background', 'background-color'), neve: paint('neve', 'background', 'background-color'),
    satellite: '#46543a', nevesat: '#dfe8f2', // toni medi della foto, d'estate e con la neve
  };
  return { sections, bg };
}

/** Voci della legenda per la mappa accesa, oppure tutte: allora ogni voce è disegnata come sulla prima mappa che la mostra. */
export function mapLegend(which: MapId | 'all', theme: MapTheme = 'classica'): LegendSection[] {
  const { sections, bg } = build(theme);
  return sections.map(({ defs, ...section }) => {
    const seen = new Set<string>();
    const items = defs.filter(d => (which === 'all' ? !seen.has(d.label) && !!seen.add(d.label) : d.maps.includes(which)))
      .map(d => { const map = which === 'all' ? d.maps[0] : which; return { label: d.label, note: d.note ?? (which === 'all' && d.snowOnly ? 'Solo sulle mappe con la neve' : undefined), bg: bg[map], sample: d.sample(map) }; });
    return { ...section, items };
  }).filter(s => s.items.length);
}

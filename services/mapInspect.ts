// Cosa si può toccare sulla mappa Montagna e cosa mostra la scheda (come in Mapy):
// punti (acqua, panorami, cartelli...), cime e passi, sentieri, ferrate, strade forestali,
// impianti e piste. Per le linee ricostruisce il tratto intero da evidenziare.
import type * as maplibregl from 'maplibre-gl';
import { BASE_POI_LAYERS, HUT_LAYERS } from './mainMap.ts';
import { fmtDuration, fmtNum } from '../utils/poiText.ts';
import { MAP_POI_LABELS } from './mapPoiLabels.ts';
import { foodKind } from '../utils/placeKind.ts';
import { signWithRef } from './trailSign.ts';

/** Sorgente della mappa Montagna nello stile (vedi maplibreStyle.ts). */
const SRC = 'outdoor';

/** Punti toccabili: si cercano per primi. */
export const INSPECT_POINT_LAYERS = [...HUT_LAYERS, ...BASE_POI_LAYERS, 'peak-dot', 'label-peak'];

/** Linee toccabili: si cercano solo se il dito non è su un punto. */
export const INSPECT_LINE_LAYERS = [
  'ferrata', 'path-t4', 'path-t2-3', 'path-t1', 'path-unknown',
  'track-grade1', 'track-grade2', 'track', 'aerialway', 'win-piste', 'win-skitour', 'win-nordic', 'win-hike', 'piste', 'trail-hit',
];

export interface InspectFact {
  label: string;
  value: string;
  href?: string;
}

/** Un elemento toccato, pronto per la lista di scelta e per la scheda. */
export interface InspectItem {
  key: string;
  /** Tipo per l'icona: peak, saddle, path, ferrata, track, lift, piste o il kind del punto */
  kind: string;
  title: string;
  /** Tipo leggibile (Sorgente, Seggiovia, Sentiero...) */
  kindLabel: string;
  /** Punto della scheda: il punto stesso o il punto toccato sulla linea */
  lat: number;
  lng: number;
  facts: InspectFact[];
  /** Quota scritta nella mappa: la scheda mostra questa, non quella stimata dal rilievo */
  ele?: number;
  /** Numero del punto nella mappa: serve a nasconderne l'icona sotto la goccia */
  mapId?: number;
  /** Solo per le linee: l'elemento da cui ricostruire il tratto */
  line?: maplibregl.MapGeoJSONFeature;
  /** Solo per i sentieri con numero o nome: quale evidenziare, tutto intero (setHighlight in mainMap.ts) */
  trailId?: string;
  /** Solo per i sentieri con numero o nome: segnavia e misure di tutto il sentiero */
  trail?: TrailSummary;
}

/** Misure di un sentiero intero, dalla partenza all'arrivo. Senza `climb` la linea ha rami o pezzi mancanti. */
export interface TrailSummary {
  sign: string;
  km: number;
  climb?: { up: number; down: number; profile: { dist: number; ele: number; lat: number; lng: number }[] };
}

/** Un sentiero come lo scrive maps-build/sentieri.mjs: numero, nome, metri, grado CAI, da, a, segnavia, grado del tratto
 *  più difficile, salita, discesa, quota minima e massima, profilo. */
interface TrailInfo { i: string; r?: string; n?: string; m: number; c?: string; f?: string; t?: string; s?: string; g?: string; u?: number; d?: number; lo?: number; hi?: number; p?: string }

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Quote del profilo scritte da packEles (maps-build/sentieri.mjs): due caratteri l'una, a distanze uguali. */
export function trailProfile(packed: string, km: number, lo?: number, hi?: number) {
  const n = packed.length >> 1;
  const points = Array.from({ length: n }, (_, i) => ({
    dist: (km * i) / (n - 1), ele: DIGITS.indexOf(packed[2 * i]) * 64 + DIGITS.indexOf(packed[2 * i + 1]), lat: 0, lng: 0,
  }));
  // Il punto più alto e il più basso possono cadere tra due campioni: il grafico deve dire le stesse quote della scheda
  if (lo != null && hi != null && n) {
    points.reduce((a, b) => (b.ele < a.ele ? b : a)).ele = lo;
    points.reduce((a, b) => (b.ele > a.ele ? b : a)).ele = hi;
  }
  return points;
}

const LIFT_LABELS: Record<string, string> = {
  cable_car: 'Funivia', gondola: 'Cabinovia', chair_lift: 'Seggiovia', mixed_lift: 'Impianto misto',
  drag_lift: 'Skilift', 't-bar': 'Skilift', 'j-bar': 'Skilift', platter: 'Skilift', rope_tow: 'Manovia',
  magic_carpet: 'Tappeto', zip_line: 'Zip line', goods: 'Teleferica merci',
};

const SAC_LABELS: Record<string, string> = {
  T1: 'T1 · turistico', T2: 'T2 · escursionistico', T3: 'T3 · escursionistico impegnativo',
  T4: 'T4 · alpinistico', T5: 'T5 · alpinistico impegnativo', T6: 'T6 · alpinistico difficile',
};

const CAI_LABELS: Record<string, string> = {
  T: 'T · turistico', E: 'E · escursionistico', EE: 'EE · escursionisti esperti', EEA: 'EEA · con attrezzatura',
};

const VISIBILITY_LABELS: Record<string, string> = {
  excellent: 'Ottima', good: 'Buona', intermediate: 'Media', bad: 'Scarsa', horrible: 'Pessima', no: 'Assente',
};

const TRACK_LABELS: Record<string, string> = {
  grade1: 'Asfaltato o compatto', grade2: 'Ghiaia compatta', grade3: 'Misto, sterrato',
  grade4: 'Terra ed erba', grade5: 'Erba, fondo morbido',
};

/** Grado OSM della ferrata (via_ferrata_scale 0–6) nella scala più usata in Italia. */
const FERRATA_LABELS: Record<string, string> = {
  '0': 'Sentiero attrezzato', '1': 'A · facile', '2': 'B · poco difficile', '3': 'C · difficile',
  '4': 'D · molto difficile', '5': 'E · estremamente difficile', '6': 'F · estrema',
};

const PISTE_LABELS: Record<string, string> = {
  novice: 'Campo scuola', easy: 'Facile (blu)', intermediate: 'Media (rossa)', advanced: 'Difficile (nera)',
  expert: 'Molto difficile', freeride: 'Freeride',
};

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Orari OSM (opening_hours) in italiano: «Jun 01-Sep 30 08:30-17:30» → «giu 01-set 30 08:30-17:30». */
export function italianHours(h: string) {
  const words: Record<string, string> = {
    Jan: 'gen', Feb: 'feb', Mar: 'mar', Apr: 'apr', May: 'mag', Jun: 'giu', Jul: 'lug', Aug: 'ago', Sep: 'set', Oct: 'ott', Nov: 'nov', Dec: 'dic',
    Mo: 'lun', Tu: 'mar', We: 'mer', Th: 'gio', Fr: 'ven', Sa: 'sab', Su: 'dom', PH: 'festivi', off: 'chiuso', closed: 'chiuso',
  };
  return h.replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, w => words[w]).replace(/;\s*/g, ' · ').replace('24/7', 'sempre aperto');
}

/** Quota in metri scritta nella mappa, se c'è. */
const mapEle = (p: Record<string, unknown>) => (Number(p.ele) > 0 ? Math.round(Number(p.ele)) : undefined);

/** Righe comuni dei punti: orari, telefono, sito. */
function contactFacts(p: Record<string, unknown>): InspectFact[] {
  const out: InspectFact[] = [];
  if (p.hours) out.push({ label: 'Orari', value: italianHours(str(p.hours)) });
  if (p.phone) out.push({ label: 'Telefono', value: str(p.phone), href: `tel:${str(p.phone).replace(/\s/g, '')}` });
  if (p.website) {
    const url = str(p.website);
    out.push({ label: 'Sito', value: url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: /^https?:/.test(url) ? url : `https://${url}` });
  }
  return out;
}

/** Descrive un elemento della mappa toccato. null se non è un elemento della mappa Montagna. */
export function describeFeature(f: maplibregl.MapGeoJSONFeature, tap: maplibregl.LngLat): InspectItem | null {
  const p = (f.properties || {}) as Record<string, unknown>;
  const layer = f.sourceLayer;
  const name = str(p.name);
  if (f.geometry.type === 'Point') {
    const [lng, lat] = f.geometry.coordinates as [number, number];
    if (layer === 'peaks') {
      const isSaddle = p.kind === 'saddle';
      return {
        key: `peak-${lat.toFixed(5)}-${lng.toFixed(5)}`, kind: isSaddle ? 'saddle' : 'peak',
        title: name || (isSaddle ? 'Passo' : 'Cima'), kindLabel: isSaddle ? 'Passo o forcella' : 'Cima',
        lat, lng, facts: [], ele: mapEle(p), mapId: Number(f.id) || undefined,
      };
    }
    if (layer === 'pois') {
      const kind = foodKind(str(p.kind), name);
      const kindLabel = MAP_POI_LABELS[kind] || 'Punto';
      const facts = contactFacts(p);
      if (kind === 'lift' && p.lift) facts.unshift({ label: 'Impianto', value: LIFT_LABELS[str(p.lift)] || str(p.lift) });
      return { key: `${kind}-${lat.toFixed(5)}-${lng.toFixed(5)}`, kind, title: name || kindLabel, kindLabel, lat, lng, facts, ele: mapEle(p), mapId: Number(f.id) || undefined };
    }
    return null;
  }
  if (!/LineString/.test(f.geometry.type)) return null;
  const at = { lat: tap.lat, lng: tap.lng };
  if (layer === 'roads') {
    const kind = str(p.kind);
    const ref = str(p.ref);
    const facts: InspectFact[] = [];
    if (kind === 'ferrata') {
      if (p.ferrata_scale !== undefined && p.ferrata_scale !== '') {
        facts.push({ label: 'Grado', value: FERRATA_LABELS[str(p.ferrata_scale)] || str(p.ferrata_scale) });
      }
      if (ref) facts.push({ label: 'Numero', value: ref });
      return { key: `ferrata-${name}-${ref}-${f.id ?? ''}`, kind: 'ferrata', title: name || 'Via ferrata', kindLabel: 'Via ferrata', ...at, facts, line: f };
    }
    const isTrack = kind === 'track';
    if (ref) facts.push({ label: 'Numero', value: ref });
    if (p.sac) facts.push({ label: 'Difficoltà', value: SAC_LABELS[str(p.sac)] || str(p.sac) });
    if (isTrack && p.tracktype) facts.push({ label: 'Fondo', value: TRACK_LABELS[str(p.tracktype)] || str(p.tracktype) });
    if (p.visibility) facts.push({ label: 'Traccia', value: VISIBILITY_LABELS[str(p.visibility)] || str(p.visibility) });
    const kindLabel = isTrack ? 'Strada forestale' : 'Sentiero';
    const title = name || (ref ? `${kindLabel} ${ref}` : kindLabel);
    return { key: `${kind}-${name}-${ref}-${str(p.sac)}-${f.id ?? ''}`, kind: isTrack ? 'track' : 'path', title, kindLabel, ...at, facts, line: f };
  }
  if (layer === 'aerialway') {
    const kindLabel = LIFT_LABELS[str(p.kind)] || 'Impianto di risalita';
    const facts: InspectFact[] = [];
    if (Number(p.occupancy) > 0) facts.push({ label: 'Posti', value: `${p.occupancy} per ${['chair_lift'].includes(str(p.kind)) ? 'seggiola' : 'cabina'}` });
    if (Number(p.duration) > 0) facts.push({ label: 'Durata corsa', value: fmtDuration(Number(p.duration)) });
    if (Number(p.capacity) > 0) facts.push({ label: 'Portata', value: `${p.capacity} persone/ora` });
    if (p.bicycle === 'yes') facts.push({ label: 'Bici', value: 'Trasportate' });
    else if (p.bicycle === 'no') facts.push({ label: 'Bici', value: 'Non trasportate' });
    if (p.hours) facts.push({ label: 'Orari', value: italianHours(str(p.hours)) });
    return { key: `lift-${name}-${f.id ?? ''}`, kind: 'lift', title: name || kindLabel, kindLabel, ...at, facts, line: f };
  }
  if (layer === 'piste' || layer.startsWith('win-')) {
    const facts: InspectFact[] = [];
    if (p.difficulty) facts.push({ label: 'Difficoltà', value: PISTE_LABELS[str(p.difficulty)] || str(p.difficulty) });
    const kindLabel = p.kind === 'nordic' ? 'Pista da fondo' : p.kind === 'skitour' ? 'Itinerario di scialpinismo' : p.kind === 'hike' ? 'Ciaspole o passeggiata invernale' : 'Pista da sci';
    return { key: `piste-${name}-${f.id ?? ''}`, kind: 'piste', title: name || kindLabel, kindLabel, ...at, facts, line: f };
  }
  return null;
}

/** Punto della linea più vicino a c e la sua distanza in metri. */
function nearestOn(g: GeoJSON.Geometry, c: number[]) {
  let at = c, d = Infinity;
  for (const l of linesOf(g)) for (let i = 1; i < l.length; i++) {
    const { t, d: m } = onSeg(c, l[i - 1], l[i]);
    const p = [l[i - 1][0] + t * (l[i][0] - l[i - 1][0]), l[i - 1][1] + t * (l[i][1] - l[i - 1][1])];
    if (m < d) { d = m; at = p; }
  }
  return { at, d };
}

/**
 * Sentieri con numero o nome sotto il dito, dal più vicino: una voce per sentiero, anche se passano sulla stessa linea.
 * covered: le linee della mappa su cui passano, da non proporre una seconda volta. Con le mappe vecchie è tutto vuoto.
 */
export function describeTrails(hits: maplibregl.MapGeoJSONFeature[], tap: { lat: number; lng: number }) {
  const c = [tap.lng, tap.lat];
  const byDistance = (list: maplibregl.MapGeoJSONFeature[]) => list.map(f => ({ f, ...nearestOn(f.geometry, c) })).sort((a, b) => a.d - b.d);
  const trails = byDistance(hits.filter(f => f.sourceLayer === 'trails'));
  const roads = byDistance(hits.filter(f => f.sourceLayer === 'roads'));
  const covered = new Set<maplibregl.MapGeoJSONFeature>();
  const items = new Map<string, InspectItem>();
  for (const { f, at } of trails) {
    const p = f.properties || {};
    // Stessa linea nei due strati: disegnata uguale, a meno di qualche metro di semplificazione
    let list: TrailInfo[] = [];
    try { list = JSON.parse(str(p.info)); } catch { /* mappa rovinata: resta la linea della strada */ }
    if (!list.length) continue;
    const under = roads.filter(r => nearestOn(r.f.geometry, at).d < 4);
    for (const r of under) if (nearestOn(f.geometry, r.at).d < 4) covered.add(r.f);
    const road = under[0]?.f, ferrata = Boolean(p.ferrata);
    // Fondo, traccia e grado della ferrata stanno sulla linea della strada; numero e difficoltà si leggono qui
    const extra = (road && describeFeature(road, tap as maplibregl.LngLat)?.facts || []).filter(x => !['Numero', 'Difficoltà'].includes(x.label));
    for (const t of list) {
      if (items.has(t.i)) continue;
      const kindLabel = ferrata ? 'Via ferrata' : 'Sentiero';
      const facts: InspectFact[] = [];
      // Il numero è già nel titolo dei sentieri senza nome; lunghezza, salita e tempo sono nella riga delle misure
      if (t.r && t.n) facts.push({ label: 'Numero', value: t.r });
      if (t.g) facts.push({ label: 'Difficoltà', value: t.g === 'F' ? 'Con tratti di via ferrata' : SAC_LABELS[t.g] || t.g });
      // Dove si è premuto, solo se è diverso dal tratto più difficile
      if (p.sac && p.sac !== t.g) facts.push({ label: 'Qui', value: SAC_LABELS[str(p.sac)] || str(p.sac) });
      if (t.lo != null && t.hi != null) facts.push({ label: 'Quote', value: `${t.lo}–${t.hi} m` });
      if (t.c) facts.push({ label: 'Grado CAI', value: CAI_LABELS[t.c] || t.c.replace(':', ' · ') });
      if (t.f) facts.push({ label: 'Da', value: t.f });
      if (t.t) facts.push({ label: 'A', value: t.t });
      items.set(t.i, { key: `trail-${t.i}`, kind: ferrata ? 'ferrata' : 'path', title: t.n || `${kindLabel} ${t.r}`, kindLabel, lat: tap.lat, lng: tap.lng, facts: [...facts, ...extra], trailId: t.i,
        trail: { sign: signWithRef(t.s || '', t.r), km: t.m / 1000, ...(t.p && t.m > 0 && { climb: { up: t.u ?? 0, down: t.d ?? 0, profile: trailProfile(t.p, t.m / 1000, t.lo, t.hi) } }) } });
    }
  }
  return { items: [...items.values()], covered };
}

// --- Tratto intero di una linea ---

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function metersBetween(a: number[], b: number[]) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const linesOf = (g: GeoJSON.Geometry): number[][][] =>
  g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];

export interface TracedLine {
  lines: number[][][];
  lengthM: number;
  /** true se il tratto esce dalla parte di mappa caricata: la lunghezza è solo una parte */
  partial: boolean;
  /** I due estremi più lontani del tratto (per gli impianti: le stazioni) */
  ends: [number[], number[]] | null;
}

/** Il punto c visto dal segmento a-b, in metri (piano locale, va bene per pochi km). */
function onSeg(c: number[], a: number[], b: number[]) {
  const k = Math.cos(rad(c[1])) * 111320;
  const ax = (a[0] - c[0]) * k, ay = (a[1] - c[1]) * 110540;
  const bx = (b[0] - c[0]) * k, by = (b[1] - c[1]) * 110540;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return { t, d: Math.hypot(ax + t * dx, ay + t * dy) };
}
const pointSegMeters = (c: number[], a: number[], b: number[]) => onSeg(c, a, b).d;

interface Piece { coords: number[][]; name: string; bbox: [number, number, number, number] }

const bboxOf = (l: number[][]): [number, number, number, number] => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const c of l) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); }
  return [w, s, e, n];
};

/** Distanza minima tra due pezzi (vertici dell'uno contro i segmenti dell'altro). */
function piecesTouch(a: Piece, b: Piece, tol: number) {
  const m = 0.0004; // ~40 m: scarta subito i pezzi lontani
  if (a.bbox[0] > b.bbox[2] + m || b.bbox[0] > a.bbox[2] + m || a.bbox[1] > b.bbox[3] + m || b.bbox[1] > a.bbox[3] + m) return false;
  const near = (p: Piece, q: Piece) => p.coords.some(c => {
    for (let i = 1; i < q.coords.length; i++) if (pointSegMeters(c, q.coords[i - 1], q.coords[i]) < tol) return true;
    return false;
  });
  return near(a, b) || near(b, a);
}

/**
 * Ricostruisce il tratto intero della linea toccata: le tessere la spezzano in più pezzi che si
 * sovrappongono un poco ai bordi. Unisce i pezzi con lo stesso tipo, numero e nome che si toccano;
 * le ferrate si uniscono tutte (spesso un pezzo ha il nome e l'altro no). Le linee senza nome né
 * numero restano il solo pezzo toccato, per non colorare una rete intera di sentieri.
 */
export function traceLine(map: maplibregl.Map, f: maplibregl.MapGeoJSONFeature): TracedLine & { name: string } {
  const p = f.properties || {};
  const isFerrata = p.kind === 'ferrata';
  const id = (q: Record<string, unknown>) => (isFerrata ? String(q.kind ?? '') : `${q.kind ?? ''}|${q.ref ?? ''}|${q.name ?? ''}`);
  const named = isFerrata || Boolean(p.ref || p.name);
  const mk = (coords: number[][], name: unknown): Piece => ({ coords, name: name ? String(name) : '', bbox: bboxOf(coords) });
  let pool: Piece[] = linesOf(f.geometry).map(l => mk(l, p.name));
  const startCount = pool.length;
  if (named && f.sourceLayer) {
    const target = id(p);
    for (const q of map.querySourceFeatures(SRC, { sourceLayer: f.sourceLayer })) {
      const qp = q.properties || {};
      if (id(qp) !== target) continue;
      for (const l of linesOf(q.geometry)) pool.push(mk(l, qp.name));
    }
  }
  // Pezzi doppi (stessa tessera vista più volte)
  const seen = new Set<string>();
  pool = pool.filter((pc, i) => {
    const l = pc.coords;
    if (l.length < 2) return false;
    const k = `${l[0][0].toFixed(6)},${l[0][1].toFixed(6)},${l[l.length - 1][0].toFixed(6)},${l[l.length - 1][1].toFixed(6)},${l.length}`;
    if (seen.has(k)) return i < startCount;
    seen.add(k);
    return true;
  });
  // Pezzi collegati a quello toccato (a meno di 8 m l'uno dall'altro)
  const inPart = new Set<number>();
  const queue: number[] = [];
  for (let i = 0; i < Math.min(startCount, pool.length); i++) { inPart.add(i); queue.push(i); }
  while (queue.length && inPart.size < 300) {
    const i = queue.shift()!;
    for (let j = 0; j < pool.length; j++) {
      if (inPart.has(j)) continue;
      if (piecesTouch(pool[i], pool[j], 8)) { inPart.add(j); queue.push(j); }
    }
  }
  const part = [...inPart].map(i => pool[i]);
  const lines = part.map(pc => pc.coords);
  // Lunghezza: tratti di 5 m contati una volta sola (i pezzi si sovrappongono ai bordi delle tessere)
  let lengthM = 0;
  const done: Piece[] = [];
  for (const pc of part) {
    const l = pc.coords;
    for (let i = 1; i < l.length; i++) {
      const segLen = metersBetween(l[i - 1], l[i]);
      const steps = Math.max(1, Math.ceil(segLen / 5));
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const mid = [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t];
        const dup = done.some(d => {
          if (mid[0] < d.bbox[0] - 0.0001 || mid[0] > d.bbox[2] + 0.0001 || mid[1] < d.bbox[1] - 0.0001 || mid[1] > d.bbox[3] + 0.0001) return false;
          for (let j = 1; j < d.coords.length; j++) if (pointSegMeters(mid, d.coords[j - 1], d.coords[j]) < 2) return true;
          return false;
        });
        if (!dup) lengthM += segLen / steps;
      }
    }
    done.push(pc);
  }
  // Estremi: i due vertici più lontani tra i capi dei pezzi
  const tips = lines.flatMap(l => [l[0], l[l.length - 1]]);
  let ends: [number[], number[]] | null = null;
  let best = -1;
  for (let i = 0; i < tips.length; i++) for (let j = i + 1; j < tips.length; j++) {
    const d = metersBetween(tips[i], tips[j]);
    if (d > best) { best = d; ends = [tips[i], tips[j]]; }
  }
  const b = map.getBounds();
  const partial = named && lines.some(l => l.some(c => !b.contains([c[0], c[1]])));
  const name = part.find(pc => pc.name)?.name || '';
  return { lines, lengthM, partial, ends, name };
}

export function formatLength(m: number) {
  return m >= 1000 ? `${fmtNum(m / 1000, m >= 10000 ? 0 : 1)} km` : `${Math.round(m / 10) * 10} m`;
}

/** Punti sotto il dito, dal più vicino. */
export function pointsAt(map: maplibregl.Map, point: maplibregl.Point) {
  // Panchine, bagni e bacheche sono invisibili (grandezza 0) sotto lo zoom 16: non si toccano
  const layers = INSPECT_POINT_LAYERS.filter(id => map.getLayer(id) && (id !== 'poi-detail' || map.getZoom() >= 16));
  if (!layers.length) return [];
  const t = 16;
  const dist = (f: maplibregl.MapGeoJSONFeature) => {
    if (f.geometry.type !== 'Point') return Infinity;
    const q = map.project(f.geometry.coordinates as [number, number]);
    return Math.hypot(q.x - point.x, q.y - point.y);
  };
  return map.queryRenderedFeatures([[point.x - t, point.y - t], [point.x + t, point.y + t]], { layers })
    .map(f => ({ f, d: dist(f) })).sort((a, b) => a.d - b.d).map(x => x.f);
}

/** Linee sotto il dito (sentieri, ferrate, forestali, impianti, piste). */
export function linesAt(map: maplibregl.Map, point: maplibregl.Point) {
  const layers = INSPECT_LINE_LAYERS.filter(id => map.getLayer(id));
  if (!layers.length) return [];
  const t = 12;
  return map.queryRenderedFeatures([[point.x - t, point.y - t], [point.x + t, point.y + t]], { layers });
}

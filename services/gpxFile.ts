// Leggere e scrivere i file GPX: punti (<wpt>), dati del percorso (descrizione, attività, pagina) ed esportazione.
// La linea la legge handleGpxUpload in App.tsx.
import { POIType, SignalStrength, type POI } from '../types.ts';
import { escapeHtml } from '../utils/html.ts';
import { getDistance } from '../utils/geo.ts';
import { fixFoodLabel, KIND_OF_LABEL, placeKind } from '../utils/placeKind.ts';
import { equipmentText } from '../utils/pointInfo.ts';
import { drinkableText, kindText } from '../utils/water.ts';
import { MAP_POI_LABELS } from './mapPoiLabels.ts';
import { summitReached, type SummitUpdate } from './summitCalibration.ts';
import { elesUnknown, fullPoints } from './trackEdit.ts';
import type { GpxInfo, LoadedTrack } from './trackTypes.ts';

/** Oltre, la mappa rallenta: un file normale ne ha poche decine */
export const MAX_WAYPOINTS = 500;

// --- Lettura ---

const ENTITIES: Record<string, string> = {
  nbsp: ' ', quot: '"', apos: '\'', lt: '<', gt: '>', agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù',
  Agrave: 'À', Egrave: 'È', Eacute: 'É', Igrave: 'Ì', Ograve: 'Ò', Ugrave: 'Ù', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', deg: '°', euro: '€', bull: '•',
};
const charOf = (code: number) => (code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' ');

/** Testo semplice: alcuni siti mettono HTML nelle descrizioni. */
const plainText = (raw?: string | null): string =>
  (raw ?? '')
    .replace(/<\s*(br|\/p|\/li|\/div)\b[^>]*>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => charOf(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, n) => charOf(Number(n)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name] ?? all).replace(/&amp;/gi, '&')
    .replace(/[ \t\r\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Figlio diretto: dentro <trk> ci sono anche i nomi e le descrizioni dei punti. */
const child = (el: Element | undefined, tag: string): Element | undefined =>
  el && (Array.from(el.childNodes) as Element[]).find(n => n.nodeType === 1 && (n.localName ?? n.nodeName) === tag);
const childText = (el: Element | undefined, tag: string) => plainText(child(el, tag)?.textContent);

const POI_TYPE_OF: Record<string, POIType> = Object.fromEntries(Object.values(POIType).map(t => [t.toLowerCase(), t]));
const KIND_OF_TEXT: Record<string, string> = Object.fromEntries([
  ...Object.entries(MAP_POI_LABELS).map(([kind, label]) => [label.toLowerCase(), kind]),
  ...Object.entries(KIND_OF_LABEL).map(([label, kind]) => [label.toLowerCase(), kind]),
  ['cima', 'peak'], ['passo o forcella', 'saddle'],
]);
/** Parole usate da Garmin e da altre app nel tipo o nel simbolo. Il nome non conta: «Fontana Santa» è un'area picnic (difetto 118). */
const WORDS: [RegExp, POIType | string][] = [
  [/bivou?ac|bivacc/, POIType.BIVOUAC], [/\bhut\b|lodge|refuge|rifugi/, POIType.REFUGE],
  [/drinking.?water|\bwater\b|fountain|\bspring\b|fontan|sorgent|^acqua( potabile)?$/, POIType.FOUNTAIN], [/picnic/, POIType.PICNIC], [/scenic|viewpoint|panoram/, POIType.VIEWPOINT],
  [/summit|peak|\bcima\b|vetta/, 'peak'], [/\bpass\b|saddle|forcella|\bpasso\b/, 'saddle'], [/parking|parchegg/, 'parking'], [/\bcamp(ing|site|ground|eggio)?\b/, 'camp'],
];
/** Tipo dei Filtri di un simbolo della mappa: una sorgente è acqua anche per «Senza acqua». */
export const typeOfKind = (kind?: string): POIType =>
  ['drinking', 'fountain', 'water', 'spring'].includes(kind ?? '') ? POIType.FOUNTAIN : kind === 'picnic' ? POIType.PICNIC : POIType.VIEWPOINT;

const kindFromText = (text: string): { type: POIType; mapKind?: string } => {
  const t = text.toLowerCase();
  if (POI_TYPE_OF[t]) return { type: POI_TYPE_OF[t] };
  const found = KIND_OF_TEXT[t] ?? WORDS.find(([re]) => re.test(t))?.[1] ?? 'place';
  const type = Object.values(POIType).find(v => v === found);
  return type ? { type } : { type: typeOfKind(found), mapKind: found };
};
/** Nome italiano di un simbolo: scritto in <type>, riletto torna lo stesso simbolo */
const labelOfKind = (kind: { type: POIType; mapKind?: string }): string =>
  !kind.mapKind ? kind.type : kind.mapKind === 'peak' ? 'Cima' : kind.mapKind === 'saddle' ? 'Passo o forcella'
    : MAP_POI_LABELS[kind.mapKind] ?? Object.keys(KIND_OF_LABEL).find(l => KIND_OF_LABEL[l] === kind.mapKind) ?? 'Punto del GPX';

/** Punto da tenere in un GPX, con gli stessi campi dei punti dell'app: stessa goccia e stessa scheda. */
export const makeWaypoint = (p: { lat: number; lng: number; name: string; altitude?: number | null; label?: string; type?: POIType; mapKind?: string; description?: string }): POI => fixFoodLabel({
  id: `wpt-${p.lat.toFixed(5)}-${p.lng.toFixed(5)}`,
  name: p.name, type: p.type ?? POIType.VIEWPOINT, mapKind: p.mapKind, categoryLabel: p.label || undefined,
  coordinates: { lat: p.lat, lng: p.lng }, altitude: p.altitude || 0,
  signal: SignalStrength.NONE, hasRoof: false, hasElectricity: false,
  description: p.description ?? '', imageUrl: '',
});

/** Punti (<wpt>) del file. Quelli senza posizione valida si saltano; i doppioni diventano uno. */
export function readWaypoints(doc: Document): POI[] {
  const out = new Map<string, POI>();
  for (const el of Array.from(doc.getElementsByTagName('wpt'))) {
    const lat = parseFloat(el.getAttribute('lat') || ''), lng = parseFloat(el.getAttribute('lon') || '');
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (lat === 0 && lng === 0)) continue;
    const ele = parseFloat(childText(el, 'ele').replace(',', '.'));
    const label = childText(el, 'type');
    const description = childText(el, 'desc') || childText(el, 'cmt');
    const name = childText(el, 'name') || 'Punto del GPX';
    // I file scritti dall'app dicono il tipo in <type>, Garmin mette il simbolo in <sym>
    const byType = kindFromText(label), known = byType.mapKind !== 'place', kind = known ? byType : kindFromText(childText(el, 'sym'));
    const poi = makeWaypoint({ lat, lng, name, altitude: Number.isFinite(ele) ? ele : 0, label: known ? label : labelOfKind(kind), description: description === name ? '' : description, ...kind });
    // Stesso posto e stesso nome: è un doppione. Con un altro nome sono due punti
    let id = poi.id;
    for (let n = 2; out.has(id) && out.get(id)!.name !== name; n++) id = `${poi.id}-${n}`;
    if (!out.has(id)) out.set(id, { ...poi, id });
  }
  return [...out.values()];
}

/** Attività scritta nel file (Outdooractive, Garmin, Strava...). Quelle sconosciute non si mostrano. */
const ACTIVITIES: [RegExp, string][] = [
  [/ferrata/, 'Via ferrata'], [/ski.?tour|backcountry|scialpin/, 'Scialpinismo'], [/snow.?shoe|ciaspol/, 'Ciaspole'], [/mountaineer|alpin/, 'Alpinismo'],
  [/hik|trek|escursion|wander/, 'Escursionismo'], [/walk|cammin/, 'Camminata'], [/trail.?run/, 'Trail running'], [/run|corsa/, 'Corsa'],
  [/mountain.?bik|mtb/, 'Mountain bike'], [/cycl|bik|bici/, 'Bicicletta'], [/climb|arrampic/, 'Arrampicata'],
];
export const activityName = (type?: string): string | undefined => type ? ACTIVITIES.find(([re]) => re.test(type.toLowerCase()))?.[1] : undefined;

/** Indirizzo della pagina del percorso: solo web, e non la pagina iniziale del sito. */
export const webPage = (raw?: string): string | undefined => {
  try {
    const url = new URL((raw ?? '').trim());
    return /^https?:$/.test(url.protocol) && (url.pathname.length > 1 || url.search) ? url.href : undefined;
  } catch { return undefined; }
};
const pageLink = (el: Element | undefined) => webPage(child(el, 'link')?.getAttribute('href') || childText(el, 'url'));

/** Descrizione, attività e pagina del percorso, se il file le ha. */
export function readGpxInfo(doc: Document): GpxInfo | undefined {
  const root = doc.documentElement as Element | undefined, meta = child(root, 'metadata'), trk = child(root, 'trk');
  const info: GpxInfo = {
    desc: childText(trk, 'desc') || childText(trk, 'cmt') || childText(meta, 'desc') || undefined,
    type: childText(trk, 'type') || undefined,
    link: pageLink(trk) ?? pageLink(meta) ?? pageLink(root),
  };
  return info.desc || info.type || info.link ? info : undefined;
}

/** Cime e passi scritti nel file più alti della traccia: valgono solo se raggiunti davvero (stessa regola del difetto 79).
 *  Gli altri punti (parcheggi, rifugi, posti toccati sulla mappa) non cambiano mai le quote della linea. */
export function waypointSummits(points: { lat: number; lng: number; ele: number }[], waypoints: POI[]): SummitUpdate[] {
  const top = points.reduce((m, p) => Math.max(m, p.ele), -Infinity), out: SummitUpdate[] = [];
  for (const w of waypoints) {
    if (w.altitude <= top || (w.mapKind !== 'peak' && w.mapKind !== 'saddle')) continue;
    let index = -1, km = Infinity;
    points.forEach((p, i) => { const d = getDistance(w.coordinates.lat, w.coordinates.lng, p.lat, p.lng); if (d < km) { km = d; index = i; } });
    if (index >= 0 && summitReached(km, w.altitude, points[index].ele)) out.push({ index, newEle: w.altitude });
  }
  return out;
}

// --- Scrittura ---

/** Testo per l'XML: i caratteri di controllo non sono ammessi e renderebbero il file illeggibile. */
const xml = (value: unknown) => escapeHtml(String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));

export interface GpxPoint { lat: number; lng: number; name: string; altitude?: number | null; type?: string; desc?: string }

export const wptXml = (p: GpxPoint) => `  <wpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">${p.altitude ? `
    <ele>${p.altitude}</ele>` : ''}
    <name>${xml(p.name)}</name>${p.desc ? `
    <desc>${xml(p.desc)}</desc>` : ''}${p.type ? `
    <type>${xml(p.type)}</type>` : ''}
  </wpt>`;

const typeText = (p: POI) => (placeKind(p) ? p.categoryLabel : p.waterKind ? kindText(p) : p.type);
/** Punto dell'app con i suoi dati nella descrizione. Quelli nati in un GPX tengono la descrizione del loro file. */
export const poiToGpxPoint = (p: POI): GpxPoint => ({
  lat: p.coordinates.lat, lng: p.coordinates.lng, name: p.name, altitude: p.altitude,
  type: typeText(p),
  desc: (p.id.startsWith('wpt-') ? [p.userNote ? `Nota Personale: ${p.userNote}` : '', p.description] : [
    `Tipo: ${typeText(p)}`,
    p.capacity ? `Posti: ${p.capacity}` : '',
    p.waterKind ? `Acqua: ${drinkableText(p)}` : p.hasWater === undefined ? '' : `Acqua: ${equipmentText(p.hasWater)}`,
    p.hasFireplace === undefined ? '' : `Stufa: ${equipmentText(p.hasFireplace)}`,
    p.userNote ? `Nota Personale: ${p.userNote}` : '',
    p.description || '',
  ]).filter(Boolean).join(' | '),
});

export interface GpxLinePoint { lat: number; lng: number; ele?: number; time?: number }

/** File GPX 1.1 completo: prima i punti, poi la linea, nell'ordine chiesto dallo standard. */
export function buildGpx({ name, points = [], line, info }: { name: string; points?: GpxPoint[]; line?: GpxLinePoint[]; info?: GpxInfo }): string {
  const link = info?.link ? `\n    <link href="${xml(info.link)}"/>` : '';
  const trk = line ? `
  <trk>
    <name>${xml(name)}</name>${info?.desc ? `
    <desc>${xml(info.desc)}</desc>` : ''}${info?.type ? `
    <type>${xml(info.type)}</type>` : ''}
    <trkseg>
${line.map(p => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">${p.ele === undefined ? '' : `<ele>${Math.round(p.ele * 10) / 10}</ele>`}${p.time ? `<time>${new Date(p.time).toISOString()}</time>` : ''}</trkpt>`).join('\n')}
    </trkseg>
  </trk>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pro Explorer" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${xml(name)}</name>${link}
    <time>${new Date().toISOString()}</time>
  </metadata>${points.length ? `\n${points.map(wptXml).join('\n')}` : ''}${trk}
</gpx>`;
}

/** La traccia com'è adesso, con i suoi punti. Le quote che non si sanno non si scrivono. */
export const trackToGpx = (t: LoadedTrack, waypoints: POI[] = t.waypoints ?? []): string => {
  const noEle = elesUnknown(t);
  return buildGpx({ name: t.name, info: t.info, points: waypoints.map(poiToGpxPoint), line: fullPoints(t).map(p => ({ lat: p.lat, lng: p.lng, ele: noEle ? undefined : p.ele, time: p.time })) });
};

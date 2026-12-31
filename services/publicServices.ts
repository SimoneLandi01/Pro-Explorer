// Bagni e altri servizi (richiesta 49): si cercano per categoria, non per nome, e la scelta li mostra tutti sulla mappa.
// L'elenco è dentro l'app (scripts/build-servizi.mjs) e si carica solo quando si cerca un servizio.
import { POIType, SignalStrength, type POI } from '../types.ts';
import { getDistance } from '../utils/geo.ts';
import { normalizeName } from './nameIndex.ts';

interface ServiceInfo {
  /** Nome della categoria nella ricerca e sulla mappa */
  plural: string;
  /** Tipo scritto nella scheda, e nome di chi non ne ha uno */
  one: string;
  /** Le parole che si scrivono, senza accenti: bastano le prime tre lettere */
  words: string[];
  /** Nome di chi non ne ha uno, se non basta `one` */
  unnamed?: string;
  /** Elenco a parte, se è molto lungo */
  file?: string;
}
/** Il nome del tipo è anche quello del simbolo (services/mapImages.ts, poiGlyph) */
export const SERVICES: Record<string, ServiceInfo> = {
  toilets: { plural: 'Bagni pubblici', one: 'Bagno pubblico', words: ['bagno', 'bagni', 'wc', 'toilette', 'toilet', 'servizi igienici', 'gabinetto'] },
  pharmacy: { plural: 'Farmacie', one: 'Farmacia', words: ['farmacia', 'farmacie', 'parafarmacia'] },
  bank: { plural: 'Bancomat e banche', one: 'Bancomat o banca', words: ['bancomat', 'banca', 'banche', 'atm', 'prelievo'] },
  groceries: { plural: 'Alimentari', one: 'Alimentari', words: ['alimentari', 'supermercato', 'supermercati', 'spesa', 'panificio', 'panetteria', 'fornaio', 'macelleria', 'minimarket'] },
  train: { plural: 'Stazioni dei treni', one: 'Stazione dei treni', words: ['stazione', 'stazioni', 'treno', 'treni', 'ferrovia'] },
  bus: { plural: 'Fermate dell\'autobus', one: 'Fermata dell\'autobus', words: ['autobus', 'bus', 'fermata', 'fermate', 'corriera', 'pullman'] },
  defibrillator: { plural: 'Defibrillatori', one: 'Defibrillatore', words: ['defibrillatore', 'defibrillatori', 'dae', 'aed'] },
  fuel: { plural: 'Benzinai', one: 'Benzinaio', words: ['benzina', 'benzinaio', 'benzinai', 'distributore', 'distributori', 'carburante', 'gasolio', 'diesel'] },
  charging: { plural: 'Ricarica auto elettriche', one: 'Colonnina di ricarica', words: ['ricarica', 'ricariche', 'colonnina', 'colonnine', 'auto elettrica'] },
  hospital: { plural: 'Ospedali', one: 'Ospedale', words: ['ospedale', 'ospedali', 'pronto soccorso'] },
  parking: { plural: 'Parcheggi', one: 'Parcheggio', words: ['parcheggio', 'parcheggi', 'posteggio', 'posteggi'], file: 'parcheggi-nordest' },
  // Le altre icone della mappa: cercare una categoria è come cercare la sua icona (proprietario, 31/12/2026)
  bench: { plural: 'Panchine', one: 'Panchina', words: ['panchina', 'panchine'], file: 'icone-nordest' },
  guidepost: { plural: 'Cartelli dei sentieri', one: 'Cartello sentieri', words: ['cartello', 'cartelli', 'segnavia', 'cartello sentieri', 'cartelli sentieri'], file: 'icone-nordest' },
  board: { plural: 'Bacheche', one: 'Bacheca', words: ['bacheca', 'bacheche', 'pannello informativo', 'pannelli informativi'], file: 'icone-nordest' },
  cross: { plural: 'Croci e capitelli', one: 'Croce o capitello', words: ['croce', 'croci', 'capitello', 'capitelli', 'crocifisso', 'crocifissi'], file: 'icone-nordest' },
  cafe: { plural: 'Caffè', one: 'Caffè', words: ['caffe', 'caffetteria', 'caffetterie'], file: 'icone-nordest' },
  climbing: { plural: 'Falesie', one: 'Falesia', words: ['falesia', 'falesie', 'arrampicata'], file: 'icone-nordest' },
  takeoff: { plural: 'Decolli parapendio', one: 'Decollo parapendio', words: ['decollo', 'decolli', 'parapendio', 'decollo parapendio', 'decolli parapendio'], file: 'icone-nordest' },
  tower: { plural: 'Antenne', one: 'Antenna', words: ['antenna', 'antenne', 'ripetitore', 'ripetitori'], file: 'icone-nordest' },
  sos: { plural: 'Telefoni di emergenza', one: 'Telefono di emergenza', words: ['telefono di emergenza', 'telefoni di emergenza', 'telefono sos', 'colonnina sos'], file: 'icone-nordest' },
  // Senza parole: sono i posti senza nome delle ricerche generiche (services/searchKinds.ts, `more`)
  picnic: { plural: 'Aree picnic', one: 'Area picnic', words: [], unnamed: 'Tavolo da picnic' },
  shelter: { plural: 'Ricoveri', one: 'Pensilina o ricovero', words: [] },
  church: { plural: 'Chiese', one: 'Chiesa', words: [] },
  cave: { plural: 'Grotte', one: 'Grotta', words: [] },
  lift: { plural: 'Funivie', one: 'Stazione impianto', words: [] },
  restaurant: { plural: 'Ristoranti', one: 'Ristorante', words: [] },
  bar: { plural: 'Bar', one: 'Bar', words: [] },
  hotel: { plural: 'Alberghi', one: 'Albergo', words: [] },
  camp: { plural: 'Campeggi', one: 'Campeggio', words: [] },
  sports: { plural: 'Negozi di sport', one: 'Negozio di sport', words: ['negozio di sport', 'negozi di sport', 'negozio sport', 'negozi sport', 'articoli sportivi', 'sport'] },
};

/** La parola è scritta per intero: i posti vanno in cima. Con «far» si propone solo la categoria, potrebbe essere un nome */
export const isServiceWord = (term: string): boolean => { const q = normalizeName(term).trim(); return Object.values(SERVICES).some(s => s.words.includes(q)); };
/** La categoria di servizi scritta nella ricerca: «bagno», «farm», «pronto soc». Un nome di luogo non lo è. */
export function serviceOf(term: string): string | null {
  const q = normalizeName(term).trim();
  if (q.length < 2) return null;
  const all = Object.entries(SERVICES);
  return (all.find(([, s]) => s.words.includes(q)) ?? (q.length >= 3 ? all.find(([, s]) => s.words.some(w => w.startsWith(q))) : undefined))?.[0] ?? null;
}

/** lat, lng, nome, id di OpenStreetMap, altri dati */
type Row = [number, number, string, string, Record<string, string | number>?];
interface Archive { meta: { osmDate: string }; kinds: Record<string, Row[]> }

const archives = new Map<string, Promise<Archive | null>>();
const load = (kind: string): Promise<Archive | null> => {
  const file = SERVICES[kind]?.file ?? 'servizi-nordest';
  let a = archives.get(file);
  if (!a) archives.set(file, a = fetch(`/data/${file}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null).then(x => {
    if (!x?.kinds) archives.delete(file); // riprova la volta dopo
    return x?.kinds ? x : null;
  }));
  return a;
};

const WHEELCHAIR: Record<string, string> = { yes: 'accessibile in sedia a rotelle', limited: 'accesso difficile in sedia a rotelle', no: 'non accessibile in sedia a rotelle' };
const PARKING: Record<string, string> = { street_side: 'lungo la strada', lane: 'lungo la strada', underground: 'sotterraneo', 'multi-storey': 'a più piani', layby: 'piazzola' };
/** Solo quello che OpenStreetMap dice: niente «gratis» se non è scritto */
export function serviceFacts(kind: string, x: Record<string, string | number> = {}): string[] {
  const free = kind === 'toilets' || kind === 'charging' || kind === 'parking', stay = /^(\d+) ?(h|hours?|min|minutes?)$/.exec(String(x.maxstay ?? ''));
  return [
    kind === 'bank' && x.atm ? 'con bancomat' : '',
    free && x.fee === 'no' ? 'gratis' : free && x.fee ? (kind !== 'parking' || x.fee === 'yes' ? 'a pagamento' : 'a pagamento in certi orari') : '',
    kind === 'parking' && x.capacity ? (String(x.capacity) === '1' ? '1 posto' : `${x.capacity} posti`) : '',
    kind === 'parking' && stay ? `al massimo ${stay[1]} ${stay[2].startsWith('h') ? (stay[1] === '1' ? 'ora' : 'ore') : 'minuti'}` : '',
    kind === 'parking' ? PARKING[x.parking] ?? '' : '',
    x.access === 'customers' ? 'solo per i clienti' : x.access === 'permit' ? 'solo con permesso' : x.access === 'permissive' ? 'accesso consentito' : '',
    WHEELCHAIR[x.wheelchair] ?? '',
    x.location ? String(x.location) : '',
  ].filter(Boolean);
}

export function serviceToPoi(kind: string, [lat, lng, name, osm, x = {}]: Row, dataDate?: string): POI {
  const { one, unnamed = one } = SERVICES[kind], facts = serviceFacts(kind, x);
  return {
    id: `srv-${kind}-${osm}`, name: name || unnamed, type: POIType.VIEWPOINT, mapKind: kind, categoryLabel: one,
    altitude: 0, coordinates: { lat, lng }, signal: SignalStrength.NONE, hasRoof: false, hasElectricity: false,
    description: facts.length ? facts.join(' · ') : one, imageUrl: '', osmSubkind: 'place', source: 'OpenStreetMap', dataDate,
    hours: x.opening_hours as string | undefined, phone: x.phone as string | undefined, website: x.website as string | undefined, operator: x.operator as string | undefined,
  };
}

/** Tutti i posti di una categoria, dal più vicino. null: elenco non leggibile */
export async function servicesNear(kind: string, from: { lat: number; lng: number }, count: number): Promise<POI[] | null> {
  const a = await load(kind);
  if (!a) return null;
  return (a.kinds[kind] ?? []).map(r => ({ r, km: getDistance(from.lat, from.lng, r[0], r[1]) })).sort((p, q) => p.km - q.km).slice(0, count).map(({ r }) => serviceToPoi(kind, r, a.meta.osmDate));
}

/** I posti di una categoria dentro un riquadro; la scheda si prepara solo per quelli da mostrare */
export async function servicesInBox(kind: string, b: { south: number; west: number; north: number; east: number }): Promise<{ lat: number; lng: number; poi: () => POI }[]> {
  const a = await load(kind);
  return (a?.kinds[kind] ?? []).filter(r => r[0] >= b.south && r[0] <= b.north && r[1] >= b.west && r[1] <= b.east).map(r => ({ lat: r[0], lng: r[1], poi: () => serviceToPoi(kind, r, a!.meta.osmDate) }));
}

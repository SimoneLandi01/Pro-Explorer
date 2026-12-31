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

let archive: Promise<Archive | null> | null = null;
const load = () => (archive ??= fetch('/data/servizi-nordest.json').then(r => (r.ok ? r.json() : null)).catch(() => null).then(a => {
  if (!a?.kinds) archive = null; // riprova la volta dopo
  return a?.kinds ? a : null;
}));

const WHEELCHAIR: Record<string, string> = { yes: 'accessibile in sedia a rotelle', limited: 'accesso difficile in sedia a rotelle', no: 'non accessibile in sedia a rotelle' };
/** Solo quello che OpenStreetMap dice: niente «gratis» se non è scritto */
export function serviceFacts(kind: string, x: Record<string, string | number> = {}): string[] {
  const free = kind === 'toilets' || kind === 'charging';
  return [
    kind === 'bank' && x.atm ? 'con bancomat' : '',
    free && x.fee === 'no' ? 'gratis' : free && x.fee ? 'a pagamento' : '',
    x.access === 'customers' ? 'solo per i clienti' : x.access === 'permissive' ? 'accesso consentito' : '',
    WHEELCHAIR[x.wheelchair] ?? '',
    x.location ? String(x.location) : '',
  ].filter(Boolean);
}

export function serviceToPoi(kind: string, [lat, lng, name, osm, x = {}]: Row, dataDate?: string): POI {
  const { one } = SERVICES[kind], facts = serviceFacts(kind, x);
  return {
    id: `srv-${kind}-${osm}`, name: name || one, type: POIType.VIEWPOINT, mapKind: kind, categoryLabel: one,
    altitude: 0, coordinates: { lat, lng }, signal: SignalStrength.NONE, hasRoof: false, hasElectricity: false,
    description: facts.length ? facts.join(' · ') : one, imageUrl: '', osmSubkind: 'place', source: 'OpenStreetMap', dataDate,
    hours: x.opening_hours as string | undefined, phone: x.phone as string | undefined, website: x.website as string | undefined, operator: x.operator as string | undefined,
  };
}

/** Tutti i posti di una categoria, dal più vicino. null: elenco non leggibile */
export async function servicesNear(kind: string, from: { lat: number; lng: number }): Promise<POI[] | null> {
  const a = await load();
  if (!a) return null;
  return (a.kinds[kind] ?? []).map(r => ({ r, km: getDistance(from.lat, from.lng, r[0], r[1]) })).sort((p, q) => p.km - q.km).map(({ r }) => serviceToPoi(kind, r, a.meta.osmDate));
}

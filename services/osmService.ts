
import { climbAlong, climbBetween } from '../utils/climb.ts';
import { POI, POIType, SignalStrength } from '../types.ts';
import { ASPECT_NAMES } from './aspectService.ts';
import type { AspectCode } from '../utils/aspect.ts';
import { isOnline } from './network.ts';
import { getDistance } from '../utils/geo.ts';
import { foodKind } from '../utils/placeKind.ts';
import { NameHit, nameParts, namesInBox, nearestNames, normalizeName, searchNames } from './nameIndex.ts';
import { servicesNear } from './publicServices.ts';
import { nearestOfKind, NO_RANK, RANK_LIMITS, rankOf, searchKindOf } from './searchKinds.ts';
import { elevationsFromDem, profileDemZoom } from './demSample';
import { applySummits, summitReached, type SummitUpdate } from './summitCalibration';
import { boxAround, calmGround, summitsOnLine } from './trackElevation.ts';
import { routeOnTrailGraph } from './trailRouting';
import { NEAR_TRAIL_M, walkSeconds, type RouteResult, type TrailProfile } from './trailGraph';
import { dbService } from './dbService.ts';
import { fireplaceFromTags, yesNoTag } from '../utils/pointInfo.ts';
import { drinkableOf, kindText, waterKindOf } from '../utils/water.ts';
import { legVia } from '../utils/legShape.ts';

// Nominatim for text search (Standard OSM Search)
const NOMINATIM_API_URL = 'https://nominatim.openstreetmap.org/search';

const ELEVATION_API_URL = 'https://api.open-meteo.com/v1/elevation';
// v2: dal 24/12/2026 le quote vengono dal rilievo; quelle di prima (Open-Meteo, medie dei punti vicini) si buttano
const DEM_STORAGE_KEY = 'mountpro_dem_cache_v2';
try { if (typeof localStorage !== 'undefined') localStorage.removeItem('mountpro_dem_cache_v1'); } catch {}

// Elevation Cache to prevent duplicate queries and optimize DEM resolution
const elevationCache = new Map<string, number>();

// Ripristina punti DEM precedentemente risolti da localStorage
try {
  const savedDemRaw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEM_STORAGE_KEY) : null;
  if (savedDemRaw) {
    const entries: [string, number][] = JSON.parse(savedDemRaw);
    if (Array.isArray(entries)) {
      entries.forEach(([k, v]) => {
        if (typeof k === 'string' && typeof v === 'number' && v > 0) {
          elevationCache.set(k, v);
        }
      });
    }
  }
} catch {}

const persistDemCache = () => {
  try {
    if (typeof localStorage === 'undefined') return;
    const allEntries = Array.from(elevationCache.entries());
    // Mantieni fino a 2500 punti quotati in localStorage
    const sliced = allEntries.slice(Math.max(0, allEntries.length - 2500));
    localStorage.setItem(DEM_STORAGE_KEY, JSON.stringify(sliced));
  } catch {}
};

// Permette di arricchire la cache altimetrica offline dai POI salvati e dalle tracce GPX caricate
export const seedElevationCacheFromPois = (pois: POI[]) => {
  for (const p of pois) {
    if (p.altitude && p.altitude > 0) {
      elevationCache.set(`${p.coordinates.lat.toFixed(4)},${p.coordinates.lng.toFixed(4)}`, Math.round(p.altitude));
    }
  }
};

export const seedElevationCacheFromPoints = (pts: { lat: number; lng: number; ele: number }[]) => {
  for (const pt of pts) {
    if (pt.ele && pt.ele > 0) {
      elevationCache.set(`${pt.lat.toFixed(4)},${pt.lng.toFixed(4)}`, Math.round(pt.ele));
    }
  }
};

/** Quota già nota di questo punto preciso (circa 10 m), o null. Mai una media dei punti vicini: in montagna è inventata. */
export const knownAltitude = (lat: number, lng: number): number | null => elevationCache.get(`${lat.toFixed(4)},${lng.toFixed(4)}`) ?? null;

// --- Overpass: un solo modo di chiamare i server (piano Overpass, punto 3, 21/12/2026) ---
// I server pubblici sono spesso sovraccarichi (1 successo su 8 nelle prove). Regole:
// - prima il server che ha risposto bene l'ultima volta (ricordato tra un'apertura e l'altra);
// - un server appena fallito va in fondo alla fila per 5 minuti;
// - le pagine d'errore (XML/HTML, anche con HTTP 200) e le risposte JSON con solo un errore contano come fallimento;
// - ogni tentativo ha un tempo massimo, così niente resta appeso.
const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const OVERPASS_GOOD_KEY = 'proexplorer_overpass_good_v1';
const OVERPASS_COOLDOWN_MS = 5 * 60 * 1000;
const overpassFailedAt = new Map<string, number>();

const overpassServerOrder = (): string[] => {
  let good: string | null = null;
  try { good = localStorage.getItem(OVERPASS_GOOD_KEY); } catch { /* niente localStorage */ }
  const now = Date.now();
  const cooling = (u: string) => now - (overpassFailedAt.get(u) ?? 0) < OVERPASS_COOLDOWN_MS;
  const list = good && OVERPASS_SERVERS.includes(good) ? [good, ...OVERPASS_SERVERS.filter(u => u !== good)] : [...OVERPASS_SERVERS];
  return [...list.filter(u => !cooling(u)), ...list.filter(cooling)];
};

/** Chiede a Overpass, provando i server in ordine. Restituisce il JSON oppure null se nessuno risponde bene. */
export const overpassRequest = async (
  query: string,
  opts?: { perTryMs?: number; maxTries?: number; signal?: AbortSignal }
): Promise<any | null> => {
  const servers = overpassServerOrder().slice(0, opts?.maxTries ?? 3);
  for (const url of servers) {
    if (opts?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const controller = new AbortController();
    const stop = () => controller.abort();
    opts?.signal?.addEventListener('abort', stop);
    const timer = setTimeout(stop, opts?.perTryMs ?? 12000);
    try {
      const body = new URLSearchParams();
      body.append('data', query);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body,
        signal: controller.signal,
      });
      const text = res.ok ? await res.text() : '';
      const parsed = text && !text.trimStart().startsWith('<') ? JSON.parse(text) : null;
      const onlyError = parsed && (!Array.isArray(parsed.elements) || (parsed.elements.length === 0 && /error/i.test(String(parsed.remark || ''))));
      if (parsed && !onlyError) {
        overpassFailedAt.delete(url);
        try { localStorage.setItem(OVERPASS_GOOD_KEY, url); } catch { /* niente localStorage */ }
        return parsed;
      }
      console.warn(`Overpass ${url}: risposta non valida (HTTP ${res.status})`);
    } catch (e: any) {
      if (opts?.signal?.aborted) throw e;
      console.warn(`Overpass ${url}: nessuna risposta`, e?.name || e);
    } finally {
      clearTimeout(timer);
      opts?.signal?.removeEventListener('abort', stop);
    }
    overpassFailedAt.set(url, Date.now());
  }
  return null;
};

const fetchOverpassData = async (query: string, signal?: AbortSignal) => {
  const data = await overpassRequest(query, { signal, perTryMs: 15000, maxTries: 3 });
  if (!data) throw new Error('Nessun server Overpass ha risposto.');
  return data;
};

// --- HELPER: Type Mapping ---
const mapOsmTypeToPoiType = (tags: any): POIType | null => {
  // Fountains
  if (waterKindOf(tags)) return POIType.FOUNTAIN;
  if (tags.tourism === 'picnic_site' || tags.leisure === 'picnic_table') return POIType.PICNIC;
  if (tags.tourism === 'viewpoint') return POIType.VIEWPOINT;
  
  const name = tags.name || '';
  const nameLower = name.toLowerCase();

  // Structures
  if (tags.tourism === 'wilderness_hut') return POIType.BIVOUAC;
  if (tags.tourism === 'alpine_hut') return POIType.REFUGE;
  
  // Shelters/Generic
  if (tags.amenity === 'shelter') {
    // Ricovero non custodito dove si può passare la notte
    if (tags.shelter_type === 'basic_hut') return POIType.BIVOUAC;
    if (nameLower.includes('bivacco') || nameLower.includes('capanna')) return POIType.BIVOUAC;
  }

  // Name based fallback
  if (nameLower.includes('bivacco')) return POIType.BIVOUAC;
  if (nameLower.includes('rifugio')) return POIType.REFUGE;
  if (nameLower.includes('fontana') || nameLower.includes('sorgente')) return POIType.FOUNTAIN;
  
  return null;
};

// --- HELPER: Placeholder Images ---
const getPlaceHolderImage = (type: POIType) => {
  switch (type) {
    case POIType.FOUNTAIN: return 'https://images.unsplash.com/photo-1542385906-e789f28c5a24?w=400&q=80';
    case POIType.BIVOUAC: return 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?w=400&q=80';
    case POIType.REFUGE: return 'https://images.unsplash.com/photo-1517627043994-b991abb62fc8?w=400&q=80';
    case POIType.PICNIC: return 'https://images.unsplash.com/photo-1519331379826-f10be5486c6f?w=400&q=80';
    case POIType.VIEWPOINT: return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&q=80';
    default: return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&q=80';
  }
};

// --- HELPER: Build Wikipedia Link ---
const buildWikipediaLink = (tags: any): string | undefined => {
    const wikiKey = tags.wikipedia; // e.g. "it:Monte Bianco"
    if (!wikiKey) return undefined;
    const parts = wikiKey.split(':');
    if (parts.length === 2) {
        return `https://${parts[0]}.wikipedia.org/wiki/${parts[1]}`;
    }
    return undefined;
};

/**
 * Quote di più punti, null dove non si sanno. Una fonte sola per tutta l'app: il rilievo di isoipse, 3D e pendenze.
 * Open-Meteo (quadretti di 90 m) solo dove il rilievo manca del tutto.
 */
export const fetchAltitudes = async (points: { lat: number; lng: number }[], demZoom?: number): Promise<(number | null)[]> => {
  const out = await elevationsFromDem(points, demZoom).catch(() => points.map(() => null as number | null));
  points.forEach((p, i) => { out[i] ??= knownAltitude(p.lat, p.lng); });
  const missing = out.flatMap((e, i) => (e === null ? [i] : []));
  if (!isOnline()) return out;
  // Al massimo 160 punti, presi lungo tutto l'elenco: i primi 160 lasciavano piatto il resto di un percorso lungo
  const wanted = missing.length <= 160 ? missing : Array.from({ length: 160 }, (_, i) => missing[Math.round((i * (missing.length - 1)) / 159)]);
  for (let k = 0; k < wanted.length; k += 80) {
    const part = wanted.slice(k, k + 80);
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
    try {
      const res = await fetch(`${ELEVATION_API_URL}?latitude=${part.map(i => points[i].lat.toFixed(5)).join(',')}&longitude=${part.map(i => points[i].lng.toFixed(5)).join(',')}`, { signal: stop.signal });
      const list = res.ok ? (await res.json())?.elevation : null;
      if (!Array.isArray(list) || list.length !== part.length) continue;
      list.forEach((e, j) => {
        if (typeof e !== 'number' || Number.isNaN(e)) return;
        const p = points[part[j]];
        out[part[j]] = Math.round(e);
        elevationCache.set(`${p.lat.toFixed(4)},${p.lng.toFixed(4)}`, Math.round(e));
      });
      persistDemCache();
    } catch (err) {
      console.warn('Quote dalla rete non lette:', err);
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
};

export const fetchAltitudeForCoordinate = async (lat: number, lng: number): Promise<number | null> => (await fetchAltitudes([{ lat, lng }]))[0];

/** Aggiunge la quota ai punti che non ce l'hanno. Dove non si sa resta com'era. */
export const enrichPoisWithAltitude = async (pois: POI[]): Promise<POI[]> => {
  const missing = pois.filter(p => !p.altitude);
  if (missing.length === 0) return pois;
  const found = await fetchAltitudes(missing.map(p => p.coordinates));
  const byId = new Map(missing.map((p, i) => [p.id, found[i]]));
  return pois.map(p => (!p.altitude && byId.get(p.id) ? { ...p, altitude: byId.get(p.id)! } : p));
};

// --- HELPER: Process OSM Elements (Overpass) ---
export const processOsmElements = (elements: any[], filterType: POIType[] | POIType | 'All'): POI[] => {
  const allowedTypes = Array.isArray(filterType) 
    ? filterType 
    : filterType === 'All' 
      ? null 
      : [filterType];

  return elements
      .filter((el: any) => (el.type === 'node' || el.type === 'way' || el.type === 'relation') && el.tags)
      .map((el: any) => {
        const type = mapOsmTypeToPoiType(el.tags);
        if (!type) return null;
        if (allowedTypes && !allowedTypes.includes(type)) return null;

        // Quota dal tag OSM "ele"; altrimenti quella del modello del terreno calcolata per l'archivio della zona
        const parsedEle = parseOsmElevationTag(el.tags.ele) ?? NaN; // anche «1.450 m»
        const osmAltitude = Number.isFinite(parsedEle) && parsedEle > 0 ? parsedEle : (typeof el.demEle === 'number' ? el.demEle : 0);
        const isBasicHut = el.tags.amenity === 'shelter' && el.tags.shelter_type === 'basic_hut' && type === POIType.BIVOUAC;
        const lat = el.lat || el.center?.lat;
        const lng = el.lon || el.center?.lon;

        if (!lat || !lng) return null;

        const hasWater = type === POIType.FOUNTAIN || yesNoTag(el.tags.drinking_water);
        const waterKind = type === POIType.FOUNTAIN ? waterKindOf(el.tags) : undefined;
        const hasRoof = type === POIType.BIVOUAC || type === POIType.REFUGE || el.tags.amenity === 'shelter';
        
        // --- EXTENDED DATA EXTRACTION ---
        // Posti letto: solo dove si dorme. In un'area picnic o a una fontana `capacity` conta altro
        const sleep = type === POIType.BIVOUAC || type === POIType.REFUGE;
        const capacity = sleep ? [el.tags.sleeping_places, el.tags.capacity, el.tags.beds].map(v => parseInt(v)).find(n => n > 0) : undefined;
        const operator = el.tags.operator;
        const website = el.tags.website || el.tags['contact:website'] || el.tags.url;
        const access = el.tags.access; // yes, private, permit
        const fee = el.tags.fee === 'yes';
        const material = el.tags.material || el.tags['building:material'];
        const hikingDifficulty = el.tags.sac_scale; // T1, T2...
        const surfaceType = el.tags.surface;
        const wikipediaLink = buildWikipediaLink(el.tags);

        // Build a smarter description if missing
        let description = el.tags.description || el.tags.note;
        if (!description) {
           const parts = [];
           if (operator) parts.push(`Gestito da: ${operator}.`);
           if (capacity) parts.push(`Posti letto: ${capacity}.`);
           if (access === 'private') parts.push('Accesso privato/chiavi.');
           if (el.tags.fireplace === 'yes') parts.push('Dotato di stufa/camino.');
           if (hikingDifficulty) parts.push(`Difficoltà: ${hikingDifficulty.toUpperCase()}.`);
           if (type === POIType.BIVOUAC && parts.length === 0) parts.push('Bivacco non custodito.');
           description = parts.join(' ');
        }
        
        return {
          id: el.type === 'relation' ? `osm-r${el.id}` : `osm-${el.id}`,
          source: 'OpenStreetMap',
          ...(isBasicHut ? { categoryLabel: 'Ricovero' } : {}),
          name: el.tags.name || `${kindText({ type, waterKind })} Senza Nome`,
          type: type,
          altitude: osmAltitude, 
          coordinates: { lat: lat, lng: lng },
          aspect: ASPECT_NAMES[el.esp as AspectCode], // solo nell'archivio della zona
          signal: SignalStrength.NONE,
          hasWater: hasWater,
          drinkable: drinkableOf(el.tags),
          waterKind,
          hasRoof: hasRoof,
          hasElectricity: el.tags.electricity === 'yes',
          hasFireplace: fireplaceFromTags(el.tags),
          description: description || (type === POIType.BIVOUAC ? 'Struttura in quota.' : 'Punto di interesse.'),
          imageUrl: getPlaceHolderImage(type),
          // Add extended fields
          capacity,
          operator,
          website,
          access,
          fee,
          ...(sleep && {
            cost: el.tags.fee,
            phone: [el.tags.phone, el.tags['contact:phone'], el.tags.mobile, el.tags['contact:mobile']].filter(Boolean).join(';') || undefined,
            email: el.tags.email || el.tags['contact:email'],
            hours: el.tags.opening_hours,
            winterRoom: el.tags.winter_room,
            reservation: el.tags.reservation,
            mattress: el.tags.mattress,
            shower: el.tags.shower,
          }),
          material,
          hikingDifficulty,
          surfaceType,
          wikipediaLink
        };
      })
      .filter((poi: POI | null) => poi !== null) as POI[];
}

// --- HELPER: Classificazione OsmAnd-style di qualsiasi elemento OpenStreetMap ---
export const classifyOsmSearchFeature = (
  tags: Record<string, any> = {},
  osmClass?: string,
  osmType?: string,
  rawName: string = ''
): {
  poiType: POIType;
  categoryLabel: string;
  osmSubkind: NonNullable<POI['osmSubkind']>;
} => {
  const nameLower = rawName.toLowerCase();
  const natural = tags.natural || (osmClass === 'natural' ? osmType : undefined);
  const tourism = tags.tourism || (osmClass === 'tourism' ? osmType : undefined);
  const amenity = tags.amenity || (osmClass === 'amenity' ? osmType : undefined);
  const waterway = tags.waterway || (osmClass === 'waterway' ? osmType : undefined);
  const highway = tags.highway || (osmClass === 'highway' ? osmType : undefined);
  const leisure = tags.leisure || (osmClass === 'leisure' ? osmType : undefined);
  const boundary = tags.boundary || (osmClass === 'boundary' ? osmType : undefined);
  const building = tags.building || (osmClass === 'building' ? osmType : undefined);
  const place = tags.place || (osmClass === 'place' ? osmType : undefined);
  const mountainPass = tags.mountain_pass || (osmClass === 'mountain_pass' ? osmType : undefined);

  // 1. Riserva naturale / Parco (in OsmAnd ha priorità se il tag leisure=nature_reserve o boundary=protected_area è presente)
  if (
    leisure === 'nature_reserve' ||
    boundary === 'national_park' ||
    boundary === 'protected_area' ||
    osmType === 'nature_reserve'
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Riserva naturale',
      osmSubkind: 'reserve',
    };
  }

  // 1b. Paesi, città e frazioni (difetto 49): prima delle parole nel nome,
  // così «Malga Ciapela» (paese) non diventa «Pensilina o ricovero» e Pordenone non è «Luogo alpino»
  const settlementLabel: Record<string, string> = {
    city: 'Città',
    town: 'Paese',
    village: 'Paese',
    suburb: 'Quartiere',
    quarter: 'Quartiere',
    neighbourhood: 'Quartiere',
    hamlet: 'Frazione',
    isolated_dwelling: 'Frazione',
    farm: 'Frazione',
    locality: 'Località',
  };
  if (place && settlementLabel[place] && !tourism && !amenity && !natural) {
    return { poiType: POIType.VIEWPOINT, categoryLabel: settlementLabel[place], osmSubkind: 'place' };
  }
  if (boundary === 'administrative' && !tourism && !amenity && !natural) {
    return { poiType: POIType.VIEWPOINT, categoryLabel: 'Comune', osmSubkind: 'place' };
  }

  // 2. Bivacco
  if (
    tourism === 'wilderness_hut' ||
    tags.shelter_type === 'bivouac' ||
    nameLower.includes('bivacco') ||
    nameLower.startsWith('biv.')
  ) {
    return {
      poiType: POIType.BIVOUAC,
      categoryLabel: 'Bivacco',
      osmSubkind: 'bivouac',
    };
  }

  // 3. Rifugio alpino
  if (
    tourism === 'alpine_hut' ||
    building === 'alpine_hut' ||
    nameLower.includes('rifugio') ||
    nameLower.startsWith('rif.')
  ) {
    return {
      poiType: POIType.REFUGE,
      categoryLabel: 'Rifugio',
      osmSubkind: 'refuge',
    };
  }

  // 3b. Alberghi, ristoranti, parcheggi...: prima erano «Luogo» o decideva una parola del nome (difetto 118)
  const precise =
    ['hotel', 'guest_house', 'hostel', 'motel', 'apartment'].includes(tourism) ? 'Albergo'
    : tourism === 'camp_site' || tourism === 'caravan_site' ? 'Campeggio'
    : amenity === 'restaurant' || amenity === 'fast_food' ? 'Ristorante'
    : amenity && foodKind(amenity === 'pub' || amenity === 'biergarten' ? 'bar' : amenity, rawName) === 'food' ? 'Ristoro' // malga (difetto 168)
    : amenity === 'cafe' ? 'Caffè'
    : amenity === 'bar' || amenity === 'pub' || amenity === 'biergarten' ? 'Bar'
    : amenity === 'place_of_worship' || building === 'church' || building === 'chapel' ? 'Chiesa'
    : amenity === 'parking' ? 'Parcheggio'
    : natural === 'cave_entrance' ? 'Grotta'
    : tags.historic === 'wayside_cross' || tags.man_made === 'cross' ? 'Croce'
    : tags.aerialway && !['station', 'pylon'].includes(tags.aerialway) ? 'Impianto di risalita'
    : null;
  if (precise) return { poiType: POIType.VIEWPOINT, categoryLabel: precise, osmSubkind: 'place' };

  // 4. Pensilina o ricovero / Malga / Casera / Baita (es. "Malga Tolvà" -> "Pensilina o ricovero")
  if (
    amenity === 'shelter' ||
    building === 'cabin' ||
    building === 'hut' ||
    building === 'shelter' ||
    tourism === 'chalet' ||
    tags.abandoned === 'shelter' ||
    // Il nome decide solo se il punto non ha già un tipo preciso
    // (es. «Malga Ciapela Hotel Roy» è un hotel, «Malga Ciapela» stazione è un impianto)
    (!tourism && !amenity && !highway && !natural && !tags.aerialway && !tags.information &&
      !tags.railway && !tags.public_transport && !tags.shop && !tags.aeroway && !tags.landuse &&
      !leisure && !tags.historic && !tags.man_made && !tags.office && !tags.sport &&
      (nameLower.includes('malga') ||
        nameLower.includes('casera') ||
        nameLower.includes('baita') ||
        nameLower.includes('ricovero') ||
        nameLower.includes('capanna')))
  ) {
    return {
      poiType: POIType.REFUGE,
      categoryLabel: 'Pensilina o ricovero',
      osmSubkind: 'shelter',
    };
  }

  // 5. Picco montuoso / Cima / Vetta (es. "Monte Tolvà" -> "Picco montuoso")
  if (
    natural === 'peak' ||
    natural === 'volcano' ||
    osmType === 'peak' ||
    nameLower.startsWith('monte ') ||
    nameLower.startsWith('cima ') ||
    nameLower.startsWith('croda ') ||
    nameLower.startsWith('piz ') ||
    nameLower.startsWith('torre ') ||
    nameLower.startsWith('sass ') ||
    nameLower.startsWith('corno ') ||
    nameLower.startsWith('col ')
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Picco montuoso',
      osmSubkind: 'peak',
    };
  }

  // 6. Passo montano / Forcella / Sella
  if (
    natural === 'saddle' ||
    mountainPass === 'yes' ||
    osmType === 'saddle' ||
    osmType === 'mountain_pass' ||
    nameLower.startsWith('passo ') ||
    nameLower.startsWith('forcella ') ||
    nameLower.startsWith('forc.') ||
    nameLower.startsWith('sella ') ||
    nameLower.startsWith('bocca ')
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Passo montano',
      osmSubkind: 'saddle',
    };
  }

  // 7. Ruscello / Torrente / Corso d'acqua (es. "Rio Val Tolvà" -> "Ruscello")
  if (
    waterway === 'stream' ||
    waterway === 'river' ||
    waterway === 'waterfall' ||
    waterway === 'ditch' ||
    waterway === 'canal' ||
    nameLower.startsWith('rio ') ||
    nameLower.startsWith('torrente ')
  ) {
    return {
      poiType: POIType.FOUNTAIN,
      categoryLabel: waterway === 'waterfall' ? 'Cascata' : 'Ruscello',
      osmSubkind: 'stream',
    };
  }

  // 8. Valle / Gola / Cresta (es. "Val Tolvà" -> "Valle")
  if (
    natural === 'valley' ||
    natural === 'gorge' ||
    natural === 'ridge' ||
    natural === 'arete' ||
    natural === 'cliff' ||
    nameLower.startsWith('val ') ||
    nameLower.startsWith('valle ') ||
    nameLower.startsWith('vallon ') ||
    nameLower.startsWith('vajo ')
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel:
        natural === 'ridge' || natural === 'arete'
          ? 'Cresta montuosa'
          : natural === 'cliff'
          ? 'Parete rocciosa'
          : natural === 'gorge'
          ? 'Gola'
          : 'Valle',
      osmSubkind: 'valley',
    };
  }

  // 9. Lago alpino / Specchio d'acqua
  if (
    natural === 'water' ||
    tags.water === 'lake' ||
    tags.water === 'pond' ||
    tags.water === 'reservoir' ||
    nameLower.startsWith('lago ') ||
    nameLower.startsWith('laghetto ')
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Lago alpino',
      osmSubkind: 'water',
    };
  }

  // 10. Fontana / Sorgente
  if (
    amenity === 'drinking_water' ||
    natural === 'spring' ||
    nameLower.includes('fontana') ||
    nameLower.includes('sorgente')
  ) {
    return {
      poiType: POIType.FOUNTAIN,
      categoryLabel: 'Fontana / Sorgente',
      osmSubkind: 'fountain',
    };
  }

  // 10b. Fermate di autobus, funivie e treni (prima erano «Strada»)
  if (
    highway === 'bus_stop' ||
    tags.public_transport === 'platform' ||
    tags.public_transport === 'stop_position' ||
    osmClass === 'public_transport' ||
    tags.railway === 'station' ||
    tags.railway === 'halt' ||
    tags.aerialway === 'station'
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: tags.aerialway === 'station' ? 'Stazione impianto' : tags.railway ? 'Stazione' : 'Fermata',
      osmSubkind: 'place',
    };
  }

  // 11. Strada forestale / Sentiero (es. "Strada forestale Tolvà - Regana" -> "Strada")
  if (
    highway ||
    osmClass === 'highway' ||
    nameLower.startsWith('strada ') ||
    nameLower.startsWith('sentiero ') ||
    nameLower.startsWith('mulattiera ')
  ) {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel:
        highway === 'path' || highway === 'footway'
          ? 'Sentiero'
          : 'Strada',
      osmSubkind: 'road',
    };
  }

  // 12. Area picnic
  if (tourism === 'picnic_site' || leisure === 'picnic_table') {
    return {
      poiType: POIType.PICNIC,
      categoryLabel: 'Area picnic',
      osmSubkind: 'place',
    };
  }

  // 13. Punto panoramico
  if (tourism === 'viewpoint') {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Punto panoramico',
      osmSubkind: 'peak',
    };
  }

  // 14. Località / Borgata / Comune
  if (place || osmClass === 'place' || osmClass === 'boundary') {
    return {
      poiType: POIType.VIEWPOINT,
      categoryLabel: 'Località alpina',
      osmSubkind: 'place',
    };
  }

  return {
    poiType: POIType.VIEWPOINT,
    categoryLabel: 'Luogo',
    osmSubkind: 'place',
  };
};

// --- HELPER: Riferimenti rapidi Comuni Alpini per associare il comune esatto (es. "Castello Tesino") ---
const ALPINE_MUNICIPALITY_CENTERS: { name: string; lat: number; lng: number }[] = [
  { name: 'Castello Tesino', lat: 46.064, lng: 11.633 },
  { name: 'Pieve Tesino', lat: 46.069, lng: 11.611 },
  { name: 'Cinte Tesino', lat: 46.058, lng: 11.614 },
  { name: 'Canal San Bovo', lat: 46.156, lng: 11.733 },
  { name: 'Primiero San Martino di Castrozza', lat: 46.177, lng: 11.829 },
  { name: 'Mezzano', lat: 46.155, lng: 11.809 },
  { name: 'Imèr', lat: 46.150, lng: 11.794 },
  { name: 'Sagron Mis', lat: 46.195, lng: 11.944 },
  { name: 'Borgo Valsugana', lat: 46.052, lng: 11.455 },
  { name: 'Telve', lat: 46.072, lng: 11.481 },
  { name: 'Scurelle', lat: 46.065, lng: 11.506 },
  { name: 'Bieno', lat: 46.082, lng: 11.557 },
  { name: 'Grigno', lat: 46.017, lng: 11.638 },
  { name: 'Levico Terme', lat: 46.011, lng: 11.302 },
  { name: 'Pergine Valsugana', lat: 46.061, lng: 11.238 },
  { name: 'Predazzo', lat: 46.311, lng: 11.603 },
  { name: 'Moena', lat: 46.376, lng: 11.663 },
  { name: 'Canazei', lat: 46.476, lng: 11.770 },
  { name: 'Cavalese', lat: 46.291, lng: 11.459 },
  { name: 'Pinzolo', lat: 46.160, lng: 10.765 },
  { name: 'Molveno', lat: 46.143, lng: 10.965 },
  { name: 'Peio', lat: 46.362, lng: 10.673 },
  { name: 'Vermiglio', lat: 46.298, lng: 10.693 },
  { name: 'Rabbi', lat: 46.401, lng: 10.847 },
  { name: 'Arco', lat: 45.918, lng: 10.886 },
  { name: 'Riva del Garda', lat: 45.885, lng: 10.841 },
  { name: 'Ala', lat: 45.756, lng: 11.000 },
  { name: 'Avio', lat: 45.736, lng: 10.938 },
  { name: 'Vallarsa', lat: 45.782, lng: 11.118 },
  { name: 'Cortina d\'Ampezzo', lat: 46.540, lng: 12.135 },
  { name: 'Auronzo di Cadore', lat: 46.551, lng: 12.443 },
  { name: 'Misurina', lat: 46.581, lng: 12.255 },
  { name: 'Rocca Pietore', lat: 46.434, lng: 11.977 },
  { name: 'Alleghe', lat: 46.406, lng: 12.020 },
  { name: 'Falcade', lat: 46.358, lng: 11.872 },
  { name: 'Taibon Agordino', lat: 46.302, lng: 12.010 },
  { name: 'Agordo', lat: 46.281, lng: 12.034 },
  { name: 'Val di Zoldo', lat: 46.348, lng: 12.185 },
  { name: 'San Vito di Cadore', lat: 46.462, lng: 12.205 },
  { name: 'Borca di Cadore', lat: 46.437, lng: 12.220 },
  { name: 'Vodo di Cadore', lat: 46.419, lng: 12.245 },
  { name: 'Pieve di Cadore', lat: 46.428, lng: 12.371 },
  { name: 'Domegge di Cadore', lat: 46.461, lng: 12.415 },
  { name: 'Calalzo di Cadore', lat: 46.446, lng: 12.380 },
  { name: 'Santo Stefano di Cadore', lat: 46.557, lng: 12.551 },
  { name: 'Sappada', lat: 46.566, lng: 12.685 },
  { name: 'Feltre', lat: 46.019, lng: 11.908 },
  { name: 'Sovramonte', lat: 46.062, lng: 11.787 },
  { name: 'Lamon', lat: 46.046, lng: 11.748 },
  { name: 'Cesiomaggiore', lat: 46.082, lng: 11.996 },
  { name: 'Sospirolo', lat: 46.135, lng: 12.081 },
  { name: 'Sedico', lat: 46.115, lng: 12.096 },
  { name: 'Belluno', lat: 46.142, lng: 12.216 },
  { name: 'Longarone', lat: 46.268, lng: 12.299 },
  { name: 'Alpago', lat: 46.144, lng: 12.368 },
  { name: 'Asiago', lat: 45.876, lng: 11.509 },
  { name: 'Gallio', lat: 45.892, lng: 11.554 },
  { name: 'Roana', lat: 45.862, lng: 11.462 },
  { name: 'Enego', lat: 45.942, lng: 11.709 },
  { name: 'Valli del Pasubio', lat: 45.758, lng: 11.217 },
  { name: 'Recoaro Terme', lat: 45.704, lng: 11.227 },
  { name: 'Crespano del Grappa', lat: 45.847, lng: 11.838 },
  { name: 'Solagna', lat: 45.818, lng: 11.718 },
  { name: 'Claut', lat: 46.268, lng: 12.517 },
  { name: 'Cimolais', lat: 46.284, lng: 12.437 },
  { name: 'Erto e Casso', lat: 46.275, lng: 12.371 },
  { name: 'Forni di Sopra', lat: 46.420, lng: 12.585 },
  { name: 'Chiusaforte', lat: 46.407, lng: 13.310 },
  { name: 'Tarvisio', lat: 46.505, lng: 13.580 },
  { name: 'Ortisei', lat: 46.574, lng: 11.671 },
  { name: 'Selva di Val Gardena', lat: 46.555, lng: 11.759 },
  { name: 'Corvara in Badia', lat: 46.549, lng: 11.873 },
  { name: 'Funes', lat: 46.642, lng: 11.681 },
  { name: 'Braies', lat: 46.720, lng: 12.132 },
  { name: 'Dobbiaco', lat: 46.726, lng: 12.223 },
  { name: 'Sesto', lat: 46.702, lng: 12.350 },
  { name: 'Courmayeur', lat: 45.796, lng: 6.969 },
  { name: 'Valsavarenche', lat: 45.592, lng: 7.207 },
  { name: 'Cogne', lat: 45.608, lng: 7.356 },
  { name: 'Gressoney-La-Trinité', lat: 45.827, lng: 7.823 },
  { name: 'Valfurva', lat: 46.462, lng: 10.412 },
  { name: 'Bormio', lat: 46.468, lng: 10.370 },
  { name: 'Chiesa in Valmalenco', lat: 46.264, lng: 9.848 },
  { name: 'Val Masino', lat: 46.213, lng: 9.638 },
];

export const resolvePoiLocality = (
  tags: Record<string, any> = {},
  address: Record<string, any> = {},
  lat: number,
  lng: number
): string => {
  // In Italia il comune è town/village/city dell'indirizzo. «municipality» in Trentino è la
  // Comunità di valle (es. «Comunità della Val di Fassa»): si scarta. village prima di city:
  // per una frazione Nominatim mette in city un maso (es. «Verseil») e in village il comune.
  const candidates = [
    address.town,
    address.village,
    address.city,
    tags['addr:city'],
    tags['addr:municipality'],
    tags['addr:village'],
    tags['is_in:municipality'],
    tags['is_in:city'],
    tags['is_in:village'],
    address.municipality,
    address.hamlet,
    address.county,
  ];
  const direct = candidates.find(
    c => typeof c === 'string' && c.trim().length > 0 && !/^comunit/i.test(c.trim())
  );

  if (direct && typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim().split(',')[0].trim();
  }

  // Fallback sul comune alpino più vicino entro ~14 km (es. Castello Tesino per Val Tolvà / Monte Tolvà)
  let bestName = '';
  let bestDistKm = 14.5;
  for (const m of ALPINE_MUNICIPALITY_CENTERS) {
    const dLat = ((m.lat - lat) * Math.PI) / 180;
    const dLng = ((m.lng - lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat * Math.PI) / 180) *
        Math.cos((m.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (distKm < bestDistKm) {
      bestDistKm = distKm;
      bestName = m.name;
    }
  }
  return bestName;
};

// Tipi dell'elenco dei nomi offline → categoria dell'app (stesse etichette della ricerca online)
export const NAME_KIND_INFO: Record<string, [POIType, string, NonNullable<POI['osmSubkind']>]> = {
  peak: [POIType.VIEWPOINT, 'Picco montuoso', 'peak'],
  saddle: [POIType.VIEWPOINT, 'Passo montano', 'saddle'],
  city: [POIType.VIEWPOINT, 'Città', 'place'],
  town: [POIType.VIEWPOINT, 'Paese', 'place'],
  village: [POIType.VIEWPOINT, 'Paese', 'place'],
  hamlet: [POIType.VIEWPOINT, 'Frazione', 'place'],
  isolated_dwelling: [POIType.VIEWPOINT, 'Frazione', 'place'],
  locality: [POIType.VIEWPOINT, 'Località', 'place'],
  lake: [POIType.VIEWPOINT, 'Lago alpino', 'water'],
  valley: [POIType.VIEWPOINT, 'Valle', 'valley'],
  ridge: [POIType.VIEWPOINT, 'Cresta montuosa', 'valley'],
  cliff: [POIType.VIEWPOINT, 'Parete rocciosa', 'valley'],
  river: [POIType.FOUNTAIN, 'Ruscello', 'stream'],
  stream: [POIType.FOUNTAIN, 'Ruscello', 'stream'],
  canal: [POIType.FOUNTAIN, 'Ruscello', 'stream'],
  station: [POIType.VIEWPOINT, 'Stazione impianto', 'place'],
  aerialway: [POIType.VIEWPOINT, 'Impianto di risalita', 'place'],
  ferrata: [POIType.VIEWPOINT, 'Via ferrata', 'road'],
  path: [POIType.VIEWPOINT, 'Sentiero', 'road'],
  spring: [POIType.FOUNTAIN, 'Fontana / Sorgente', 'fountain'],
  water: [POIType.FOUNTAIN, 'Fontana / Sorgente', 'fountain'],
  cave: [POIType.VIEWPOINT, 'Grotta', 'place'],
  camp: [POIType.VIEWPOINT, 'Campeggio', 'place'],
  viewpoint: [POIType.VIEWPOINT, 'Punto panoramico', 'peak'],
  climbing: [POIType.VIEWPOINT, 'Arrampicata', 'place'],
  picnic: [POIType.PICNIC, 'Area picnic', 'place'],
  parking: [POIType.VIEWPOINT, 'Parcheggio', 'place'],
  shelter: [POIType.REFUGE, 'Pensilina o ricovero', 'shelter'],
  cross: [POIType.VIEWPOINT, 'Croce', 'place'],
  church: [POIType.VIEWPOINT, 'Chiesa', 'place'],
  hotel: [POIType.VIEWPOINT, 'Albergo', 'place'],
  restaurant: [POIType.VIEWPOINT, 'Ristorante', 'place'],
  cafe: [POIType.VIEWPOINT, 'Caffè', 'place'],
  food: [POIType.VIEWPOINT, 'Ristoro', 'place'],
  bar: [POIType.VIEWPOINT, 'Bar', 'place'],
  info: [POIType.VIEWPOINT, 'Ufficio turistico', 'place'],
  takeoff: [POIType.VIEWPOINT, 'Decollo parapendio', 'place'],
};

export const nameHitToPoi = (hit: NameHit): POI => {
  const [type, categoryLabel, osmSubkind] = NAME_KIND_INFO[foodKind(hit.kind, hit.name)] || [POIType.VIEWPOINT, 'Luogo', 'place'];
  return {
    id: `nam-${hit.kind}-${hit.lat.toFixed(4)}-${hit.lng.toFixed(4)}`,
    name: hit.name,
    type,
    altitude: hit.ele, // dal file (OSM o rilievo): niente stime dai punti vicini
    coordinates: { lat: hit.lat, lng: hit.lng },
    signal: SignalStrength.NONE,
    hasWater: type === POIType.FOUNTAIN || undefined,
    hasRoof: osmSubkind === 'shelter',
    hasElectricity: false,
    description: hit.locality ? `${categoryLabel} • ${hit.locality}` : categoryLabel,
    imageUrl: getPlaceHolderImage(type),
    categoryLabel,
    locality: hit.locality || undefined,
    osmSubkind,
  };
};

// --- RICERCA PER NOME: elenco offline nell'app, poi Photon e Nominatim come aggiunta (indirizzi, fuori zona) ---
/** Stesso tipo a pochi metri: è lo stesso punto con il nome in un'altra lingua («Sasso Pordoi» e «Sas de Pordoi»). */
export const sameKindSamePlace = (a: POI, b: POI): boolean => {
  const kind = a.osmSubkind || 'place';
  if (kind !== (b.osmSubkind || 'place') || !['peak', 'saddle', 'refuge', 'bivouac', 'shelter', 'fountain', 'water'].includes(kind)) return false;
  // Due fontane a 50 metri sono due fontane, come in localSearch.ts (difetto 183)
  if (getDistance(a.coordinates.lat, a.coordinates.lng, b.coordinates.lat, b.coordinates.lng) >= (kind === 'fountain' ? 0.03 : 0.15)) return false;
  // Due cime dello stesso elenco con quote diverse sono due cime: le torri del Sella (difetto 184)
  const twoSummits = (kind === 'peak' || kind === 'saddle') && a.id.startsWith('nam-') && b.id.startsWith('nam-') &&
    a.altitude > 0 && b.altitude > 0 && Math.abs(a.altitude - b.altitude) >= 10;
  return !twoSummits;
};

/**
 * Se c'è qualcosa di vicino, toglie gli omonimi lontanissimi trovati in rete (es. «pord» → luoghi in Polonia).
 * I luoghi dell'elenco dentro l'app restano sempre: chi guarda la mappa da Roma cerca comunque il Pordoi (difetto 165).
 */
export const dropFarNamesakes = (found: POI[], local: POI[], origin: { lat: number; lng: number }): POI[] => {
  const km = (p: POI) => getDistance(origin.lat, origin.lng, p.coordinates.lat, p.coordinates.lng);
  if (![...local, ...found].some(p => km(p) < 280)) return found;
  return found.filter(p => p.id.startsWith('nam-') || km(p) < 400);
};

export const searchOsmPoisByName = async (
  searchTerm: string,
  fastMode: boolean = false,
  biasCenter?: { lat: number; lng: number },
  onPartial?: (partial: POI[]) => void,
  offlineOnly: boolean = false
): Promise<POI[]> => {
  const cleanedTerm = searchTerm.trim();
  if (!cleanedTerm) return [];

  // 1. Riconoscimento diretto Coordinate GPS (es. "46.502, 12.145" o "46.502 12.145")
  const coordMatch = cleanedTerm.match(
    /^([+-]?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d{1,3}(?:\.\d+)?)$/
  );
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      const estEle = knownAltitude(lat, lng) || 0;
      const loc = resolvePoiLocality({}, {}, lat, lng);
      const coordPoi: POI = {
        id: `coord-${lat.toFixed(5)}-${lng.toFixed(5)}`,
        name: `Coordinate ${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E`,
        type: POIType.VIEWPOINT,
        altitude: estEle,
        coordinates: { lat, lng },
        signal: SignalStrength.NONE,
        hasRoof: false,
        hasElectricity: false,
        description: `Punto geografico diretto (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        imageUrl: getPlaceHolderImage(POIType.VIEWPOINT),
        categoryLabel: 'Coordinate GPS',
        locality: loc || undefined,
        osmSubkind: 'place',
      };
      return fastMode ? [coordPoi] : await enrichPoisWithAltitude([coordPoi]);
    }
  }

  const refCenter = biasCenter || { lat: 46.2, lng: 11.4 };
  // Parola generica («passo»): contano il tipo e la distanza, non il nome
  const wantedKind = searchKindOf(cleanedTerm);

  // Helper rapido per calcolare la distanza in km dal centro di riferimento
  const distFromRefKm = (lat: number, lng: number) => {
    const dLat = ((lat - refCenter.lat) * Math.PI) / 180;
    const dLng = ((lng - refCenter.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((refCenter.lat * Math.PI) / 180) *
        Math.cos((lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  // A) Elenco dei nomi incluso nell'app: subito e anche senza rete
  const fetchOfflineNames = async (): Promise<POI[]> => {
    try {
      const hits = wantedKind
        ? await nearestNames((kind, norm) => rankOf(wantedKind, NAME_KIND_INFO[kind]?.[1] || '', norm), NO_RANK, refCenter)
        : await searchNames(cleanedTerm, refCenter);
      // Chi non ha un nome sta in un altro elenco (difetto 235)
      const more = await Promise.all((wantedKind?.more ?? []).map(k => servicesNear(k, refCenter, RANK_LIMITS[0])));
      return [...hits.map(nameHitToPoi), ...more.flatMap(list => list ?? [])];
    } catch {
      return [];
    }
  };

  // B) Ricerca Photon Komoot (ottima per autocompletamento prefissi e località comunali)
  const fetchPhotonMatches = async (): Promise<POI[]> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanedTerm)}&lat=${refCenter.lat.toFixed(4)}&lon=${refCenter.lng.toFixed(4)}&limit=18&lang=default`; // Photon non accetta lang=it (errore 400): default = nomi locali
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      if (!data || !Array.isArray(data.features)) return [];

      return data.features
        .map((feat: any): POI | null => {
          const props = feat.properties || {};
          const coords = feat.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) return null;
          const lng = parseFloat(coords[0]);
          const lat = parseFloat(coords[1]);
          if (isNaN(lat) || isNaN(lng)) return null;

          const rawName = props.name;
          if (!rawName) return null;

          const osmKey = props.osm_key;
          const osmVal = props.osm_value;
          const synthTags: Record<string, any> = { name: rawName };
          if (osmKey && osmVal) synthTags[osmKey] = osmVal;

          const { poiType, categoryLabel, osmSubkind } = classifyOsmSearchFeature(
            synthTags,
            osmKey,
            osmVal,
            rawName
          );
          const locality = resolvePoiLocality(
            synthTags,
            {
              city: props.city,
              town: props.town,
              // solo il paese: «locality»/«district» di Photon danno nomi di masi o frazioni minori (es. «Rukepraun»)
              village: props.village,
              county: props.county,
            },
            lat,
            lng
          );

          let altitude = 0;
          const cachedEle = knownAltitude(lat, lng);
          if (cachedEle && cachedEle > 0) altitude = cachedEle;

          const cleanDesc = locality ? `${categoryLabel} • ${locality}` : categoryLabel;

          return {
            id: `pho-${props.osm_id || `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
            name: rawName,
            type: poiType,
            altitude,
            coordinates: { lat, lng },
            signal: SignalStrength.NONE,
            hasWater: poiType === POIType.FOUNTAIN || osmSubkind === 'stream' || undefined,
            hasRoof:
              poiType === POIType.BIVOUAC ||
              poiType === POIType.REFUGE ||
              osmSubkind === 'shelter',
            hasElectricity: false,
            description: cleanDesc,
            imageUrl: getPlaceHolderImage(poiType),
            categoryLabel,
            locality: locality || undefined,
            osmSubkind,
          };
        })
        .filter((p: POI | null): p is POI => p !== null);
    } catch {
      return [];
    }
  };

  // C) Ricerca Nominatim con dettagli indirizzo ed extratags
  const fetchNominatimMatches = async (): Promise<POI[]> => {
    try {
      const params = new URLSearchParams({
        q: cleanedTerm,
        format: 'json',
        limit: fastMode ? '15' : '25',
        addressdetails: '1',
        extratags: '1',
        namedetails: '1',
        'accept-language': 'it', // solo italiano: con «de» il comune usciva in tedesco (Rocca Pietore → «Rukepraun»)
        viewbox: '6.4,47.2,18.6,36.5',
        bounded: '0',
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const response = await fetch(`${NOMINATIM_API_URL}?${params.toString()}`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) return [];
      const results = await response.json();
      if (!Array.isArray(results)) return [];

      return results
        .map((item: any): POI | null => {
          const rawName =
            item.namedetails?.['name:it'] ||
            item.namedetails?.name ||
            item.name ||
            (item.display_name ? item.display_name.split(',')[0] : '');
          if (!rawName) return null;

          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          if (isNaN(lat) || isNaN(lng)) return null;

          const tags = {
            name: rawName,
            ...item.extratags,
            amenity: item.class === 'amenity' ? item.type : item.extratags?.amenity,
            tourism: item.class === 'tourism' ? item.type : item.extratags?.tourism,
            natural: item.class === 'natural' ? item.type : item.extratags?.natural,
            waterway: item.class === 'waterway' ? item.type : item.extratags?.waterway,
            highway: item.class === 'highway' ? item.type : item.extratags?.highway,
            leisure: item.class === 'leisure' ? item.type : item.extratags?.leisure,
            boundary: item.class === 'boundary' ? item.type : item.extratags?.boundary,
          };

          const { poiType, categoryLabel, osmSubkind } = classifyOsmSearchFeature(
            tags,
            item.class,
            item.type,
            rawName
          );
          const locality = resolvePoiLocality(tags, item.address || {}, lat, lng);

          let altitude = parseOsmElevationTag(item.extratags?.ele) || 0;
          if (altitude === 0) {
            const cachedEle = knownAltitude(lat, lng);
            if (cachedEle && cachedEle > 0) altitude = cachedEle;
          }

          const capacity =
            item.extratags?.sleeping_places || item.extratags?.capacity
              ? parseInt(item.extratags.sleeping_places || item.extratags.capacity, 10)
              : undefined;
          const hasWater =
            poiType === POIType.FOUNTAIN ||
            osmSubkind === 'stream' ||
            yesNoTag(item.extratags?.drinking_water);
          const hasFireplace = fireplaceFromTags(item.extratags);
          const cleanDesc = locality
            ? `${categoryLabel} • ${locality}`
            : item.display_name || categoryLabel;

          return {
            id: `nom-${item.place_id}`,
            name: rawName,
            type: poiType,
            altitude,
            coordinates: { lat, lng },
            signal: SignalStrength.NONE,
            hasWater,
            hasRoof:
              poiType === POIType.BIVOUAC ||
              poiType === POIType.REFUGE ||
              osmSubkind === 'shelter',
            hasElectricity: item.extratags?.electricity === 'yes',
            hasFireplace,
            description: cleanDesc,
            imageUrl: getPlaceHolderImage(poiType),
            capacity,
            operator: item.extratags?.operator,
            website: item.extratags?.website || item.extratags?.url,
            hikingDifficulty: item.extratags?.sac_scale,
            wikipediaLink: buildWikipediaLink(item.extratags || {}),
            categoryLabel,
            locality: locality || undefined,
            osmSubkind,
          };
        })
        .filter((p: POI | null): p is POI => p !== null);
    } catch {
      return [];
    }
  };

  // Unisce, deduplica e ordina i risultati arrivati finora (usata anche per i risultati parziali)
  const combine = (rawCombined: POI[]): POI[] => {
    if (rawCombined.length === 0) return [];

    // Propaga il comune (es. "Castello Tesino") dai risultati con indirizzo esplicito agli elementi adiacenti (< 6 km)
    const knownLocalities = rawCombined.filter(p => p.locality && p.locality.length > 0);
    rawCombined.forEach(p => {
      if (!p.locality && knownLocalities.length > 0) {
        const nearbyWithLoc = knownLocalities.find(
          k =>
            Math.hypot(
              k.coordinates.lat - p.coordinates.lat,
              k.coordinates.lng - p.coordinates.lng
            ) < 0.055
        );
        if (nearbyWithLoc?.locality) {
          p.locality = nearbyWithLoc.locality;
          // La descrizione dei posti senza nome dice già cose utili («gratis», «accessibile in sedia a rotelle»)
          if (!p.id.startsWith('srv-')) p.description = `${p.categoryLabel || p.type} • ${nearbyWithLoc.locality}`;
        }
      }
    });

    // Deduplica intelligente: conserva voci con stesso nome ma categoria diversa (es. "Malga Tolva'" Riserva naturale vs "Malga Tolvà" Pensilina o ricovero, come in OsmAnd!)
    const deduplicated: POI[] = [];
    for (const candidate of rawCombined) {
      const normCandName = candidate.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/['’`]/g, '')
        .trim();
      const candSubkind = candidate.osmSubkind || 'place';

      // «Tavolo da picnic» non è un nome: due vicini sono due tavoli
      const existingIdx = candidate.id.startsWith('srv-') ? -1 : deduplicated.findIndex(ex => {
        const normExName = ex.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/['’`]/g, '')
          .trim();
        const sameNameAndKind =
          normExName === normCandName && (ex.osmSubkind || 'place') === candSubkind;
        const gap = Math.hypot(
          ex.coordinates.lat - candidate.coordinates.lat,
          ex.coordinates.lng - candidate.coordinates.lng
        );
        const closeCoords = gap < 0.012; // ~1.2 km
        // Stesso tipo a meno di ~150 m: è lo stesso punto con il nome in un'altra lingua
        // (es. «Sasso Pordoi» e «Sas de Pordoi»). Le strade no: vie diverse possono incrociarsi
        return (sameNameAndKind && closeCoords) || sameKindSamePlace(ex, candidate);
      });

      if (existingIdx === -1) {
        deduplicated.push(candidate);
      } else {
        // Arricchisci il record già presente se il candidato ha quota o comune migliori
        const ex = deduplicated[existingIdx];
        if (!ex.altitude && candidate.altitude) ex.altitude = candidate.altitude;
        if (!ex.locality && candidate.locality) {
          ex.locality = candidate.locality;
          ex.description = `${ex.categoryLabel || ex.type} • ${candidate.locality}`;
        }
      }
    }

    const filteredByDistance = dropFarNamesakes(deduplicated, [], refCenter);
    if (wantedKind) return nearestOfKind(wantedKind, filteredByDistance, p => distFromRefKm(p.coordinates.lat, p.coordinates.lng));

    // Ordina per rilevanza OsmAnd (vicinanza + importanza escursionistica: Picco/Bivacco/Rifugio/Ruscello/Riserva/Valle/Ricovero prima delle singole strade)
    const SETTLEMENTS = ['Città', 'Paese', 'Frazione', 'Comune', 'Località', 'Quartiere'];
    const priorityOf = (p: POI): number =>
      p.osmSubkind === 'place' && SETTLEMENTS.includes(p.categoryLabel || '') ? 4 : subkindPriority(p.osmSubkind);
    const subkindPriority = (sk?: POI['osmSubkind']): number => {
      switch (sk) {
        case 'bivouac':
        case 'refuge':
        case 'peak':
          return 4;
        case 'stream':
        case 'reserve':
        case 'valley':
        case 'shelter':
        case 'saddle':
        case 'water':
        case 'fountain':
          return 3;
        case 'road':
          return 2;
        default:
          return 1;
      }
    };

    // Le strade (es. «Via Pordoi» in un paese) vanno in fondo, salvo quelle entro 3 km:
    // per l'escursionista vengono prima passi, cime e rifugi con lo stesso nome
    const roadPenaltyKm = (p: POI) =>
      p.osmSubkind === 'road' &&
      distFromRefKm(p.coordinates.lat, p.coordinates.lng) > 3
        ? 1000
        : 0;
    // Nome uguale a quello cercato prima di tutto, poi nome che inizia così (come Mapy)
    const normQ = normalizeName(cleanedTerm);
    // (solo entro 60 km e non per le strade: una «Via Marmolada» a Torino non deve superare Punta Penia)
    const nameTier = (p: POI) => {
      const norm = normalizeName(p.name);
      // I nomi in più lingue valgono per ogni parte: «Bolzano - Bozen» è uguale a «bolzano»
      const parts = [norm, ...nameParts(norm)];
      // Cime, passi, laghi e paesi dell'elenco offline: il limite di distanza non serve
      const trusted = p.id.startsWith('nam-') && priorityOf(p) >= 3;
      if (p.osmSubkind === 'road' || (!trusted && distFromRefKm(p.coordinates.lat, p.coordinates.lng) > 60)) return 2;
      return parts.includes(normQ) ? 0 : parts.some(n => n.startsWith(normQ)) ? 1 : 2;
    };
    const exactRank = (p: POI) =>
      p.categoryLabel === 'Città'
        ? 3
        : p.categoryLabel === 'Paese' || ['peak', 'saddle', 'water', 'refuge', 'bivouac'].includes(p.osmSubkind || '')
          ? 2
          : 1;
    filteredByDistance.sort((a, b) => {
      const tA = nameTier(a);
      const tB = nameTier(b);
      if (tA !== tB && (tA === 0 || tB === 0)) return tA - tB;
      // Stesso nome cercato: prima la città, poi paesi, cime, passi e laghi, poi frazioni e locali omonimi
      if (tA === 0 && tB === 0 && exactRank(a) !== exactRank(b)) return exactRank(b) - exactRank(a);
      const dA = distFromRefKm(a.coordinates.lat, a.coordinates.lng) + roadPenaltyKm(a);
      const dB = distFromRefKm(b.coordinates.lat, b.coordinates.lng) + roadPenaltyKm(b);
      // Se due elementi sono nella stessa vallata (entro 6 km l'uno dall'altro), ordina per priorità escursionistica e poi distanza esatta (come OsmAnd!)
      if (Math.abs(dA - dB) < 6) {
        const pA = priorityOf(a);
        const pB = priorityOf(b);
        if (pA !== pB) return pB - pA;
      }
      return dA - dB;
    });

    return filteredByDistance;
  };

  try {
    // Difetto 37: ogni servizio mostra i suoi risultati appena arriva (onPartial), senza aspettare il più lento
    let offlineRes: POI[] = [];
    let photonRes: POI[] = [];
    let nominatimRes: POI[] = [];
    const maxResults = wantedKind ? RANK_LIMITS.reduce((a, b) => a + b) : 20; // nearestOfKind li ha già scelti
    const emitPartial = () => {
      if (!onPartial) return;
      try {
        // copie, perché combine modifica comune e descrizione
        const partial = combine(
          [...offlineRes, ...nominatimRes, ...photonRes].map(p => ({ ...p }))
        );
        onPartial(partial.slice(0, maxResults));
      } catch {
        /* un risultato parziale sbagliato non deve fermare la ricerca */
      }
    };
    const tasks = [fetchOfflineNames().then(r => { offlineRes = r; emitPartial(); })];
    if (!offlineOnly) {
      tasks.push(
        fetchPhotonMatches().then(r => { photonRes = r; emitPartial(); }),
        fetchNominatimMatches().then(r => { nominatimRes = r; emitPartial(); })
      );
    }
    await Promise.all(tasks);

    const filteredByDistance = combine([...offlineRes, ...nominatimRes, ...photonRes]);
    if (filteredByDistance.length === 0) return [];

    if (fastMode) return filteredByDistance.slice(0, maxResults);

    return await enrichPoisWithAltitude(filteredByDistance.slice(0, 25));
  } catch (e) {
    console.error('Search Error:', e);
    return [];
  }
};

// --- BOUNDING BOX SEARCH (OVERPASS) ---
export const fetchOsmPois = async (
  bounds: { south: number; west: number; north: number; east: number }, 
  filterType: POIType[] | POIType | 'All',
  signal?: AbortSignal,
  options?: { throwOnError?: boolean }
): Promise<POI[]> => {
  let queryFilters = '';
  const typesArray = Array.isArray(filterType) 
    ? filterType 
    : filterType === 'All' 
      ? [POIType.BIVOUAC, POIType.REFUGE, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT] 
      : [filterType];

  if (typesArray.length === 0) return [];

  const includeFountains = typesArray.includes(POIType.FOUNTAIN);
  const includeBivouacs = typesArray.includes(POIType.BIVOUAC);
  const includeRefuges = typesArray.includes(POIType.REFUGE);
  const includePicnic = typesArray.includes(POIType.PICNIC);
  const includeViewpoint = typesArray.includes(POIType.VIEWPOINT);

  const bbox = `(${bounds.south},${bounds.west},${bounds.north},${bounds.east})`;

  if (includeFountains) {
    queryFilters += `
      node["amenity"~"^(drinking_water|fountain)$"]${bbox};
      node["natural"="spring"]${bbox};
    `;
  }

  if (includeBivouacs) {
    queryFilters += `
      node["tourism"="wilderness_hut"]${bbox};
      way["tourism"="wilderness_hut"]${bbox};
      node["amenity"="shelter"]["name"~"Bivacco",i]${bbox};
      nwr["amenity"="shelter"]["shelter_type"="basic_hut"]${bbox};
    `;
  }

  if (includeRefuges) {
     queryFilters += `
       node["tourism"="alpine_hut"]${bbox};
       way["tourism"="alpine_hut"]${bbox};
     `;
  }

  if (includePicnic) {
     queryFilters += `
       node["tourism"="picnic_site"]${bbox};
       way["tourism"="picnic_site"]${bbox};
     `;
  }

  if (includeViewpoint) {
     queryFilters += `
       node["tourism"="viewpoint"]${bbox};
     `;
  }

  if (!queryFilters.trim()) return [];

  const query = `
    [out:json][timeout:90];
    (
      ${queryFilters}
    );
    out center qt 8000;
  `;

  try {
    const data = await fetchOverpassData(query, signal);
    if (!data.elements) return [];

    const fetchedAt = new Date().toISOString();
    let pois: POI[] = processOsmElements(data.elements, filterType).map(p => ({ ...p, dataDate: fetchedAt }));
    
    // Enrich POIs with DEM altitude
    if (pois.length > 0) {
       pois = await enrichPoisWithAltitude(pois);
    }
    
    return pois;

  } catch (error: any) {
    // Con throwOnError il chiamante distingue "nessun risultato" da "richiesta fallita/annullata"
    if (options?.throwOnError) throw error;
    if (error.name === 'AbortError') return []; 
    console.warn("Error fetching OSM data:", error);
    return [];
  }
};

// --- [MODULAR FEATURE 1.2 & PEAK CALIBRATION] GPX WAYTYPES, SURFACES, SAC DIFFICULTY & OFFICIAL OSM PEAK ELEVATION ---
export interface DetectedTrackPeak {
  id: string;
  name: string;
  ele: number;
  rawGpxEle: number;
  lat: number;
  lng: number;
  pointIndex: number;
  distKm: number;
  distanceToTrackMeters: number;
  kind: 'peak' | 'saddle';
}

export interface GpxTrailAnalysisResult {
  trackId: string;
  waytypes: {
    alpinePathPct: number;
    hikingPathPct: number;
    forestTrackPct: number;
    pavedRoadPct: number;
    alpinePathKm: number;
    hikingPathKm: number;
    forestTrackKm: number;
    pavedRoadKm: number;
  };
  surfaces: {
    rockScreePct: number;
    naturalEarthPct: number;
    gravelCompactedPct: number;
    asphaltPavedPct: number;
    rockScreeKm: number;
    naturalEarthKm: number;
    gravelCompactedKm: number;
    asphaltPavedKm: number;
  };
  sacDistribution: {
    t1Pct: number;
    t2Pct: number;
    t3Pct: number;
    t4PlusPct: number;
  };
  overallCaiGrade: 'T' | 'E' | 'EE' | 'EEA / F';
  overallSacScale: 'T1' | 'T2' | 'T3' | 'T4+';
  overallDifficultyLabel: string;
  hasViaFerrataOrAssisted: boolean;
  detectedPeaks: DetectedTrackPeak[];
  calibratedMaxElevation: number;
  rawGpxMaxElevation: number;
  maxElevationSource: 'osm_peak' | 'dem_calibrated' | 'gpx_native';
  summitName?: string;
  calibratedPointUpdates: { index: number; newEle: number }[];
  osmMatchedSegmentsPct?: number;
  /** Parte del percorso in cui il grado è quello scritto nella mappa; il resto è ricavato da pendenza e quota */
  gradeFromMapPct?: number;
}

const fetchTrailOverpassData = (
  query: string,
  opts?: { perTryMs?: number; maxTries?: number }
): Promise<any> => overpassRequest(query, { perTryMs: opts?.perTryMs ?? 9500, maxTries: opts?.maxTries ?? 4 });

const parseOsmElevationTag = (rawEle: string | number | undefined): number | null => {
  if (rawEle === undefined || rawEle === null) return null;
  const s = String(rawEle).trim();
  if (!s) return null;
  // Gestisce formati come "2.220" (separatore migliaia italiano) vs "2220.5"
  const thousandMatch = s.match(/^(\d)\.(\d{3})(?:\s*m)?$/i);
  if (thousandMatch) {
    return parseInt(thousandMatch[1] + thousandMatch[2], 10);
  }
  const cleaned = s.replace(',', '.').replace(/[^\d.-]/g, '');
  const val = parseFloat(cleaned);
  if (!isNaN(val) && val > 0 && val < 9000) {
    return Math.round(val);
  }
  return null;
};

export const analyzeGpxTrailAndPeaks = async (
  trackId: string,
  points: { lat: number; lng: number; ele: number; dist: number }[],
  rawMaxElevation: number
): Promise<GpxTrailAnalysisResult | null> => {
  if (!points || points.length < 2) return null;

  const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  // Distanza esatta punto P -> segmento [A, B] in km (proiezione equirettangolare locale)
  const distToSegmentKm = (
    pLat: number,
    pLng: number,
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number
  ): number => {
    const cosLat = Math.cos(((pLat + aLat + bLat) / 3) * (Math.PI / 180));
    const kx = 111.32 * cosLat;
    const ky = 111.132;
    const px = (pLng - aLng) * kx;
    const py = (pLat - aLat) * ky;
    const bx = (bLng - aLng) * kx;
    const by = (bLat - aLat) * ky;
    const lenSq = bx * bx + by * by;
    let t = 0;
    if (lenSq > 1e-10) {
      t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
    }
    const dx = px - t * bx;
    const dy = py - t * by;
    return Math.sqrt(dx * dx + dy * dy);
  };

  let south = Infinity;
  let north = -Infinity;
  let west = Infinity;
  let east = -Infinity;
  let highestIdx = 0;
  let highestEle = -Infinity;
  let lowestEle = Infinity;

  points.forEach((p, idx) => {
    if (p.lat < south) south = p.lat;
    if (p.lat > north) north = p.lat;
    if (p.lng < west) west = p.lng;
    if (p.lng > east) east = p.lng;
    if (p.ele > highestEle) {
      highestEle = p.ele;
      highestIdx = idx;
    }
    if (p.ele < lowestEle) {
      lowestEle = p.ele;
    }
  });

  // Se il GPX era privo di quote valide (es. tutto a 0m), campiona quote DEM sui punti chiave
  let workingPoints = points;
  let effectiveRawMax = rawMaxElevation > 0 ? rawMaxElevation : highestEle;

  // Costruisce sotto-bounding-box lungo il tracciato per evitare query Overpass giganti su tracce diagonali
  const numChunks = Math.min(6, Math.max(1, Math.ceil(points.length / 70)));
  const chunkSize = Math.ceil(points.length / numChunks);
  const pad = 0.0028; // ~300m di margine attorno al sentiero per catturare cime (es. 2220m) e bivi
  const chunkBboxes: string[] = [];

  for (let c = 0; c < numChunks; c++) {
    const slice = points.slice(c * chunkSize, Math.min(points.length, (c + 1) * chunkSize + 1));
    if (slice.length === 0) continue;
    let cS = Infinity, cN = -Infinity, cW = Infinity, cE = -Infinity;
    for (const pt of slice) {
      if (pt.lat < cS) cS = pt.lat;
      if (pt.lat > cN) cN = pt.lat;
      if (pt.lng < cW) cW = pt.lng;
      if (pt.lng > cE) cE = pt.lng;
    }
    chunkBboxes.push(
      `(${(cS - pad).toFixed(5)},${(cW - pad).toFixed(5)},${(cN + pad).toFixed(5)},${(cE + pad).toFixed(5)})`
    );
  }

  const globalBbox = `(${(south - pad).toFixed(5)},${(west - pad).toFixed(5)},${(north + pad).toFixed(5)},${(east + pad).toFixed(5)})`;

  interface OsmWayGeom {
    tags: Record<string, string>;
    coords: { lat: number; lng: number }[];
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  }

  const osmWays: OsmWayGeom[] = [];
  const osmPeakNodes: {
    id: string;
    lat: number;
    lng: number;
    tags: Record<string, string>;
  }[] = [];

  try {
    const wayClauses = chunkBboxes
      .map(
        b =>
          `way["highway"~"^(path|footway|track|bridleway|steps|via_ferrata|cycleway|service|unclassified|residential|tertiary|secondary|primary|living_street|pedestrian)$"]${b};`
      )
      .join('\n        ');

    // CRITICO: Usa `out body geom qt;` (NON `out geom tags` che in Overpass QL sopprime coordinate e geometry!)
    const query = `
      [out:json][timeout:15];
      (
        node["natural"~"^(peak|saddle|ridge|cliff|volcano)$"]${globalBbox};
        node["mountain_pass"="yes"]${globalBbox};
        node["tourism"="viewpoint"]["ele"]${globalBbox};
        ${wayClauses}
      );
      out body geom qt 4000;
    `;

    let data = !isOnline() ? null : await fetchTrailOverpassData(query);

    // Se siamo offline o i server Overpass non rispondono, usa gli elementi OSM salvati nella cache persistente dell'area
    if (!data || !Array.isArray(data.elements) || data.elements.length === 0) {
      await ensureTrailNetworkCacheLoaded();
      const cachedElements = getCachedTrailElementsForBounds(south - pad, west - pad, north + pad, east + pad);
      if (cachedElements.length > 0) {
        data = { elements: cachedElements };
      }
    } else if (Array.isArray(data.elements) && data.elements.length > 0) {
      saveTrailElementsToCache(south - pad, west - pad, north + pad, east + pad, data.elements);
    }

    if (data && Array.isArray(data.elements)) {
      const seenNodeIds = new Set<number | string>();
      const seenWayIds = new Set<number | string>();

      for (const el of data.elements) {
        if (
          el.type === 'node' &&
          typeof el.lat === 'number' &&
          typeof el.lon === 'number' &&
          el.tags &&
          !seenNodeIds.has(el.id)
        ) {
          seenNodeIds.add(el.id);
          if (
            el.tags.natural === 'peak' ||
            el.tags.natural === 'saddle' ||
            el.tags.natural === 'ridge' ||
            el.tags.mountain_pass === 'yes' ||
            (el.tags.tourism === 'viewpoint' && el.tags.ele)
          ) {
            osmPeakNodes.push({
              id: `peak-${el.id}`,
              lat: el.lat,
              lng: el.lon,
              tags: el.tags,
            });
          }
        } else if (
          el.type === 'way' &&
          el.tags &&
          Array.isArray(el.geometry) &&
          el.geometry.length >= 2 &&
          !seenWayIds.has(el.id)
        ) {
          seenWayIds.add(el.id);
          let wMinLat = Infinity,
            wMaxLat = -Infinity,
            wMinLng = Infinity,
            wMaxLng = -Infinity;
          const coords: { lat: number; lng: number }[] = [];

          for (let k = 0; k < el.geometry.length; k++) {
            const g = el.geometry[k];
            if (typeof g?.lat === 'number' && typeof g?.lon === 'number') {
              coords.push({ lat: g.lat, lng: g.lon });
              if (g.lat < wMinLat) wMinLat = g.lat;
              if (g.lat > wMaxLat) wMaxLat = g.lat;
              if (g.lon < wMinLng) wMinLng = g.lon;
              if (g.lon > wMaxLng) wMaxLng = g.lon;
            }
          }

          if (coords.length >= 2) {
            osmWays.push({
              tags: el.tags,
              coords,
              minLat: wMinLat - 0.0012,
              maxLat: wMaxLat + 0.0012,
              minLng: wMinLng - 0.0016,
              maxLng: wMaxLng + 0.0016,
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('Overpass GPX Trail & Peak analysis fallback:', err);
  }

  // 1. Rilevamento Cime e Passi OSM lungo il tracciato (distanza punto-segmento entro 240m, o 290m vicino al punto più alto)
  const detectedPeaks: DetectedTrackPeak[] = [];
  const calibratedPointUpdates: { index: number; newEle: number }[] = [];

  for (const pk of osmPeakNodes) {
    let bestIdx = 0;
    let minVertexDistKm = Infinity;
    let minSegDistKm = Infinity;

    for (let i = 0; i < workingPoints.length; i++) {
      const dV = haversineKm(pk.lat, pk.lng, workingPoints[i].lat, workingPoints[i].lng);
      if (dV < minVertexDistKm) {
        minVertexDistKm = dV;
        bestIdx = i;
      }
      if (i > 0) {
        const dS = distToSegmentKm(
          pk.lat,
          pk.lng,
          workingPoints[i - 1].lat,
          workingPoints[i - 1].lng,
          workingPoints[i].lat,
          workingPoints[i].lng
        );
        if (dS < minSegDistKm) {
          minSegDistKm = dS;
        }
      }
    }

    const effectiveDistKm = Math.min(minVertexDistKm, minSegDistKm);
    const isNearHighestPoint = Math.abs(bestIdx - highestIdx) <= Math.max(8, Math.round(workingPoints.length * 0.05));
    const maxAllowedDistKm = isNearHighestPoint ? 0.29 : 0.23;

    if (effectiveDistKm <= maxAllowedDistKm) {
      const officialEle = parseOsmElevationTag(pk.tags.ele);

      if (officialEle && officialEle > 0) {
        const kind: 'peak' | 'saddle' =
          pk.tags.natural === 'saddle' || pk.tags.mountain_pass === 'yes' ? 'saddle' : 'peak';

        const duplicate = detectedPeaks.find(
          existing =>
            Math.abs(existing.ele - officialEle) <= 5 &&
            haversineKm(existing.lat, existing.lng, pk.lat, pk.lng) < 0.18
        );

        if (!duplicate) {
          let targetIdx = bestIdx;
          if (kind === 'peak') {
            let localMaxE = workingPoints[bestIdx].ele;
            const searchWindow = 6;
            for (
              let j = Math.max(0, bestIdx - searchWindow);
              j <= Math.min(workingPoints.length - 1, bestIdx + searchWindow);
              j++
            ) {
              if (workingPoints[j].ele >= localMaxE) {
                localMaxE = workingPoints[j].ele;
                targetIdx = j;
              }
            }
          }

          detectedPeaks.push({
            id: pk.id,
            name: pk.tags.name || (kind === 'saddle' ? 'Forcella / Passo' : 'Cima Quotata'),
            ele: officialEle,
            rawGpxEle: Math.round(workingPoints[targetIdx].ele),
            lat: pk.lat,
            lng: pk.lng,
            pointIndex: targetIdx,
            distKm: workingPoints[targetIdx].dist,
            distanceToTrackMeters: Math.round(effectiveDistKm * 1000),
            kind,
          });

          if (kind === 'peak' && summitReached(effectiveDistKm, officialEle, workingPoints[targetIdx].ele)) {
            calibratedPointUpdates.push({ index: targetIdx, newEle: officialEle });
          }
        }
      }
    }
  }

  // Ordina cime per quota decrescente
  detectedPeaks.sort((a, b) => b.ele - a.ele);

  // Quota massima: quella della traccia, corretta con le cime raggiunte davvero (services/summitCalibration.ts)
  const corrected = applySummits(workingPoints, calibratedPointUpdates);
  let calibratedMaxElevation = Math.round(calibratedPointUpdates.length ? corrected.max : effectiveRawMax);
  let maxElevationSource: 'osm_peak' | 'dem_calibrated' | 'gpx_native' = 'gpx_native';
  let summitName: string | undefined = undefined;

  const topKm = workingPoints[corrected.maxIndex].dist;
  const summit = calibratedPointUpdates.find(u => Math.abs(workingPoints[u.index].dist - topKm) <= 0.06);
  if (summit) {
    maxElevationSource = 'osm_peak';
    summitName = detectedPeaks.find(p => p.pointIndex === summit.index)?.name;
  } else if (effectiveRawMax <= 0) {
    // Traccia senza quote: almeno la quota massima dal rilievo. Se le quote ci sono, valgono quelle:
    // sulle cime strette il rilievo sta decine di metri sotto
    const demAtHighest = await fetchAltitudeForCoordinate(workingPoints[highestIdx].lat, workingPoints[highestIdx].lng).catch(() => null);
    if (demAtHighest) {
      calibratedMaxElevation = demAtHighest;
      maxElevationSource = 'dem_calibrated';
    }
  }

  // 2. Analisi Waytypes (Tipologia Percorso), Surfaces (Fondo) e Difficoltà SAC lungo i segmenti GPX
  let alpinePathKm = 0;
  let hikingPathKm = 0;
  let forestTrackKm = 0;
  let pavedRoadKm = 0;

  let rockScreeKm = 0;
  let naturalEarthKm = 0;
  let gravelCompactedKm = 0;
  let asphaltPavedKm = 0;

  let t1Km = 0;
  let t2Km = 0;
  let t3Km = 0;
  let t4PlusKm = 0;
  let gradeFromMapKm = 0;

  let hasViaFerrataOrAssisted = false;
  let osmMatchedCount = 0;
  let validSegCount = 0;

  const eleSpan = Math.max(100, (calibratedMaxElevation || highestEle) - (lowestEle < Infinity ? lowestEle : 0));
  const baseMinEle = lowestEle < Infinity ? lowestEle : 0;

  let lastMatchedTags: Record<string, string> | null = null;
  let carryOverLeft = 0;

  for (let i = 1; i < workingPoints.length; i++) {
    const pPrev = workingPoints[i - 1];
    const pCurr = workingPoints[i];
    const segDist = Math.max(0, pCurr.dist - pPrev.dist);
    if (segDist <= 0) continue;
    validSegCount++;

    const midLat = (pPrev.lat + pCurr.lat) / 2;
    const midLng = (pPrev.lng + pCurr.lng) / 2;
    const avgEle = (pPrev.ele + pCurr.ele) / 2;
    const relEle = Math.max(0, Math.min(1, (avgEle - baseMinEle) / eleSpan));

    // Calcola pendenza smussata su finestra di ±1 punto per evitare rumore puntuale GPS
    const pStart = workingPoints[Math.max(0, i - 2)];
    const pEnd = workingPoints[Math.min(workingPoints.length - 1, i + 1)];
    const winDist = Math.max(segDist, pEnd.dist - pStart.dist);
    const absGrade =
      winDist > 0.004
        ? Math.min(85, Math.abs(((pEnd.ele - pStart.ele) / (winDist * 1000)) * 100))
        : 0;

    // Cerca la way OSM più vicina entro 95 metri usando distanza esatta punto-segmento
    let matchedTags: Record<string, string> | null = null;
    let bestWayDist = 0.095;

    for (const w of osmWays) {
      if (
        midLat < w.minLat ||
        midLat > w.maxLat ||
        midLng < w.minLng ||
        midLng > w.maxLng
      ) {
        continue;
      }
      const coords = w.coords;
      for (let k = 1; k < coords.length; k++) {
        const a = coords[k - 1];
        const b = coords[k];
        const d = distToSegmentKm(midLat, midLng, a.lat, a.lng, b.lat, b.lng);
        if (d < bestWayDist) {
          bestWayDist = d;
          matchedTags = w.tags;
        }
      }
    }

    if (matchedTags) {
      osmMatchedCount++;
      lastMatchedTags = matchedTags;
      carryOverLeft = 2; // Continuità su brevi gap GPS di 1-2 punti
    } else if (carryOverLeft > 0 && lastMatchedTags) {
      matchedTags = lastMatchedTags;
      carryOverLeft--;
    }

    const hw = (matchedTags?.highway || '').toLowerCase();
    const surf = (matchedTags?.surface || '').toLowerCase();
    const sac = (matchedTags?.sac_scale || '').toLowerCase();
    const tracktype = (matchedTags?.tracktype || '').toLowerCase();
    const smoothness = (matchedTags?.smoothness || '').toLowerCase();

    if (
      hw === 'via_ferrata' ||
      matchedTags?.via_ferrata_scale ||
      matchedTags?.assisted_trail === 'yes' ||
      matchedTags?.safety_rope === 'yes' ||
      matchedTags?.ladder === 'yes' ||
      matchedTags?.['Rung'] === 'yes'
    ) {
      hasViaFerrataOrAssisted = true;
    }

    // --- 1. Classificazione Waytype (Komoot: Sentiero Alpino, Sentiero, Forestale, Asfalto) ---
    let wayCategory: 'alpine' | 'hiking' | 'forest' | 'paved' = 'hiking';

    if (matchedTags) {
      if (
        hw === 'primary' ||
        hw === 'secondary' ||
        hw === 'tertiary' ||
        hw === 'residential' ||
        hw === 'living_street' ||
        hw === 'pedestrian' ||
        surf === 'asphalt' ||
        surf === 'paved' ||
        surf === 'concrete'
      ) {
        wayCategory = 'paved';
      } else if (
        hw === 'track' ||
        hw === 'service' ||
        hw === 'unclassified' ||
        hw === 'bridleway' ||
        hw === 'cycleway' ||
        tracktype.startsWith('grade')
      ) {
        wayCategory = 'forest';
      } else if (
        hw === 'via_ferrata' ||
        sac.includes('alpine_hiking') ||
        sac === 'demanding_mountain_hiking' ||
        (hw === 'path' && (avgEle >= 2000 || absGrade >= 19 || (relEle >= 0.72 && absGrade >= 14)))
      ) {
        wayCategory = 'alpine';
      } else {
        wayCategory = 'hiking';
      }
    } else {
      // Classificatore topografico/cinematico multi-banda quando il segmento non è mappato in OSM
      if (relEle < 0.08 && absGrade < 5 && avgEle < 1350) {
        wayCategory = 'paved';
      } else if ((relEle < 0.32 && absGrade < 10) || (avgEle < 1550 && absGrade < 8.5)) {
        wayCategory = 'forest';
      } else if (avgEle >= 2000 || absGrade >= 18 || (relEle >= 0.72 && absGrade >= 13)) {
        wayCategory = 'alpine';
      } else {
        wayCategory = 'hiking';
      }
    }

    if (wayCategory === 'alpine') alpinePathKm += segDist;
    else if (wayCategory === 'hiking') hikingPathKm += segDist;
    else if (wayCategory === 'forest') forestTrackKm += segDist;
    else pavedRoadKm += segDist;

    // --- 2. Classificazione Superficie / Fondo (Komoot: Roccia/Pietraia, Terra/Sentiero, Sterrato/Ghiaia, Asfalto/Lastricato) ---
    if (
      surf.includes('rock') ||
      surf.includes('stone') ||
      surf.includes('scree') ||
      surf.includes('pebble') ||
      surf.includes('boulder') ||
      smoothness === 'impassable' ||
      sac.includes('alpine_hiking') ||
      sac === 'demanding_mountain_hiking' ||
      (wayCategory === 'alpine' && (avgEle >= 1900 || absGrade >= 17 || relEle >= 0.75))
    ) {
      rockScreeKm += segDist;
    } else if (
      surf === 'asphalt' ||
      surf === 'paved' ||
      surf === 'concrete' ||
      surf === 'paving_stones' ||
      surf === 'cobblestone' ||
      surf === 'sett' ||
      wayCategory === 'paved'
    ) {
      asphaltPavedKm += segDist;
    } else if (
      surf.includes('gravel') ||
      surf === 'compacted' ||
      surf === 'fine_gravel' ||
      tracktype === 'grade1' ||
      tracktype === 'grade2' ||
      tracktype === 'grade3' ||
      wayCategory === 'forest' ||
      (wayCategory === 'hiking' && absGrade < 7.5 && relEle < 0.35)
    ) {
      gravelCompactedKm += segDist;
    } else {
      naturalEarthKm += segDist;
    }

    // --- 3. Classificazione Difficoltà SAC / CAI ---
    let grade: 1 | 2 | 3 | 4;
    if (
      hw === 'via_ferrata' ||
      sac.includes('alpine_hiking') ||
      absGrade >= 28 ||
      (avgEle >= 2250 && absGrade >= 22)
    ) {
      grade = 4;
      t4PlusKm += segDist;
    } else if (
      sac === 'demanding_mountain_hiking' ||
      absGrade >= 17 ||
      (wayCategory === 'alpine' && (avgEle >= 1850 || relEle >= 0.75))
    ) {
      grade = 3;
      t3Km += segDist;
    } else if (
      sac === 'mountain_hiking' ||
      wayCategory === 'alpine' ||
      wayCategory === 'hiking' ||
      absGrade >= 8.5
    ) {
      grade = 2;
      t2Km += segDist;
    } else {
      grade = 1;
      t1Km += segDist;
    }
    const mapGrade = hw === 'via_ferrata' || sac.includes('alpine_hiking') ? 4 : { hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3 }[sac];
    if (grade === mapGrade) gradeFromMapKm += segDist;
  }

  const totalWayKm = alpinePathKm + hikingPathKm + forestTrackKm + pavedRoadKm || 1;
  const totalSurfKm = rockScreeKm + naturalEarthKm + gravelCompactedKm + asphaltPavedKm || 1;
  const totalSacKm = t1Km + t2Km + t3Km + t4PlusKm || 1;

  // Calcolo percentuali esatte con ribilanciamento sulla categoria dominante per sommare sempre a 100%
  const computeBalancedPercentages = (values: number[], total: number): [number, number, number, number] => {
    const raw = values.map(v => Math.round((v / total) * 100));
    const sum = raw[0] + raw[1] + raw[2] + raw[3];
    if (sum !== 100 && total > 0) {
      let maxIdx = 0;
      for (let idx = 1; idx < 4; idx++) {
        if (values[idx] > values[maxIdx]) maxIdx = idx;
      }
      raw[maxIdx] = Math.max(0, raw[maxIdx] + (100 - sum));
    }
    return [raw[0], raw[1], raw[2], raw[3]];
  };

  const [t1Pct, t2Pct, t3Pct, t4PlusPct] = computeBalancedPercentages(
    [t1Km, t2Km, t3Km, t4PlusKm],
    totalSacKm
  );

  const [alpinePathPct, hikingPathPct, forestTrackPct, pavedRoadPct] = computeBalancedPercentages(
    [alpinePathKm, hikingPathKm, forestTrackKm, pavedRoadKm],
    totalWayKm
  );

  const [rockScreePct, naturalEarthPct, gravelCompactedPct, asphaltPavedPct] = computeBalancedPercentages(
    [rockScreeKm, naturalEarthKm, gravelCompactedKm, asphaltPavedKm],
    totalSurfKm
  );

  let overallCaiGrade: 'T' | 'E' | 'EE' | 'EEA / F' = 'E';
  let overallSacScale: 'T1' | 'T2' | 'T3' | 'T4+' = 'T2';
  let overallDifficultyLabel = 'Escursionistico (Passo fermo, sentiero montano)';

  if (hasViaFerrataOrAssisted || t4PlusPct >= 8) {
    overallCaiGrade = 'EEA / F';
    overallSacScale = 'T4+';
    overallDifficultyLabel = hasViaFerrataOrAssisted
      ? 'Escursionisti Esperti con Attrezzatura / Tratti Attrezzati'
      : 'Alpinistico / Tratti molto ripidi o esposti su roccia';
  } else if (t3Pct >= 14 || t3Pct + t4PlusPct >= 16) {
    overallCaiGrade = 'EE';
    overallSacScale = 'T3';
    overallDifficultyLabel = 'Escursionisti Esperti (Terreno impervio, tratti ripidi o pietraia)';
  } else if (t2Pct >= 18 || t3Pct >= 4) {
    overallCaiGrade = 'E';
    overallSacScale = 'T2';
    overallDifficultyLabel = 'Escursionistico (Sentiero di montagna con pendenze moderate)';
  } else {
    overallCaiGrade = 'T';
    overallSacScale = 'T1';
    overallDifficultyLabel = 'Turistico (Percorso agevole su mulattiere o strade forestali)';
  }

  return {
    trackId,
    waytypes: {
      alpinePathPct,
      hikingPathPct,
      forestTrackPct,
      pavedRoadPct,
      alpinePathKm: Number(alpinePathKm.toFixed(1)),
      hikingPathKm: Number(hikingPathKm.toFixed(1)),
      forestTrackKm: Number(forestTrackKm.toFixed(1)),
      pavedRoadKm: Number(pavedRoadKm.toFixed(1)),
    },
    surfaces: {
      rockScreePct,
      naturalEarthPct,
      gravelCompactedPct,
      asphaltPavedPct,
      rockScreeKm: Number(rockScreeKm.toFixed(1)),
      naturalEarthKm: Number(naturalEarthKm.toFixed(1)),
      gravelCompactedKm: Number(gravelCompactedKm.toFixed(1)),
      asphaltPavedKm: Number(asphaltPavedKm.toFixed(1)),
    },
    sacDistribution: {
      t1Pct,
      t2Pct,
      t3Pct,
      t4PlusPct,
    },
    overallCaiGrade,
    overallSacScale,
    overallDifficultyLabel,
    hasViaFerrataOrAssisted,
    detectedPeaks,
    calibratedMaxElevation,
    rawGpxMaxElevation: Math.round(effectiveRawMax),
    maxElevationSource,
    summitName,
    calibratedPointUpdates,
    gradeFromMapPct: Math.round((gradeFromMapKm / totalSacKm) * 100),
    osmMatchedSegmentsPct: validSegCount > 0 ? Math.round((osmMatchedCount / validSegCount) * 100) : 0,
  };
};

// --- [MODULAR FEATURE 1.3] PIANIFICATORE RAPIDO "AGGIUNGI AL TOUR" (MULTI-WAYPOINT HIKING ROUTE BUILDER) ---

export interface TourWaypoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  altitude: number | null;
  category?: string;
  /** Il tratto che arriva a questa tappa è in linea retta (fuori sentiero, scialpinismo), non sui sentieri */
  straight?: boolean;
  /** Forma del tratto che arriva qui (tappe da una traccia GPX), dalla tappa prima a questa: la linea la segue */
  via?: [number, number][];
  /** Qui si dorme: ora di ripartenza del giorno dopo (utils/tripPlan.ts) */
  night?: string;
}

export interface TourLegSummary {
  fromName: string;
  toName: string;
  distanceKm: number;
  elevationGain: number;
  elevationLoss: number;
  durationMinutes: number;
}

export interface ComputedTourRoute {
  latlngs: [number, number][];
  points: {
    lat: number;
    lng: number;
    ele: number;
    dist: number;
  }[];
  stats: {
    totalDistance: number;
    elevationGain: number;
    elevationLoss: number;
    minElevation: number;
    maxElevation: number;
    totalTimeSeconds: number;
    avgSpeedKmh: number;
    maxGrade: number;
    avgGrade: number;
    isEstimatedTime: boolean;
    vam?: number;
    /** Salita e discesa non note (niente rilievo né rete): non vanno mostrate */
    elevationUnknown?: boolean;
  };
  legs: TourLegSummary[];
  /** Quote dei punti non note (niente rilievo né rete): non vanno scritte nel GPX */
  profileUnknown?: boolean;
  routingSource: RoutingSource;
  /** Tratti rimasti in linea retta (tappa lontana dai sentieri o rete dei sentieri non scaricata) */
  gapLegs?: number;
  /** Percorso preso da un servizio in rete, che non conosce la scelta «Escursionismo»: perché non si è usata la rete dei
   *  sentieri nel telefono. 'no-map' = non scaricata; 'no-link' = non collega tutte le tappe */
  profileIgnored?: 'no-map' | 'no-link';
  /** Con la rete dei sentieri: tipo, grado SAC, fondo e numero del sentiero lungo il percorso (km dalla partenza) */
  segments?: { fromKm: number; toKm: number; attr: number; ref: string }[];
  /** Indice in latlngs di ogni tappa (anche il rientro dell'anello): per disegnare i tratti uno per uno */
  legBreaks?: number[];
  /** Linea da disegnare, con la rete dei sentieri: tratteggiata dove si va dritti */
  drawn?: { coords: [number, number][]; dashed: boolean }[];
}
export type RoutingSource = 'offline_trails' | 'brouter_hiking' | 'osm_foot' | 'direct_trail';

// Calcolo rapido distanza geodetica in km (usato dal router sentieri e dal calcolo tappe)
const distKmFast = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Cache in-memory + IndexedDB delle reti sentieristiche e cime Overpass per area geografica
interface CachedTrailNetworkArea {
  south: number;
  west: number;
  north: number;
  east: number;
  elements: any[];
  timestamp: number;
}

const trailNetworkCache: CachedTrailNetworkArea[] = [];
let isTrailNetworkCacheHydrated = false;

const ensureTrailNetworkCacheLoaded = async () => {
  if (isTrailNetworkCacheHydrated) return;
  isTrailNetworkCacheHydrated = true;
  try {
    const saved = await dbService.getOfflineItem<CachedTrailNetworkArea[]>('trail_networks_v1');
    if (Array.isArray(saved) && saved.length > 0) {
      saved.forEach(item => {
        if (item && Array.isArray(item.elements) && item.elements.length > 0) {
          trailNetworkCache.push(item);
        }
      });
    }
  } catch {}
};

// Avvia pre-idratazione asincrona all'avvio
ensureTrailNetworkCacheLoaded();

const saveTrailElementsToCache = (
  south: number,
  west: number,
  north: number,
  east: number,
  elements: any[]
) => {
  if (!elements || elements.length === 0) return;
  // Evita duplicati sulla stessa identica bbox
  const existingIdx = trailNetworkCache.findIndex(
    c =>
      Math.abs(c.south - south) < 0.005 &&
      Math.abs(c.west - west) < 0.005 &&
      Math.abs(c.north - north) < 0.005 &&
      Math.abs(c.east - east) < 0.005
  );
  if (existingIdx !== -1) {
    trailNetworkCache.splice(existingIdx, 1);
  }
  trailNetworkCache.push({
    south,
    west,
    north,
    east,
    elements,
    timestamp: Date.now(),
  });
  if (trailNetworkCache.length > 10) {
    trailNetworkCache.shift();
  }
  dbService.setOfflineItem('trail_networks_v1', trailNetworkCache);
};

const getCachedTrailElementsForBounds = (
  south: number,
  west: number,
  north: number,
  east: number
): any[] => {
  // 1. Cerca una singola area in cache che contenga l'intera bbox richiesta
  const covering = trailNetworkCache.find(
    c =>
      c.south <= south + 0.004 &&
      c.west <= west + 0.005 &&
      c.north >= north - 0.004 &&
      c.east >= east - 0.005
  );
  if (covering) return covering.elements;

  // 2. Altrimenti unisci tutte le aree in cache che si sovrappongono alla bbox richiesta
  const merged: any[] = [];
  const seen = new Set<string>();
  for (const c of trailNetworkCache) {
    const overlaps =
      c.south <= north + 0.01 &&
      c.north >= south - 0.01 &&
      c.west <= east + 0.01 &&
      c.east >= west - 0.01;
    if (overlaps) {
      for (const el of c.elements) {
        const k = `${el.type}-${el.id}`;
        if (!seen.has(k)) {
          seen.add(k);
          merged.push(el);
        }
      }
    }
  }
  return merged;
};

/**
 * Scarica e salva in IndexedDB la rete di sentieri e le cime OSM per l'area visibile ("Scarica area visibile")
 * così che sia il Pianificatore Tour (1.3) sia l'Analisi Percorso GPX (1.2) funzionino al 100% offline.
 */
export const preloadOfflineAreaTrailNetwork = async (bounds: {
  south: number;
  west: number;
  north: number;
  east: number;
}): Promise<number> => {
  await ensureTrailNetworkCacheLoaded();
  const latSpan = bounds.north - bounds.south;
  const lngSpan = bounds.east - bounds.west;
  // Se il viewport è troppo ampio (es. tutta l'Italia), ritaglia il riquadro centrale (~30x30km max) per non saturare Overpass
  const centerLat = (bounds.south + bounds.north) / 2;
  const centerLng = (bounds.west + bounds.east) / 2;
  const halfLat = Math.min(latSpan / 2, 0.14);
  const halfLng = Math.min(lngSpan / 2, 0.18);

  const s = (centerLat - halfLat).toFixed(5);
  const w = (centerLng - halfLng).toFixed(5);
  const n = (centerLat + halfLat).toFixed(5);
  const e = (centerLng + halfLng).toFixed(5);
  const bbox = `(${s},${w},${n},${e})`;

  const query = `
    [out:json][timeout:25];
    (
      node["natural"~"^(peak|saddle|ridge|cliff|volcano)$"]${bbox};
      node["mountain_pass"="yes"]${bbox};
      way["highway"~"^(path|footway|track|steps|bridleway|via_ferrata|cycleway|pedestrian|service|unclassified|tertiary|secondary)$"]${bbox};
    );
    out body geom qt 6000;
  `;

  let data = await fetchTrailOverpassData(query);
  if (!data || !Array.isArray(data.elements) || data.elements.length === 0) {
    try {
      data = await fetchOverpassData(query);
    } catch {
      data = null;
    }
  }

  const elements = Array.isArray(data?.elements) ? data.elements : [];
  if (elements.length > 0) {
    // Registra anche le quote delle cime OSM nella cache DEM offline
    for (const el of elements) {
      if (el.type === 'node' && el.tags?.ele && typeof el.lat === 'number' && typeof el.lon === 'number') {
        const parsedEle = parseOsmElevationTag(el.tags.ele);
        if (parsedEle && parsedEle > 0) {
          elevationCache.set(`${el.lat.toFixed(4)},${el.lon.toFixed(4)}`, parsedEle);
        }
      }
    }
    persistDemCache();
    saveTrailElementsToCache(
      centerLat - halfLat,
      centerLng - halfLng,
      centerLat + halfLat,
      centerLng + halfLng,
      elements
    );
  }
  return elements.length;
};

/**
 * Router Grafo Sentieri OSM Locale (Dijkstra / A* su geometrie reali Overpass `out body geom qt;`).
 * Costruisce il grafo topologico di tutti i sentieri escursionistici (`path`, `footway`, `track`, `steps`, `via_ferrata`, ecc.)
 * presenti sulla mappa nell'area del Tour e calcola il tracciato esatto lungo i sentieri reali.
 */
interface TrailGraphNode {
  id: number;
  lat: number;
  lng: number;
  edges: { to: number; cost: number }[];
}

const buildAndRouteOsmTrailGraph = async (
  waypoints: TourWaypoint[]
): Promise<{
  routedCoords: { lat: number; lng: number }[];
  snappedWaypoints: { lat: number; lng: number }[];
} | null> => {
  if (waypoints.length < 2) return null;

  await ensureTrailNetworkCacheLoaded();

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const w of waypoints) {
    if (w.lat < minLat) minLat = w.lat;
    if (w.lat > maxLat) maxLat = w.lat;
    if (w.lng < minLng) minLng = w.lng;
    if (w.lng > maxLng) maxLng = w.lng;
  }

  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;
  // Evita query Overpass eccessivamente vaste (> ~45 km)
  if (latSpan > 0.42 || lngSpan > 0.55) return null;

  const padLat = Math.max(0.016, Math.min(0.048, latSpan * 0.45 + 0.014));
  const padLng = Math.max(0.022, Math.min(0.065, lngSpan * 0.45 + 0.018));

  const reqSouth = minLat - padLat;
  const reqWest = minLng - padLng;
  const reqNorth = maxLat + padLat;
  const reqEast = maxLng + padLng;

  try {
    // 1. Verifica se la rete sentieristica dell'area è già in cache (in-memory o IndexedDB offline)
    const now = Date.now();
    const isOfflineNow = !isOnline();
    let elements: any[] = [];
    const cached = trailNetworkCache.find(
      c =>
        (isOfflineNow || now - c.timestamp < 30 * 60 * 1000) &&
        c.south <= minLat - 0.004 &&
        c.west <= minLng - 0.005 &&
        c.north >= maxLat + 0.004 &&
        c.east >= maxLng + 0.005
    );

    if (cached) {
      elements = cached.elements;
    } else if (isOfflineNow) {
      elements = getCachedTrailElementsForBounds(minLat, minLng, maxLat, maxLng);
    } else {
      const south = reqSouth.toFixed(5);
      const west = reqWest.toFixed(5);
      const north = reqNorth.toFixed(5);
      const east = reqEast.toFixed(5);

      const query = `
        [out:json][timeout:18];
        (
          way["highway"~"^(path|footway|track|steps|bridleway|via_ferrata|cycleway|pedestrian|service|unclassified|tertiary|secondary|residential|living_street)$"](${south},${west},${north},${east});
        );
        out body geom qt;
      `;

      let data = await fetchTrailOverpassData(query);
      if (!data || !Array.isArray(data.elements) || data.elements.length === 0) {
        try {
          data = await fetchOverpassData(query);
        } catch {
          data = null;
        }
      }

      elements = Array.isArray(data?.elements) ? data.elements : [];
      if (elements.length > 0) {
        saveTrailElementsToCache(reqSouth, reqWest, reqNorth, reqEast, elements);
      } else {
        elements = getCachedTrailElementsForBounds(minLat, minLng, maxLat, maxLng);
      }
    }

    if (elements.length === 0) return null;

    const nodes: TrailGraphNode[] = [];
    const coordToNodeId = new Map<string, number>();

    const getOrCreateNode = (lat: number, lng: number): number => {
      // Precisione ~1.1m per fondere i nodi di incrocio condivisi tra sentieri OSM
      const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
      const existing = coordToNodeId.get(key);
      if (existing !== undefined) return existing;
      const id = nodes.length;
      nodes.push({ id, lat, lng, edges: [] });
      coordToNodeId.set(key, id);
      return id;
    };

    const addEdge = (u: number, v: number, cost: number) => {
      if (u === v) return;
      const nodeU = nodes[u];
      const nodeV = nodes[v];
      const existingU = nodeU.edges.find(e => e.to === v);
      if (existingU) {
        if (cost < existingU.cost) existingU.cost = cost;
      } else {
        nodeU.edges.push({ to: v, cost });
      }
      const existingV = nodeV.edges.find(e => e.to === u);
      if (existingV) {
        if (cost < existingV.cost) existingV.cost = cost;
      } else {
        nodeV.edges.push({ to: u, cost });
      }
    };

    // Peso fortemente preferenziale per i sentieri escursionistici (arancioni tratteggiati/continui sulla mappa)
    const getHighwayPreferenceFactor = (hw: string, sac?: string): number => {
      if (hw === 'path' || hw === 'footway' || hw === 'steps' || hw === 'bridleway' || hw === 'via_ferrata') {
        if (sac && (sac.includes('mountain_hiking') || sac.includes('hiking') || sac.includes('alpine_hiking'))) {
          return 0.72;
        }
        return 0.78;
      }
      if (hw === 'track') return 0.90;
      if (hw === 'pedestrian' || hw === 'cycleway') return 1.05;
      if (hw === 'service' || hw === 'unclassified' || hw === 'living_street') return 1.25;
      return 1.55; // Strade asfaltate usate solo se non esiste alcun sentiero alternativo
    };

    for (const el of elements) {
      if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
      const hw = String(el.tags?.highway || 'path');
      const sac = el.tags?.sac_scale ? String(el.tags.sac_scale) : undefined;
      const factor = getHighwayPreferenceFactor(hw, sac);

      let prevNodeId: number | null = null;
      for (let i = 0; i < el.geometry.length; i++) {
        const pt = el.geometry[i];
        const lat = Number(pt.lat);
        const lng = Number(pt.lon);
        if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

        // Registra SEMPRE il vertice OSM reale così tutti gli incroci tra way condividono lo stesso ID
        const curNodeId = getOrCreateNode(lat, lng);

        if (prevNodeId !== null && prevNodeId !== curNodeId) {
          const prevNode = nodes[prevNodeId];
          const segKm = distKmFast(prevNode.lat, prevNode.lng, lat, lng);
          // Suddivide segmenti lunghi (> 30m) inserendo nodi intermedi tra prevNodeId e curNodeId
          if (segKm > 0.030) {
            const subSteps = Math.min(16, Math.ceil(segKm / 0.024));
            let lastId = prevNodeId;
            const stepCost = Math.max(0.0003, (segKm / subSteps) * factor);
            for (let s = 1; s < subSteps; s++) {
              const t = s / subSteps;
              const iLat = prevNode.lat + (lat - prevNode.lat) * t;
              const iLng = prevNode.lng + (lng - prevNode.lng) * t;
              const midId = getOrCreateNode(iLat, iLng);
              addEdge(lastId, midId, stepCost);
              lastId = midId;
            }
            addEdge(lastId, curNodeId, stepCost);
          } else {
            addEdge(prevNodeId, curNodeId, Math.max(0.0003, segKm * factor));
          }
        }

        prevNodeId = curNodeId;
      }
    }

    if (nodes.length < 4) return null;

    // Griglia spaziale per chiudere micro-gap topologici tra bivi di sentieri OSM adiacenti
    const cellSize = 0.001; // ~100m
    const spatialGrid = new Map<string, number[]>();
    for (let i = 0; i < nodes.length; i++) {
      const gx = Math.floor(nodes[i].lng / cellSize);
      const gy = Math.floor(nodes[i].lat / cellSize);
      const gKey = `${gx},${gy}`;
      const bucket = spatialGrid.get(gKey);
      if (bucket) bucket.push(i);
      else spatialGrid.set(gKey, [i]);
    }

    for (let i = 0; i < nodes.length; i++) {
      const nA = nodes[i];
      const gx = Math.floor(nA.lng / cellSize);
      const gy = Math.floor(nA.lat / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const bucket = spatialGrid.get(`${gx + dx},${gy + dy}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const nB = nodes[j];
            const dKm = distKmFast(nA.lat, nA.lng, nB.lat, nB.lng);
            if (dKm <= 0.065) {
              // Bivio ravvicinato / intersezione sentieri
              addEdge(i, j, dKm * 1.6);
            } else if (dKm <= 0.18 && (nA.edges.length <= 1 || nB.edges.length <= 1)) {
              // Raccordo tra fine sentiero e traccia vicina in quota
              addEdge(i, j, dKm * 4.5);
            }
          }
        }
      }
    }

    // Calcola le componenti connesse (Union-Find) per evitare di agganciarsi a frammenti isolati (es. vialetto di 15m di una baita)
    const compParent = new Int32Array(nodes.length);
    const compSize = new Int32Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
      compParent[i] = i;
      compSize[i] = 1;
    }
    const findComp = (x: number): number => {
      let root = x;
      while (root !== compParent[root]) root = compParent[root];
      let curr = x;
      while (curr !== root) {
        const nxt = compParent[curr];
        compParent[curr] = root;
        curr = nxt;
      }
      return root;
    };
    const unionComp = (a: number, b: number) => {
      const rA = findComp(a);
      const rB = findComp(b);
      if (rA === rB) return;
      if (compSize[rA] < compSize[rB]) {
        compParent[rA] = rB;
        compSize[rB] += compSize[rA];
      } else {
        compParent[rB] = rA;
        compSize[rA] += compSize[rB];
      }
    };
    for (let i = 0; i < nodes.length; i++) {
      for (const e of nodes[i].edges) {
        if (e.to > i) unionComp(i, e.to);
      }
    }

    // Trova il nodo sentiero più vicino per ciascun waypoint (preferendo la rete principale rispetto a micro-segmenti isolati)
    const findNearestTrailNode = (lat: number, lng: number): { nodeId: number; distKm: number } => {
      let bestMainId = -1;
      let bestMainDist = Infinity;
      let bestAnyId = 0;
      let bestAnyDist = Infinity;

      for (let i = 0; i < nodes.length; i++) {
        const d = distKmFast(lat, lng, nodes[i].lat, nodes[i].lng);
        if (d < bestAnyDist) {
          bestAnyDist = d;
          bestAnyId = i;
        }
        if (compSize[findComp(i)] >= 8 && d < bestMainDist) {
          bestMainDist = d;
          bestMainId = i;
        }
      }

      // Usa il nodo della rete sentieristica principale se si trova entro 120m dal frammento più vicino
      if (bestMainId !== -1 && bestMainDist <= bestAnyDist + 0.12) {
        return { nodeId: bestMainId, distKm: bestMainDist };
      }
      return { nodeId: bestAnyId, distKm: bestAnyDist };
    };

    const snappedWaypoints = waypoints.map(wp => {
      const snap = findNearestTrailNode(wp.lat, wp.lng);
      if (snap.distKm <= 0.55) {
        return { lat: nodes[snap.nodeId].lat, lng: nodes[snap.nodeId].lng };
      }
      return { lat: wp.lat, lng: wp.lng };
    });

    // Coda di priorità Min-Heap veloce per A* sul grafo dei sentieri
    const runAStar = (startId: number, goalId: number): number[] | null => {
      if (startId === goalId) return [startId];
      const N = nodes.length;
      const gScore = new Float64Array(N);
      gScore.fill(Infinity);
      const cameFrom = new Int32Array(N);
      cameFrom.fill(-1);
      const closed = new Uint8Array(N);

      const goalLat = nodes[goalId].lat;
      const goalLng = nodes[goalId].lng;

      const heapNodes: number[] = [];
      const heapPriorities: number[] = [];

      const heapPush = (node: number, priority: number) => {
        heapNodes.push(node);
        heapPriorities.push(priority);
        let idx = heapNodes.length - 1;
        while (idx > 0) {
          const parent = (idx - 1) >> 1;
          if (heapPriorities[parent] <= heapPriorities[idx]) break;
          const tmpN = heapNodes[parent];
          heapNodes[parent] = heapNodes[idx];
          heapNodes[idx] = tmpN;
          const tmpP = heapPriorities[parent];
          heapPriorities[parent] = heapPriorities[idx];
          heapPriorities[idx] = tmpP;
          idx = parent;
        }
      };

      const heapPop = (): number | undefined => {
        if (heapNodes.length === 0) return undefined;
        const top = heapNodes[0];
        const lastN = heapNodes.pop()!;
        const lastP = heapPriorities.pop()!;
        if (heapNodes.length > 0) {
          heapNodes[0] = lastN;
          heapPriorities[0] = lastP;
          let idx = 0;
          const len = heapNodes.length;
          while (true) {
            const left = (idx << 1) + 1;
            const right = left + 1;
            let smallest = idx;
            if (left < len && heapPriorities[left] < heapPriorities[smallest]) smallest = left;
            if (right < len && heapPriorities[right] < heapPriorities[smallest]) smallest = right;
            if (smallest === idx) break;
            const tmpN = heapNodes[smallest];
            heapNodes[smallest] = heapNodes[idx];
            heapNodes[idx] = tmpN;
            const tmpP = heapPriorities[smallest];
            heapPriorities[smallest] = heapPriorities[idx];
            heapPriorities[idx] = tmpP;
            idx = smallest;
          }
        }
        return top;
      };

      gScore[startId] = 0;
      const hStart = distKmFast(nodes[startId].lat, nodes[startId].lng, goalLat, goalLng) * 0.7;
      heapPush(startId, hStart);

      while (heapNodes.length > 0) {
        const curr = heapPop()!;
        if (curr === goalId) {
          const path: number[] = [];
          let cur = goalId;
          while (cur !== -1) {
            path.push(cur);
            cur = cameFrom[cur];
          }
          path.reverse();
          return path;
        }
        if (closed[curr]) continue;
        closed[curr] = 1;

        const curG = gScore[curr];
        const edges = nodes[curr].edges;
        for (let i = 0; i < edges.length; i++) {
          const edge = edges[i];
          const neighbor = edge.to;
          if (closed[neighbor]) continue;
          const tentativeG = curG + edge.cost;
          if (tentativeG < gScore[neighbor]) {
            cameFrom[neighbor] = curr;
            gScore[neighbor] = tentativeG;
            const h = distKmFast(nodes[neighbor].lat, nodes[neighbor].lng, goalLat, goalLng) * 0.7;
            heapPush(neighbor, tentativeG + h);
          }
        }
      }

      return null;
    };

    let wideBridgesAdded = false;
    const ensureWideAlpineBridges = () => {
      if (wideBridgesAdded) return;
      wideBridgesAdded = true;
      // Collega componenti disconnesse / passi alpini fino a ~750m con penalità alta (così il percorso segue i sentieri ovunque possibile)
      for (let i = 0; i < nodes.length; i++) {
        const nA = nodes[i];
        const gx = Math.floor(nA.lng / cellSize);
        const gy = Math.floor(nA.lat / cellSize);
        for (let dx = -7; dx <= 7; dx++) {
          for (let dy = -7; dy <= 7; dy++) {
            const bucket = spatialGrid.get(`${gx + dx},${gy + dy}`);
            if (!bucket) continue;
            for (const j of bucket) {
              if (j <= i) continue;
              if (findComp(i) === findComp(j) && dKmQuick(nA, nodes[j]) > 0.14) continue;
              const nB = nodes[j];
              const dKm = distKmFast(nA.lat, nA.lng, nB.lat, nB.lng);
              if (dKm > 0.065 && dKm <= 0.75) {
                addEdge(i, j, dKm * 8.5);
                unionComp(i, j);
              }
            }
          }
        }
      }
    };

    function dKmQuick(a: TrailGraphNode, b: TrailGraphNode): number {
      return Math.abs(a.lat - b.lat) * 111 + Math.abs(a.lng - b.lng) * 78;
    }

    const fullCoords: { lat: number; lng: number }[] = [];

    for (let w = 0; w < waypoints.length - 1; w++) {
      const wpA = waypoints[w];
      const wpB = waypoints[w + 1];
      const snapA = findNearestTrailNode(wpA.lat, wpA.lng);
      const snapB = findNearestTrailNode(wpB.lat, wpB.lng);

      if (w === 0) {
        fullCoords.push({ lat: wpA.lat, lng: wpA.lng });
      }

      if (findComp(snapA.nodeId) !== findComp(snapB.nodeId)) {
        ensureWideAlpineBridges();
      }

      let nodePath =
        snapA.distKm <= 1.8 && snapB.distKm <= 1.8
          ? runAStar(snapA.nodeId, snapB.nodeId)
          : null;

      if (!nodePath && snapA.distKm <= 1.8 && snapB.distKm <= 1.8) {
        ensureWideAlpineBridges();
        nodePath = runAStar(snapA.nodeId, snapB.nodeId);
      }

      if (nodePath && nodePath.length >= 2) {
        for (const nid of nodePath) {
          const n = nodes[nid];
          const prev = fullCoords[fullCoords.length - 1];
          if (!prev || distKmFast(prev.lat, prev.lng, n.lat, n.lng) > 0.0015) {
            fullCoords.push({ lat: n.lat, lng: n.lng });
          }
        }
        const last = fullCoords[fullCoords.length - 1];
        if (!last || distKmFast(last.lat, last.lng, wpB.lat, wpB.lng) > 0.002) {
          fullCoords.push({ lat: wpB.lat, lng: wpB.lng });
        }
      } else {
        return { routedCoords: [], snappedWaypoints };
      }
    }

    return {
      routedCoords: fullCoords.length >= 3 ? fullCoords : [],
      snappedWaypoints,
    };
  } catch (err) {
    console.warn("OSM Trail Graph routing fallback:", err);
    return null;
  }
};

/**
 * Calcola un itinerario escursionistico multi-tappa seguendo i sentieri OSM reali:
 * 1. Grafo Sentieri OSM Overpass (usa esattamente i sentieri `path`/`footway`/`track`/`via_ferrata` disegnati sulla mappa)
 * 2. BRouter Alpino (`brouter.m11n.de` profilo `hiking-Alpine-SAC6` / `brouter.de` profilo `trekking`)
 * 3. OpenStreetMap Foot Router (`routed-foot`)
 * e risolve il profilo altimetrico completo DEM + statistiche CAI/Munter per l'intero tour e per singola tratta.
 */
export const computeHikingTourRoute = async (
  waypoints: TourWaypoint[],
  closeLoop: boolean = false,
  profile: TrailProfile = 'hike',
  /** Andatura: moltiplica i tempi (1 = normale DIN/CAI, 1.25 = lenta, 0.8 = veloce) */
  pace: number = 1
): Promise<ComputedTourRoute | null> => {
  if (!waypoints || waypoints.length < 2) return null;

  const effectiveWaypoints: TourWaypoint[] =
    closeLoop && waypoints.length >= 2
      ? [...waypoints, { ...waypoints[0], id: `${waypoints[0].id}-loop-return`, name: `${waypoints[0].name} (Rientro)` }]
      : [...waypoints];

  let rawCoords3D: { lat: number; lng: number; ele?: number }[] = [];
  let routingSource: RoutingSource = 'direct_trail';
  let gapLegs = 0;

  // 0. Rete dei sentieri nel telefono (file «Rete sentieri» del Centro Mappe): funziona senza rete,
  //    in pochi millisecondi, e dà salita, discesa e tempi esatti. Se una tappa è lontana dai sentieri
  //    si provano i router in rete; senza rete quel tratto resta in linea retta (vedi passo 3).
  let graphLegs: (RouteResult | null)[] | null = null;
  try {
    const g = await routeOnTrailGraph(effectiveWaypoints.map(w => [w.lat, w.lng] as [number, number]), profile);
    if (g) graphLegs = g.legs;
  } catch (err) {
    console.warn('Rete dei sentieri non usata:', err);
  }
  // Tratti in linea retta scelti apposta: punti ogni ~20 m (per le quote del profilo); salita, discesa e
  // tempo si calcolano poi dalle quote del rilievo, come per un tratto disegnato a mano
  const legCount = effectiveWaypoints.length - 1;
  const isStraight = (i: number) => !!effectiveWaypoints[i + 1]?.straight;
  const anyStraight = Array.from({ length: legCount }, (_, i) => isStraight(i)).some(Boolean);
  const straightLeg = (a: TourWaypoint, b: TourWaypoint): RouteResult => {
    const path: [number, number][] = [[a.lat, a.lng], ...legVia(a, b), [b.lat, b.lng]];
    const coords: [number, number][] = [[a.lat, a.lng]];
    let lengthM = 0;
    for (let s = 1; s < path.length; s++) {
      const [la, lo] = path[s - 1], [lb, lob] = path[s];
      const segM = distKmFast(la, lo, lb, lob) * 1000;
      lengthM += segM;
      const steps = Math.max(1, Math.min(200, Math.ceil(segM / 20)));
      for (let k = 1; k <= steps; k++) coords.push([la + ((lb - la) * k) / steps, lo + ((lob - lo) * k) / steps]);
    }
    return { coords, lengthM, upM: 0, downM: 0, seconds: 0, parts: [] };
  };
  if (anyStraight) {
    graphLegs = Array.from({ length: legCount }, (_, i) =>
      isStraight(i) ? straightLeg(effectiveWaypoints[i], effectiveWaypoints[i + 1]) : graphLegs?.[i] ?? null
    );
  }
  const graphComplete = !!graphLegs && graphLegs.every(Boolean);
  /** Dal punto toccato al sentiero, andata e arrivo di ogni tratto: metri in linea retta */
  const offTrail = (leg: RouteResult, i: number) => {
    const a = effectiveWaypoints[i], b = effectiveWaypoints[i + 1], s = leg.coords[0], e = leg.coords[leg.coords.length - 1];
    return isStraight(i) || !s ? [0, 0] : [distKmFast(a.lat, a.lng, s[0], s[1]) * 1000, distKmFast(e[0], e[1], b.lat, b.lng) * 1000];
  };
  const offLegs = graphLegs?.map((leg, i) => (leg ? offTrail(leg, i) : [0, 0])) ?? [];
  // Linee da disegnare: continue sui sentieri, tratteggiate dove si va dritti
  const drawn: ComputedTourRoute['drawn'] = graphLegs?.flatMap((leg, i) => {
    const a: [number, number] = [effectiveWaypoints[i].lat, effectiveWaypoints[i].lng], b: [number, number] = [effectiveWaypoints[i + 1].lat, effectiveWaypoints[i + 1].lng];
    if (!leg) return [{ coords: [a, b], dashed: true }];
    if (isStraight(i)) return [{ coords: leg.coords, dashed: !legVia(effectiveWaypoints[i], effectiveWaypoints[i + 1]).length }];
    const [from, to] = offLegs[i].map(m => m > 25), path = leg.coords;
    if (!path.length) return [{ coords: [a, b], dashed: true }];
    return [
      ...(from ? [{ coords: [a, path[0]], dashed: true }] : []),
      { coords: [...(from ? [] : [a]), ...path, ...(to ? [] : [b])], dashed: false },
      ...(to ? [{ coords: [path[path.length - 1], b], dashed: true }] : []),
    ];
  });
  /** Dove cade ogni tappa in rawCoords3D: cercandola per vicinanza, un percorso che ripassa lì vicino la metteva nel posto sbagliato */
  let stopAt: number[] | null = null;
  if (graphComplete) {
    stopAt = [0];
    gapLegs = offLegs.filter(m => Math.max(...m) > NEAR_TRAIL_M).length;
    // La linea parte e arriva sulle tappe toccate: dal punto toccato al sentiero più vicino si va dritti
    graphLegs!.forEach((leg, i) => {
      const a = effectiveWaypoints[i], b = effectiveWaypoints[i + 1];
      leg!.coords = [[a.lat, a.lng], ...leg!.coords, [b.lat, b.lng]];
    });
    for (const leg of graphLegs!) {
      for (const [lat, lng] of leg!.coords) {
        const last = rawCoords3D[rawCoords3D.length - 1];
        if (last && Math.abs(last.lat - lat) < 1e-7 && Math.abs(last.lng - lng) < 1e-7) continue;
        // Una quota almeno ogni 25 m (il passo del rilievo): sui tratti dritti i vertici sono radi e la salita in mezzo si perdeva
        const steps = last ? Math.max(1, Math.ceil((distKmFast(last.lat, last.lng, lat, lng) * 1000) / 25)) : 1;
        for (let k = 1; k < steps; k++) rawCoords3D.push({ lat: last.lat + ((lat - last.lat) * k) / steps, lng: last.lng + ((lng - last.lng) * k) / steps });
        rawCoords3D.push({ lat, lng });
      }
      stopAt.push(rawCoords3D.length - 1);
    }
    routingSource = 'offline_trails';
  }

  // 1. Esecuzione parallela ultra-rapida (~100-180ms) dei router sui sentieri OSM:
  //    - OpenStreetMap Foot Router (`routed-foot`: indicizza tutti i `path`, `footway`, `track`, `steps`, `bridleway`)
  //    - BRouter Trail Router (`brouter.de` profilo `shortest` e `trekking`: include anche le quote DEM 3D native)
  const lonLatsPipe = effectiveWaypoints
    .map(w => `${w.lng.toFixed(6)},${w.lat.toFixed(6)}`)
    .join('|');
  const osrmSemi = effectiveWaypoints
    .map(w => `${w.lng.toFixed(6)},${w.lat.toFixed(6)}`)
    .join(';');

  const fetchBrouterProfile = async (base: string, profile: string): Promise<number[][] | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const url = `${base}?lonlats=${lonLatsPipe}&profile=${profile}&alternativeidx=0&format=geojson`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const geo = await res.json();
      const coords = geo?.features?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length > effectiveWaypoints.length * 2) {
        return coords;
      }
      return null;
    } catch {
      clearTimeout(timer);
      return null;
    }
  };

  const fetchOsrmFoot = async (): Promise<number[][] | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${osrmSemi}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json();
      const coords = data?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length > effectiveWaypoints.length * 2) {
        return coords;
      }
      return null;
    } catch {
      clearTimeout(timer);
      return null;
    }
  };

  const isOfflineNow = !isOnline();
  // Con tratti in linea retta i router in rete non servono: non saprebbero rispettarli
  const [brouterShortest, osrmFoot, brouterTrekking] = isOfflineNow || graphComplete || anyStraight
    ? [null, null, null]
    : await Promise.all([
        fetchBrouterProfile('https://brouter.de/brouter', 'shortest'),
        fetchOsrmFoot(),
        fetchBrouterProfile('https://brouter.de/brouter', 'trekking'),
      ]);

  const computePathLengthKm = (coords: number[][]): number => {
    let d = 0;
    for (let i = 1; i < coords.length; i++) {
      d += distKmFast(Number(coords[i - 1][1]), Number(coords[i - 1][0]), Number(coords[i][1]), Number(coords[i][0]));
    }
    return d;
  };

  if (brouterShortest && osrmFoot) {
    const dBr = computePathLengthKm(brouterShortest);
    const dOsrm = computePathLengthKm(osrmFoot);
    // Se BRouter `shortest` segue lo stesso sentiero di `routed-foot` (entro 15% di lunghezza), usiamo BRouter perché include già le quote DEM 3D su ogni punto
    if (dBr <= dOsrm * 1.15) {
      rawCoords3D = brouterShortest.map((c: number[]) => ({
        lng: Number(c[0]),
        lat: Number(c[1]),
        ele: typeof c[2] === 'number' && !Number.isNaN(c[2]) ? Number(c[2]) : undefined,
      }));
      routingSource = 'brouter_hiking';
    } else {
      rawCoords3D = osrmFoot.map((c: number[]) => ({
        lng: Number(c[0]),
        lat: Number(c[1]),
      }));
      routingSource = 'osm_foot';
    }
  } else if (osrmFoot) {
    rawCoords3D = osrmFoot.map((c: number[]) => ({
      lng: Number(c[0]),
      lat: Number(c[1]),
    }));
    routingSource = 'osm_foot';
  } else if (brouterShortest) {
    rawCoords3D = brouterShortest.map((c: number[]) => ({
      lng: Number(c[0]),
      lat: Number(c[1]),
      ele: typeof c[2] === 'number' && !Number.isNaN(c[2]) ? Number(c[2]) : undefined,
    }));
    routingSource = 'brouter_hiking';
  } else if (brouterTrekking) {
    rawCoords3D = brouterTrekking.map((c: number[]) => ({
      lng: Number(c[0]),
      lat: Number(c[1]),
      ele: typeof c[2] === 'number' && !Number.isNaN(c[2]) ? Number(c[2]) : undefined,
    }));
    routingSource = 'brouter_hiking';
  }

  // 2. Fallback Grafo Sentieri OSM Overpass (o Cache Offline in IndexedDB per vie ferrate / aree scaricate)
  if (rawCoords3D.length < 2 && !graphLegs) {
    const osmGraphResult = await buildAndRouteOsmTrailGraph(effectiveWaypoints);
    if (osmGraphResult && osmGraphResult.routedCoords.length >= 3) {
      rawCoords3D = osmGraphResult.routedCoords.map(pt => ({
        lat: pt.lat,
        lng: pt.lng,
      }));
      routingSource = 'osm_foot';
    }
  }

  // 3. Fallback offline / alta quota fuori rete: interpolazione progressiva tra le tappe
  if (rawCoords3D.length < 2) {
    routingSource = graphLegs?.some(Boolean) ? 'offline_trails' : 'direct_trail';
    gapLegs = graphLegs ? graphLegs.filter(l => !l).length : effectiveWaypoints.length - 1;
    stopAt = [];
    for (let i = 0; i < effectiveWaypoints.length - 1; i++) {
      stopAt.push(rawCoords3D.length);
      const a = effectiveWaypoints[i];
      const b = effectiveWaypoints[i + 1];
      const graphLeg = graphLegs?.[i];
      if (graphLeg) {
        // tratto trovato sui sentieri: l'ultimo punto lo aggiunge il tratto successivo
        rawCoords3D.push({ lat: a.lat, lng: a.lng, ele: a.altitude ?? undefined });
        for (const [lat, lng] of graphLeg.coords) rawCoords3D.push({ lat, lng });
        continue;
      }
      const dKm = distKmFast(a.lat, a.lng, b.lat, b.lng);
      const steps = Math.max(8, Math.min(40, Math.ceil(dKm * 12)));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        rawCoords3D.push({
          lat: a.lat + (b.lat - a.lat) * t,
          lng: a.lng + (b.lng - a.lng) * t, // la quota la dà il rilievo (passo 5): in linea retta tra due tappe sarebbe inventata
        });
      }
    }
    const lastW = effectiveWaypoints[effectiveWaypoints.length - 1];
    rawCoords3D.push({
      lat: lastW.lat,
      lng: lastW.lng,
      ele: lastW.altitude ?? undefined,
    });
    stopAt.push(rawCoords3D.length - 1);
  }

  // Sfoltimento: con 420 punti (prima della 1.9.13) un giro di 20 km aveva una quota ogni 50 m e la salita non tornava
  // Oltre i 30 km (giri di più giorni) i punti crescono con la strada: fermi a 1600 si tornava a una quota ogni 60-80 m
  const rawKm = rawCoords3D.reduce((s, p, i) => s + (i ? distKmFast(rawCoords3D[i - 1].lat, rawCoords3D[i - 1].lng, p.lat, p.lng) : 0), 0);
  const maxPts = Math.round(Math.min(8000, Math.max(1600, rawKm * 53)));
  const step = rawCoords3D.length > maxPts ? Math.ceil(rawCoords3D.length / maxPts) : 1;
  const stopSet = new Set(stopAt ?? []), sampledAt = new Map<number, number>();
  const sampledCoords = rawCoords3D.filter((_, idx) => {
    const keep = idx === 0 || idx === rawCoords3D.length - 1 || idx % step === 0 || stopSet.has(idx);
    if (keep) sampledAt.set(idx, sampledAt.size);
    return keep;
  });

  // 5. Quote dal rilievo (telefono o rete), poi Open-Meteo dove manca. Riempie solo i punti senza quota (BRouter le dà già).
  const noEle = sampledCoords.filter(p => p.ele === undefined);
  (await fetchAltitudes(noEle, profileDemZoom())).forEach((e, i) => { if (e !== null) noEle[i].ele = e; });

  // Tutte le quote dal rilievo: più sotto si tolgono i salti finti sotto le pareti e si mettono le cime ufficiali
  const allGround = noEle.length === sampledCoords.length && sampledCoords.every(p => p.ele !== undefined);
  const known3D: SummitUpdate[] = [];

  // Ancora le quote note delle tappe (es. Bivacco o Cima con quota nota) sul vertice più vicino
  const waypointVertexIndices: number[] = [];
  let searchStart = 0;
  for (let w = 0; w < effectiveWaypoints.length; w++) {
    const wp = effectiveWaypoints[w];
    let bestIdx = searchStart;
    let bestDist = Infinity;
    if (stopAt) bestIdx = sampledAt.get(stopAt[w])!;
    else for (let i = searchStart; i < sampledCoords.length; i++) {
      const d = distKmFast(wp.lat, wp.lng, sampledCoords[i].lat, sampledCoords[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
      // Primo passaggio vicino alla tappa: ci si ferma lì. Prima si cercava il più vicino fino in fondo e su un
      // anello la tappa finiva su un passaggio successivo: i tratti in mezzo sparivano dal dislivello.
      if (bestDist < 0.05 && d > bestDist + 0.3) break;
    }
    waypointVertexIndices.push(bestIdx);
    searchStart = bestIdx;

    if (wp.altitude && wp.altitude > 0) {
      if (allGround) known3D.push({ index: bestIdx, newEle: Math.round(wp.altitude) });
      else sampledCoords[bestIdx].ele = Math.round(wp.altitude);
    }
  }
  if (allGround) {
    let km = 0;
    const line = sampledCoords.map((p, i) => ({ lat: p.lat, lng: p.lng, ele: p.ele!, dist: i ? (km += distKmFast(sampledCoords[i - 1].lat, sampledCoords[i - 1].lng, p.lat, p.lng)) : 0 }));
    calmGround(line.map(p => p.ele), line.map(p => p.dist)).forEach((ele, i) => { line[i].ele = ele; });
    const peaks = await namesInBox(['peak'], boxAround(line)).catch(() => []);
    applySummits(line, [...known3D, ...summitsOnLine(line, peaks).filter(u => !known3D.some(k => k.index === u.index))])
      .points.forEach((p, i) => { sampledCoords[i].ele = p.ele; });
  }

  // 6. Punti ancora senza quota: tra due quote note si va in linea retta, in testa e in coda vale la più vicina.
  //    Se un pezzo lungo resta senza quote il profilo non è credibile: si dice (profileUnknown) invece di mostrare numeri.
  const known = sampledCoords.flatMap((p, i) => (p.ele === undefined ? [] : [i]));
  const longestGap = [...known, sampledCoords.length].reduce((max, at, i) => Math.max(max, at - (i ? known[i - 1] : -1) - 1), 0);
  const profileUnknown = longestGap > Math.max(3, sampledCoords.length * 0.05);
  for (let i = 0, k = 0; i < sampledCoords.length; i++) {
    while (k < known.length && known[k] < i) k++;
    if (sampledCoords[i].ele !== undefined) continue;
    const b = known[k], a = known[k - 1];
    const ea = a === undefined ? sampledCoords[b]?.ele : sampledCoords[a].ele, eb = b === undefined ? ea : sampledCoords[b].ele;
    sampledCoords[i].ele = ea === undefined || eb === undefined ? 0 : Math.round(ea + (eb - ea) * (a === undefined || b === undefined ? 0 : (i - a) / (b - a)));
  }

  // 7. Costruzione array TrackPoint, latlngs e calcolo statistiche complessive e per singola tratta
  const points: { lat: number; lng: number; ele: number; dist: number }[] = [];
  const latlngs: [number, number][] = [];
  let totalDist = 0;
  let gain = 0;
  let loss = 0;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let maxGrade = 0;
  let gradeSum = 0;
  let gradeCount = 0;

  for (let i = 0; i < sampledCoords.length; i++) {
    const c = sampledCoords[i];
    const ele = Math.round(c.ele ?? 0);
    latlngs.push([c.lat, c.lng]);

    if (i > 0) {
      const prev = points[i - 1];
      // Se il percorso proviene da interpolazione diretta in linea d'aria, applica fattore tortuosità sentiero 1.18x
      const rawStepKm = distKmFast(prev.lat, prev.lng, c.lat, c.lng);
      const stepKm = routingSource === 'direct_trail' ? rawStepKm * 1.18 : rawStepKm;
      totalDist += stepKm;

      const dEle = ele - prev.ele;

      if (stepKm > 0.008) {
        const g = Math.abs((dEle / (stepKm * 1000)) * 100);
        if (g < 85) {
          if (g > maxGrade) maxGrade = g;
          gradeSum += g;
          gradeCount++;
        }
      }
    }

    if (ele < minEle) minEle = ele;
    if (ele > maxEle) maxEle = ele;

    points.push({
      lat: c.lat,
      lng: c.lng,
      ele,
      dist: totalDist,
    });
  }

  const pointEles = points.map(p => p.ele), pointDists = points.map(p => p.dist);
  { const c = climbAlong(pointEles, pointDists); gain = c.up; loss = c.down; }
  const climbOfLeg = climbBetween(pointEles, pointDists);

  // Calcolo statistiche per singola tappa (Leg)
  const legs: TourLegSummary[] = [];
  for (let w = 0; w < effectiveWaypoints.length - 1; w++) {
    const idxA = waypointVertexIndices[w] ?? 0;
    const idxB = waypointVertexIndices[w + 1] ?? points.length - 1;
    const legClimb = climbOfLeg(pointDists[idxA], pointDists[idxB]);
    const legGain = legClimb.up;
    const legLoss = legClimb.down;
    const legDistKm = Math.max(0.05, (points[idxB]?.dist ?? 0) - (points[idxA]?.dist ?? 0));
    // Formula Munter / CAI per singola tratta
    const horizH = legDistKm / 4.0;
    const vertH = legGain / 350.0 + legLoss / 550.0;
    const legHours = Math.max(horizH, vertH) + 0.5 * Math.min(horizH, vertH);

    legs.push({
      fromName: effectiveWaypoints[w].name,
      toName: effectiveWaypoints[w + 1].name,
      distanceKm: Number(legDistKm.toFixed(2)),
      elevationGain: Math.round(legGain),
      elevationLoss: Math.round(legLoss),
      durationMinutes: Math.max(1, Math.round(legHours * 60 * pace)),
    });
  }

  // Con la rete dei sentieri: lunghezza e tempi dai tratti. Salita e discesa no: ogni pezzetto porta con sé i piccoli su
  // e giù del rilievo e la somma dava in media il 12% di errore. Restano solo se mancano le quote del rilievo.
  if (graphComplete && graphLegs!.length === legs.length) {
    if (profileUnknown) gain = loss = 0;
    graphLegs!.forEach((g, i) => {
      if (isStraight(i)) {
        // linea retta: valori dalle quote del rilievo (già in legs[i]), lunghezza esatta
        legs[i] = { ...legs[i], distanceKm: Number((g!.lengthM / 1000).toFixed(2)) };
        if (profileUnknown) { gain += legs[i].elevationGain; loss += legs[i].elevationLoss; }
        return;
      }
      if (profileUnknown) { gain += g!.upM; loss += g!.downM; }
      const off = offLegs[i][0] + offLegs[i][1]; // pezzi fuori sentiero: contano anche loro
      legs[i] = {
        ...legs[i],
        distanceKm: Number(((g!.lengthM + off) / 1000).toFixed(2)),
        ...(profileUnknown ? { elevationGain: Math.round(g!.upM), elevationLoss: Math.round(g!.downM) } : {}),
        durationMinutes: Math.max(1, Math.round(((off > 50 ? walkSeconds(g!.lengthM + off, legs[i].elevationGain, legs[i].elevationLoss) : g!.seconds) / 60) * pace)),
      };
    });
    totalDist = graphLegs!.reduce((acc, g, i) => acc + (g!.lengthM + offLegs[i][0] + offLegs[i][1]) / 1000, 0);
  }
  // Tratti della rete dei sentieri sul km del profilo (scalati sulla lunghezza disegnata di ogni tappa)
  const segments: NonNullable<ComputedTourRoute['segments']> = [];
  graphLegs?.forEach((g, w) => {
    if (!g || !g.lengthM) return;
    const fromKm = points[waypointVertexIndices[w] ?? 0]?.dist ?? 0;
    const toKm = points[waypointVertexIndices[w + 1] ?? points.length - 1]?.dist ?? fromKm;
    const scale = (toKm - fromKm) / (g.lengthM / 1000) || 1;
    let km = fromKm;
    for (const part of g.parts) {
      const len = (part.lengthM / 1000) * scale;
      const last = segments[segments.length - 1];
      if (last && last.attr === part.attr && last.ref === part.ref) last.toKm = km + len;
      else segments.push({ fromKm: km, toKm: km + len, attr: part.attr, ref: part.ref });
      km += len;
    }
  });
  const totalMinutes = legs.reduce((acc, l) => acc + l.durationMinutes, 0);
  const totalTimeSeconds = Math.max(300, totalMinutes * 60);
  const avgSpeedKmh = totalTimeSeconds > 0 ? totalDist / (totalTimeSeconds / 3600) : 3.5;

  return {
    latlngs,
    points,
    stats: {
      totalDistance: totalDist,
      elevationGain: Math.round(gain),
      elevationLoss: Math.round(loss),
      minElevation: minEle === Infinity ? 0 : Math.round(minEle),
      maxElevation: maxEle === -Infinity ? 0 : Math.round(maxEle),
      totalTimeSeconds,
      avgSpeedKmh,
      maxGrade,
      avgGrade: gradeCount > 0 ? gradeSum / gradeCount : 0,
      isEstimatedTime: true,
      // Senza rilievo salita e discesa vengono dai tratti della rete dei sentieri: servono le quote solo per le linee rette
      elevationUnknown: (profileUnknown && !(graphComplete && graphLegs!.length === legs.length && !legs.some((_, i) => isStraight(i)))) || undefined,
    },
    legs,
    routingSource,
    gapLegs,
    profileIgnored: routingSource === 'brouter_hiking' || routingSource === 'osm_foot' ? (graphLegs ? 'no-link' : 'no-map') : undefined,
    segments: segments.length ? segments : undefined,
    legBreaks: waypointVertexIndices,
    drawn: stopAt && graphLegs ? drawn : undefined,
    profileUnknown: profileUnknown || undefined,
  };
};




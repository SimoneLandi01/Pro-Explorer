// Stima del segnale del telefono per operatore, dalle antenne vere dei catasti pubblici (docs/stima-segnale.md).
// Per ogni antenna vicina: distanza, montagne in mezzo, bosco attraversato, direzione dell'antenna.
// Solo calcolo, senza rete né schermo: i dati arrivano da services/signalData.ts, le prove da tests/segnale.test.ts.

/** Reti vere. Il bit è quello di public/data/antenne.json (scripts/antenne/scarica.mjs). */
export const NETWORKS = [
  { id: 'tim', bit: 1, name: 'TIM' },
  { id: 'vodafone', bit: 2, name: 'Vodafone' },
  { id: 'windtre', bit: 4, name: 'WindTre' },
  { id: 'iliad', bit: 8, name: 'Iliad' },
] as const;
export type NetworkId = (typeof NETWORKS)[number]['id'];

/** lat, lng, reti (somma dei bit), direzioni in gradi se il catasto le dà (solo Trentino) */
export type Antenna = [number, number, number, number[]?];

export type SignalLevel = 'buono' | 'debole' | 'scarso' | 'assente';
export type SignalObstacle = 'vista' | 'bosco' | 'monte';
export interface NetworkSignal {
  id: NetworkId;
  level: SignalLevel;
  /** Potenza stimata in dBm (RSRP). Serve a confrontare le reti, non va mostrata. */
  dbm: number;
  /** Antenna che arriva meglio: distanza e cosa c'è in mezzo. Assente se non ce n'è nessuna entro MAX_KM. */
  best?: { lat: number; lng: number; km: number; obstacle: SignalObstacle };
}
export interface LatLng { lat: number; lng: number }
export type ElevationReader = (points: LatLng[]) => Promise<(number | null)[]>;

export const MAX_KM = 20;
const MAX_SITES = 60;
const MAST_M = 25;      // altezza tipica dell'antenna dal suolo
const PHONE_M = 1.5;
const TREE_M = 20;
const WAVE_M = 0.375;   // 800 MHz: la frequenza del 4G che arriva più lontano
const EARTH_KM = 8500;  // raggio terrestre equivalente: il segnale si curva un po' verso il basso

/** Soglie in dBm. Sotto l'ultima il telefono di solito non si aggancia. */
export const LEVELS: { min: number; level: SignalLevel }[] = [
  { min: -95, level: 'buono' },
  { min: -108, level: 'debole' },
  { min: -118, level: 'scarso' },
  { min: -Infinity, level: 'assente' },
];

const RAD = Math.PI / 180;
export const distanceKm = (a: LatLng, b: LatLng) => 6371 * Math.hypot((b.lng - a.lng) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD), (b.lat - a.lat) * RAD);

const knifeEdge = (v: number) => (v > -0.78 ? 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1) : 0);

/** Perdita in dB per il terreno in mezzo (ITU-R P.526, metodo di Bullington). d in km da un capo, h quota in m. */
export const terrainLoss = (profile: { d: number; h: number }[], total: number, from: number, to: number): number => {
  const bulge = (d: number) => (500 / EARTH_KM) * d * (total - d);
  const direct = (to - from) / total;
  let up = -Infinity, back = -Infinity, vMax = -Infinity;
  for (const { d, h } of profile) {
    if (d <= 0 || d >= total) continue;
    const top = h + bulge(d);
    up = Math.max(up, (top - from) / d);
    back = Math.max(back, (top - to) / (total - d));
    vMax = Math.max(vMax, (top - (from * (total - d) + to * d) / total) * Math.sqrt((0.002 * total) / (WAVE_M * d * (total - d))));
  }
  let loss: number;
  if (up < direct) loss = knifeEdge(vMax);
  else {
    const edge = Math.min(total * 0.999, Math.max(total * 0.001, (to - from + back * total) / (up + back)));
    const height = from + up * edge - (from * (total - edge) + to * edge) / total;
    loss = knifeEdge(height * Math.sqrt((0.002 * total) / (WAVE_M * edge * (total - edge))));
  }
  return loss + (1 - Math.exp(-loss / 6)) * (10 + 0.02 * total);
};

/** Bosco attraversato: circa 0,1 dB al metro, fino a un massimo (oltre, il segnale passa sopra le chiome). */
export const woodLoss = (meters: number) => 25 * (1 - Math.exp((-0.1 * meters) / 25));

/** Antenna girata da un'altra parte (le direzioni si conoscono solo in Trentino). */
export const directionLoss = (dirs: number[] | undefined, bearing: number) => {
  if (!dirs?.length) return 3; // direzione ignota: perdita media
  const off = Math.min(...dirs.map(d => Math.abs(((bearing - d + 540) % 360) - 180)));
  return Math.min(20, 12 * (off / 65) ** 2);
};

/** Le antenne puntano un po' in basso, verso i paesi: chi sta molto più in alto o più in basso ne prende meno. */
export const tiltLoss = (riseM: number, km: number) => {
  const angle = Math.atan(riseM / (km * 1000)) / RAD;
  return Math.min(18, 12 * ((angle + 4) / 10) ** 2);
};

/** Punti da leggere tra il telefono e l'antenna: fitti vicino al telefono, dove gli ostacoli contano di più. */
const samples = (km: number) => {
  const out: number[] = [];
  for (let d = 0.04; d < km; d += d < 0.8 ? 0.04 : d < 3 ? 0.08 : 0.15) out.push(d);
  return out;
};

/** Segnale stimato di ogni rete in un punto. null se il rilievo del punto non è disponibile. */
export async function estimateSignal(at: LatLng, antennas: Antenna[], elevations: ElevationReader, isWood: (p: LatLng) => boolean): Promise<NetworkSignal[] | 'fuori-zona' | null> {
  const dLat = MAX_KM / 111, dLng = dLat / Math.cos(at.lat * RAD);
  const near = antennas
    .filter(a => Math.abs(a[0] - at.lat) < dLat && Math.abs(a[1] - at.lng) < dLng)
    .map(a => ({ a, lat: a[0], lng: a[1], km: Math.max(0.05, distanceKm(at, { lat: a[0], lng: a[1] })) }))
    .filter(s => s.km <= MAX_KM)
    .sort((x, y) => x.km - y.km);
  if (!near.length) return 'fuori-zona';
  // Le più vicine per ogni rete, così una zona piena di antenne di un operatore non nasconde gli altri
  const chosen = new Set(NETWORKS.flatMap(n => near.filter(s => s.a[2] & n.bit).slice(0, MAX_SITES)));
  // Più reti sullo stesso traliccio: il terreno si guarda una volta sola
  const places = new Map<string, { lat: number; lng: number; km: number; antennas: Antenna[] }>();
  for (const s of chosen) {
    const key = `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`;
    const p = places.get(key);
    if (p) p.antennas.push(s.a);
    else places.set(key, { lat: s.lat, lng: s.lng, km: s.km, antennas: [s.a] });
  }

  const list = [...places.values()].map(p => ({ ...p, ds: samples(p.km) }));
  const points: LatLng[] = [at];
  for (const p of list) {
    points.push(p);
    for (const d of p.ds) points.push({ lat: at.lat + ((p.lat - at.lat) * d) / p.km, lng: at.lng + ((p.lng - at.lng) * d) / p.km });
  }
  const ele = await elevations(points);
  if (ele[0] == null) return null;
  const phone = ele[0] + PHONE_M;

  const best = new Map<NetworkId, NetworkSignal>();
  let k = 1;
  for (const p of list) {
    const ground = ele[k++];
    const first = k;
    k += p.ds.length;
    if (ground == null) continue;
    const mast = ground + MAST_M;
    const profile = p.ds.map((d, i) => ({ d, h: ele[first + i] ?? -100 }));
    const terrain = terrainLoss(profile, p.km, phone, mast);
    let wood = 0;
    for (let i = 0; i < p.ds.length && p.ds[i] < 3; i++) {
      const ray = phone + ((mast - phone) * p.ds[i]) / p.km;
      if (ray - profile[i].h < TREE_M && isWood(points[first + i])) wood += (p.ds[i] - (p.ds[i - 1] ?? 0)) * 1000;
    }
    const trees = woodLoss(wood);
    const bearing = (Math.atan2((at.lng - p.lng) * Math.cos(at.lat * RAD), at.lat - p.lat) / RAD + 360) % 360;
    // 31 dBm: potenza tipica di una cella 4G per singolo canale, antenna compresa; 8 dB: case, corpo, zaino
    const base = 31 - 8 - (90.5 + 20 * Math.log10(p.km)) - terrain - trees - tiltLoss(phone - mast, p.km);
    for (const a of p.antennas) {
      const dbm = Math.round(base - directionLoss(a[3], bearing));
      for (const n of NETWORKS) {
        if (!(a[2] & n.bit) || (best.get(n.id)?.dbm ?? -Infinity) >= dbm) continue;
        best.set(n.id, {
          id: n.id, dbm,
          level: LEVELS.find(l => dbm >= l.min)!.level,
          best: { lat: p.lat, lng: p.lng, km: p.km, obstacle: terrain > 15 ? 'monte' : trees > 6 ? 'bosco' : 'vista' },
        });
      }
    }
  }
  return NETWORKS.map(n => best.get(n.id) ?? { id: n.id, level: 'assente', dbm: -999 });
}

/** Vicino al confine dei catasti (Austria, Lombardia, Friuli): da qualche parte, in 20 km, non c'è nessuna antenna nota. */
export const isNearDataEdge = (at: LatLng, antennas: Antenna[]): boolean => {
  const seen = new Set<number>();
  for (const [lat, lng] of antennas) {
    if (Math.abs(lat - at.lat) > 0.19 || distanceKm(at, { lat, lng }) > MAX_KM) continue;
    seen.add(Math.floor(((Math.atan2((lng - at.lng) * Math.cos(at.lat * RAD), lat - at.lat) / RAD + 360) % 360) / 45));
  }
  return seen.size < 8;
};

/** Griglia di public/data/bosco.dat (scripts/antenne/bosco.mjs) */
const GRID = { west: 10.3, north: 47.1, dLng: 0.0008, dLat: 0.00055, nx: 3500, ny: 2910 };
export const woodReader = (bits: Uint8Array) => ({ lat, lng }: LatLng): boolean => {
  const c = Math.floor((lng - GRID.west) / GRID.dLng), r = Math.floor((GRID.north - lat) / GRID.dLat);
  if (c < 0 || r < 0 || c >= GRID.nx || r >= GRID.ny) return false;
  const i = r * GRID.nx + c;
  return !!(bits[i >> 3] & (1 << (i & 7)));
};

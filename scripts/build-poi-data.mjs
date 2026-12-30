// Crea l'archivio dei punti di interesse (rifugi, bivacchi, ricoveri, fontane, sorgenti, aree picnic,
// punti panoramici) della zona Trentino, Alto Adige e Veneto, scaricandolo da OpenStreetMap.
//
// Uso:  node scripts/build-poi-data.mjs
// Esito: public/data/poi-nordest.json, incluso nell'app e nell'APK (consultabile senza rete).
//
// I dati © OpenStreetMap contributors sono rilasciati con licenza ODbL: l'app mostra fonte e data.
// Va rilanciato quando si vogliono dati più freschi (es. a inizio stagione), poi si ricompila l'APK.

import { writeFile, mkdir, readFile, stat } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { fineElevation } from './rilievo-fine.mjs';
import { aspectCross, aspectOf } from '../utils/aspect.ts';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(ROOT, 'public', 'data', 'poi-nordest.json');
// Risposta Overpass riusata per 12 ore: se si rilancia lo script non si ricarica il server
const OVERPASS_CACHE = join(ROOT, 'node_modules', '.cache', 'mountpro-overpass-nordest.json');

// Riquadro che contiene Trentino, Alto Adige e Veneto (sud, ovest, nord, est).
// Deve restare allineato alla griglia di 0.25° usata dall'app per sapere dove i dati ci sono già.
export const BUNDLE_BBOX = { south: 44.75, west: 10.25, north: 47.25, east: 13.25 };

const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
// Quote: lo stesso rilievo dell'app (vedi maps-build/build-terrain.mjs, da lanciare prima)
const DEM_DIR = 'maps-build/data/rilievo/12';
const TERRAIN_ZOOM = 12;
const USER_AGENT = 'MountPro-data-build/1.0';

// Solo i tag che l'app usa davvero (vedi processOsmElements in services/osmService.ts)
const KEPT_TAGS = [
  'name', 'amenity', 'natural', 'tourism', 'leisure', 'shelter_type', 'ele', 'drinking_water',
  'sleeping_places', 'capacity', 'operator', 'website', 'contact:website', 'url', 'access', 'fee',
  'material', 'building:material', 'sac_scale', 'surface', 'wikipedia', 'description', 'note',
  'electricity', 'fireplace', 'heating', 'opening_hours', 'phone', 'contact:phone',
  // Rifugi e bivacchi, misura «Completa» (docs/info-disponibili.md)
  'mobile', 'contact:mobile', 'email', 'contact:email', 'winter_room', 'reservation', 'mattress', 'beds', 'shower',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const buildQuery = ({ south, west, north, east }) => `
[out:json][timeout:600][bbox:${south},${west},${north},${east}];
(
  nwr["tourism"="alpine_hut"];
  nwr["tourism"="wilderness_hut"];
  nwr["amenity"="shelter"]["shelter_type"="basic_hut"];
  nwr["amenity"="shelter"]["name"~"bivacco|capanna",i];
  node["amenity"~"^(drinking_water|fountain)$"]; // le vasche come punto, le stesse della mappa Montagna
  node["natural"="spring"];
  nwr["tourism"="picnic_site"];
  node["tourism"="viewpoint"];
);
out center tags;
`;

async function fetchOverpass(query) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const server of OVERPASS_SERVERS) {
      try {
        process.stdout.write(`Overpass: ${server} (tentativo ${attempt})... `);
        const res = await fetch(server, {
          method: 'POST',
          headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(660_000),
        });
        const text = await res.text();
        if (!res.ok || !text.trimStart().startsWith('{')) {
          console.log(`non disponibile (${res.status})`);
          continue;
        }
        const data = JSON.parse(text);
        if (data.remark && /error|timed out/i.test(data.remark)) {
          console.log(`errore: ${data.remark}`);
          continue;
        }
        console.log(`ok, ${data.elements.length} elementi`);
        return data;
      } catch (err) {
        console.log(`errore: ${err.message}`);
      }
    }
    await sleep(30_000);
  }
  throw new Error('Nessun server Overpass ha risposto. Riprova più tardi.');
}

function compactElement(el) {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  const tags = {};
  for (const key of KEPT_TAGS) {
    if (el.tags?.[key] !== undefined) tags[key] = el.tags[key];
  }
  return {
    type: el.type,
    id: el.id,
    lat: Math.round(lat * 1e6) / 1e6,
    lon: Math.round(lon * 1e6) / 1e6,
    tags,
  };
}

export const parseEle = (raw) => {
  if (raw === undefined) return null;
  const it = /^\s*(\d)\.(\d{3})\s*m?\s*$/i.exec(String(raw)); // «1.450 m»: punto delle migliaia
  if (it) return Number(it[1] + it[2]);
  const n = parseFloat(String(raw).replace(',', '.'));
  return Number.isFinite(n) && n > -500 && n < 9000 ? Math.round(n) : null;
};

// Quota dal rilievo per i punti senza tag "ele": al dettaglio delle isolinee, come fa l'app (rilievo-fine.mjs)
async function addDemElevation(elements) {
  // Le cime corrette nella mappa (maps-build/cime.py) stanno nello stesso punto anche qui: alcune sono anche panorami
  const fixes = new Map(JSON.parse(await readFile('maps-build/cime-correzioni.json', 'utf8')).map((p) => [p.id, p]));
  for (const e of elements) {
    const p = e.type === 'node' ? fixes.get(e.id) : null;
    if (p?.a && p.metri >= 3) [e.lat, e.lon] = p.a.map((v) => Math.round(v * 1e6) / 1e6);
    if (p?.sbagliata) delete e.tags.ele;
  }
  const n = 2 ** TERRAIN_ZOOM, tiles = new Map();
  let count = 0, without = 0;
  for (const e of elements) {
    delete e.demEle;
    const written = parseEle(e.tags.ele);
    if (written !== null && e.tags.natural === 'peak') continue; // torri e cime possono superare il rilievo
    const s = Math.sin((e.lat * Math.PI) / 180);
    const fx = ((e.lon + 180) / 360) * n, fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    const key = `${Math.floor(fx)}/${Math.floor(fy)}`;
    if (!tiles.has(key)) tiles.set(key, await readFile(`${DEM_DIR}/${key}.png`).then((b) => PNG.sync.read(b).data, () => null));
    const d = tiles.get(key);
    if (!d) { without++; continue; }
    // Quota scritta in OSM fuori di oltre 60 m da tutto il terreno entro 100 m: è un errore di battitura (una fontana a «1.45»)
    if (written !== null) {
      const cx = Math.floor((fx % 1) * 256), cy = Math.floor((fy % 1) * 256);
      let lo = Infinity, hi = -Infinity;
      for (let y = Math.max(0, cy - 4); y <= Math.min(255, cy + 4); y++) for (let x = Math.max(0, cx - 4); x <= Math.min(255, cx + 4); x++) {
        const i = (y * 256 + x) * 4, v = d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      if (written > lo - 60 && written < hi + 60) continue;
      console.log(`  quota OSM scartata: ${e.type}/${e.id} ${e.tags.name ?? ''} ${e.tags.ele} (terreno ${Math.round(lo)}-${Math.round(hi)} m)`);
      delete e.tags.ele;
    }
    const fine = await fineElevation(e.lat, e.lon);
    if (fine === null) { without++; continue; }
    e.demEle = Math.round(fine);
    count++;
  }
  console.log(`Quota dal rilievo per ${count} punti senza "ele", ${without} fuori dal rilievo`);
}

/** Verso dove guarda il versante (difetto 152), con la stessa regola della scheda del punto. Quote arrotondate come nell'app */
async function addAspect(elements) {
  let without = 0;
  for (const e of elements) {
    delete e.esp;
    const eles = [];
    for (const p of aspectCross(e.lat, e.lon)) eles.push(await fineElevation(p.lat, p.lng));
    if (eles.includes(null)) without++;
    else e.esp = aspectOf(eles.map(Math.round)).code;
  }
  console.log(`Versante per ${elements.length - without} punti, ${without} fuori dal rilievo`);
}

const DEM_SOURCE = 'tag OSM "ele"; altrimenti rilievo dell\'app (Mapterhorn, zoom 14)';

/** --quote o --versante: rifà solo le quote stimate o solo il versante, senza riscaricare i punti da OpenStreetMap */
async function onlyTerrain(step) {
  const bundle = JSON.parse(await readFile(OUTPUT, 'utf8'));
  await step(bundle.elements);
  bundle.meta.elevationSource = DEM_SOURCE;
  bundle.meta.builtAt = new Date().toISOString();
  await writeFile(OUTPUT, JSON.stringify(bundle));
}

async function main() {
  let data = null;
  try {
    const age = Date.now() - (await stat(OVERPASS_CACHE)).mtimeMs;
    if (age < 12 * 3600_000) {
      data = JSON.parse(await readFile(OVERPASS_CACHE, 'utf8'));
      console.log(`Uso i dati Overpass scaricati ${Math.round(age / 60000)} minuti fa`);
    }
  } catch {}
  if (!data) {
    data = await fetchOverpass(buildQuery(BUNDLE_BBOX));
    await mkdir(dirname(OVERPASS_CACHE), { recursive: true });
    await writeFile(OVERPASS_CACHE, JSON.stringify(data));
  }
  const seen = new Set();
  const elements = [];
  for (const el of data.elements) {
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const compact = compactElement(el);
    if (compact) elements.push(compact);
  }
  await addDemElevation(elements);
  await addAspect(elements);

  const bundle = {
    meta: {
      source: 'OpenStreetMap',
      license: 'ODbL 1.0 – © OpenStreetMap contributors',
      elevationSource: DEM_SOURCE,
      osmDate: data.osm3s?.timestamp_osm_base ?? null,
      builtAt: new Date().toISOString(),
      bbox: BUNDLE_BBOX,
      count: elements.length,
    },
    elements,
  };
  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(bundle));
  console.log(`Scritto ${OUTPUT}: ${elements.length} punti, dati OSM del ${bundle.meta.osmDate}`);
}

if (process.argv[1]?.endsWith('build-poi-data.mjs')) (process.argv.includes('--quote') ? onlyTerrain(addDemElevation) : process.argv.includes('--versante') ? onlyTerrain(addAspect) : main()).catch((err) => {
  console.error(err.message);
  process.exit(1);
});

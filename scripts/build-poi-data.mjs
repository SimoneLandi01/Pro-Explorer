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
// Modello del terreno a tasselli (Terrarium, dati SRTM/Copernicus e altri; servizio pubblico su AWS, senza limiti
// di richieste). Zoom 12: circa 25-30 m per pixel a queste latitudini.
const TERRAIN_TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const TERRAIN_ZOOM = 12;
const USER_AGENT = 'MountPro-data-build/1.0';

// Solo i tag che l'app usa davvero (vedi processOsmElements in services/osmService.ts)
const KEPT_TAGS = [
  'name', 'amenity', 'natural', 'tourism', 'leisure', 'shelter_type', 'ele', 'drinking_water',
  'sleeping_places', 'capacity', 'operator', 'website', 'contact:website', 'url', 'access', 'fee',
  'material', 'building:material', 'sac_scale', 'surface', 'wikipedia', 'description', 'note',
  'electricity', 'fireplace', 'heating', 'opening_hours', 'phone', 'contact:phone',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const buildQuery = ({ south, west, north, east }) => `
[out:json][timeout:600][bbox:${south},${west},${north},${east}];
(
  nwr["tourism"="alpine_hut"];
  nwr["tourism"="wilderness_hut"];
  nwr["amenity"="shelter"]["shelter_type"="basic_hut"];
  nwr["amenity"="shelter"]["name"~"bivacco|capanna",i];
  node["amenity"="drinking_water"];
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

const parseEle = (raw) => {
  if (raw === undefined) return null;
  const n = parseFloat(String(raw).replace(',', '.'));
  return Number.isFinite(n) && n > -500 && n < 9000 ? Math.round(n) : null;
};

// Quota dal modello del terreno per i punti senza tag "ele": legge il pixel del tassello che contiene il punto
async function addDemElevation(elements) {
  const missing = elements.filter((e) => parseEle(e.tags.ele) === null);
  const n = 2 ** TERRAIN_ZOOM;
  const byTile = new Map();
  for (const e of missing) {
    const latRad = (e.lat * Math.PI) / 180;
    const px = ((e.lon + 180) / 360) * n * 256;
    const py = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256;
    const key = `${Math.floor(px / 256)}/${Math.floor(py / 256)}`;
    if (!byTile.has(key)) byTile.set(key, []);
    byTile.get(key).push({ e, px: Math.floor(px) % 256, py: Math.floor(py) % 256 });
  }
  const tiles = [...byTile.keys()];
  console.log(`Quota dal modello del terreno per ${missing.length} punti senza "ele" (${tiles.length} tasselli)...`);
  let done = 0;
  const worker = async () => {
    while (tiles.length) {
      const key = tiles.pop();
      const [x, y] = key.split('/');
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          const res = await fetch(TERRAIN_TILE_URL(TERRAIN_ZOOM, x, y), { headers: { 'User-Agent': USER_AGENT } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const png = PNG.sync.read(Buffer.from(await res.arrayBuffer()));
          for (const { e, px, py } of byTile.get(key)) {
            const i = (py * png.width + px) * 4;
            const ele = png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
            if (Number.isFinite(ele) && ele > -100) e.demEle = Math.round(ele);
          }
          break;
        } catch (err) {
          if (attempt === 4) console.warn(`  tassello ${key} non disponibile: ${err.message}`);
          else await sleep(1000 * attempt);
        }
      }
      if (++done % 100 === 0) console.log(`  ${done}/${byTile.size} tasselli`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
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

  const bundle = {
    meta: {
      source: 'OpenStreetMap',
      license: 'ODbL 1.0 – © OpenStreetMap contributors',
      elevationSource: 'tag OSM "ele"; altrimenti modello del terreno Terrarium (SRTM/Copernicus) a ~30 m',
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

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

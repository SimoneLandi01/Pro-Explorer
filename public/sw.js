const APP_CACHE_NAME = 'mountpro-app-v22-mobile';
// Con segnale debole in montagna la pagina non deve restare appesa: oltre questo tempo si usa la copia in cache
const NAVIGATION_TIMEOUT_MS = 3500;
// Tasselli dei pacchetti offline scaricati dall'utente: mai rimossi automaticamente
const TILE_CACHE_NAME = 'mountpro-tiles-v1-offline';
// Tasselli visti navigando online: cache limitata, i più vecchi vengono rimossi oltre il limite
const BROWSE_TILE_CACHE_NAME = 'mountpro-tiles-browse-v1';
const BROWSE_TILE_CACHE_MAX_ENTRIES = 3000;
const BROWSE_TILE_TRIM_EVERY = 50;
let browseTilePutsSinceTrim = 0;

// Rimuove le voci più vecchie (ordine di inserimento) quando la cache di navigazione supera il limite
async function trimBrowseTileCache() {
  try {
    const cache = await caches.open(BROWSE_TILE_CACHE_NAME);
    const keys = await cache.keys();
    const excess = keys.length - BROWSE_TILE_CACHE_MAX_ENTRIES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  } catch (err) {
    console.warn('[SW] Trim cache tasselli fallito:', err);
  }
}

const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/index.css',
  '/manifest.json',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap'
];

// Tile SVG di fallback per aree non pre-caricate quando si è offline (evita icone di immagine rotta su Leaflet)
const OFFLINE_BASE_TILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" fill="#121215"/>
  <path d="M0 64h256M0 128h256M0 192h256M64 0v256M128 0v256M192 0v256" stroke="#1f1f24" stroke-width="1"/>
  <rect width="256" height="256" fill="none" stroke="#27272a" stroke-width="0.75" stroke-dasharray="4 4"/>
  <text x="128" y="124" text-anchor="middle" fill="#52525b" font-family="sans-serif" font-size="10" font-weight="600">AREA NON IN CACHE</text>
  <text x="128" y="138" text-anchor="middle" fill="#3f3f46" font-family="monospace" font-size="8">Modalità Offline</text>
</svg>`;

const OFFLINE_LIGHT_TILE_SVG = OFFLINE_BASE_TILE_SVG
  .replace('#121215', '#f2efe9').replace('#1f1f24', '#e6e1d8').replace('#27272a', '#d9d3c7').replace('#52525b', '#78716c').replace('#3f3f46', '#8a8279');

const OFFLINE_OVERLAY_TILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"></svg>`;

function createFallbackTileResponse(urlStr) {
  const isOverlay =
    urlStr.includes('waymarkedtrails.org') ||
    urlStr.includes('opensnowmap.org') ||
    urlStr.includes('rainviewer.com') ||
    urlStr.includes('/Reference/');
  const isLight = /openstreetmap|opentopomap/.test(urlStr); // chiara come la mappa intorno; la foto resta scura
  const svg = isOverlay ? OFFLINE_OVERLAY_TILE_SVG : isLight ? OFFLINE_LIGHT_TILE_SVG : OFFLINE_BASE_TILE_SVG;
  return new Response(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

// Modalità offline forzata (difetto 156): da qui passano tutte le richieste della pagina, dei worker e delle immagini.
// La scelta arriva da services/network.ts e resta scritta, perché Android può fermare e riaprire questo file.
const STATE_CACHE_NAME = 'mountpro-stato-v1';
const FORCED_KEY = '/offline-forzato';
let forcedOffline = null; // null = non ancora riletta

async function isForcedOffline() {
  if (forcedOffline === null) {
    const saved = await caches.open(STATE_CACHE_NAME).then((c) => c.match(FORCED_KEY)).catch(() => undefined);
    if (forcedOffline === null) forcedOffline = Boolean(saved);
  }
  return forcedOffline;
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'offline-forzato') return;
  forcedOffline = Boolean(event.data.on);
  event.ports?.[0]?.postMessage('fatto'); // chi ha spento il blocco aspetta questo prima di usare la rete
  event.waitUntil(
    caches.open(STATE_CACHE_NAME)
      .then((c) => (event.data.on ? c.put(FORCED_KEY, new Response('1')) : c.delete(FORCED_KEY)))
      .catch(() => {})
  );
});

const isExternal = (request) => new URL(request.url).origin !== self.location.origin;

/** La rete, se è permessa. I file dell'app non sono rete: passano sempre. */
async function fromNetwork(request) {
  if (isExternal(request) && (await isForcedOffline())) throw new TypeError('Modalità offline forzata');
  return fetch(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE_NAME).then(async (cache) => {
      for (const asset of ASSETS_TO_CACHE) {
        try {
          const isCrossOrigin = asset.startsWith('http');
          const req = isCrossOrigin
            ? new Request(asset, { mode: 'no-cors' })
            : new Request(asset, { cache: 'reload' });
          const res = await fromNetwork(req);
          if (res && (res.status === 200 || res.type === 'opaque')) {
            await cache.put(asset, res);
          }
        } catch (err) {
          console.warn('SW pre-cache note:', asset, err);
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const allowedCaches = new Set([APP_CACHE_NAME, TILE_CACHE_NAME, BROWSE_TILE_CACHE_NAME, STATE_CACHE_NAME, 'mountpro-neve-v1', 'mountpro-mappa-online-v1']);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (!allowedCaches.has(key)) {
            console.log('[SW] Clearing old cache:', key);
            return caches.delete(key);
          }
        })
      )
    ).then(async () => {
      // Copie rimaste dalle versioni prima della 1.9.0
      const cache = await caches.open(APP_CACHE_NAME);
      for (const req of await cache.keys()) if (new URL(req.url).pathname.startsWith('/_capacitor_file_/')) await cache.delete(req);
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Richieste che qui non si toccano: solo se la rete è libera (o non si sa ancora) si lasciano andare
  const leaveAlone = () => {
    if (isExternal(event.request) && forcedOffline !== false) event.respondWith(fromNetwork(event.request));
  };
  if (event.request.method !== 'GET') { leaveAlone(); return; }
  const url = new URL(event.request.url);
  // File del telefono (pezzi delle mappe appena scaricate): mai in memoria, sarebbero copie che non si cancellano più (difetto 101)
  if (url.pathname.startsWith('/_capacitor_file_/')) return;

  // Strategy 1: Map Tiles (OpenStreetMap, OpenTopoMap Curve di Livello, Esri Satellite/Hybrid, Waymarked Trails, RainViewer)
  // Cache-First con normalizzazione sottodominio OSM/OpenTopoMap (a/b/c -> a) e fallback SVG sicuro se offline
  if (
    (url.hostname.includes('openstreetmap.org') && url.pathname.endsWith('.png')) ||
    (url.hostname.includes('opentopomap.org') && url.pathname.endsWith('.png')) ||
    url.hostname === 'tiles.mapterhorn.com' ||
    url.hostname.includes('arcgisonline.com') ||
    url.hostname.includes('waymarkedtrails.org') ||
    url.hostname.includes('opensnowmap.org') ||
    // Solo i tasselli radar: l'elenco JSON dei fotogrammi (api.rainviewer.com) deve restare sempre aggiornato
    url.hostname.includes('tilecache.rainviewer.com')
  ) {
    const canonicalTileUrl = url.hostname.endsWith('.tile.openstreetmap.org')
      ? `https://a.tile.openstreetmap.org${url.pathname}`
      : url.hostname.endsWith('.tile.opentopomap.org')
      ? `https://a.tile.opentopomap.org${url.pathname}`
      : event.request.url;

    // Cache-first vero: se il tassello è in cache (pacchetti offline o navigazione) NON si va in rete
    event.respondWith(
      (async () => {
        const offlineCache = await caches.open(TILE_CACHE_NAME);
        const browseCache = await caches.open(BROWSE_TILE_CACHE_NAME);
        const cached =
          (await offlineCache.match(canonicalTileUrl)) ||
          (await offlineCache.match(event.request)) ||
          (await browseCache.match(canonicalTileUrl));
        if (cached) return cached;

        try {
          const networkResponse = await fromNetwork(event.request);
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
            const toStore = networkResponse.clone();
            event.waitUntil(
              browseCache.put(canonicalTileUrl, toStore).then(() => {
                browseTilePutsSinceTrim++;
                if (browseTilePutsSinceTrim >= BROWSE_TILE_TRIM_EVERY) {
                  browseTilePutsSinceTrim = 0;
                  return trimBrowseTileCache();
                }
              }).catch(() => {})
            );
          }
          return networkResponse;
        } catch {
          return createFallbackTileResponse(event.request.url);
        }
      })()
    );
    return;
  }

  // Ignora chiamate API dinamiche (Overpass, Nominatim, Open-Meteo, BRouter, OSRM) lasciandole gestire alla logica applicativa e IndexedDB
  if (
    url.hostname.includes('overpass') ||
    url.hostname.includes('openstreetmap.fr') ||
    url.hostname.includes('mail.ru') ||
    url.hostname.includes('nominatim.openstreetmap.org') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('brouter') ||
    url.hostname.includes('routing.openstreetmap.de')
  ) {
    leaveAlone();
    return;
  }

  // Strategy 2: Navigation & HTML -> rete con timeout, poi copia in cache (avvio rapido anche con segnale debole)
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(APP_CACHE_NAME);
        const fromCache = async () =>
          (await cache.match(event.request)) ||
          (await cache.match('/index.html')) ||
          (await cache.match('/'));
        const network = fromNetwork(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            event.waitUntil(cache.put(event.request, clone).catch(() => {}));
          }
          return networkResponse;
        });
        let timer;
        const timeout = new Promise((resolve) => {
          timer = setTimeout(resolve, NAVIGATION_TIMEOUT_MS, null);
        });
        try {
          const first = await Promise.race([network, timeout]);
          if (first) return first;
          // Rete troppo lenta: usa la cache se c'è, altrimenti continua ad aspettare la rete
          const cached = await fromCache();
          return cached || (await network);
        } catch {
          return (await fromCache()) || Response.error();
        } finally {
          clearTimeout(timer);
        }
      })()
    );
    return;
  }

  // Strategy 3a: file con hash di Vite (/assets/...) e librerie/font da CDN con versione fissa -> Cache-First
  // (non cambiano mai: se sono in cache non serve aspettare la rete)
  const isImmutableAsset =
    (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) ||
    url.hostname === 'fonts.gstatic.com' ||
    (url.hostname === 'unpkg.com' && /@\d/.test(url.pathname));
  if (isImmutableAsset) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(APP_CACHE_NAME);
        const cached = (await cache.match(event.request)) || (await cache.match(event.request.url));
        if (cached && !(cached.type === 'opaque' && event.request.mode === 'cors')) return cached;
        const networkResponse = await fromNetwork(event.request);
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          event.waitUntil(cache.put(event.request, networkResponse.clone()).catch(() => {}));
        }
        return networkResponse;
      })()
    );
    return;
  }

  // Strategy 3b: CSS dei font Google -> copia in cache subito, aggiornata in background
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(APP_CACHE_NAME);
        const cached = (await cache.match(event.request)) || (await cache.match(event.request.url));
        const network = fromNetwork(event.request).then((networkResponse) => {
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
            return cache.put(event.request, networkResponse.clone()).then(() => networkResponse);
          }
          return networkResponse;
        });
        if (cached && !(cached.type === 'opaque' && event.request.mode === 'cors')) {
          event.waitUntil(network.catch(() => {}));
          return cached;
        }
        return network;
      })()
    );
    return;
  }

  // Strategy 3c: tutto il resto (manifest, icone, API non elencate sopra) -> Network-First con fallback in cache per l'offline
  event.respondWith(
    caches.open(APP_CACHE_NAME).then(async (cache) => {
      try {
        const networkResponse = await fromNetwork(event.request);
        if (
          networkResponse &&
          (networkResponse.status === 200 || networkResponse.type === 'opaque')
        ) {
          cache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      } catch (err) {
        const cachedResponse =
          (await cache.match(event.request)) || (await cache.match(event.request.url));
        if (cachedResponse) return cachedResponse;
        if (event.request.destination === 'image') {
          return (await cache.match('/pwa-192x192.png')) || Response.error();
        }
        return Response.error();
      }
    })
  );
});

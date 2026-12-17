// Escaping per i template HTML dei marker Leaflet: nomi e testi arrivano da OSM, ricerca o backup importati
export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Stringa sicura da usare come argomento JS dentro un attributo onclick="..."
export const jsArgAttr = (value: unknown): string => escapeHtml(JSON.stringify(String(value ?? '')));

// Accetta solo colori esadecimali (es. colori traccia da backup importati)
export const safeCssColor = (value: unknown, fallback = '#ea580c'): string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : fallback;

// Cache delle zone già interrogate su Overpass (celle di griglia x tipo POI -> timestamp)

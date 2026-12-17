// Memoria delle celle già scaricate da Overpass (per non riscaricarle entro 24 ore).
export const OVERPASS_MIN_ZOOM = 10;
export const OVERPASS_CELL_DEG = 0.25;
export const OVERPASS_CELL_TTL_MS = 24 * 60 * 60 * 1000;
export const OVERPASS_CELL_CACHE_KEY = 'mountpro_overpass_cells_v1';
export const loadOverpassCellCache = (): Record<string, number> => {
  try {
    const raw = localStorage.getItem(OVERPASS_CELL_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const fresh: Record<string, number> = {};
    Object.entries(parsed || {}).forEach(([k, v]) => {
      if (typeof v === 'number' && now - v < OVERPASS_CELL_TTL_MS) fresh[k] = v;
    });
    return fresh;
  } catch {
    return {};
  }
};
export const persistOverpassCellCache = (cache: Record<string, number>) => {
  try {
    localStorage.setItem(OVERPASS_CELL_CACHE_KEY, JSON.stringify(cache));
  } catch {}
};

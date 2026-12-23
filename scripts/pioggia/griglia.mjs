// Griglia della fonte e ritaglio del Nord-Est. I valori stanno sui punti della griglia, cioè al centro delle celle.
export const GRID = { lat0: 37.5, lon0: -12, step: 0.01, ny: 1791, nx: 2801 }; // da sud-ovest
export const AREA = { south: 44.7, north: 47.2, west: 10, east: 14 };
export const x0 = Math.round((AREA.west - GRID.lon0) / GRID.step), y0 = Math.round((AREA.south - GRID.lat0) / GRID.step);
export const w = Math.round((AREA.east - AREA.west) / GRID.step), h = Math.round((AREA.north - AREA.south) / GRID.step);
/** Bordi esterni dell'immagine: mezza cella prima del primo punto (senza, la pioggia finisce 550 m troppo a nord). */
export const EDGES = Object.fromEntries(Object.entries(AREA).map(([side, v]) => [side, +(v - GRID.step / 2).toFixed(4)]));

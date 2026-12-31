/** Altezza in punti della scheda ridotta della traccia: come --scheda-traccia in index.css */
export const trackSheetHeight = (screen = window.innerHeight): number => Math.round(Math.max(screen * 0.334, Math.min(264, screen * 0.4)));

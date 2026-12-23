// Icone HTML dei punti di interesse e dei raggruppamenti.
import { divIcon } from './mainMap.ts';
import { poiGlyph } from './mapImages.ts';
import { POI, POIType } from '../types.ts';

const dropPath = (color: string) => `<path d="M12 2C7.58 2 4 5.58 4 10C4 15.2 12 22 12 22C12 22 20 15.2 20 10C20 5.58 16.42 2 12 2Z" fill="${color}" stroke="white" stroke-width="1.5"/>`;
/** Punto scelto: goccia grande con alone arancione, uguale per tutti; i dati stanno nella scheda in basso */
const SELECTED_SIZE = 44;
const SELECTED_ATTR = 'data-selected-poi style="filter: drop-shadow(0 0 2px #fff) drop-shadow(0 0 5px #f97316)"';

/** Goccia per un punto disegnato nella mappa (panchina, cartello, bagni...), con lo stesso simbolo dell'icona. */
export const createSelectedPin = (kind: string) => {
  const { color, paths } = poiGlyph(kind);
  return divIcon({
    className: 'custom-poi-marker',
    html: `<div ${SELECTED_ATTR} data-kind="${kind}" class="w-full h-full">
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
        ${dropPath(color)}
        <g transform="translate(6.6, 4.6) scale(0.45)" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths}</g>
      </svg></div>`,
    iconSize: [SELECTED_SIZE, SELECTED_SIZE],
    iconAnchor: [SELECTED_SIZE / 2, SELECTED_SIZE * 22 / 24], // la punta, non il fondo del riquadro
  });
};

export const createCustomIcon = (poi: POI, isSelected: boolean, isFavorite: boolean) => {
  const rawType = (poi.type || '').toString().toLowerCase();
  const rawName = (poi.name || '').toString().toLowerCase();
  const isBivouac = poi.type === POIType.BIVOUAC || rawType.includes('bivacco') || rawName.includes('bivacco');
  const isRefuge = poi.type === POIType.REFUGE || rawType.includes('rifugio') || rawType.includes('alpine_hut') || rawType.includes('refuge') || rawName.includes('rifugio');
  const isFountain = poi.type === POIType.FOUNTAIN || rawType.includes('fontan') || rawType.includes('sorgente') || rawType.includes('drinking_water') || rawName.includes('fontana') || rawName.includes('sorgente');
  const isPicnic = poi.type === POIType.PICNIC || rawType.includes('picnic') || rawName.includes('picnic');
  const isViewpoint = poi.type === POIType.VIEWPOINT || rawType.includes('panoram') || rawType.includes('viewpoint') || rawType.includes('peak') || rawName.includes('cima');

  let size = 30;
  let baseColor = '#0284c7';
  let innerSvg = '';
  let isPin = isSelected; // il punto scelto è sempre una goccia
  const badge = (color: string) => isSelected ? dropPath(color) : `<circle cx="12" cy="12" r="10" fill="${color}" stroke="white" stroke-width="2"/>`;

  if (isBivouac) {
    size = 35;
    baseColor = '#ea580c'; // Arancio Bivacco CAI
    isPin = true;
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Pin Bivacco CAI con icona Tenda Lucide (identica al filtro) -->
      ${dropPath(color)}
      <g transform="translate(6.6, 4.2) scale(0.45)" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M3.5 21 14 3"/>
        <path d="M20.5 21 10 3"/>
        <path d="M15.5 21 12 15l-3.5 6"/>
        <path d="M2 21h20"/>
      </g>
    `;
  } else if (isRefuge) {
    size = 35;
    baseColor = '#e11d48'; // Rosso Rubino Rifugio Alpino CAI distinto dall'arancione
    isPin = true;
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Pin Rifugio Alpino con icona Home Lucide (identica al filtro) -->
      ${dropPath(color)}
      <g transform="translate(6.6, 3.8) scale(0.45)" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </g>
    `;
  } else if (isFountain) {
    size = 30;
    baseColor = '#0284c7'; // Blu Acqua Fontana
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Badge Fontana con icona Droplets Lucide (identica al filtro) -->
      ${badge(color)}
      <g transform="${isSelected ? 'translate(6.24, 4.24) scale(0.48)' : 'translate(4.8, 4.8) scale(0.6)'}" fill="white" stroke="white" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/>
        <path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>
      </g>
    `;
  } else if (isPicnic) {
    size = 30;
    baseColor = '#16a34a'; // Verde Bosco Area Picnic
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Badge Area Picnic con icona Leaf Lucide (identica al filtro) -->
      ${badge(color)}
      <g transform="${isSelected ? 'translate(6.4, 4.4) scale(0.464)' : 'translate(5, 5) scale(0.58)'}" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" fill="white"/>
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" stroke="${color}" stroke-width="2"/>
      </g>
    `;
  } else {
    // VIEWPOINT
    size = 30;
    baseColor = '#9333ea'; // Viola Punto Panoramico
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Badge Punto Panoramico con icona Bussola Compass Lucide (identica al filtro) -->
      ${badge(color)}
      <g transform="${isSelected ? 'translate(6.4, 4.4) scale(0.464)' : 'translate(5, 5) scale(0.58)'}" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="white"/>
      </g>
    `;
  }

  if (isSelected) size = SELECTED_SIZE;

  return divIcon({
    className: 'custom-poi-marker',
    html: `
      <div ${isSelected ? SELECTED_ATTR : ''} class="w-full h-full ${isSelected ? '' : 'drop-shadow-lg'} transition-all duration-300 ${isPin ? 'origin-bottom' : 'origin-center'} hover:scale-110 cursor-pointer">
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
          ${innerSvg}
          ${isFavorite ? `<circle cx="${isPin ? 18 : 19}" cy="${isPin ? 6 : 5}" r="3" fill="#ef4444" stroke="white" stroke-width="1"/>` : ''}
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: isPin ? [size / 2, size * 22 / 24] : [size / 2, size / 2],
  });
};

export const createClusterIcon = (count: number) => {
  let size = 26;
  let bgClass = 'bg-zinc-900/95 text-orange-400 border-orange-500 shadow-orange-950/40';
  const badgeText = count > 999 ? '999+' : `${count}`;

  if (count < 10) {
    size = 26;
    bgClass = 'bg-zinc-900/95 text-orange-400 border-orange-500 shadow-orange-950/40';
  } else if (count < 50) {
    size = 30;
    bgClass = 'bg-zinc-900/95 text-orange-300 border-orange-500 shadow-orange-950/50';
  } else {
    size = 34;
    bgClass = 'bg-orange-600 text-white border-white shadow-orange-900/60 font-black';
  }

  const fontSizeClass = size <= 26 ? 'text-[10px]' : size <= 30 ? 'text-[11px]' : 'text-xs';

  return divIcon({
    className: 'custom-poi-cluster',
    html: `
      <div class="relative flex items-center justify-center rounded-full border-[1.5px] shadow-lg ${bgClass} cursor-pointer transition-transform duration-200 hover:scale-110 active:scale-95" style="width: ${size}px; height: ${size}px;">
        <span class="font-mono ${fontSizeClass} font-black tracking-tight select-none leading-none">${badgeText}</span>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

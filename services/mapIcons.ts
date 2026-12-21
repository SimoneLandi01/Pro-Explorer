// Icone HTML dei punti di interesse e dei raggruppamenti.
import { divIcon } from './mainMap.ts';
import { POI, POIType, SignalStrength } from '../types.ts';
import type { GeoAnalysis } from './analysisService.ts';
import { escapeHtml, jsArgAttr, safeCssColor } from '../utils/html.ts';
export const createCustomIcon = (poi: POI, isSelected: boolean, isFavorite: boolean, analysis?: GeoAnalysis | null) => {
  const rawType = (poi.type || '').toString().toLowerCase();
  const rawName = (poi.name || '').toString().toLowerCase();
  const isBivouac = poi.type === POIType.BIVOUAC || rawType.includes('bivacco') || rawName.includes('bivacco');
  const isRefuge = poi.type === POIType.REFUGE || rawType.includes('rifugio') || rawType.includes('alpine_hut') || rawType.includes('refuge') || rawName.includes('rifugio');
  const isFountain = poi.type === POIType.FOUNTAIN || rawType.includes('fontan') || rawType.includes('sorgente') || rawType.includes('drinking_water') || rawName.includes('fontana') || rawName.includes('sorgente');
  const isPicnic = poi.type === POIType.PICNIC || rawType.includes('picnic') || rawName.includes('picnic');
  const isViewpoint = poi.type === POIType.VIEWPOINT || rawType.includes('panoram') || rawType.includes('viewpoint') || rawType.includes('peak') || rawName.includes('cima');

  if (isSelected) {
    const cardWidth = Math.min(195, typeof window !== 'undefined' ? window.innerWidth - 32 : 195);
    
    const signalLevel = analysis ? analysis.signalEstimate.level : poi.signal;
    
    let signalColor = 'text-zinc-500';
    let signalText = 'N/D';
    let signalIconColor = '#71717a';

    if (signalLevel === SignalStrength.EXCELLENT || signalLevel === SignalStrength.HIGH) {
        signalColor = 'text-emerald-400';
        signalIconColor = '#34d399';
        signalText = signalLevel;
    } else if (signalLevel === SignalStrength.MEDIUM) {
        signalColor = 'text-yellow-400';
        signalIconColor = '#facc15';
        signalText = signalLevel;
    } else if (signalLevel === SignalStrength.LOW) {
        signalColor = 'text-orange-400';
        signalIconColor = '#fb923c';
        signalText = signalLevel;
    } else if (signalLevel === SignalStrength.NONE) {
        signalColor = 'text-red-400';
        signalIconColor = '#f87171';
        signalText = 'No Segnale';
    } else {
        signalText = 'Verifica...';
    }

    const favBtnClass = isFavorite 
      ? 'bg-red-900/30 border-red-500/50 text-red-500' 
      : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200';

    const favIconFill = isFavorite ? '#ef4444' : 'none';
    const altText = poi.altitude > 0 ? `${poi.altitude} m` : 'Rilevamento...';

    // Mini icona tipologia coerente con i filtri per l'header del popup
    let typeIconSvg = '';
    let typeTextColor = 'text-orange-500';

    if (isBivouac) {
      typeTextColor = 'text-orange-500';
      typeIconSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/></svg>`;
    } else if (isRefuge) {
      typeTextColor = 'text-rose-400';
      typeIconSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`;
    } else if (isFountain) {
      typeTextColor = 'text-sky-400';
      typeIconSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/></svg>`;
    } else if (isPicnic) {
      typeTextColor = 'text-emerald-400';
      typeIconSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
    } else {
      typeTextColor = 'text-purple-400';
      typeIconSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`;
    }

    return divIcon({
      className: 'custom-poi-marker-expanded',
      html: `
        <div style="position: absolute; bottom: 0; left: 50%; transform: translate(-50%, 0) rotate(var(--map-counter-rotation, 0deg)); width: ${cardWidth}px; max-width: calc(100vw - 32px); box-sizing: border-box;" class="flex flex-col items-center pointer-events-auto origin-bottom transition-all duration-200 ease-out z-[9999]">
            <div class="bg-zinc-900 border border-orange-500 rounded-xl shadow-2xl p-3 flex flex-col justify-between cursor-default w-full" style="min-height: 120px;">
                <div>
                   <div class="flex justify-between items-center gap-1 mb-1">
                      <div class="text-xs font-bold ${typeTextColor} uppercase tracking-wide truncate max-w-[115px] flex items-center gap-1">
                         ${typeIconSvg}
                         <span class="truncate">${escapeHtml(poi.categoryLabel || poi.type)}</span>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                         <div class="text-[11px] font-mono text-zinc-300 bg-zinc-800 border border-orange-500/30 px-1.5 py-0.5 rounded">${escapeHtml(altText)}</div>
                         <button onclick="window.closeMountProPopup(event)" class="w-5 h-5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center border border-zinc-700 cursor-pointer" title="Chiudi">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                         </button>
                      </div>
                   </div>
                   <h3 class="font-bold text-sm text-white leading-tight mb-2 pr-1 line-clamp-2">${escapeHtml(poi.name)}</h3>
                   
                   <div class="flex items-center gap-1.5 mb-2 flex-wrap">
                      <div class="flex items-center gap-1.5 bg-zinc-800/80 rounded-md px-2 py-1 border border-zinc-700/50">
                         <svg viewBox="0 0 24 24" fill="none" stroke="${signalIconColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-3 h-3">
                            <path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 20V4"/>
                         </svg>
                         <span class="text-[10px] font-bold ${signalColor}">${escapeHtml(signalText)}</span>
                      </div>
                      ${poi.userNote ? `<span class="text-[9px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-700/50 px-1.5 py-0.5 rounded">Nota</span>` : analysis?.weather ? `<span class="text-[9px] text-zinc-400 italic truncate max-w-[70px]">${analysis.weather.savedAt ? 'Meteo salvato' : 'Meteo OK'}</span>` : ''}
                   </div>
                </div>
                <div class="flex gap-1.5 mt-auto pt-1">
                    <button onclick="window.openMountProDetails(event, ${jsArgAttr(poi.id)})" class="flex-1 bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-bold py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer shadow">
                       Dettagli
                    </button>
                    <button onclick="window.toggleMountProTourWaypoint(event, ${jsArgAttr(poi.id)})" class="px-1.5 h-7 flex items-center justify-center gap-0.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-emerald-400 hover:bg-emerald-900/50 text-[9px] font-bold transition-all cursor-pointer" title="Aggiungi / Rimuovi Tappa dal Tour">
                       +Tour
                    </button>
                    <button onclick="window.toggleMountProTargetLock(event, ${jsArgAttr(poi.id)})" class="w-7 h-7 flex items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-950/40 text-cyan-400 hover:bg-cyan-900/50 transition-all cursor-pointer" title="Punta con Bussola (Target Lock)">
                       <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
                       </svg>
                    </button>
                    <button onclick="window.toggleMountProFavorite(event, ${jsArgAttr(poi.id)})" class="w-7 h-7 flex items-center justify-center rounded-lg border transition-all cursor-pointer ${favBtnClass}" title="Preferito">
                       <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="${favIconFill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
                       </svg>
                    </button>
                </div>
            </div>
            <!-- Punta arancio del popup, posizionata precisamente all'altezza del punto POI -->
            <div class="w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[8px] border-t-orange-500 -mt-px shrink-0"></div>
        </div>
      `,
      iconSize: [cardWidth, 0], 
      iconAnchor: [cardWidth / 2, 0], 
    });
  }

  let size = 30;
  let baseColor = '#0284c7';
  let innerSvg = '';
  let isPin = false;

  if (isBivouac) {
    size = 35;
    baseColor = '#ea580c'; // Arancio Bivacco CAI
    isPin = true;
    const color = isFavorite ? '#ef4444' : baseColor;
    innerSvg = `
      <!-- Pin Bivacco CAI con icona Tenda Lucide (identica al filtro) -->
      <path d="M12 2C7.58 2 4 5.58 4 10C4 15.2 12 22 12 22C12 22 20 15.2 20 10C20 5.58 16.42 2 12 2Z" fill="${color}" stroke="white" stroke-width="1.5"/>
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
      <path d="M12 2C7.58 2 4 5.58 4 10C4 15.2 12 22 12 22C12 22 20 15.2 20 10C20 5.58 16.42 2 12 2Z" fill="${color}" stroke="white" stroke-width="1.5"/>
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
      <circle cx="12" cy="12" r="10" fill="${color}" stroke="white" stroke-width="2"/>
      <g transform="translate(4.8, 4.8) scale(0.6)" fill="white" stroke="white" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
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
      <circle cx="12" cy="12" r="10" fill="${color}" stroke="white" stroke-width="2"/>
      <g transform="translate(5, 5) scale(0.58)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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
      <circle cx="12" cy="12" r="10" fill="${color}" stroke="white" stroke-width="2"/>
      <g transform="translate(5, 5) scale(0.58)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="white"/>
      </g>
    `;
  }

  return divIcon({
    className: 'custom-poi-marker',
    html: `
      <div class="w-full h-full drop-shadow-lg transition-all duration-300 ${isPin ? 'origin-bottom' : 'origin-center'} hover:scale-110 cursor-pointer">
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
          ${innerSvg}
          ${isFavorite ? `<circle cx="${isPin ? 18 : 19}" cy="${isPin ? 6 : 5}" r="3" fill="#ef4444" stroke="white" stroke-width="1"/>` : ''}
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: isPin ? [size / 2, size] : [size / 2, size / 2],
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

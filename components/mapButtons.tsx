// Nome e simbolo dei pulsanti della mappa: gli stessi sulla mappa, in cima alla Lista e in Impostazioni › Aspetto.
import React from 'react';
import { CloudSun, Filter, Footprints, Layers, Locate, Mountain, MountainSnow, Plus, Ruler, Search } from 'lucide-react';
import type { CornerButton, SideButton, TopButton } from '../services/layoutChoices.ts';
import type { SportId } from '../services/sportPresets.ts';
import { SPORT_ICONS } from './SportChoice.tsx';

export type MapButtonId = TopButton | SideButton | CornerButton;
export const MAP_BUTTONS: Record<MapButtonId, { label: string; icon: React.ReactNode }> = {
  search: { label: 'Cerca', icon: <Search size={18} /> },
  sport: { label: 'Sport', icon: <Mountain size={18} /> },
  view3d: { label: '3D', icon: <span className="text-sm font-black">3D</span> },
  filters: { label: 'Filtri', icon: <Filter size={17} /> },
  trails: { label: 'Percorsi', icon: <Footprints size={18} /> },
  layers: { label: 'Mappe', icon: <Layers size={20} /> },
  locate: { label: 'Posizione', icon: <Locate size={21} /> },
  zoom: { label: '+ e −', icon: <Plus size={21} /> },
  avalanche: { label: 'Valanghe', icon: <MountainSnow size={19} /> },
  weather: { label: 'Meteo', icon: <CloudSun size={20} /> },
  scale: { label: 'Scala', icon: <Ruler size={18} /> },
};

/** Il pulsante Sport ha il simbolo dello sport acceso (richiesta 73): l'omino di prima era quello del profilo e non diceva quale */
export const buttonIcon = (id: MapButtonId, sport: SportId) => {
  if (id !== 'sport') return MAP_BUTTONS[id].icon;
  const Icon = SPORT_ICONS[sport];
  return <Icon size={20} />;
};

/** Pulsanti tolti dalla mappa, in cima alla Lista (scelta del proprietario, 31/12/2026): così nessun menu resta chiuso fuori.
 *  Cerca e Filtri non ci sono perché la Lista li ha già in alto. */
export function RemovedButtons({ ids, sport, onOpen }: { ids: MapButtonId[]; sport: SportId; onOpen: (id: MapButtonId) => void }) {
  if (!ids.length) return null;
  return (
    <div data-removed-buttons className="px-4 pb-3">
      <h2 className="pb-1.5 text-xs font-normal text-zinc-400">Tolti dalla mappa</h2>
      <div className="flex flex-wrap gap-2">
        {ids.map(id => (
          <button key={id} type="button" data-removed={id} onClick={() => onOpen(id)} className="flex touch min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 active:bg-zinc-700">
            {buttonIcon(id, sport)}{id !== 'view3d' && MAP_BUTTONS[id].label}
          </button>
        ))}
      </div>
    </div>
  );
}

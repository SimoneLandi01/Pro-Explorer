// Filtri dei punti: gli stessi nel menu Filtri (SideMenu) e in Impostazioni › Preset sport.
import { Coins, Droplets, Flame, Heart, Home, Unlock } from 'lucide-react';
import { HOME_DISTANCES, type HomePlace } from '../services/homePlace.ts';
import { POI_COLORS_ON_DARK } from '../services/mapIcons.ts';
import type { SavedStartupFiltersState as Filters } from '../services/settingsService.ts';
import { Exposure, POIType } from '../types.ts';
import { KIND_OF_TYPE } from '../utils/placeKind.ts';
import { KindIcon } from './KindIcon.tsx';
import MenuGroup from './MenuGroup.tsx';
import { Choice, GRID, SECTION_TITLE, Tile } from './PanelUi.tsx';
import SafeRange from './SafeRange.tsx';
import { WATER_METERS } from '../utils/nearWater.ts';
import { altitudeText, equipmentCount } from '../utils/poiFilter.ts';

type Set = (v: Partial<Filters>) => void;
const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
const BADGE = 'text-xs font-bold text-orange-500';
// A passi di 50 m; in fondo al cursore vale «senza limite»
const TOP = 4800;
const snap = (v: number) => (v >= TOP ? 4810 : Math.round(v / 50) * 50);

export function PlaceTypes({ f, set }: { f: Filters; set: Set }) {
  return (
    <div className={GRID}>
      {[POIType.BIVOUAC, POIType.REFUGE, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT].map(t => (
        <Tile key={t} label={t} icon={<KindIcon kind={KIND_OF_TYPE[t]} size={16} color={POI_COLORS_ON_DARK[t]} />} on={f.selectedTypes.includes(t)} onToggle={() => set({ selectedTypes: flip(f.selectedTypes, t) })} />
      ))}
    </div>
  );
}

/** id: prefisso dei gruppi, perché quelli aperti in una pagina non si aprano nell'altra */
export function FilterGroups({ id, f, set, home, openProfile }: { id: string; f: Filters; set: Set; home: HomePlace | null; openProfile: () => void }) {
  const { minAltitude, maxAltitude, minCapacity, homeMaxKm = 0 } = f;
  const altitude = altitudeText(minAltitude, maxAltitude), equipment = equipmentCount(f);
  return (
    <>
      <div className={GRID}>
        <Tile wide label="Solo i miei preferiti" icon={<Heart size={16} className="shrink-0" />} on={f.showFavoritesOnly} onToggle={() => set({ showFavoritesOnly: !f.showFavoritesOnly })} />
      </div>

      {/* Gruppi che si aprono con un tocco (A4.3, approvato il 21/12/2026) */}
      <MenuGroup id={`${id}.home`} title="Distanza da casa" badge={home && homeMaxKm > 0 && <span className={BADGE}>{homeMaxKm} km</span>}>
        {home ? (
          <>
            <div role="radiogroup" aria-label="Distanza da casa" className="grid grid-cols-5 gap-1.5">
              {[0, ...HOME_DISTANCES].map(km => (
                <Choice key={km} label={km ? `${km} km` : 'Tutti'} on={homeMaxKm === km} onPick={() => set({ homeMaxKm: km })} />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">In linea d'aria da casa ({home.name})</p>
          </>
        ) : (
          <button type="button" onClick={openProfile} className="touch min-h-9 w-full rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300">Scegli prima dove abiti</button>
        )}
      </MenuGroup>
      <MenuGroup id={`${id}.alt`} title="Quota" badge={altitude && <span className={BADGE}>{altitude}</span>}>
        <div className="text-right text-xs text-zinc-300">{altitude ?? 'Tutte le quote'}</div>
        <div className="relative h-8 px-1">
          <div className="absolute top-1/2 left-0 w-full h-1 bg-zinc-800 rounded-full -translate-y-1/2"></div>
          <div className="absolute top-1/2 h-1 bg-orange-600 rounded-full -translate-y-1/2 z-10 pointer-events-none" style={{ left: `${(minAltitude / TOP) * 100}%`, right: `${100 - (Math.min(maxAltitude, TOP) / TOP) * 100}%` }}></div>
          <SafeRange min="0" max={TOP} step="50" value={minAltitude} onValueChange={v => set({ minAltitude: Math.max(0, Math.min(snap(v), snap(maxAltitude - 100))) })} className="range-input" />
          <SafeRange min="0" max={TOP} step="50" value={Math.min(maxAltitude, TOP)} onValueChange={v => set({ maxAltitude: Math.max(snap(v), snap(minAltitude + 100)) })} className="range-input" />
        </div>
      </MenuGroup>

      <MenuGroup id={`${id}.equip`} title="Dotazioni e posti letto" info="equipment" badge={equipment > 0 && <span className={BADGE}>{equipment}</span>}>
        <div className={GRID}>
          <Tile wide label={`Acqua potabile entro ${WATER_METERS} m`} icon={<Droplets size={16} className="shrink-0" />} on={f.filterWater} onToggle={() => set({ filterWater: !f.filterWater })} />
          <Tile wide label="Fontane e sorgenti: solo potabili" icon={<KindIcon kind="drinking" size={16} />} on={!!f.filterDrinkable} onToggle={() => set({ filterDrinkable: !f.filterDrinkable })} />
          <Tile label="Con tetto, chiusa" icon={<Home size={16} className="shrink-0" />} on={f.filterRoof} onToggle={() => set({ filterRoof: !f.filterRoof })} />
          <Tile label="Stufa o camino" icon={<Flame size={16} className="shrink-0" />} on={f.filterFireplace} onToggle={() => set({ filterFireplace: !f.filterFireplace })} />
          <Tile label="Nascondi privati" icon={<Unlock size={16} className="shrink-0" />} on={f.filterOpen} onToggle={() => set({ filterOpen: !f.filterOpen })} />
          <Tile label="Nascondi a pagamento" icon={<Coins size={16} className="shrink-0" />} on={f.filterFee} onToggle={() => set({ filterFee: !f.filterFee })} />
        </div>
        <div className={`${SECTION_TITLE} pt-1`}>Posti letto minimi</div>
        <div role="radiogroup" aria-label="Posti letto minimi" className="grid grid-cols-5 gap-1.5">
          {[0, 2, 4, 6, 10].map(cap => (
            <Choice key={cap} label={cap === 0 ? 'Tutti' : `${cap}+`} on={minCapacity === cap} onPick={() => set({ minCapacity: cap })} />
          ))}
        </div>
      </MenuGroup>

      <MenuGroup id={`${id}.expo`} title="Esposizione del versante" badge={f.selectedExposures.length > 0 && <span className={BADGE}>{f.selectedExposures.join(' ')}</span>}>
        <div className="grid grid-cols-4 gap-1.5">
          {[Exposure.NORTH, Exposure.SOUTH, Exposure.EAST, Exposure.WEST].map(exp => (
            <Choice key={exp} role="switch" label={exp} on={f.selectedExposures.includes(exp)} onPick={() => set({ selectedExposures: flip(f.selectedExposures, exp) })} />
          ))}
        </div>
      </MenuGroup>
    </>
  );
}

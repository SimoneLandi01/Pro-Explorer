// Legenda della mappa (richiesta 31 del 27/12/2026). Si apre in fondo al menu Mappe e da Impostazioni › Guida dell'app.
// Parte dalla mappa accesa; «Tutte le mappe» mostra ogni voce. Contenuto in services/mapLegend.ts.
import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import { MAP_NAMES, type MapId } from '../services/mapContent.ts';
import { createClusterIcon, createCustomIcon, createSelectedPin } from '../services/mapIcons.ts';
import { mapIconSvg, textureUrl } from '../services/mapImages.ts';
import { ASPECT_LEGEND, COVERAGE_LEGEND, DANGER_LEGEND, EXPIRED_LEGEND, mapLegend, SLOPE_LEGEND, type LegendItem, type Sample } from '../services/mapLegend.ts';
import type { MapTheme } from '../services/mapThemes.ts';
import { POIType, type POI } from '../types.ts';
import { Choice, ColorLegend, GRID, PANEL_TITLE, SECTION_TITLE } from './PanelUi.tsx';
import { webcamIconUrl } from './WebcamCard.tsx';

const W = 52, H = 30;
const CARD = 'rounded-2xl border border-zinc-800 bg-zinc-900 p-3';

/** Gli stessi segnaposto della mappa, in piccolo */
const pin = (type: POIType, favorite = false) => createCustomIcon({ id: 'legenda', name: '', type, coordinates: { lat: 0, lng: 0 }, altitude: 0 } as POI, false, favorite).html as string;
function Marker({ html, size = 28 }: { key?: string; html: string; size?: number }) {
  return <span aria-hidden="true" className="pointer-events-none flex shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />;
}
const TYPES = [POIType.REFUGE, POIType.BIVOUAC, POIType.FOUNTAIN, POIType.PICNIC, POIType.VIEWPOINT];

function Drawing({ sample }: { sample: Sample }) {
  switch (sample.type) {
    case 'line': return (
      <svg aria-hidden="true" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {sample.strokes.map((s, i) => (
          <path key={i} transform={s.dy ? `translate(0 ${s.dy})` : undefined} d={`M-6 ${H / 2 + 3}Q${W / 2} ${H / 2 - 6} ${W + 6} ${H / 2 + 3}`} fill="none" stroke={s.color} strokeOpacity={s.opacity} strokeWidth={s.width}
            strokeLinecap={s.round ? 'round' : 'butt'} strokeDasharray={s.dash?.map(d => d * s.width).join(' ')} />
        ))}
      </svg>
    );
    case 'area': return <span aria-hidden="true" className="block h-full w-full" style={{ background: sample.color, backgroundImage: sample.texture ? `url(${textureUrl(sample.texture)})` : undefined }} />;
    case 'icon': return <Marker html={mapIconSvg(sample.kind)} />;
    case 'name': return (
      <span aria-hidden="true" className={`flex flex-col items-center text-2xs leading-none ${sample.italic ? 'italic' : 'font-bold'}`} style={{ color: sample.color, textShadow: '0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff' }}>
        {sample.dot && <span className="mb-1 h-1.5 w-1.5 rounded-full ring-1 ring-white" style={{ background: sample.dot }} />}{sample.text}
      </span>
    );
    case 'marks': return <>{sample.marks.map((m): ReactNode => {
      if (m === 'types') return TYPES.map(t => <Marker key={t} html={pin(t)} />);
      if (m === 'favorite') return <Marker key={m} html={pin(POIType.REFUGE, true)} />;
      if (m === 'picked') return <Marker key={m} html={createSelectedPin('rifugio').html as string} />;
      if (m === 'group') return <Marker key={m} html={createClusterIcon({ byType: { [POIType.REFUGE]: 12 } }).html as string} />;
      if (m === 'webcam-group') return <span key={m} aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#0f766e] text-xs text-white">5</span>;
      return <img key={m} alt="" width={24} height={24} src={webcamIconUrl(m === 'webcam-photo')} />;
    })}</>;
  }
}

function Row({ item }: { key?: string; item: LegendItem }) {
  const wide = item.sample.type === 'marks' && item.sample.marks[0] === 'types';
  return (
    <li data-legend-item={item.label} className="flex min-h-9 items-center gap-2">
      <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ minWidth: W, height: wide ? 36 : H, padding: wide ? '0 6px' : 0, background: item.bg }}><Drawing sample={item.sample} /></span>
      <span className="min-w-0">
        <span className="block text-sm leading-tight text-zinc-100">{item.label}</span>
        {item.note && <span className="mt-0.5 block text-2xs leading-snug text-zinc-400">{item.note}</span>}
      </span>
    </li>
  );
}

interface Props { map: MapId; theme: MapTheme; hasOutdoor: boolean; backLabel: string; onClose: () => void }

/** Sta in document.body come il menu Mappe: dentro l'app il menu la coprirebbe */
export default function LegendPage(props: Props) {
  return createPortal(<LegendContent {...props} />, document.body);
}

export function LegendContent({ map, theme, hasOutdoor, backLabel, onClose }: Props) {
  const [all, setAll] = useState(false);
  const sections = useMemo(() => mapLegend(all ? 'all' : map, theme), [all, map, theme]);
  const snow = all || map === 'neve' || map === 'nevesat';
  const colors: [title: string, items: [string, string][]][] = [
    ...(snow ? [['Neve stimata', [...(all || map === 'neve' ? [['Mappa Neve', 'rgb(80 150 255 / 0.4)']] : []), ...(all || map === 'nevesat' ? [['Neve satellite', '#ffffff']] : [])]] as [string, [string, string][]]] : []),
    ['Pendenze oltre 30°', SLOPE_LEGEND], ['Esposizione dei versanti', ASPECT_LEGEND], ['Copertura del telefono', COVERAGE_LEGEND], ['Pericolo valanghe', [...DANGER_LEGEND, ...EXPIRED_LEGEND]],
  ];
  return (
    <div data-legend-page role="dialog" aria-label="Legenda" className="fixed inset-0 z-[7700] flex flex-col bg-zinc-950 pt-[env(safe-area-inset-top)] text-zinc-100 animate-in fade-in duration-150">
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-800 px-4 py-3">
        <button type="button" onClick={onClose} aria-label={backLabel} title={backLabel} className="flex touch-all h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 active:bg-zinc-700">
          <ChevronLeft size={18} className="text-orange-400" />
        </button>
        <h1 className={PANEL_TITLE}>Legenda</h1>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-xl space-y-4 p-4 pb-[calc(env(safe-area-inset-bottom)+32px)]">
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-zinc-300">{all ? 'Simboli di ogni mappa' : `Simboli della mappa ${MAP_NAMES[map]}`}</p>
            <div className="grid w-36 shrink-0"><Choice role="switch" label="Tutte le mappe" on={all} onPick={() => setAll(!all)} /></div>
          </div>
          {!hasOutdoor && <p className="text-xs leading-snug text-amber-200">La mappa Montagna non è sul telefono e la rete non risponde: intanto vedi quella di OpenStreetMap, con simboli diversi da questi.</p>}
          {sections.map(s => (
            <section key={s.id} data-legend-section={s.id}>
              <h2 className={`${SECTION_TITLE} mb-1.5 px-1`}>{s.title}</h2>
              <div className={CARD}>
                {s.note && <p className="mb-2.5 text-2xs leading-snug text-zinc-400">{s.note}</p>}
                <ul className={`grid gap-x-3 gap-y-2.5 ${s.oneColumn ? '' : 'grid-cols-2'}`}>{s.items.map(i => <Row key={i.label} item={i} />)}</ul>
              </div>
            </section>
          ))}
          <section data-legend-section="colori">
            <h2 className={`${SECTION_TITLE} mb-1.5 px-1`}>Colori da accendere nel menu Mappe</h2>
            <div className={`${CARD} space-y-2.5`}>
              {colors.map(([title, items]) => (
                <div key={title}><h3 className="mb-1 px-1 text-sm leading-tight">{title}</h3><ColorLegend items={items} /></div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

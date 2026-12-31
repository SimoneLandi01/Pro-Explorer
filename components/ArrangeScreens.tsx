// Schermate che si sistemano da Impostazioni › Aspetto (richieste 62 e 66): mappa, scheda della traccia, uscita registrata.
// Il gesto è uno solo (Arranger.tsx); qui sta che cosa si muove in ognuna. Regole dei posti in services/layoutChoices.ts.
import React from 'react';
import { arrangeTo, CORNER_BUTTONS, DEFAULT_LAYOUT, isDefault, placeTop, putTop, RECORD_LABELS, SCALE_PLACES, shown, swapped, toggled, TOP_PLACES, TRACK_LABELS, type Arrange, type LayoutChoices, type RecordNumber, type ScalePlace, type SideButton, type TopButton, type TopPlace, type TrackNumber } from '../services/layoutChoices.ts';
import type { RecorderStatus } from '../services/recorder.ts';
import Arranger, { type ArrangeItem, type ArrangeTarget, type Box } from './Arranger.tsx';
import type { SportId } from '../services/sportPresets.ts';
import { buttonIcon, MAP_BUTTONS, type MapButtonId } from './mapButtons.tsx';
import { PANEL_TITLE } from './PanelUi.tsx';
import RecordCard from './RecordCard.tsx';
import TrackNumberCell from './TrackNumberCell.tsx';

export type ArrangeScreen = 'map' | 'track' | 'record';
interface Props { sport: SportId; layout: LayoutChoices; onChange: (next: LayoutChoices) => void; onDone: () => void }

const SEL: Record<MapButtonId | 'sos', string> = {
  search: '[data-tour="search"]', sport: '[data-tour="profile"]', view3d: '[data-tour="view3d"]', filters: '[data-tour="filters"]', trails: '[data-tour="trails"]',
  avalanche: '[data-tour="avalanche"]', layers: '[data-tour="layers"]', locate: '[data-tour="locate"]', zoom: '[data-zoom]', weather: '[data-tour="weather-chip"]', scale: '[aria-label^="Scala:"]', sos: '[data-tour="sos"]',
};
const GAP = 6;
/** Posto in alto, anche vuoto: si ricava dalla Lista, che c'è sempre, e dalla larghezza della barra */
const topBox = (p: TopPlace): Box | undefined => {
  const list = document.querySelector('[data-tour="list"]'), bar = list?.parentElement?.getBoundingClientRect(), r = list?.getBoundingClientRect();
  if (!bar || !r) return undefined;
  const w = r.width, step = w + GAP;
  const x = { next: r.x + step, under: r.x, inner: bar.right - w - step, corner: bar.right - w, below: bar.right - w }[p];
  return { x, y: p === 'under' || p === 'below' ? r.y + step : r.y, w, h: w };
};

function ArrangeMap({ sport, layout, onChange, onDone }: Props) {
  const { top, side, corner, scale, hand } = layout, base = DEFAULT_LAYOUT, now = placeTop(top.order, x => !top.off.includes(x));
  const item = (id: MapButtonId, on: boolean, more?: Partial<ArrangeItem>): ArrangeItem => ({ id, label: MAP_BUTTONS[id].label, icon: buttonIcon(id, sport), sel: on ? SEL[id] : undefined, ...more });
  const items: ArrangeItem[] = [
    ...top.order.map(x => item(x, !top.off.includes(x))),
    ...side.order.map(x => item(x, !side.off.includes(x), { fixed: x !== 'zoom' })),
    ...CORNER_BUTTONS.map(x => item(x, !corner.off.includes(x), { still: x !== 'scale' })),
    { id: 'sos', label: 'SOS', sel: SEL.sos, fixed: true },
  ];
  const isTop = (id: string): id is TopButton => top.order.includes(id as TopButton);
  // La scala sta in tre posti: quelli vuoti si ricavano dalle due colonne in basso
  const left = hand === 'left', beside = !corner.off.includes('weather'), scaleNow = corner.off.includes('scale') ? null : scale === 'beside' && !beside ? 'under' : scale;
  const scaleBox = (p: ScalePlace, of: (id: string) => Box | undefined): Box | undefined => {
    const col = document.querySelector(p === 'across' ? '[data-map-side]' : '[data-map-left]')?.getBoundingClientRect(), wx = of('weather'), { w, h } = of('scale') ?? { w: 130, h: 20 };
    if (!col || (p === 'beside' && !wx)) return undefined;
    const toRight = (p === 'across') !== left; // colonna appoggiata al bordo destro
    const x = p === 'beside' ? (left ? wx!.x - 20 - w : wx!.x + wx!.w + 20) : toRight ? col.right - w : col.x;
    return { x, y: (p === 'beside' ? wx!.y + wx!.h : col.bottom) - h, w, h };
  };
  const targets = (id: string): ArrangeTarget[] => {
    if (id === 'scale') return SCALE_PLACES.filter(p => p !== 'beside' || beside).map(p => ({ key: p, here: p === scaleNow, box: of => scaleBox(p, of) }));
    if (isTop(id)) return TOP_PLACES.filter(p => now[p] === id || putTop(top, id, p)).map(p => ({ key: p, here: now[p] === id, box: of => (now[p] && of(now[p]!)) || topBox(p) }));
    // Dall'altra parte: le due colonne si scambiano, SOS compreso
    if (id === 'sos') return [{ key: 'lato', way: left ? -1 : 1, box: of => of('locate') }];
    return [...shown(side).map(x => ({ key: x, here: x === id })), { key: 'lato', way: left ? 1 : -1, box: of => of('sos') }];
  };
  const onDrop = (id: string, key: string) => {
    if (isTop(id)) { const next = putTop(top, id, key as TopPlace); if (next) onChange({ ...layout, top: next }); return; }
    if (id === 'scale') { onChange({ ...layout, scale: key as ScalePlace, corner: { ...corner, off: corner.off.filter(x => x !== 'scale') } }); return; }
    const on = id === 'sos' ? side : { ...side, off: side.off.filter(x => x !== id) };
    onChange(key === 'lato' ? { ...layout, side: on, hand: hand === 'left' ? 'right' : 'left' } : { ...layout, side: { ...on, order: swapped(side.order, id as SideButton, key as SideButton) } });
  };
  const onToggle = (id: string) => {
    if (isTop(id)) onChange({ ...layout, top: toggled(top, id) });
    else if (id === 'zoom') onChange({ ...layout, side: toggled(side, 'zoom') });
    else if (id === 'avalanche' || id === 'weather' || id === 'scale') onChange({ ...layout, corner: toggled(corner, id) });
  };
  const changed = !isDefault([top, side, corner, scale, hand], [base.top, base.side, base.corner, base.scale, base.hand]);
  return (
    <Arranger title="Sistema la mappa" hint="Trascina un pulsante per spostarlo, toccalo per toglierlo. Porta SOS o Mappe dall'altra parte per scambiare i lati. I tolti si aprono dalla Lista."
      items={items} targets={targets} onDrop={onDrop} onToggle={onToggle} onDone={onDone}
      onReset={changed ? () => onChange({ ...layout, top: base.top, side: base.side, corner: base.corner, scale: base.scale, hand: base.hand }) : undefined} />
  );
}

/** Numeri di una scheda: stanno in fila, uno trascinato su un altro lo scambia; da tolto prende il suo posto */
function ArrangeNumbers<T extends string>({ value, base, labels, onChange, ...rest }: {
  title: string; hint: string; value: Arrange<T>; base: Arrange<T>; labels: Record<T, string>; onChange: (next: Arrange<T>) => void; onDone: () => void; before?: boolean; children: React.ReactNode;
}) {
  const on = shown(value);
  return (
    <Arranger {...rest}
      items={value.order.map(x => ({ id: x, label: labels[x], sel: on.includes(x) ? `[data-arranger] [data-number="${x}"]` : undefined }))}
      targets={id => on.map(x => ({ key: x, here: x === id }))}
      onDrop={(id, key) => onChange(arrangeTo(value, id as T, key as T))}
      onToggle={id => onChange(toggled(value, id as T))}
      onReset={isDefault(value, base) ? undefined : () => onChange(base)} />
  );
}

const SAMPLE: Record<TrackNumber, [string, string?]> = { distance: ['12,4', 'km'], up: ['+860', 'm'], time: ['5 h 10 min'], max: ['2752', 'm'], min: ['1892', 'm'], slope: ['34%'], vam: ['410', 'm/h'], down: ['-860', 'm'], speed: ['2,4', 'km/h'] };
const OUTING: RecorderStatus = { state: 'paused', elapsedMs: 8_040_000, movingMs: 6_900_000, meters: 5200, up: 640, down: 120, maxSpeed: 1.6, verticalRate: 380, slope: 18, pressure: 812, steps: 7450, lat: 46.4769, lng: 11.7706 };
const nothing = () => {};

function ArrangeTrack({ layout, onChange, onDone }: Props) {
  const on = shown(layout.track), cell = (id: TrackNumber, size: 'small' | 'plain') => <TrackNumberCell key={id} id={id} value={SAMPLE[id][0]} unit={SAMPLE[id][1]} size={size} />;
  return (
    <ArrangeNumbers title="Sistema la scheda della traccia" hint="Trascina un numero per spostarlo, toccalo per toglierlo." value={layout.track} base={DEFAULT_LAYOUT.track} labels={TRACK_LABELS} onChange={track => onChange({ ...layout, track })} onDone={onDone}>
      <div data-arrange-sample className="w-full max-w-md space-y-3 rounded-2xl border border-zinc-700 bg-zinc-900 p-4 shadow-2xl">
        <h3 className={PANEL_TITLE}>Traccia d'esempio</h3>
        <div className="space-y-1.5">
          <h4 className="text-2xs text-zinc-400">Sempre in vista</h4>
          <div className="grid min-h-11 grid-cols-5">{on.slice(0, 5).map(x => cell(x, 'small'))}</div>
        </div>
        {on.length > 5 && (
          <div className="space-y-1.5">
            <h4 className="text-2xs text-zinc-400">Aprendo la scheda, sotto i primi cinque</h4>
            <div className="grid grid-cols-4 gap-1.5">{on.slice(5).map(x => cell(x, 'plain'))}</div>
          </div>
        )}
      </div>
    </ArrangeNumbers>
  );
}

function ArrangeRecord({ layout, onChange, onDone }: Props) {
  return (
    <ArrangeNumbers before title="Sistema l'uscita registrata" hint="Trascina un numero per spostarlo, toccalo per toglierlo. Tempo e distanza ci sono sempre." value={layout.record} base={DEFAULT_LAYOUT.record} labels={RECORD_LABELS} onChange={record => onChange({ ...layout, record })} onDone={onDone}>
      {/* isolate: la scheda vera sta sopra la mappa, qui deve stare sotto le zone da toccare */}
      <div data-arrange-sample inert className="isolate w-full max-w-md">
        <RecordCard sample numbers={shown(layout.record) as RecordNumber[]} status={OUTING} open setOpen={nothing} pace={{ horizKmh: 4, ascentMh: 350 }} saving={false} onCommand={nothing} onSave={nothing} onDiscard={nothing} />
      </div>
    </ArrangeNumbers>
  );
}

export default function ArrangeScreens({ screen, ...props }: Props & { screen: ArrangeScreen }) {
  return screen === 'map' ? <ArrangeMap {...props} /> : screen === 'track' ? <ArrangeTrack {...props} /> : <ArrangeRecord {...props} />;
}

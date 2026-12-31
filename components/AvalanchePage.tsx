// Pagina del bollettino valanghe di una zona (richiesta 63, misura «Tutto»). Si apre dal Meteo, dalla scheda di un punto,
// dal menu Mappe e toccando una zona colorata della mappa.
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  ASPECT_LABELS, type AvalancheData, type BulletinSet, DANGER_COLORS, DANGER_EXPIRED, DANGER_LABELS, type DangerLevel, type DangerRating, type MicroRegionBulletin, PROBLEM_LABELS,
  checkSlopeAgainstBulletin, currentBulletinFor, elevationLabel, findMicroRegionId, frequencyLabel, isBulletinExpired, nextBulletinFor, officialBulletinUrl, periodLabel, zoneCenter,
} from '../services/avalancheService.ts';
import { type DayDanger, HISTORY_DAYS, dayOf, highLow, loadHistory, savedHistory } from '../services/avalancheHistory.ts';
import { getDistance } from '../utils/geo.ts';
import { useOnline } from '../hooks/useOnline.ts';
import { slopeText, useTerrain } from '../hooks/useTerrain.ts';
import { Box, CloseButton, ICON_BUTTON, InfoButton, LINK, NEEDS_NET, PANEL_TITLE } from './PanelUi.tsx';
import SiteLink from './SiteLink.tsx';

/** Dove si apre la pagina; point: il posto è un punto scelto, quindi si guarda anche il suo pendio */
export interface BulletinSpot { lat: number; lng: number; point?: boolean }

const SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Più di così l'elenco delle zone nasconde il resto */
const NEAR = 5;

/** Rosa delle esposizioni: settori critici pieni, il versante del punto con il bordo bianco.
 *  Senza versanti nel bollettino valgono tutti, come nel controllo del pendio. */
export const AspectRose: React.FC<{ aspects: string[]; highlight?: string | null; size?: number }> = ({ aspects, highlight, size = 38 }) => {
  const r = size / 2;
  const wedge = (i: number) => {
    const a0 = ((i * 45 - 22.5 - 90) * Math.PI) / 180;
    const a1 = ((i * 45 + 22.5 - 90) * Math.PI) / 180;
    const ri = r - 1;
    return `M${r},${r} L${r + ri * Math.cos(a0)},${r + ri * Math.sin(a0)} A${ri},${ri} 0 0 1 ${r + ri * Math.cos(a1)},${r + ri * Math.sin(a1)} Z`;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-label={`Esposizioni critiche: ${aspects.map(a => ASPECT_LABELS[a] || a).join(', ') || 'tutte'}`}>
      {SECTORS.map((s, i) => (
        <path key={s} d={wedge(i)} fill={!aspects.length || aspects.includes(s) ? '#f97316' : '#3f3f46'} stroke={highlight === s ? '#ffffff' : '#18181b'} strokeWidth={highlight === s ? 1.8 : 0.8} />
      ))}
      <text x={r} y={7} textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#e4e4e7">N</text>
    </svg>
  );
};

export const DangerBadge: React.FC<{ level: DangerLevel; small?: boolean }> = ({ level, small }) => (
  <span data-danger={level} className={`inline-flex shrink-0 items-center justify-center rounded-md font-black ${level === 5 ? 'text-white' : 'text-black'} ${small ? 'h-6 w-6 text-xs' : 'h-8 w-8 text-base'}`} style={{ background: DANGER_COLORS[level] }}>
    {level || '–'}
  </span>
);

/** «Marcato», senza il numero che è già nel quadratino */
export const dangerName = (level: DangerLevel) => DANGER_LABELS[level].replace(/^\d - /, '');
const fmtTime = (iso: string) => (iso ? new Date(iso).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
/** I nomi ufficiali hanno spazi che non vanno a capo */
export const zoneName = (b: MicroRegionBulletin) => b.regionName.replace(/\u00a0/g, ' ');

/** Mattino e pomeriggio separati solo se il bollettino li distingue */
function periods(ratings: DangerRating[]): { label: string; ratings: DangerRating[] }[] {
  if (!ratings.some(r => r.period === 'earlier' || r.period === 'later')) return [{ label: '', ratings }];
  return ['earlier', 'later'].map(p => ({ label: periodLabel(p), ratings: ratings.filter(r => r.period === p || r.period === 'all_day') }));
}

/** La montagna divisa alla quota del bollettino, con il colore del grado sopra e sotto */
function DangerMountain({ ratings }: { ratings: DangerRating[] }) {
  const [high, below] = highLow(ratings), low = ratings.some(r => r.lower != null || r.upper != null || r.lowerTreeline || r.upperTreeline) ? below : high;
  return (
    <svg width="92" height="62" viewBox="0 0 92 62" className="shrink-0" aria-hidden="true">
      <path d="M46 3 L62 29 H30 Z" fill={DANGER_COLORS[high]} />
      <path d="M29 31 H63 L82 60 H10 Z" fill={DANGER_COLORS[low]} />
      <text x="46" y="25" textAnchor="middle" fontSize="13" fontWeight="900" fill={high === 5 ? '#fff' : '#000'}>{high || '–'}</text>
      <text x="46" y="51" textAnchor="middle" fontSize="13" fontWeight="900" fill={low === 5 ? '#fff' : '#000'}>{low || '–'}</text>
    </svg>
  );
}
/** Segnale del grado, libero sulla mappa (proprietario: «bello anche senza il quadrato nero»): rombo con montagna e numero, sotto
 *  cinque trattini accesi fino al grado. Il bordo scuro lo stacca da neve, prati e satellite */
export function DangerSign({ level }: { level: DangerLevel }) {
  const color = level ? DANGER_COLORS[level] : DANGER_EXPIRED;
  return (
    <svg data-danger={level} width="44" height="50" viewBox="-1 -1 42 48" className="drop-shadow-md" aria-hidden="true">
      <path d="M20 2 L37.5 19 L20 36 L2.5 19 Z" fill={color} stroke="#18181b" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 2 L37 18.5 H3 Z" fill="#18181b" />
      <path d="M20 3 L26.5 9.3 L23 11.6 L20 9 L17 11.6 L13.5 9.3 Z" fill="#fff" />
      <text x="20" y="31" textAnchor="middle" fontSize="13.5" fontWeight="900" fill={level === 5 ? '#fff' : '#000'}>{level || '–'}</text>
      {[1, 2, 3, 4, 5].map(n => <rect key={n} x={n * 8 - 7.5} y="40.5" width="7" height="4.5" rx="1.5" fill={n <= level ? color : '#fff'} stroke="#18181b" />)}
    </svg>
  );
}

function HistoryChart({ days }: { days: (DayDanger & { today?: boolean })[] }) {
  const cell = (level: DangerLevel, round: string) => (
    <span className={`flex h-6 items-center justify-center text-xs font-black ${round} ${level === 5 ? 'text-white' : 'text-black'}`} style={{ background: DANGER_COLORS[level] }}>{level || '–'}</span>
  );
  return (
    <ol className="flex gap-1">
      {days.map(d => (
        <li key={d.day} data-history-day={d.day} className="min-w-0 flex-1 text-center" aria-label={`${d.day}: ${d.high} in alto, ${d.low} in basso`}>
          {cell(d.high, 'rounded-t-md')}<span className="block h-px" />{cell(d.low, 'rounded-b-md')}
          <span className={`mt-1 block text-2xs ${d.today ? 'font-bold text-white' : 'text-zinc-400'}`}>{new Date(`${d.day}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short' })}</span>
        </li>
      ))}
    </ol>
  );
}

const VERDICT = {
  pericolo: 'border-red-500/40 bg-red-500/15 text-red-200',
  attenzione: 'border-amber-500/40 bg-amber-500/15 text-amber-100',
  ok: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-400',
};

/** Zone con un bollettino, dalla più vicina */
function nearZones(a: AvalancheData, zone: string | null, spot: BulletinSpot): MicroRegionBulletin[] {
  return (a.regions ?? []).filter(r => r.properties.id !== zone)
    .map(r => ({ b: currentBulletinFor(a.set, r.properties.id), c: zoneCenter(r) }))
    .filter((x): x is { b: MicroRegionBulletin; c: { lat: number; lng: number } } => !!x.b && !isBulletinExpired(x.b))
    .sort((x, y) => getDistance(spot.lat, spot.lng, x.c.lat, x.c.lng) - getDistance(spot.lat, spot.lng, y.c.lat, y.c.lng))
    .map(x => x.b);
}

export default function AvalanchePage({ avalanche, spot, onClose }: { avalanche: AvalancheData; spot: BulletinSpot; onClose: () => void; key?: React.Key }) {
  const { set, regions, loading, error, refresh } = avalanche, offline = !useOnline();
  const home = useMemo(() => (regions ? findMicroRegionId(regions, spot.lat, spot.lng) : null), [regions, spot]);
  const [picked, setPicked] = useState<string | null>(null);
  const [day, setDay] = useState<'oggi' | 'domani'>('oggi');
  const [all, setAll] = useState(false);
  const zone = picked ?? home, today = zone ? currentBulletinFor(set, zone) : null, tomorrow = zone ? nextBulletinFor(set, zone) : null;
  const shown = day === 'domani' && tomorrow ? tomorrow : today, expired = !!shown && isBulletinExpired(shown);
  const here = !!spot.point && zone === home, { terrain, loading: terrainLoading } = useTerrain(here ? spot : null);
  // Con un bollettino scaduto niente giudizio sul pendio: un «verde» vecchio sarebbe pericoloso
  const check = here && shown && terrain && !expired ? checkSlopeAgainstBulletin(shown, terrain) : null;
  const zones = useMemo(() => nearZones(avalanche, zone, spot), [set, regions, zone, spot]);

  const [history, setHistory] = useState<{ zone: string; days: DayDanger[]; state: 'cerco' | 'pronto' | 'errore' } | null>(() => (zone ? { zone, days: savedHistory(zone), state: 'pronto' } : null));
  useEffect(() => {
    if (!zone) return;
    const saved = savedHistory(zone);
    setHistory({ zone, days: saved, state: offline ? 'pronto' : 'cerco' });
    if (offline) return;
    const stop = new AbortController();
    loadHistory(zone, stop.signal).then(days => { if (!stop.signal.aborted) setHistory({ zone, days, state: 'pronto' }); })
      .catch(() => { if (!stop.signal.aborted) setHistory({ zone, days: saved, state: 'errore' }); });
    return () => stop.abort();
  }, [zone, offline]);
  const chart = useMemo(() => {
    if (!today || isBulletinExpired(today) || history?.zone !== zone) return [];
    const [high, low] = highLow(today.ratings), now = dayOf(today);
    return [...history.days.filter(d => d.day < now).slice(-HISTORY_DAYS), { day: now, high, low, today: true }];
  }, [history, today, zone]);

  const texts = shown ? [['Valanghe', shown.activity], ['Manto nevoso', shown.snowpack], ['Tendenza', shown.tendency]].filter(t => t[1]) : [];
  const pickZone = (id: string) => { setPicked(id); setDay('oggi'); setAll(false); document.querySelector('[data-avalanche-scroll]')?.scrollTo(0, 0); };

  return (
    <div data-avalanche-page data-zone={zone ?? ''} className="fixed inset-0 z-[6050] flex flex-col bg-zinc-950 animate-in fade-in slide-in-from-bottom-10 duration-300">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-900 p-4">
        <h2 className={`${PANEL_TITLE} flex items-center`}>Bollettino valanghe<InfoButton id="avalanche" className="-my-3" /></h2>
        <div className="-my-2 -mr-2 flex items-center">
          {offline && <span className="text-xs text-zinc-500">{NEEDS_NET}</span>}
          <button type="button" onClick={refresh} disabled={loading || offline} title="Aggiorna bollettino" aria-label="Aggiorna bollettino valanghe" className={`${ICON_BUTTON} disabled:text-zinc-600`}>
            {loading ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
          </button>
          <CloseButton label="Chiudi bollettino" onClick={onClose} />
        </div>
      </div>

      <div data-avalanche-scroll className="flex-1 space-y-3 overflow-y-auto p-4 pb-20">
        {!shown ? (
          <Box title="Bollettino">
            <p className="text-xs leading-snug text-zinc-300">
              {offline && !set ? 'Bollettino mai scaricato su questo telefono: serve la rete. Non vuol dire che il pericolo sia assente.'
                : loading || !regions ? 'Scarico il bollettino…'
                : error && !set ? `Bollettino non disponibile: ${error}`
                : !zone ? 'Punto fuori dalle zone coperte dai bollettini (Trentino, Alto Adige, Veneto, Lombardia, Friuli).'
                : 'Nessun bollettino per questa zona: di solito si pubblica da dicembre ad aprile.'}
            </p>
          </Box>
        ) : (
          <>
            <div>
              <h3 data-zone-name className="text-lg font-bold leading-tight text-white">{zoneName(shown)}</h3>
              <p className="text-xs text-zinc-400">Vale fino a {fmtTime(shown.validTo)}</p>
            </div>

            {expired && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/60 bg-red-500/20 p-3 text-xs leading-snug text-red-100">
                <AlertTriangle size={16} className="mt-px shrink-0 text-red-300" />
                <span><b>BOLLETTINO SCADUTO</b> il {fmtTime(shown.validTo)}. Il pericolo può essere cambiato: non usarlo per decidere la gita. Aggiornalo appena hai rete.</span>
              </div>
            )}

            {tomorrow && (
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Giorno">
                {([['oggi', today!], ['domani', tomorrow]] as const).map(([id, b]) => (
                  <button key={id} type="button" role="radio" aria-checked={day === id} data-bulletin-day={id} onClick={() => setDay(id)}
                    className={`touch flex min-h-9 items-center justify-center gap-2 rounded-xl border text-xs font-bold ${day === id ? 'border-orange-500 bg-orange-500/15 text-white' : 'border-zinc-700 bg-zinc-800 text-zinc-300'}`}>
                    {/* Il bollettino nuovo esce alle 17 e da quell'ora vale già: il giorno è quello in cui finisce */}
                    {new Date(`${dayOf(b)}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })} <DangerBadge level={b.maxDanger} small />
                  </button>
                ))}
              </div>
            )}

            <Box title="Grado di pericolo">
              <div className={`space-y-2 ${expired ? 'opacity-60 grayscale' : ''}`}>
                {periods(shown.ratings).map(p => (
                  <div key={p.label} className="flex items-center gap-3">
                    <DangerMountain ratings={p.ratings} />
                    <div className="min-w-0 space-y-1">
                      {p.label && <p className="text-xs font-bold text-zinc-400">{p.label}</p>}
                      {[...p.ratings].sort((x, y) => Number(x.upper != null || !!x.upperTreeline) - Number(y.upper != null || !!y.upperTreeline)).map((r, i) => (
                        <p key={i} className="text-sm leading-tight text-zinc-100"><b>{r.level} {dangerName(r.level)}</b> <span className="text-xs text-zinc-400">{elevationLabel(r)}</span></p>
                      ))}
                    </div>
                  </div>
                ))}
                {shown.highlights && <p className="text-xs leading-snug text-zinc-200">{shown.highlights}</p>}
              </div>
            </Box>

            {here && (
              <Box title="Il punto scelto" aside={terrain ? `${terrain.elevation} m` : undefined}>
                <p data-point-slope className="text-xs text-zinc-100">{terrainLoading ? 'Guardo il pendio…' : terrain ? slopeText(terrain) : 'Pendio non disponibile: serve il rilievo scaricato o la rete.'}</p>
                {check && (
                  <p data-verdict={check.verdict} className={`mt-2 flex items-start gap-2 rounded-xl border p-2 text-xs leading-snug ${VERDICT[check.verdict]}`}>
                    {check.verdict === 'ok' ? <ShieldCheck size={15} className="mt-px shrink-0" /> : <AlertTriangle size={15} className="mt-px shrink-0" />}<span>{check.message}</span>
                  </p>
                )}
              </Box>
            )}

            {shown.problems.length > 0 && (
              <Box title="Problemi">
                <ul className="space-y-2">
                  {shown.problems.map((p, i) => {
                    const hit = check?.matchingProblems.includes(p);
                    return (
                      <li key={i} data-problem={p.type} className={`flex items-center gap-3 rounded-xl p-2 ${hit ? 'border border-orange-500/50 bg-orange-500/15' : 'bg-zinc-900/40'}`}>
                        <AspectRose aspects={p.aspects} highlight={here ? terrain?.aspect : null} size={46} />
                        <div className="min-w-0 text-xs leading-snug text-zinc-400">
                          <p className="text-sm font-bold text-zinc-100">{PROBLEM_LABELS[p.type] || p.type}</p>
                          <p>{elevationLabel(p)}{p.aspects.length === 8 || !p.aspects.length ? ' · tutti i versanti' : ` · ${p.aspects.map(a => ASPECT_LABELS[a] || a).join(' ')}`}</p>
                          <p>{[frequencyLabel(p.frequency), p.size ? `valanghe fino a dimensione ${p.size}` : '', periodLabel(p.period)].filter(Boolean).join(' · ')}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Box>
            )}

            {chart.length > 1 || history?.state === 'cerco' || history?.state === 'errore' ? (
              <Box title="Ultimi sette giorni" aside="sopra: in alto · sotto: in basso">
                {chart.length > 1 && <HistoryChart days={chart} />}
                {history?.state === 'cerco' && chart.length < 2 && <p className="text-xs text-zinc-300">Cerco i giorni passati…</p>}
                {history?.state === 'errore' && <p className="mt-1 text-xs text-amber-300">Non sono riuscito a scaricare tutti i giorni. Riprova più tardi.</p>}
              </Box>
            ) : null}

            {texts.map(([title, text]) => <React.Fragment key={title}><Box title={title}><p className="whitespace-pre-line text-xs leading-relaxed text-zinc-200">{text}</p></Box></React.Fragment>)}
          </>
        )}

        {zones.length > 0 && (
          <Box title="Altre zone" aside="dalla più vicina">
            <ul>
              {(all ? zones : zones.slice(0, NEAR)).map(b => (
                <li key={b.regionId} className="border-t border-zinc-700/50 first:border-0">
                  <button type="button" data-other-zone={b.regionId} onClick={() => pickZone(b.regionId)} className="flex min-h-11 w-full items-center gap-3 text-left">
                    <DangerBadge level={b.maxDanger} small /><span className="min-w-0 flex-1 truncate text-sm text-zinc-100">{zoneName(b)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {zones.length > NEAR && <button type="button" onClick={() => setAll(v => !v)} className="min-h-11 text-xs font-bold text-orange-400">{all ? 'Mostra meno' : `Mostra tutte (${zones.length})`}</button>}
          </Box>
        )}

        {shown && (
          <div className="space-y-2 text-2xs leading-snug text-zinc-400">
            <SiteLink href={officialBulletinUrl(shown.regionId)} className={LINK}>Bollettino ufficiale <ArrowUpRight size={14} /></SiteLink>
            <p>{shown.provider}{(set as BulletinSet | null)?.fetchedAt ? ` · scaricato ${fmtTime(set!.fetchedAt)}` : ''}</p>
            <p>Pendenza ed esposizione vengono dal rilievo delle quote: non sostituiscono la valutazione sul posto.</p>
          </div>
        )}
      </div>
    </div>
  );
}

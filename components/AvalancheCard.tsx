import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, ChevronDown, ChevronUp, Loader2, RefreshCw, ShieldCheck, Snowflake } from 'lucide-react';
import {
  ASPECT_LABELS,
  BulletinSet,
  DANGER_COLORS,
  DANGER_LABELS,
  DangerLevel,
  MicroRegionBulletin,
  MicroRegionFeature,
  PROBLEM_LABELS,
  checkSlopeAgainstBulletin,
  currentBulletinFor,
  elevationLabel,
  findMicroRegionId,
  frequencyLabel,
  isBulletinExpired,
  nextBulletinFor,
  officialBulletinUrl,
  periodLabel,
} from '../services/avalancheService.ts';
import { TerrainSample, sampleTerrainAt } from '../services/contourLayer.ts';
import { InfoButton, NEEDS_NET } from './PanelUi.tsx';
import { useOnline } from '../hooks/useOnline.ts';
import SiteLink from './SiteLink.tsx';

const SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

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
        <path
          key={s}
          d={wedge(i)}
          fill={!aspects.length || aspects.includes(s) ? '#f97316' : '#3f3f46'}
          stroke={highlight === s ? '#ffffff' : '#18181b'}
          strokeWidth={highlight === s ? 1.8 : 0.8}
        />
      ))}
      <text x={r} y={7} textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#e4e4e7">N</text>
    </svg>
  );
};

const DangerBadge: React.FC<{ level: DangerLevel; small?: boolean }> = ({ level, small }) => (
  <span
    className={`inline-flex items-center justify-center rounded-md font-black text-black ${small ? 'w-5 h-5 text-[11px]' : 'w-8 h-8 text-base'} ${level === 5 ? 'text-white' : ''}`}
    style={{ background: DANGER_COLORS[level] }}
  >
    {level || '–'}
  </span>
);

const fmtTime = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

interface Props {
  lat: number;
  lng: number;
  bulletins: BulletinSet | null;
  regions: MicroRegionFeature[] | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const AvalancheCard: React.FC<Props> = ({ lat, lng, bulletins, regions, loading, error, onRefresh }) => {
  const offline = !useOnline();
  const [terrain, setTerrain] = useState<TerrainSample | null>(null);
  const [terrainLoading, setTerrainLoading] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [showTomorrow, setShowTomorrow] = useState(false);

  useEffect(() => {
    let alive = true;
    setTerrainLoading(true);
    sampleTerrainAt(lat, lng)
      .then(t => alive && setTerrain(t))
      .catch(() => alive && setTerrain(null))
      .finally(() => alive && setTerrainLoading(false));
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  const regionId = useMemo(() => (regions ? findMicroRegionId(regions, lat, lng) : null), [regions, lat, lng]);
  const current = regionId ? currentBulletinFor(bulletins, regionId) : null;
  const tomorrow = regionId ? nextBulletinFor(bulletins, regionId) : null;
  const shown: MicroRegionBulletin | null = showTomorrow && tomorrow ? tomorrow : current;
  const expired = !!shown && isBulletinExpired(shown);
  // Con un bollettino scaduto niente giudizio sul pendio: un «verde» vecchio sarebbe pericoloso
  const check = shown && terrain && !expired ? checkSlopeAgainstBulletin(shown, terrain) : null;

  const header = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Snowflake size={14} className="text-sky-400 shrink-0" />
        <span className="text-xs font-bold text-zinc-300 truncate">
          Valanghe{shown ? ` · ${shown.regionName}` : ''}
        </span>
        <InfoButton id="avalanche" className="-my-3 -ml-2" />
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading || offline}
        className={`flex shrink-0 items-center gap-1 p-1 rounded-md ${offline ? 'text-zinc-500' : 'text-zinc-400 hover:text-white hover:bg-zinc-700/60 disabled:opacity-50 cursor-pointer'}`}
        title="Aggiorna bollettino"
        aria-label="Aggiorna bollettino valanghe"
      >
        {offline && <span className="text-[10px]">{NEEDS_NET}</span>}
        {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
      </button>
    </div>
  );

  // Pendio del punto: utile anche senza bollettino (estate, fuori zona)
  const terrainRow = (
    <div className="text-[11px] text-zinc-300 font-mono">
      {terrainLoading ? (
        <span className="flex items-center gap-1 font-sans text-zinc-400">
          <Loader2 size={11} className="animate-spin" /> Analisi del pendio...
        </span>
      ) : terrain ? (
        <span>
          Pendio qui: <b className={terrain.slopeDeg >= 35 ? 'text-red-400' : terrain.slopeDeg >= 30 ? 'text-amber-300' : 'text-zinc-100'}>{terrain.slopeDeg}°</b>
          {terrain.aspect ? ` · esposto ${ASPECT_LABELS[terrain.aspect]}` : ' · quasi piano'} · {terrain.elevation}{'\u00a0'}m
        </span>
      ) : (
        <span className="font-sans text-zinc-500">Pendio non disponibile (serve il rilievo offline o la rete).</span>
      )}
    </div>
  );

  if (!shown) {
    return (
      <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2.5 space-y-1.5">
        {header}
        {terrainRow}
        <p className="text-[11px] text-zinc-400 leading-snug">
          {offline && !bulletins
            ? 'Bollettino mai scaricato su questo telefono: serve la rete. Non vuol dire che il pericolo sia assente.'
            : error
            ? `Bollettino non disponibile: ${error}`
            : loading
            ? 'Scarico il bollettino...'
            : !regions
            ? 'Caricamento delle zone...'
            : !regionId
            ? 'Punto fuori dalle zone coperte dai bollettini (Trentino, Alto Adige, Veneto, Lombardia, Friuli).'
            : 'Nessun bollettino per questa zona: di solito si pubblica da dicembre ad aprile.'}
        </p>
      </div>
    );
  }

  const verdictStyle =
    check?.verdict === 'pericolo'
      ? 'bg-red-500/15 border-red-500/40 text-red-200'
      : check?.verdict === 'attenzione'
      ? 'bg-amber-500/15 border-amber-500/40 text-amber-100'
      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100';

  return (
    <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-2.5 space-y-2">
      {header}

      {expired && (
        <div className="flex items-start gap-1.5 text-xs leading-snug text-red-100 bg-red-500/20 border border-red-500/60 rounded-lg p-2">
          <AlertTriangle size={16} className="shrink-0 mt-px text-red-300" />
          <span>
            <b>BOLLETTINO SCADUTO</b> il {fmtTime(shown.validTo)}. Il pericolo può essere cambiato: non usarlo per decidere la gita. Aggiornalo appena hai rete.
          </span>
        </div>
      )}

      {tomorrow && (
        <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
          <button type="button" onClick={() => setShowTomorrow(false)} className={`py-1 rounded-md cursor-pointer ${!showTomorrow ? 'bg-zinc-600 text-white' : 'bg-zinc-800 text-zinc-400'}`}>
            Oggi
          </button>
          <button type="button" onClick={() => setShowTomorrow(true)} className={`py-1 rounded-md cursor-pointer ${showTomorrow ? 'bg-zinc-600 text-white' : 'bg-zinc-800 text-zinc-400'}`}>
            Domani
          </button>
        </div>
      )}

      {/* Grado di pericolo, diviso per quota se serve */}
      <div className={`flex items-center gap-2.5 ${expired ? 'grayscale opacity-60' : ''}`}>
        <DangerBadge level={shown.maxDanger} />
        <div className="min-w-0 space-y-0.5">
          {shown.ratings.length <= 1 ? (
            <div className="text-sm font-bold text-zinc-100">{DANGER_LABELS[shown.maxDanger].replace(/^\d - /, '')}</div>
          ) : (
            shown.ratings.map((r, i) => (
              <div key={i} className="flex items-center gap-1.5 text-[11px] text-zinc-200">
                <DangerBadge level={r.level} small />
                <span className="font-semibold">{DANGER_LABELS[r.level].replace(/^\d - /, '')}</span>
                <span className="text-zinc-400">
                  {elevationLabel(r)}
                  {periodLabel(r.period) ? ` · ${periodLabel(r.period)}` : ''}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Controllo del pendio rispetto al bollettino */}
      <div className="space-y-1">
        {terrainRow}
        {check && (
          <div className={`flex items-start gap-1.5 text-[11px] leading-snug border rounded-lg p-1.5 ${verdictStyle}`}>
            {check.verdict === 'ok' ? <ShieldCheck size={13} className="shrink-0 mt-px" /> : <AlertTriangle size={13} className="shrink-0 mt-px" />}
            <span>{check.message}</span>
          </div>
        )}
      </div>

      {/* Problemi valanghivi */}
      {shown.problems.length > 0 && (
        <div className="space-y-1.5">
          {shown.problems.map((p, i) => {
            const hit = check?.matchingProblems.includes(p);
            return (
              <div key={i} className={`flex items-center gap-2 rounded-lg p-1.5 ${hit ? 'bg-orange-500/10 border border-orange-500/30' : 'bg-zinc-900/40'}`}>
                <AspectRose aspects={p.aspects} highlight={terrain?.aspect} />
                <div className="min-w-0 text-[11px] leading-snug">
                  <div className="font-bold text-zinc-100">{PROBLEM_LABELS[p.type] || p.type}</div>
                  <div className="text-zinc-400">
                    {elevationLabel(p)}
                    {p.aspects.length ? ` · ${p.aspects.map(a => ASPECT_LABELS[a] || a).join(' ')}` : ''}
                  </div>
                  <div className="text-zinc-500">
                    {[frequencyLabel(p.frequency), p.size ? `valanghe fino a dimensione ${p.size}` : '', periodLabel(p.period)].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {shown.highlights && <p className="text-[11px] text-zinc-200 leading-snug">{shown.highlights}</p>}

      {(shown.activity || shown.snowpack || shown.tendency) && (
        <div>
          <button type="button" onClick={() => setShowDetails(v => !v)} className="flex items-center gap-1 text-[11px] font-semibold text-sky-300 cursor-pointer">
            {showDetails ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {showDetails ? 'Nascondi testo' : 'Leggi il bollettino'}
          </button>
          {showDetails && (
            <div className="mt-1.5 space-y-1.5 text-[11px] text-zinc-300 leading-snug whitespace-pre-line">
              {shown.activity && <p>{shown.activity}</p>}
              {shown.snowpack && (
                <p>
                  <b className="text-zinc-200">Manto nevoso.</b> {shown.snowpack}
                </p>
              )}
              {shown.tendency && (
                <p>
                  <b className="text-zinc-200">Tendenza.</b> {shown.tendency}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="text-[10px] text-zinc-500 leading-snug space-y-0.5">
        <div>
          {shown.provider} · valido fino a {fmtTime(shown.validTo)}
          {bulletins ? ` · scaricato ${fmtTime(bulletins.fetchedAt)}` : ''}
        </div>
        <div>Pendenza ed esposizione sono calcolate dal modello del terreno (~30 m): non sostituiscono la valutazione sul posto.</div>
        <SiteLink href={officialBulletinUrl(shown.regionId)} className="inline-flex items-center gap-0.5 text-sky-300 font-semibold">
          Bollettino ufficiale <ArrowUpRight size={10} />
        </SiteLink>
      </div>
    </div>
  );
};

export default AvalancheCard;

// Riga con il grado del bollettino: stessa nel Meteo, nella scheda di un punto e nella scheda completa. Si tocca per aprire la pagina.
import { ChevronRight, Snowflake, TrendingDown } from 'lucide-react';
import { useMemo } from 'react';
import { type AvalancheData, type MicroRegionBulletin, checkSlopeAgainstBulletin, currentBulletinFor, elevationLabel, findMicroRegionId, isBulletinExpired, isBulletinLater } from '../services/avalancheService.ts';
import type { TerrainSample } from '../services/contourLayer.ts';
import { useOnline } from '../hooks/useOnline.ts';
import { slopeText, useTerrain } from '../hooks/useTerrain.ts';
import { DangerBadge, dangerName, zoneName, type BulletinSpot } from './AvalanchePage.tsx';

/** Un bollettino scaduto da più tempo è della stagione passata: non si mostra */
const OLD_MS = 10 * 86_400_000;
/** Da novembre a maggio l'assenza del bollettino va detta; d'estate è normale */
const winter = (d = new Date()) => d.getMonth() >= 10 || d.getMonth() <= 4;

const summary = (b: MicroRegionBulletin) => {
  const top = b.ratings.find(r => r.level === b.maxDanger);
  return `${dangerName(b.maxDanger)}${top && b.ratings.length > 1 ? ` ${elevationLabel(top)}` : ''}`;
};

/** Il bollettino di un posto, o niente dove non va mostrato. b null: c'è la zona ma non è mai stato scaricato */
export function useZoneBulletin({ set, regions, error }: AvalancheData, lat: number, lng: number) {
  const offline = !useOnline();
  const zone = useMemo(() => (regions ? findMicroRegionId(regions, lat, lng) : null), [regions, lat, lng]);
  if (!zone) return null;
  const b = currentBulletinFor(set, zone), expired = !!b && isBulletinExpired(b);
  if (b ? expired && Date.now() - Date.parse(b.validTo) > OLD_MS : !!set || !winter() || !(offline || error)) return null;
  return { zone, b, expired, later: !!b && isBulletinLater(b) };
}

export default function AvalancheRow({ avalanche, spot, terrain }: { avalanche: AvalancheData; spot: BulletinSpot; terrain?: TerrainSample | null }) {
  const here = useZoneBulletin(avalanche, spot.lat, spot.lng), { open } = avalanche;
  if (!here) return null;
  const { zone, b, expired, later } = here, now = !!b && !expired && !later;
  const critical = now && terrain && terrain.slopeDeg >= 30 && checkSlopeAgainstBulletin(b, terrain).matchingProblems.length > 0;
  return (
    <button type="button" data-avalanche-row={zone} onClick={() => open(spot)} title="Apri il bollettino valanghe"
      className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-2 text-left active:bg-zinc-700">
      {now ? <DangerBadge level={b.maxDanger} small /> : <Snowflake size={16} className="shrink-0 text-sky-400" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-zinc-400">Valanghe{b ? ` · ${zoneName(b)}` : ''}</span>
        <span className={`block text-xs font-bold ${now ? 'text-zinc-100' : 'text-amber-300'}`}>{!b ? 'Bollettino mai scaricato: serve la rete' : expired ? 'Bollettino scaduto' : later ? `Vale dalle ${new Date(b.validFrom).toLocaleString('it-IT', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}` : summary(b)}</span>
        {critical && <span data-critical className="block text-xs text-amber-300">Qui pendio, quota e versante critici</span>}
      </span>
      <ChevronRight size={16} className="shrink-0 text-zinc-500" />
    </button>
  );
}

/** Scheda di un punto qualsiasi: il pendio, che serve anche d'estate, e la riga del bollettino */
export function SlopeAndBulletin({ avalanche, lat, lng }: { avalanche: AvalancheData; lat: number; lng: number }) {
  const { terrain, loading } = useTerrain({ lat, lng });
  return (
    <>
      <div className="flex items-center gap-2 rounded-xl border border-zinc-700/50 bg-zinc-800/60 p-2">
        <TrendingDown size={15} className="shrink-0 text-zinc-300" />
        <div className="min-w-0">
          <div className="text-xs text-zinc-400">Pendio</div>
          <div data-slope className="text-xs font-bold text-zinc-100">{loading ? 'Calcolo…' : terrain ? slopeText(terrain).replace('Pendio di ', '') : 'Non disponibile: serve il rilievo o la rete'}</div>
        </div>
      </div>
      <AvalancheRow avalanche={avalanche} spot={{ lat, lng, point: true }} terrain={terrain} />
    </>
  );
}

// «Valanghe sul percorso» nei Dettagli del pianificatore (richiesta 63): tratti ripidi nelle quote e nei versanti del bollettino.
import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { type AvalancheData, PROBLEM_LABELS, allBulletinsExpired } from '../services/avalancheService.ts';
import { checkRoute, type RouteCheck, type RoutePoint } from '../services/avalancheRoute.ts';
import { sampleTerrainAt } from '../services/contourLayer.ts';
import { fmtNum } from '../utils/poiText.ts';
import { DangerBadge, dangerName } from './AvalanchePage.tsx';
import { Box } from './PanelUi.tsx';

const SHOWN = 5;

export default function AvalancheRouteBox({ avalanche, points, whenAt, onShowPlace }: { avalanche: AvalancheData; points: RoutePoint[]; whenAt: (km: number) => Date; onShowPlace: (at: { lat: number; lng: number }) => void }) {
  const { set, regions } = avalanche;
  const [check, setCheck] = useState<RouteCheck | null>(null), [all, setAll] = useState(false);
  // Fuori stagione non c'è niente da dire
  const useful = !!set && !!regions && !allBulletinsExpired(set);
  // Cambia quando cambiano l'ora di partenza o la notte, non a ogni disegno della pagina
  const total = points.at(-1)?.dist ?? 0, clock = `${+whenAt(0)}|${+whenAt(total / 2)}|${+whenAt(total)}`;
  useEffect(() => {
    if (!useful) return;
    let live = true;
    setCheck(null);
    const t = setTimeout(() => { checkRoute(points, set, regions!, whenAt, sampleTerrainAt).then(r => { if (live) setCheck(r); }, err => console.warn('Valanghe sul percorso:', err)); }, 400);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, set, regions, clock, useful]);
  if (!useful) return null;
  const none = !!check && check.noBulletinKm >= check.totalKm * 0.95, list = check?.stretches ?? [];
  return (
    <div data-avalanche-route={!check ? 'cerco' : none ? 'nessuno' : list.length}>
      <Box title="Valanghe sul percorso" aside={check && !none && check.danger > 0 ? `grado ${check.danger} ${dangerName(check.danger).toLowerCase()}` : undefined}>
        {!check ? <p className="text-xs text-zinc-300">Confronto il percorso con il bollettino…</p>
          : none ? <p className="text-xs leading-snug text-zinc-300">Per quel giorno il bollettino non c'è: di solito esce alle 17 del giorno prima.</p>
          : (
            <>
              {list.length === 0 && <p className="text-xs leading-snug text-zinc-100">Nessun tratto da 30° in su nelle quote e nei versanti critici.</p>}
              <ul>
                {(all ? list : list.slice(0, SHOWN)).map(s => (
                  <li key={s.fromKm} className="border-t border-zinc-700/50 first:border-0">
                    <button type="button" data-critical-stretch onClick={() => onShowPlace(s.at)} title="Mostra sulla mappa" className="flex min-h-11 w-full items-center gap-3 py-1 text-left">
                      <DangerBadge level={s.danger} small />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-zinc-100">km {fmtNum(s.fromKm)}{fmtNum(s.toKm) !== fmtNum(s.fromKm) && `–${fmtNum(s.toKm)}`} · fino a {s.maxSlope}°</span>
                        <span className="block truncate text-xs text-zinc-400">{s.problems.map(p => PROBLEM_LABELS[p] || p).join(', ')}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {list.length > SHOWN && <button type="button" onClick={() => setAll(v => !v)} className="min-h-11 text-xs font-bold text-orange-400">{all ? 'Mostra meno' : `Mostra tutti (${list.length})`}</button>}
              {check.noBulletinKm > 0.1 && <p className="mt-1 text-xs text-amber-300">{fmtNum(check.noBulletinKm)} km senza bollettino per quell'ora.</p>}
              {check.noTerrainKm > 0.1 && <p className="mt-1 text-xs text-amber-300">{fmtNum(check.noTerrainKm)} km senza rilievo: lì la pendenza non si sa.</p>}
              <p className="mt-1 flex gap-1.5 text-[11px] leading-snug text-zinc-400"><AlertTriangle size={13} className="mt-px shrink-0" />Guarda solo dove passa la linea: controlla anche i pendii sopra.</p>
            </>
          )}
      </Box>
    </div>
  );
}

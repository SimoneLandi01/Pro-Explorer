// Pulsante del bollettino valanghe sulla mappa (proprietario, 31/12/2026): il segnale del pericolo con il grado della zona al
// centro della mappa. Si tocca per aprire la pagina. Compare solo dove il bollettino c'è, con la stessa regola della riga
// nelle schede: d'estate e fuori zona non occupa posto.
import React, { useEffect, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import type { AvalancheData } from '../services/avalancheService.ts';
import { DangerSign, dangerName } from './AvalanchePage.tsx';
import { useZoneBulletin } from './AvalancheRow.tsx';

/** always: anche dove non c'è un bollettino, mentre si sistemano i pulsanti */
export default function AvalancheButton({ mapRef, avalanche, always }: { mapRef: React.MutableRefObject<MlMap | null>; avalanche: AvalancheData; always?: boolean }) {
  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => { const c = mapRef.current?.getCenter(); return c ? { lat: c.lat, lng: c.lng } : { lat: 0, lng: 0 }; });
  useEffect(() => {
    let map: MlMap | null = null;
    const update = () => { const c = map?.getCenter(); if (c) setCenter({ lat: c.lat, lng: c.lng }); };
    // Come la scala: la mappa nasce dopo questo componente e può rinascere
    const attach = () => { if (mapRef.current === map) return; map?.off('moveend', update); map = mapRef.current; map?.on('moveend', update); update(); };
    attach();
    const poll = window.setInterval(attach, 500);
    return () => { window.clearInterval(poll); map?.off('moveend', update); };
  }, [mapRef]);
  const here = useZoneBulletin(avalanche, center.lat, center.lng);
  if (!here && !always) return null;
  // Solo il grado in vigore adesso: né scaduto né quello che varrà più tardi
  const level = here?.b && !here.expired && !here.later ? here.b.maxDanger : 0, name = !here?.b ? 'mai scaricato' : here.expired ? 'scaduto' : here.later ? 'non ancora in vigore' : `grado ${here.b.maxDanger}, ${dangerName(here.b.maxDanger).toLowerCase()}`;
  return (
    <button type="button" data-tour="avalanche" onClick={() => avalanche.open(center)} title="Bollettino valanghe" aria-label={`Bollettino valanghe: ${name}`}
      className="pointer-events-auto flex w-11 cursor-pointer justify-center active:opacity-70 sm:w-12">
      <DangerSign level={level} />
    </button>
  );
}

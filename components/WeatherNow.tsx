// Meteo di adesso e ore di luce, uguali nel Meteo e nella scheda completa del punto.
import React from 'react';
import { Loader2, Snowflake } from 'lucide-react';
import { useOnline } from '../hooks/useOnline.ts';
import type { GeoAnalysis } from '../services/analysisService.ts';
import { computeSolarTimes } from '../utils/geo.ts';
import { iceRisk } from '../utils/mapPoint.ts';
import { fmtNum } from '../utils/poiText.ts';
import { Box, Value } from './PanelUi.tsx';
import SavedWeatherNote, { savedAtLabel } from './SavedWeatherNote.tsx';
import { getWeatherIcon } from './weatherIcons.tsx';

type Weather = NonNullable<GeoAnalysis['weather']>;

/** Attesa, previsione che manca, oppure cielo e temperatura; sotto, i dati scelti da chi lo usa (children). */
export default function WeatherNow({ analysis, loading, retry, altitude = 0, children }: {
  analysis: GeoAnalysis | null;
  loading: boolean;
  retry: () => void;
  /** Quota del punto, se si sa: serve per il rischio di ghiaccio */
  altitude?: number;
  children: (w: Weather) => React.ReactNode;
}) {
  const w = analysis?.weather, online = useOnline();
  if (loading) return <p className="flex items-center gap-2 text-sm text-zinc-300"><Loader2 size={16} className="animate-spin" /> Cerco il meteo…</p>;
  if (!w) return (
    <div className="space-y-2 text-sm text-zinc-300">
      <p>
        {analysis?.expiredWeatherAt && `La previsione salvata è troppo vecchia (${savedAtLabel(analysis.expiredWeatherAt)}). `}
        {online ? 'Il servizio meteo non risponde.' : 'Serve la rete: quando torna, il meteo si carica da solo.'}
      </p>
      {online && <button type="button" onClick={retry} className="touch min-h-9 cursor-pointer rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-xs font-semibold text-zinc-200 active:bg-zinc-700">Riprova</button>}
    </div>
  );
  return (
    <div className="space-y-3">
      <SavedWeatherNote savedAt={w.savedAt} savedKm={w.savedKm} plain />
      <div className="flex items-center gap-2.5">
        {getWeatherIcon(w.conditionCode, w.night)}
        <span className="min-w-0 flex-1 text-base text-zinc-100">{w.description}</span>
        <span data-temp className="text-2xl font-bold text-white">{Math.round(w.temp)}°</span>
      </div>
      {(w.snowDepth > 0 || iceRisk(altitude, w)) && (
        <p className="flex items-start gap-2.5 text-sm text-sky-200">
          <Snowflake size={16} className="mt-0.5 shrink-0" />
          {w.snowDepth > 0
            ? <span><b>Neve al suolo {fmtNum(w.snowDepth, 2)} m</b>, stima del modello meteo</span>
            : <span><b>Rischio ghiaccio:</b> {Math.round(w.temp)}° e quota sopra lo zero termico</span>}
        </p>
      )}
      {children(w)}
    </div>
  );
}

export function DaylightBox({ lat, lng }: { lat: number; lng: number }) {
  const solar = computeSolarTimes(lat, lng);
  return (
    <Box title="Ore di luce" aside={solar.remainingLightLabel}>
      <dl className="grid grid-cols-3 gap-3">
        <Value label="Alba">{solar.sunrise}</Value>
        <Value label="Tramonto">{solar.sunset}</Value>
        <Value label="Buio">{solar.civilTwilightEnd}</Value>
      </dl>
    </Box>
  );
}

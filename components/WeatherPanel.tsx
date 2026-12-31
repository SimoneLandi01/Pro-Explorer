// Meteo di un posto (richiesta 44, 1.9.28): prima quello che serve per decidere, poi le ore, poi gli altri valori.
// Stessi riquadri e stesse parole della scheda completa del punto.
import { Globe } from 'lucide-react';
import type { GeoAnalysis } from '../services/analysisService.ts';
import type { WeatherTarget } from '../services/weatherPlaces.ts';
import { fmtNum } from '../utils/poiText.ts';
import { airLevel, uvLevel } from '../utils/weatherText.ts';
import AvalancheRow from './AvalancheRow.tsx';
import type { AvalancheData } from '../services/avalancheService.ts';
import HourlyStrip from './HourlyStrip.tsx';
import { Box, CloseButton, LINK, PANEL_TITLE, Value } from './PanelUi.tsx';
import SiteLink from './SiteLink.tsx';
import WeatherDays from './WeatherDays.tsx';
import WeatherNow, { DaylightBox } from './WeatherNow.tsx';
import WeatherPlaces from './WeatherPlaces.tsx';

export interface WeatherPanelProps {
  avalanche: AvalancheData;
  areaWeatherInfo: GeoAnalysis | null;
  isLoadingAreaWeather: boolean;
  isWeatherPanelOpen: boolean;
  mapRef: any;
  setIsWeatherPanelOpen: (open: boolean) => void;
  /** Il punto di cui si vede il meteo */
  weatherTarget: WeatherTarget | null;
  handleOpenWeatherPanel: (place?: WeatherTarget) => void;
  /** Si sta cercando un posto da aggiungere */
  weatherSearching: boolean;
  setWeatherSearching: (on: boolean) => void;
}

/** Un dato che manca è «–», senza unità */
const num = (value: number | null | undefined, unit: string, digits = 0) => (value == null ? '–' : `${fmtNum(value, digits)}${unit}`);
const DATA = 'grid grid-cols-2 gap-3';

export default function WeatherPanel(props: WeatherPanelProps) {
  const { avalanche, areaWeatherInfo, isLoadingAreaWeather, isWeatherPanelOpen, mapRef, setIsWeatherPanelOpen, weatherTarget, handleOpenWeatherPanel, weatherSearching, setWeatherSearching } = props;
  if (!isWeatherPanelOpen) return null;
  const mapCenter = () => mapRef.current?.getCenter() ?? { lat: 46.2, lng: 11.4 };
  const { lat, lng } = weatherTarget ?? mapCenter();
  const w = isLoadingAreaWeather ? null : areaWeatherInfo?.weather, aqi = areaWeatherInfo?.aqi;
  return (
    <div className="fixed inset-0 z-[6000] bg-zinc-950 flex flex-col animate-in fade-in slide-in-from-bottom-10 duration-300">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-900 p-4">
        <h2 className={PANEL_TITLE}>Meteo</h2>
        <CloseButton label="Chiudi meteo" onClick={() => setIsWeatherPanelOpen(false)} className="-my-2 -mr-2" />
      </div>

      <WeatherPlaces target={weatherTarget} onOpen={handleOpenWeatherPanel} mapCenter={mapCenter} shown={areaWeatherInfo} searching={weatherSearching} setSearching={setWeatherSearching} />

      {/* Durante la ricerca di un posto lascia lo spazio ai risultati: con la tastiera aperta ce n'è poco */}
      <div data-weather-page className={`${weatherSearching ? 'hidden' : ''} flex-1 space-y-3 overflow-y-auto p-4 pb-20`}>
        <Box title="Adesso">
          <WeatherNow analysis={areaWeatherInfo} loading={isLoadingAreaWeather} retry={() => handleOpenWeatherPanel(weatherTarget?.onMap ? undefined : weatherTarget ?? undefined)}>
            {now => (
              <dl className={DATA}>
                <Value label="Percepita">{num(now.apparentTemp, '°')}</Value>
                <Value label="Pioggia o neve">{num(now.precipProb, '%')}</Value>
                <Value label="Vento">{num(now.windSpeed, ' km/h', 1)} {now.windDirText}</Value>
                <Value label="Raffiche">{num(now.windGusts, ' km/h', 1)}</Value>
                <Value label="Zero termico">{num(now.freezingLevel, ' m')}</Value>
                <Value label="Visibilità">{num(now.visibility == null ? null : now.visibility / 1000, ' km', 1)}</Value>
              </dl>
            )}
          </WeatherNow>
        </Box>

        <AvalancheRow avalanche={avalanche} spot={{ lat, lng }} />

        {w && (
          <>
            {w.hourly?.length > 0 && <Box title="Ora per ora"><HourlyStrip hours={w.hourly} /></Box>}
            {w.days?.length > 1 && <Box title="Prossimi giorni"><div key={`${lat},${lng}`}><WeatherDays days={w.days} savedAt={w.savedAt} /></div></Box>}
            <Box title="Altri valori">
              <dl className={DATA}>
                <Value label="Umidità">{num(w.humidity, '%')}</Value>
                <Value label="Punto di rugiada">{num(w.dewPoint, '°')}</Value>
                <Value label="Nuvole">{num(w.cloudCover, '% del cielo')}</Value>
                <Value label="Pressione sul posto">{num(w.pressure, ' hPa')}</Value>
                <Value label="Raggi UV, massimo di oggi">{num(w.uvIndex, '', 1)}{w.uvIndex != null && `, ${uvLevel(w.uvIndex)}`}</Value>
                <Value label="Qualità dell'aria">{aqi == null ? '–' : `${airLevel(aqi)} (indice ${Math.round(aqi)})`}</Value>
              </dl>
            </Box>
          </>
        )}

        <DaylightBox lat={lat} lng={lng} />

        <SiteLink href={`https://www.meteoblue.com/it/tempo/settimana/${lat.toFixed(4)}N${lng.toFixed(4)}E`} className={LINK}><Globe size={16} className="shrink-0" /> Secondo parere su Meteoblue</SiteLink>
        <p className="text-xs leading-snug text-zinc-400">Meteo: Open-Meteo (DWD ICON-D2, ECMWF). Radar sulla mappa: RainViewer; pioggia prevista: Météo-France AROME.</p>
      </div>
    </div>
  );
}

// Estratto da App.tsx (20/12/2026): riceve da App tutto lo stato e le funzioni che usa.
import { Droplets, Sun, Wind, CloudRain, Loader2, WifiOff, Globe, Sunrise, Sunset, Clock, ThermometerSun, Gauge, Leaf } from 'lucide-react';
import { CloseButton, PANEL_TITLE } from './PanelUi.tsx';
import { getWeatherIcon, getWeatherIconLarge } from './weatherIcons.tsx';
import { fmtNum } from '../utils/poiText.ts';
import SiteLink from './SiteLink.tsx';
import WeatherPlaces from './WeatherPlaces.tsx';
import type { WeatherTarget } from '../services/weatherPlaces.ts';
import SavedWeatherNote, { savedAtLabel } from './SavedWeatherNote.tsx';

export interface WeatherPanelProps {
  areaWeatherInfo: any;
  isLoadingAreaWeather: any;
  isWeatherPanelOpen: any;
  mapRef: any;
  setIsWeatherPanelOpen: any;
  /** Il punto di cui si vede il meteo */
  weatherTarget: WeatherTarget | null;
  handleOpenWeatherPanel: (place?: WeatherTarget) => void;
  /** Si sta cercando un posto da aggiungere */
  weatherSearching: boolean;
  setWeatherSearching: (on: boolean) => void;
}

export default function WeatherPanel(props: WeatherPanelProps) {
  const { areaWeatherInfo, isLoadingAreaWeather, isWeatherPanelOpen, mapRef, setIsWeatherPanelOpen, weatherTarget, handleOpenWeatherPanel, weatherSearching, setWeatherSearching } = props;
  const mapCenter = () => mapRef.current?.getCenter() ?? { lat: 46.2, lng: 11.4 };
  const { lat, lng } = weatherTarget ?? mapCenter();
  return (
    <>
      {isWeatherPanelOpen && (
        <div className="fixed inset-0 z-[6000] bg-zinc-950 flex flex-col animate-in fade-in slide-in-from-bottom-10 duration-300">
            {/* Header */}
            <div className="p-4 flex justify-between items-center bg-zinc-950/80 backdrop-blur z-10 sticky top-0 border-b border-zinc-900">
                <h2 className={PANEL_TITLE}>Meteo</h2>
                <CloseButton label="Chiudi meteo" onClick={() => setIsWeatherPanelOpen(false)} className="-my-2 -mr-2" />
            </div>
            
            <WeatherPlaces target={weatherTarget} onOpen={handleOpenWeatherPanel} mapCenter={mapCenter} shown={areaWeatherInfo} searching={weatherSearching} setSearching={setWeatherSearching} />

            {/* Content: durante la ricerca di un posto lascia lo spazio ai risultati, con la tastiera aperta ce n'è poco */}
            <div className={`${weatherSearching ? 'hidden' : ''} flex-1 overflow-y-auto p-6 pb-20`}>
                {isLoadingAreaWeather ? (
                    <div className="flex flex-col items-center justify-center h-full gap-4 text-zinc-500">
                        <Loader2 size={48} className="animate-spin text-blue-500"/>
                        <p className="text-lg">Analisi meteo in corso...</p>
                    </div>
                ) : areaWeatherInfo?.weather ? (
                    <div className="space-y-6 max-w-lg mx-auto">
                        <SavedWeatherNote savedAt={areaWeatherInfo.weather.savedAt} savedKm={areaWeatherInfo.weather.savedKm} />
                        {/* Main Status */}
                        <div className="text-center py-6">
                            <div className="inline-flex items-center justify-center p-6 bg-blue-500/10 rounded-full mb-6 text-blue-400 ring-1 ring-blue-500/20 shadow-2xl shadow-blue-900/20">
                                {getWeatherIconLarge(areaWeatherInfo.weather.conditionCode, areaWeatherInfo.weather.night)}
                            </div>
                            <h3 className="text-6xl font-bold text-white mb-2 tracking-tighter">{Math.round(areaWeatherInfo.weather.temp)}°</h3>
                            <p className="text-zinc-400 text-xl font-medium">{areaWeatherInfo.weather.description}</p>
                            <p className="text-sm text-zinc-500 mt-2">Percepita: {fmtNum(areaWeatherInfo.weather.apparentTemp, 0)}°C</p>
                        </div>

                        {/* HOURLY FORECAST (Weather Panel Version) */}
                        {areaWeatherInfo.weather.hourly && areaWeatherInfo.weather.hourly.length > 0 && (
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 mb-6">
                                <h4 className="text-xs font-bold text-zinc-500 mb-4 flex items-center gap-2"><Clock size={14}/> Previsione Oraria</h4>
                                <div className="flex overflow-x-auto pb-2 gap-4 hide-scrollbar snap-x">
                                    {areaWeatherInfo.weather.hourly.map((h, i) => (
                                        <div key={i} className="flex flex-col items-center min-w-[50px] snap-start">
                                            <span className="text-xs text-zinc-400 font-mono mb-2">{h.time}</span>
                                            <div className="mb-2 scale-110">{getWeatherIcon(h.conditionCode, h.night)}</div>
                                            <span className="text-sm font-bold text-white mb-1">{Math.round(h.temp)}°</span>
                                            {h.precipProb > 0 && (
                                                <span className="text-[10px] text-blue-400 font-bold">{h.precipProb}%</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* EXPANDED GRID DETAILS */}
                        <div className="grid grid-cols-2 gap-3">
                            {/* Wind Extended */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><Wind size={14}/> Vento</span>
                                    <span className="text-xs font-mono text-zinc-400">{areaWeatherInfo.weather.windDirText}</span>
                                </div>
                                <div className="text-2xl font-bold text-white">{fmtNum(areaWeatherInfo.weather.windSpeed)} <span className="text-sm font-normal text-zinc-500">km/h</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Raffiche: <span className="text-zinc-300">{fmtNum(areaWeatherInfo.weather.windGusts)} km/h</span></div>
                            </div>

                            {/* Precipitation / Clouds */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><CloudRain size={14}/> Cielo</span>
                                    <span className="text-xs font-mono text-zinc-400">{areaWeatherInfo.weather.cloudCover}% Cop.</span>
                                </div>
                                <div className="text-2xl font-bold text-blue-400">{areaWeatherInfo.weather.precipProb}% <span className="text-sm font-normal text-zinc-500">Prob.</span></div>
                                {areaWeatherInfo.weather.snowDepth > 0 && (
                                    <div className="text-xs text-zinc-500 mt-1">Neve: <span className="text-white">{fmtNum(areaWeatherInfo.weather.snowDepth, 2)} m</span></div>
                                )}
                            </div>

                            {/* Atmosphere (Pressure + Vis) */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><Gauge size={14}/> Atmosfera</span>
                                </div>
                                <div className="text-xl font-bold text-white">{fmtNum(areaWeatherInfo.weather.pressure, 0)} <span className="text-sm font-normal text-zinc-500">hPa</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Visibilità: <span className="text-zinc-300">{fmtNum((areaWeatherInfo.weather.visibility / 1000), 1)} km</span></div>
                            </div>

                            {/* Air (Hum + Dew) */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><Droplets size={14}/> Aria</span>
                                </div>
                                <div className="text-xl font-bold text-white">{areaWeatherInfo.weather.humidity}% <span className="text-sm font-normal text-zinc-500">Umid.</span></div>
                                <div className="text-xs text-zinc-500 mt-1">Punto di rugiada: <span className="text-zinc-300">{fmtNum(areaWeatherInfo.weather.dewPoint, 0)}°</span></div>
                            </div>

                            {/* AQI + UV */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><Leaf size={14}/> Qualità</span>
                                </div>
                                <div className="flex items-end justify-between">
                                    <div>
                                        <div className="text-xl font-bold text-white">AQI {areaWeatherInfo.aqi ?? '–'}</div>
                                        <div className="text-xs text-zinc-500 mt-1">UV Index: <span className={areaWeatherInfo.weather.uvIndex > 6 ? "text-orange-400" : "text-zinc-300"}>{fmtNum(areaWeatherInfo.weather.uvIndex)}</span></div>
                                    </div>
                                </div>
                            </div>

                            {/* Zero Termico */}
                            <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs font-bold text-zinc-500 flex items-center gap-2"><ThermometerSun size={14}/> 0° Termico</span>
                                </div>
                                <div className="text-2xl font-bold text-white">{fmtNum(areaWeatherInfo.weather.freezingLevel, 0)} <span className="text-sm font-normal text-zinc-500">m</span></div>
                            </div>
                        </div>

                        {/* Sun Cycle */}
                        <div className="bg-zinc-900 p-6 rounded-3xl border border-zinc-800 flex justify-between items-center">
                            <div className="flex flex-col items-center">
                                <Sunrise size={28} className="text-orange-400 mb-2"/>
                                <span className="text-xs text-zinc-500 font-bold">Alba</span>
                                <span className="text-xl font-bold text-white">{areaWeatherInfo.weather.sunrise}</span>
                            </div>
                            <div className="h-12 w-px bg-zinc-800"></div>
                            <div className="flex flex-col items-center">
                                <Sunset size={28} className="text-purple-400 mb-2"/>
                                <span className="text-xs text-zinc-500 font-bold">Tramonto</span>
                                <span className="text-xl font-bold text-white">{areaWeatherInfo.weather.sunset}</span>
                            </div>
                        </div>

                        {/* Meteoblue & Weather Provider Reference */}
                        <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 space-y-2.5">
                            <div className="text-left">
                                <span className="text-xs font-bold text-zinc-500">Fonti Previsioni</span>
                                <p className="text-xs text-zinc-300 font-medium">Open-Meteo (DWD ICON-D2 2,2 km / ECMWF) & Radar RainViewer, pioggia prevista Météo-France AROME</p>
                            </div>
                            <SiteLink 
                                href={`https://www.meteoblue.com/it/tempo/settimana/${lat.toFixed(4)}N${lng.toFixed(4)}E`}
                                className="w-full py-2.5 px-3 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 hover:border-blue-400 text-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                            >
                                <Globe size={14} className="text-blue-400"/>
                                <span>Apri Meteogramma Meteoblue per quest'area ↗</span>
                            </SiteLink>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-zinc-500">
                        <WifiOff size={48} className="mb-4 opacity-50"/>
                        <p className="text-lg">Nessun dato meteo disponibile.</p>
                        <p className="text-sm opacity-60 mt-2 text-center">
                            {areaWeatherInfo?.expiredWeatherAt
                                ? `La previsione salvata è troppo vecchia: scaricata ${savedAtLabel(areaWeatherInfo.expiredWeatherAt)}.`
                                : 'Controlla la connessione internet.'}
                        </p>
                    </div>
                )}
            </div>
        </div>
      )}
    </>
  );
}

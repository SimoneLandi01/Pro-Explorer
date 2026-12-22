// Icone del meteo dal codice WMO di Open-Meteo. night: di notte il cielo sereno è una luna, non un sole.
import { Moon, Sun, Cloud, CloudFog, CloudRain, Snowflake, CloudLightning } from 'lucide-react';
export const getWeatherIcon = (code: number, night = false) => {
  if (code <= 1 && night) return <Moon size={16} className="text-indigo-300" />;
  if (code <= 1) return <Sun size={16} className="text-yellow-500" />;
  if (code <= 3) return <Cloud size={16} className="text-zinc-300" />; 
  if (code <= 48) return <CloudFog size={16} className="text-zinc-400" />;
  if (code <= 67) return <CloudRain size={16} className="text-blue-400" />;
  if (code <= 77) return <Snowflake size={16} className="text-white" />;
  if (code <= 82) return <CloudRain size={16} className="text-blue-500" />;
  if (code <= 86) return <Snowflake size={16} className="text-white" />;
  if (code <= 99) return <CloudLightning size={16} className="text-purple-400" />;
  return <Cloud size={16} className="text-zinc-400" />;
};

export const getWeatherIconLarge = (code: number, night = false) => {
  if (code <= 1 && night) return <Moon size={48} className="text-indigo-300" />;
  if (code <= 1) return <Sun size={48} className="text-yellow-500" />;
  if (code <= 3) return <Cloud size={48} className="text-zinc-300" />; 
  if (code <= 48) return <CloudFog size={48} className="text-zinc-400" />;
  if (code <= 67) return <CloudRain size={48} className="text-blue-400" />;
  if (code <= 77) return <Snowflake size={48} className="text-white" />;
  if (code <= 82) return <CloudRain size={48} className="text-blue-500" />;
  if (code <= 86) return <Snowflake size={48} className="text-white" />;
  if (code <= 99) return <CloudLightning size={48} className="text-purple-400" />;
  return <Cloud size={48} className="text-zinc-400" />;
};

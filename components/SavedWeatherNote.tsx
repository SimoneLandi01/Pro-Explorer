import { WifiOff } from 'lucide-react';

/** «5 ore fa» */
export const agoText = (ts: number): string => {
  const min = Math.max(0, Math.round((Date.now() - ts) / 60000));
  const hours = Math.round(min / 60);
  return min < 60 ? `${min} min fa` : hours === 1 ? '1 ora fa' : min < 2880 ? `${hours} ore fa` : `${Math.round(min / 1440)} giorni fa`;
};

/** «lun 21 dic, 18:40 (5 ore fa)» */
export const savedAtLabel = (ts: number): string => {
  const when = new Date(ts).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `${when} (${agoText(ts)})`;
};

/** Avviso sopra un meteo salvato: chi guarda deve capire subito che non è in diretta. plain: dentro un riquadro, senza il suo. */
export default function SavedWeatherNote({ savedAt, savedKm, plain }: { savedAt?: number; savedKm?: number; plain?: boolean }) {
  if (!savedAt) return null;
  return (
    <div className={`flex items-start gap-2 text-xs leading-snug text-left ${plain ? 'text-amber-200' : 'text-amber-100 bg-amber-500/15 border border-amber-500/40 rounded-xl p-2.5 mb-4'}`}>
      <WifiOff size={15} className="shrink-0 mt-px" />
      <span>
        <b>Previsione salvata, non in diretta.</b> Scaricata {savedAtLabel(savedAt)}
        {savedKm ? `, per un punto a ${savedKm} km da qui` : ''}. In montagna il tempo può essere cambiato.
      </span>
    </div>
  );
}

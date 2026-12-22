import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Copy, Loader2, MessageSquare, Phone, X } from 'lucide-react';
import { UserAppSettings, buildSosEmergencyReport, formatCoordinatesDms } from '../services/settingsService.ts';
import { sampleTerrainAt } from '../services/contourLayer.ts';
import { fmtNum } from '../utils/poiText.ts';

// Scheda SOS a un tocco dalla mappa: posizione GPS fresca, quota, rifugio più vicino, chiamata al 112,
// SMS con la posizione al contatto di emergenza e copia della scheda completa.

export interface SosShelter {
  name: string;
  type: string;
  lat: number;
  lng: number;
}

interface Props {
  onClose: () => void;
  settings: UserAppSettings;
  shelters: SosShelter[];
  /** Ultima posizione GPS nota dall'app (può essere vecchia). */
  lastKnown: { lat: number; lng: number } | null;
  /** Centro mappa: solo se non c'è nessun GPS, segnalato come tale. */
  mapCenter: { lat: number; lng: number };
  showToast: (msg: string) => void;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const bearingDeg = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const φ1 = (a.lat * Math.PI) / 180;
  const φ2 = (b.lat * Math.PI) / 180;
  const Δλ = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

type Fix = { lat: number; lng: number; accuracy: number | null; altitude: number | null; time: number; source: 'gps' | 'ultima' | 'mappa' };

const SosSheet: React.FC<Props> = ({ onClose, settings, shelters, lastKnown, mapCenter, showToast }) => {
  const [fix, setFix] = useState<Fix>(() =>
    lastKnown
      ? { ...lastKnown, accuracy: null, altitude: null, time: Date.now(), source: 'ultima' }
      : { ...mapCenter, accuracy: null, altitude: null, time: Date.now(), source: 'mappa' },
  );
  const [locating, setLocating] = useState(true);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [demAltitude, setDemAltitude] = useState<number | null>(null);

  // Chiede subito una posizione nuova e precisa
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocating(false);
      setGpsError('GPS non disponibile');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        setFix({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          altitude: pos.coords.altitude != null ? Math.round(pos.coords.altitude) : null,
          time: pos.timestamp,
          source: 'gps',
        });
        setLocating(false);
      },
      err => {
        setLocating(false);
        setGpsError(err.code === err.PERMISSION_DENIED ? 'permesso posizione negato' : 'segnale GPS non trovato');
      },
      { enableHighAccuracy: true, timeout: 25000, maximumAge: 15000 },
    );
  }, []);

  useEffect(() => {
    let alive = true;
    sampleTerrainAt(fix.lat, fix.lng)
      .then(t => alive && setDemAltitude(t ? t.elevation : null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [fix.lat, fix.lng]);

  const nearest = useMemo(() => {
    let best: { s: SosShelter; d: number } | null = null;
    for (const s of shelters) {
      const d = distanceKm(fix, s);
      if (!best || d < best.d) best = { s, d };
    }
    if (!best) return null;
    const brg = bearingDeg(fix, best.s);
    return {
      name: best.s.name,
      type: best.s.type,
      distanceKm: best.d,
      bearingDeg: Math.round(brg),
      bearingCardinal: CARDINALS[Math.round(brg / 45) % 8],
    };
  }, [fix, shelters]);

  const altitude = demAltitude ?? fix.altitude;
  const dms = formatCoordinatesDms(fix.lat, fix.lng).combined;
  const dd = `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}`;
  const sourceLabel = fix.source === 'gps' ? `GPS ±${fix.accuracy ?? '?'} m` : fix.source === 'ultima' ? 'ultima posizione GPS nota' : 'CENTRO MAPPA, non la tua posizione';

  const report = () =>
    buildSosEmergencyReport({
      lat: fix.lat,
      lng: fix.lng,
      altitude,
      isGpsFix: fix.source === 'gps',
      sourceLabel,
      nearestShelter: nearest,
      settings,
    });

  const smsBody = `SOS montagna. ${settings.hikerName ? settings.hikerName + '. ' : ''}Posizione ${dd} (${sourceLabel})${altitude != null ? `, quota ${altitude} m` : ''}. ${dms}. https://maps.google.com/?q=${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`;
  const smsHref = `sms:${(settings.iceContactPhone || '').replace(/\s+/g, '')}?body=${encodeURIComponent(smsBody)}`;

  return (
    <div className="fixed inset-0 z-[9000] bg-black/70 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-zinc-950 border-t-2 sm:border-2 border-red-600 rounded-t-3xl sm:rounded-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3 max-h-[92vh] overflow-y-auto scroll-tondo"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-label="Emergenza SOS"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-red-400 font-black text-lg">
            <AlertTriangle size={22} /> Emergenza
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer" aria-label="Chiudi">
            <X size={20} />
          </button>
        </div>

        <a href="tel:112" className="w-full py-4 rounded-2xl bg-red-600 active:bg-red-700 text-white text-xl font-black flex items-center justify-center gap-3 shadow-lg shadow-red-900/40">
          <Phone size={26} /> Chiama 112
        </a>

        <div className={`rounded-2xl border p-3 space-y-1 ${fix.source === 'mappa' ? 'border-amber-500/60 bg-amber-500/10' : 'border-zinc-800 bg-zinc-900'}`}>
          <div className="flex items-center justify-between text-[11px] uppercase font-bold text-zinc-400">
            <span>La tua posizione</span>
            {locating && (
              <span className="flex items-center gap-1 normal-case font-semibold text-sky-300">
                <Loader2 size={12} className="animate-spin" /> cerco il GPS...
              </span>
            )}
          </div>
          <div className="font-mono text-lg font-bold text-white leading-tight select-all">{dms}</div>
          <div className="font-mono text-sm text-zinc-300 select-all">{dd}</div>
          <div className="text-sm text-zinc-200">
            Quota: <b>{altitude != null ? `${altitude} m` : 'N/D'}</b>
          </div>
          <div className={`text-[11px] ${fix.source === 'gps' ? 'text-emerald-300' : 'text-amber-300'}`}>
            Fonte: {sourceLabel}
            {gpsError && fix.source !== 'gps' ? ` (${gpsError})` : ''}
          </div>
          {nearest && (
            <div className="text-[12px] text-zinc-300 pt-1">
              Più vicino: <b>{nearest.name}</b> a{' '}
              {nearest.distanceKm < 1 ? `${Math.round(nearest.distanceKm * 1000)} m` : `${fmtNum(nearest.distanceKm, 1)} km`} verso {nearest.bearingCardinal}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a href={smsHref} className="py-3 rounded-xl bg-zinc-800 active:bg-zinc-700 text-white text-sm font-bold flex items-center justify-center gap-2">
            <MessageSquare size={17} /> SMS posizione
          </a>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(report());
                showToast('Scheda SOS copiata: incollala in un messaggio.');
              } catch {
                showToast('Coordinate: ' + dms);
              }
            }}
            className="py-3 rounded-xl bg-zinc-800 active:bg-zinc-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Copy size={17} /> Copia scheda
          </button>
        </div>
        <p className="text-[11px] text-zinc-400 leading-snug">
          {settings.iceContactPhone
            ? `L'SMS si apre già indirizzato a ${settings.iceContactName || settings.iceContactPhone}: controlla e invia.`
            : "L'SMS si apre senza destinatario: scegli tu a chi mandarlo. Il contatto di emergenza si imposta in Impostazioni."}
        </p>
        <ul className="text-[11px] text-zinc-400 leading-snug list-disc pl-4 space-y-0.5">
          <li>Al 112 di' cosa è successo, quante persone, e detta le coordinate sopra.</li>
          <li>Senza campo del tuo operatore il 112 passa da qualsiasi rete disponibile: prova comunque.</li>
          <li>L'app ufficiale «112 Where ARE U», dove il 112 unico è attivo, manda la posizione alla centrale: installala prima di partire.</li>
        </ul>
      </div>
    </div>
  );
};

export default SosSheet;

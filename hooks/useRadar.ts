// Radar della pioggia: ultime 2 ore misurate (RainViewer) e ore previste (services/rainForecast.ts) in una linea sola.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { addForecastFrames, clearRadar, setRadarFrames, showRadarFrame } from '../services/mainMap.ts';
import { radarFramesFrom } from '../services/radarFrames';
import { loadRainForecast, type RainForecast } from '../services/rainForecast.ts';
import type { RadarFrame } from '../services/trackTypes.ts';

const REFRESH_MS = 5 * 60_000;

/** Posizione dell'ultima immagine misurata: è «Adesso». */
export const lastMeasuredIndex = (frames: RadarFrame[]): number => frames.reduce((last, f, i) => (f.isForecast ? last : i), -1);

/** Le ore previste ormai passate si tolgono anche senza rete: non devono sembrare attuali. */
export const dropExpired = (frames: RadarFrame[], now = Date.now() / 1000): RadarFrame[] => {
  const kept = frames.filter(f => !f.isForecast || f.time > now - 5 * 60);
  return kept.length === frames.length ? frames : kept;
};

/** Dopo un aggiornamento si resta sull'ora scelta; chi era su «Adesso» va al nuovo «Adesso». */
export const keepIndex = (before: RadarFrame[], index: number, after: RadarFrame[]): number => {
  const now = lastMeasuredIndex(after), chosen = before[index];
  if (!chosen || index === lastMeasuredIndex(before)) return now;
  const gap = (f: RadarFrame) => Math.abs(f.time - chosen.time);
  const best = after.reduce((b, f, i) => (f.isForecast === chosen.isForecast && (b < 0 || gap(f) < gap(after[b])) ? i : b), -1);
  return best < 0 ? now : best;
};

export function useRadar({ mapRef, isMapReady, active, showToast }: { mapRef: RefObject<MapLibreMap | null>; isMapReady: boolean; active: boolean; showToast: (text: string) => void }) {
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  /** Ora del calcolo della previsione; null = non disponibile; undefined = in arrivo */
  const [forecastRun, setForecastRun] = useState<number | null | undefined>(undefined);
  const [, setMinute] = useState(0);
  const nowIndex = lastMeasuredIndex(frames);
  const shown = useRef({ frames, index });
  shown.current = { frames, index };
  const replaceFrames = (next: RadarFrame[]) => {
    const { frames: before, index: at } = shown.current;
    if (next === before) return;
    setIndex(keepIndex(before, at, next));
    setFrames(next);
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!active || !isMapReady || !map) return;
    let off = false, busy = false, newest = 0;
    // Lo stile può essere ancora in caricamento (es. cambio di mappa): si riprova finché è pronto
    const whenReady = async (draw: () => void) => {
      for (let i = 0; !off; i++) try { draw(); return; } catch (e) { if (i > 40) throw e; await new Promise(r => setTimeout(r, 250)); }
    };
    const load = async (first: boolean) => {
      if (busy) return;
      busy = true;
      if (first) setLoading(true);
      try {
        const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(15000) });
        const { host, frames: past } = radarFramesFrom(await res.json());
        const last = past.at(-1)?.time ?? 0;
        // Stessa immagine misurata: si riprova solo se manca la previsione
        if (off || !past.length || (last === newest && shown.current.frames.some(f => f.isForecast))) return;
        const forecast = () => loadRainForecast(last).catch((e): RainForecast | null => { console.warn('Pioggia prevista:', e); return null; });
        const waiting = forecast();
        const rainReady = first ? null : await waiting; // aggiornando si cambia tutto insieme, senza sfarfallio
        if (off || (last === newest && !rainReady)) return;
        await whenReady(() => setRadarFrames(map, past.map(f => `${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`)));
        if (off) return;
        newest = last;
        if (first) { setFrames(past); setIndex(past.length - 1); setPlaying(true); setLoading(false); }
        const rain = rainReady ?? await waiting;
        if (off) return;
        if (rain) await whenReady(() => addForecastFrames(map, past.length, rain.images, rain.area));
        if (off) return;
        const all = rain ? [...past, ...rain.frames.map((f, i) => ({ ...f, layer: past.length + i }))] : past;
        replaceFrames(all);
        setForecastRun(rain?.run ?? null);
      } catch (err) {
        console.error('Radar:', err);
        if (first && !off) showToast('Errore di caricamento radar precipitazioni');
      } finally {
        busy = false;
        if (first && !off) setLoading(false);
      }
    };
    void load(true);
    const timer = setInterval(() => { if (!document.hidden) void load(false); }, REFRESH_MS);
    const minute = setInterval(() => { replaceFrames(dropExpired(shown.current.frames)); setMinute(m => m + 1); }, 60_000); // aggiorna anche «8 min fa»
    const onShow = () => { if (!document.hidden) { replaceFrames(dropExpired(shown.current.frames)); void load(false); } };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      off = true;
      clearInterval(timer);
      clearInterval(minute);
      document.removeEventListener('visibilitychange', onShow);
      clearRadar(map);
      setFrames([]); setIndex(-1); setPlaying(false); setLoading(false); setForecastRun(undefined);
    };
  }, [active, isMapReady]);

  // Animazione: si ferma un momento su «Adesso» e alla fine, per capire dove si è
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const t = setTimeout(() => setIndex(i => (i + 1) % frames.length), index === nowIndex || index === frames.length - 1 ? 1800 : 550);
    return () => clearTimeout(t);
  }, [playing, index, frames]);

  useEffect(() => {
    if (mapRef.current && isMapReady && frames.length) showRadarFrame(mapRef.current, frames[index]?.layer ?? index, !!frames[index]?.isForecast);
  }, [index, frames, isMapReady]);

  return { frames, index, setIndex, playing, setPlaying, loading, nowIndex, forecastRun };
}

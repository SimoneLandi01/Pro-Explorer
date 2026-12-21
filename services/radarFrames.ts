// Fotogrammi del radar della pioggia (RainViewer).
import type { RadarFrame } from './trackTypes';

/**
 * Solo i fotogrammi che RainViewer dichiara di avere (circa le ultime 2 ore), dal più vecchio. Prima, per
 * arrivare a 6 ore, si ripetevano immagini recenti con un orario vecchio: pioggia mai caduta a quell'ora.
 */
export const radarFramesFrom = (data: any): { host: string; frames: RadarFrame[] } => {
  const past: any[] = Array.isArray(data?.radar?.past) ? data.radar.past : [];
  return {
    host: (data?.host || 'https://tilecache.rainviewer.com').replace(/\/$/, ''),
    frames: past
      .filter(f => typeof f?.path === 'string' && Number.isFinite(f?.time))
      .sort((a, b) => a.time - b.time)
      .map(f => ({ time: f.time, path: f.path.startsWith('/') ? f.path : `/${f.path}`, isForecast: false })),
  };
};

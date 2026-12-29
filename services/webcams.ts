// Webcam (solo in prova, le accende MapsSheet): elenco aggiornato ogni giorno da scripts/webcam nella release «webcam».
// Le foto si leggono dal sito di origine solo quando si apre una webcam: niente copie, niente salvataggi.
import { Capacitor } from '@capacitor/core';
import { nativeGet } from './network.ts';

export interface Webcam {
  id: string; nome: string; la: number; lo: number; quota?: number; credito: string;
  /** Foto da mostrare nell'app. Assente: il sito non permette di riusarla e si apre la sua pagina. */
  img?: string;
  pagina?: string;
  /** La data del file non è quella dello scatto: l'ora è scritta nella foto. */
  ora_in_foto?: boolean;
}
interface WebcamList { versione: 1; creato: string; webcam: Webcam[] }

const URL_LIST = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download/webcam/webcam.json';
const KEY = 'mountpro_prova_webcam_v1';
const HOUR = 3600e3;

const isWebcam = (w: any): w is Webcam => typeof w?.id === 'string' && typeof w.nome === 'string' && Number.isFinite(w.la) && Number.isFinite(w.lo)
  && [w.img, w.pagina].every((u: any) => u === undefined || (typeof u === 'string' && u.startsWith('https://'))) && !!(w.img || w.pagina);

/** Elenco senza le voci non valide; null se non ne resta nessuna o il file non è quello giusto. */
export function parseWebcamList(v: any): WebcamList | null {
  if (v?.versione !== 1 || typeof v.creato !== 'string' || !Array.isArray(v.webcam)) return null;
  const webcam = v.webcam.filter(isWebcam);
  return webcam.length ? { versione: 1, creato: v.creato, webcam } : null;
}

function saved(): { list: WebcamList; checked: number } | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    const list = parseWebcamList(s?.list);
    return list && { list, checked: Number(s.checked) || 0 };
  } catch { return null; }
}

/** Elenco salvato subito, poi quello nuovo se è passato mezzo giorno. Lancia solo se non c'è nessun elenco. */
export async function loadWebcams(onList: (list: Webcam[]) => void): Promise<void> {
  const old = saved();
  if (old) onList(old.list.webcam);
  if (old && Date.now() - old.checked < 12 * HOUR) return;
  try {
    const url = `${URL_LIST}?t=${Date.now()}`; // le release passano da una cache
    const data = Capacitor.isNativePlatform()
      ? (await nativeGet({ url, connectTimeout: 15000, readTimeout: 30000 }).then(r => { if (r.status !== 200) throw new Error(`HTTP ${r.status}`); return r.data; }))
      : await fetch(url).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
    const list = parseWebcamList(typeof data === 'string' ? JSON.parse(data) : data);
    if (!list) throw new Error('elenco delle webcam non valido');
    try { localStorage.setItem(KEY, JSON.stringify({ list, checked: Date.now() })); } catch { /* spazio finito: vale per questa volta */ }
    onList(list.webcam);
  } catch (e) {
    if (!old) throw e;
  }
}

export interface WebcamPhoto { src: string; taken: number | null }

/** Legge la foto con la rete di Android, così si conosce la data del file (le pagine web non la danno). */
export async function loadWebcamPhoto(cam: Webcam): Promise<WebcamPhoto> {
  if (!cam.img) throw new Error('foto non disponibile');
  // Senza un indirizzo sempre diverso Android può ridare la foto di prima
  const url = `${cam.img}${cam.img.includes('?') ? '&' : '?'}t=${Math.floor(Date.now() / 60e3)}`;
  if (!Capacitor.isNativePlatform()) return { src: url, taken: null };
  const r = await nativeGet({ url, responseType: 'blob', connectTimeout: 15000, readTimeout: 30000 });
  const header = (name: string) => Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1] ?? '';
  const type = header('content-type').split(';')[0];
  if (r.status !== 200 || typeof r.data !== 'string' || !r.data) throw new Error(`HTTP ${r.status}`);
  if (type && !/^(image\/|application\/octet-stream|binary\/)/.test(type)) throw new Error('non è una foto');
  const date = Date.parse(header('last-modified'));
  return { src: `data:${type.startsWith('image/') ? type : 'image/jpeg'};base64,${r.data.replace(/\s/g, '')}`, taken: Number.isFinite(date) ? date : null };
}

/** «Foto delle 13:50, 12 minuti fa»; old = da segnalare in giallo. */
export function photoAge(cam: Webcam, taken: number | null, now = Date.now()): { text: string; old: boolean } {
  if (cam.ora_in_foto) return { text: 'Ora dello scatto: guarda quella scritta nella foto', old: false };
  if (taken === null) return { text: 'Il sito non dice quando è stata scattata', old: true };
  const min = Math.max(0, Math.round((now - taken) / 60e3)), d = new Date(taken);
  const time = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const today = d.toDateString() === new Date(now).toDateString();
  const ago = min < 2 ? 'adesso' : min < 90 ? `${min} minuti fa` : min < 36 * 60 ? `${Math.round(min / 60)} ore fa` : `${Math.round(min / 1440)} giorni fa`;
  return { text: `Foto ${today ? `delle ${time}` : `del ${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} alle ${time}`}, ${ago}`, old: min > 180 };
}

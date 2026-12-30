// Uscita in registrazione vista dalla pagina: stato, linea percorsa, comandi e salvataggio (richieste 17, 25 e 26).
// Chi registra è Android (RecorderService.java): qui si può chiudere e riaprire tutto senza perdere niente.
import { useCallback, useEffect, useRef, useState } from 'react';
import { dbService } from '../services/dbService.ts';
import { fetchAltitudes } from '../services/osmService.ts';
import { canRecord, outingGpx, outingName, Recorder, recorderOptions, routeToFollow, type RecordedPoint, type RecorderStatus } from '../services/recorder.ts';
import { withLowPower, type UserAppSettings } from '../services/settingsService.ts';
import type { LoadedTrack } from '../services/trackTypes.ts';

const NONE: RecorderStatus = { state: 'none' };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const codeOf = (e: unknown) => (e as { code?: string })?.code;

/** La linea in tratti: dopo una pausa si ricomincia da un'altra parte, senza strada finta in mezzo */
export function linesOf(points: RecordedPoint[]): [number, number][][] {
  const out: [number, number][][] = [];
  let segment: number | null = null;
  for (const p of points) {
    if (p[4] !== segment) { segment = p[4]; out.push([]); }
    out[out.length - 1].push([p[1], p[2]]);
  }
  return out.filter(l => l.length > 1);
}

export function useRecorder({ settings, showToast, loadGpx }: { settings: UserAppSettings; showToast: (text: string) => void; loadGpx: (file: File) => void }) {
  const [available] = useState(canRecord);
  const [status, setStatus] = useState<RecorderStatus>(NONE);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [points, setPoints] = useState<RecordedPoint[]>([]);
  const { recordMode, recordLockScreen, offRouteMeters, recordNetworkAlert } = withLowPower(settings);

  const refresh = useCallback(async () => setStatus(await Recorder.status()), []);

  // All'avvio: se Android aveva chiuso il servizio con un'uscita in corso, riparte da dov'era
  useEffect(() => {
    if (!available) return;
    const listening = Recorder.addListener('recorderChange', setStatus);
    (async () => {
      const s = await Recorder.status();
      setStatus(s);
      if ((s.state === 'recording' || s.state === 'paused') && !s.alive) await Recorder.command({ action: 'aggiorna' });
    })().catch(e => console.warn('Uscita non letta:', e));
    return () => { void listening.then(l => l.remove()); };
  }, [available]);

  // Senza GPS non arrivano notizie: ogni tanto si chiede, così la barra dice se la posizione è stata spenta
  const on = status.state === 'recording';
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => { refresh().catch(() => {}); }, 20000);
    return () => clearInterval(t);
  }, [on, refresh]);

  useEffect(() => {
    if (status.state !== 'none') Recorder.configure(recorderOptions({ recordMode, recordLockScreen, offRouteMeters, recordNetworkAlert })).catch(e => console.warn('Impostazioni dell\'uscita:', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordMode, recordLockScreen, offRouteMeters, recordNetworkAlert]);

  // Linea percorsa: si chiedono solo i punti nuovi, una domanda per volta
  const got = useRef<{ start?: number; points: RecordedPoint[]; busy: boolean }>({ points: [], busy: false });
  useEffect(() => {
    const g = got.current;
    if (status.startedAt !== g.start) { g.start = status.startedAt; g.points = []; setPoints([]); }
    if (g.busy || !status.count || status.count <= g.points.length) return;
    g.busy = true;
    const start = g.start;
    Recorder.points({ from: g.points.length })
      .then(r => { if (start === g.start) { g.points = [...g.points, ...r.points]; setPoints(g.points); } })
      .catch(e => console.warn('Linea dell\'uscita non letta:', e))
      .finally(() => { g.busy = false; });
  }, [status]);

  const fail = (e: unknown) => {
    console.warn('Uscita:', e);
    showToast(codeOf(e) === 'location' ? 'Per registrare serve il permesso della posizione precisa.' : 'Comando non riuscito, riprova.');
  };

  /** Inizia l'uscita; con una traccia la segue. Se è già iniziata cambia solo il percorso da seguire. */
  const start = async (track?: LoadedTrack) => {
    try {
      const { state } = await Recorder.status(); // dal widget può arrivare prima che la pagina abbia letto lo stato
      if (state === 'stopped') { setOpen(true); showToast('Prima salva o elimina l\'uscita finita.'); return; }
      if (state === 'none') await Recorder.start(recorderOptions(withLowPower(settings)));
      if (track) await Recorder.follow({ route: routeToFollow(track) });
      await refresh();
    } catch (e) { fail(e); }
  };
  const unfollow = () => { Recorder.follow({ route: null }).then(refresh).catch(fail); };
  const command = (action: 'pausa' | 'riprendi' | 'ferma') => {
    if (action === 'ferma') setOpen(true); // subito «Salva»: un'uscita finita non va dimenticata
    Recorder.command({ action }).catch(fail);
  };
  const discard = async () => {
    try { await Recorder.discard(); setOpen(false); await refresh(); } catch (e) { fail(e); }
  };

  /** Diventa una traccia come quelle caricate. L'originale si cancella solo quando la copia è davvero scritta sul telefono. */
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { points: all } = await Recorder.points({ from: 0 });
      if (all.length < 2) { showToast('Uscita troppo corta: non c\'è un percorso da salvare.'); return; }
      const name = outingName(status.startedAt ?? all[0][0]);
      const saved = async () => ((await dbService.getOfflineItem<LoadedTrack[]>('active_gpx_tracks_v1')) ?? []).some(t => t.name === name && t.times?.[0] === all[0][0]);
      if (!(await saved())) {
        const ground = await fetchAltitudes(all.map(p => ({ lat: p[1], lng: p[2] })));
        loadGpx(new File([outingGpx(name, all, ground)], `${name}.gpx`, { type: 'application/gpx+xml' }));
        for (let i = 0; i < 40 && !(await saved()); i++) await wait(250);
        if (!(await saved())) { showToast('Uscita non salvata: resta qui, riprova.'); return; }
      }
      await discard();
      showToast('Uscita salvata nei tuoi percorsi.');
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  return { available, status, open, setOpen, saving, points, start, unfollow, command, save, discard };
}

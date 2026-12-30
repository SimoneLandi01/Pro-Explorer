// Impostazioni › Mappe offline: quali mappe tenere sul telefono (richiesta 4, docs/gruppo-3-menu-profilo.md).
// Montagna, Neve e Satellite si scelgono una per una; «Neve satellite» resta solo con la rete (decisione del 28/12/2026).
import { useEffect, useState } from 'react';
import type { MutableRefObject } from 'react';
import { Check, CheckCircle2, Download, Loader2, Pause, Trash2 } from 'lucide-react';
import { freeSpaceGB, OFFLINE_TYPE_FILES, outdoorDownloadBytes, outdoorToDownload, type OfflineMapType } from '../services/appShared.ts';
import { MAP_NAMES } from '../services/mapContent.ts';
import { formatBytes, isOpfsSupported, type OfflineArchiveInfo, type OfflineArchiveKind } from '../services/offlineVectorStore.ts';
import { pauseDownloads, resumeDownloads, type DownloadPhase } from '../services/downloads.ts';
import { formatDataDate } from '../services/poiBundle.ts';
import { latestSnow, onSnowChange, refreshSnow, savedSnow } from '../services/snowData.ts';
import { Choice } from './PanelUi.tsx';
import thumbMontagna from './miniature/montagna.webp';
import thumbNeve from './miniature/neve.webp';
import thumbSatellite from './miniature/satellite.webp';

type Info = Partial<Record<OfflineArchiveKind, OfflineArchiveInfo>>;

const TYPES: { id: OfflineMapType; img: string; text: string }[] = [
  { id: 'montagna', img: thumbMontagna, text: 'Sentieri con difficoltà CAI, ferrate, impianti, curve di livello, 3D e percorsi. È la base delle altre due.' },
  { id: 'neve', img: thumbNeve, text: 'Dove c\'è neve, stimata ogni giorno: per averla nuova va scaricata di nuovo.' },
  { id: 'satellite', img: thumbSatellite, text: 'Foto del terreno dall\'alto. Con la rete si vede sempre quella più nitida.' },
];

const KEY = 'mountpro_offline_types_v1';
/** Tipi scelti: si ricordano, così un download interrotto riparte dalle stesse scelte. */
export function loadOfflineTypes(): OfflineMapType[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(v)) return TYPES.map(t => t.id).filter(id => v.includes(id));
  } catch { /* scelta rovinata: quella di partenza */ }
  return savedSnow() ? ['montagna', 'neve'] : ['montagna'];
}

const QUALITY_KEY = 'mountpro_offline_photo_v1';
/** Satellite dettagliato (1,6 m) o leggero (10 m). Di partenza dettagliato: serve a capire il terreno (28/12/2026). */
export const loadPhotoFine = () => localStorage.getItem(QUALITY_KEY) !== 'leggera';

const day = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

/** Com'è un tipo sul telefono: byte occupati, byte ancora da scaricare, riga di stato. */
export function offlineTypeState(id: OfflineMapType, info: Info, fine = false) {
  if (id === 'neve') {
    const saved = savedSnow(), latest = latestSnow(), old = !!latest && saved?.neve.file !== latest.neve.file;
    return {
      used: saved?.neve.byte ?? 0, todo: old ? latest.neve.byte : 0, damaged: false, partial: false, unknown: !latest,
      line: saved ? `Neve del ${day(saved.stima)}` : '',
    };
  }
  const files = OFFLINE_TYPE_FILES[id].map(k => info[k]).filter((f): f is OfflineArchiveInfo => !!f);
  const wanted = OFFLINE_TYPE_FILES[id].filter(k => k !== 'detail' || fine || info.detail).length;
  const date = files.map(f => formatDataDate(f.dataDate)).find(Boolean);
  return {
    used: files.reduce((n, f) => n + f.sizeBytes, 0), todo: outdoorDownloadBytes(outdoorToDownload(info, id, fine)), damaged: files.some(f => f.damaged),
    partial: files.length > 0 && files.length < wanted, unknown: false,
    line: date ? `Dati del ${date}` : '',
  };
}

/** Byte occupati da ogni mappa sul telefono: i contatori delle Impostazioni e di questa pagina devono dire lo stesso numero */
export const savedTypeBytes = (info: Info) => (['montagna', 'neve', 'satellite'] as const).map(id => offlineTypeState(id, info).used).filter(n => n > 0);

export interface OfflineTypesProps {
  info: Info;
  busy: { label: string; loaded: number; total: number | null; phase?: DownloadPhase } | null;
  abortRef: MutableRefObject<AbortController | null>;
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  isOffline: boolean;
  download: (types: OfflineMapType[], fine: boolean) => Promise<void>;
  remove: (type: OfflineMapType) => Promise<void>;
  importFiles: (files: FileList | null) => Promise<void>;
}

export default function OfflineTypes({ info, busy, abortRef, fileInputRef, isOffline, download, remove, importFiles }: OfflineTypesProps) {
  const [picked, setPicked] = useState(loadOfflineTypes);
  const [fine, setFine] = useState(loadPhotoFine);
  const [confirm, setConfirm] = useState<OfflineMapType | null>(null);
  const [, redraw] = useState(0);
  const [problem, setProblem] = useState('');
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(picked)), [picked]);
  useEffect(() => localStorage.setItem(QUALITY_KEY, fine ? 'dettagliata' : 'leggera'), [fine]);
  useEffect(() => {
    const off = onSnowChange(() => redraw(n => n + 1));
    void refreshSnow().then(() => redraw(n => n + 1));
    return off;
  }, []);
  // «Elimina» chiede un secondo tocco, come «Rimuovi» nei percorsi
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(null), 4000);
    return () => clearTimeout(t);
  }, [confirm]);

  const rows = TYPES.map(t => ({ ...t, ...offlineTypeState(t.id, info, fine) }));
  const chosen = rows.filter(r => r.todo > 0 && picked.includes(r.id));
  const bytes = chosen.reduce((n, r) => n + r.todo, 0);
  const canSave = isOpfsSupported();

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-bold text-white">Scegli le mappe da tenere sul telefono</h2>
        <p className="mt-1 text-xs leading-snug text-zinc-400">Zona unica: Trentino, Alto Adige, Veneto e dintorni. Funzionano anche in modalità aereo.</p>
      </div>

      <div data-tour="offline-types" className="space-y-2">
        {rows.map(r => {
          const on = picked.includes(r.id), done = r.todo === 0 && r.used > 0;
          const status = r.damaged ? 'File danneggiato: va scaricato di nuovo'
            : done ? 'Sul telefono'
            : r.unknown ? 'Per scaricarla serve la rete'
            : r.partial ? `Da completare: ${formatBytes(r.todo)}`
            : r.used > 0 ? `Aggiornamento: ${formatBytes(r.todo)}`
            : `Da scaricare: ${formatBytes(r.todo)}`;
          return (
            <div key={r.id} data-offline-type={r.id} className={`rounded-xl border ${on && !done ? 'border-orange-500 bg-orange-500/15' : 'border-zinc-700 bg-zinc-800/60'}`}>
              <div className="flex items-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={on || done}
                  aria-label={MAP_NAMES[r.id]}
                  disabled={done || !!busy}
                  onClick={() => setPicked(p => (on ? p.filter(x => x !== r.id) : [...p, r.id]))}
                  className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left cursor-pointer disabled:cursor-default"
                >
                  {done
                    ? <CheckCircle2 size={20} className="shrink-0 text-emerald-400" />
                    : (
                      <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-orange-500 bg-orange-600 text-white' : 'border-zinc-500'}`}>
                        {on && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                    )}
                  <img src={r.img} alt="" width={56} height={56} draggable={false} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-zinc-100">{MAP_NAMES[r.id]}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-zinc-400">{r.text}</span>
                    <span className={`mt-1 block text-[11px] font-semibold leading-snug ${done ? 'text-emerald-300' : r.damaged || r.used > 0 ? 'text-orange-300' : 'text-zinc-300'}`}>
                      {status}{r.used > 0 && ` · ${formatBytes(r.used)}${r.line ? ` · ${r.line}` : ''}`}
                    </span>
                  </span>
                </button>
                {r.used > 0 && !busy && (
                  <button type="button" aria-label={`Elimina ${MAP_NAMES[r.id]}`} onClick={() => setConfirm(r.id)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 active:bg-zinc-800 cursor-pointer">
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
              {/* Con la foto dettagliata già sul telefono non c'è più niente da scegliere: per alleggerire si elimina */}
              {r.id === 'satellite' && !info.detail && !busy && (
                <div className="px-2.5 pb-2.5">
                  <div role="radiogroup" aria-label="Qualità del satellite" className="grid grid-cols-2 gap-1.5">
                    {([[true, 'Dettagliata'], [false, 'Leggera']] as const).map(([v, name]) => (
                      <Choice
                        key={name}
                        label={`${name} · ${formatBytes(outdoorDownloadBytes(v ? OFFLINE_TYPE_FILES.satellite : ['satellite']))}`}
                        on={fine === v}
                        onPick={() => { setFine(v); setPicked(p => (p.includes('satellite') ? p : [...p, 'satellite'])); }}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                    {fine ? 'Trentino e Alto Adige: un punto ogni 1,6 metri, si vedono sentieri e singoli alberi. Veneto e dintorni: 10 metri.' : 'Un punto ogni 10 metri ovunque: si vedono boschi, prati, ghiaioni e strade, non i sentieri.'}
                  </p>
                </div>
              )}
              {confirm === r.id && !busy && (
                <button
                  type="button"
                  onClick={() => { setConfirm(null); setPicked(p => p.filter(x => x !== r.id)); void remove(r.id); }}
                  className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-b-xl bg-red-600 px-3 text-xs font-bold text-white active:bg-red-500 cursor-pointer"
                >
                  <Trash2 size={14} /> Tocca di nuovo per eliminare
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] leading-snug text-zinc-400">«Neve satellite» si vede solo con la rete.</p>

      {busy && (
        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-zinc-200">
            <span className="flex min-w-0 items-center gap-2 truncate">{busy.phase === 'pausa' ? <Pause size={14} className="shrink-0 text-amber-300" /> : <Loader2 size={14} className="shrink-0 animate-spin text-emerald-400" />}<span className="truncate">{busy.phase === 'pausa' ? 'In pausa · ' : busy.phase === 'attesa' ? 'In attesa della rete · ' : ''}{busy.label}</span></span>
            <span className="shrink-0 font-mono tabular-nums">{formatBytes(busy.loaded)}{busy.total ? ` / ${formatBytes(busy.total)}` : ''}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-950">
            <div className="h-full bg-emerald-500 transition-all duration-150" style={{ width: `${busy.total ? Math.min(100, (busy.loaded / busy.total) * 100) : 5}%` }} />
          </div>
          {busy.phase && <p className="mt-1.5 text-xs leading-snug text-zinc-400">Puoi uscire dall'app o spegnere lo schermo: il download continua e lo segui dalle notifiche.</p>}
        </div>
      )}
      {!canSave && <p className="text-xs text-orange-300">Questo dispositivo non permette di salvare le mappe.</p>}

      <div className="flex flex-wrap gap-2">
        {busy ? (<>
          {busy.phase && <button type="button" onClick={() => { (busy.phase === 'pausa' ? resumeDownloads() : pauseDownloads()).catch(e => setProblem(e?.message ?? '')); }} className="touch min-h-9 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-xs font-bold text-zinc-100 cursor-pointer">{busy.phase === 'pausa' ? 'Riprendi' : 'Pausa'}</button>}
          <button type="button" onClick={() => abortRef.current?.abort()} disabled={!abortRef.current} className="touch min-h-9 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-xs font-bold text-zinc-100 cursor-pointer disabled:opacity-40">Annulla</button>
          {problem && busy.phase === 'pausa' && <p className="basis-full text-xs text-orange-300">{problem}</p>}
        </>
        ) : (
          <>
            <button
              type="button"
              data-offline-download
              onClick={() => void download(chosen.map(r => r.id), fine)}
              disabled={isOffline || !canSave || !chosen.length}
              className="flex touch min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-40"
            >
              <Download size={14} />
              {chosen.length ? `Scarica (${formatBytes(bytes)}, meglio in Wi-Fi)` : rows.every(r => r.todo === 0 && r.used > 0) ? 'Tutto scaricato' : 'Scegli cosa scaricare'}
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!canSave} className="touch min-h-9 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-xs font-bold text-zinc-100 cursor-pointer disabled:opacity-40">Importa file .pmtiles</button>
            {isOffline && chosen.length > 0 && <p className="basis-full text-[11.5px] leading-snug text-orange-300">Per scaricare serve la rete.</p>}
            {bytes > 0 && (
              <p data-spazio-mappe className="basis-full text-[11.5px] leading-snug text-zinc-400">
                Prima di scaricare tieni liberi almeno {String(freeSpaceGB(bytes)).replace('.', ',')} GB sul telefono: con meno spazio Android può cancellare le mappe salvate.
              </p>
            )}
          </>
        )}
        <input ref={fileInputRef} type="file" accept=".pmtiles,application/octet-stream" multiple className="hidden" onChange={e => { void importFiles(e.target.files); e.target.value = ''; }} />
      </div>
    </section>
  );
}

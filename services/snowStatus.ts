// Avviso se il calcolo notturno della neve si ferma (richiesta del proprietario, 22/12/2026; docs/prova-neve.md).
// GitHub sospende i lavori programmati dopo 60 giorni senza attività nel progetto: capita soprattutto d'estate.
export const SNOW_ACTIONS_PAGE = 'https://github.com/SimoneLandi01/Pro-Explorer/actions/workflows/neve.yml';
const API = 'https://api.github.com/repos/SimoneLandi01/Pro-Explorer/actions/workflows/neve.yml';
const KEY = 'mountpro_neve_avviso_v1';

/** sospeso: fermato da GitHub, si riattiva a mano. fermo: acceso ma non produce stime nuove. */
export type SnowProblem = 'sospeso' | 'fermo';
interface Stored { day: string; stima: string; problem: SnowProblem | null; toastDay: string; toastSeason: string }

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Il calcolo gira da ottobre a maggio. La stagione prende il nome dall'anno in cui comincia; '' = estate. */
export const snowSeason = (d: Date): string => (d.getMonth() >= 9 ? String(d.getFullYear()) : d.getMonth() <= 4 ? String(d.getFullYear() - 1) : '');

function read(): Stored {
  const empty: Stored = { day: '', stima: '', problem: null, toastDay: '', toastSeason: '' };
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return empty; }
}
const write = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };

/**
 * Chiede a GitHub perché la stima è vecchia, al massimo una volta al giorno per la stessa stima.
 * null = niente da dire: stima recente, estate, senza rete o nessuna risposta (resta «Stima di N giorni fa»).
 * `stima` deve venire da un indice appena letto dalla rete, altrimenti sarebbe vecchio solo il telefono.
 */
export async function checkSnowProblem(stima: string, age: number, now = new Date()): Promise<SnowProblem | null> {
  if (age <= 2 || !snowSeason(now)) return null;
  const s = read(), day = localDay(now);
  if (s.day === day && s.stima === stima) return s.problem;
  let state: unknown;
  try {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    state = (await r.json())?.state;
  } catch { return null; }
  if (typeof state !== 'string') return null;
  // I primi giorni di ottobre la stima è ancora quella di maggio: se il lavoro è acceso si aspetta che riparta
  const restarting = now.getMonth() === 9 && now.getDate() <= 3;
  const problem: SnowProblem | null = state === 'disabled_inactivity' ? 'sospeso' : restarting ? null : 'fermo';
  write({ ...read(), day, stima, problem });
  return problem;
}

export const snowProblemText = (problem: SnowProblem, age: number): string =>
  problem === 'sospeso' ? 'GitHub ha sospeso il calcolo della neve.' : `Il calcolo della neve non si aggiorna da ${age} giorni.`;

/** Avviso sulla mappa: una volta al giorno con la neve accesa, altrimenti una volta sola per stagione. Vero = mostrarlo ora. */
export function takeSnowToast(snowOn: boolean, now = new Date()): boolean {
  const s = read(), day = localDay(now), season = snowSeason(now);
  if (snowOn ? s.toastDay === day : s.toastSeason === season) return false;
  write({ ...s, toastDay: day, toastSeason: season });
  return true;
}

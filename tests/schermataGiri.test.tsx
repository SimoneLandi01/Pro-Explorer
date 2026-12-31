// «Proponi un giro»: richiesta, memoria della scelta e testi (docs/gruppo-6-pianificatore.md, passo 2).
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoopAnswer, LoopProposal } from '../services/loopGenerator';
import { POIType, type POI } from '../types';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const { default: LoopFinder, loopNotes, whyText } = await import('../components/LoopFinder');
const { asPlanned, bedsFrom, loadLoopForm, LOOP_DEFAULT, loopRequest, loopStops, loopVia, saveLoopForm, sleepsIn, toggleSleep, searchLoops, toggleGoal } = await import('../utils/loopForm');

const answer = (a: Partial<LoopAnswer>): LoopAnswer => ({ loops: [], ms: 1, ...a });
const loop = (l: Partial<LoopProposal>) => ({ lengthM: 10000, repeatedM: 0, roadM: 0, unknownSacM: 0, ferrata: false, off: {}, goals: [], ...l }) as LoopProposal;

describe('richiesta di un giro', () => {
  beforeEach(() => store.clear());
  it('una misura o due: la terza prende il posto della più vecchia, l\'ultima non si spegne', () => {
    expect(toggleGoal(['km'], 'up')).toEqual(['km', 'up']);
    expect(toggleGoal(['km', 'up'], 'hours')).toEqual(['up', 'hours']);
    expect(toggleGoal(['km', 'up'], 'km')).toEqual(['up']);
    expect(toggleGoal(['up'], 'up')).toEqual(['up']);
  });
  it('al generatore arrivano solo le misure accese', () => {
    const r = loopRequest({ ...LOOP_DEFAULT, goals: ['up'], up: 800, direction: 0 }, [46.4, 11.8], [], 1, [], []);
    expect(r).toMatchObject({ up: 800, direction: 0, maxSac: 2, ferrata: false });
    expect('km' in r || 'hours' in r).toBe(false);
    expect('direction' in loopRequest(LOOP_DEFAULT, [46.4, 11.8], [], 1, [], [])).toBe(false);
  });
  it('più giorni e quota massima arrivano solo se scelti; oltre alle notti chieste nessun\'altra', () => {
    const one = loopRequest(LOOP_DEFAULT, [46.4, 11.8], [], 1, [], [], [{ lat: 46.5, lon: 11.8, name: 'R', kind: 'hut' }], [true]);
    for (const k of ['days', 'beds', 'sleepVia', 'maxEle']) expect(k in one).toBe(false);
    const r = loopRequest({ ...LOOP_DEFAULT, days: 3, limitEle: true, maxEle: 2400 }, [46.4, 11.8], [], 1, [], [], [], [false, true, true, true]);
    expect(r).toMatchObject({ days: 3, maxEle: 2400, sleepVia: [1, 2] });
  });
  it('si dorme nei rifugi; nei bivacchi solo se chiesto; mai in quelli privati, senza nome o nei ricoveri', () => {
    const p = (name: string, type: POIType, o = {}) => ({ id: name, name, type, coordinates: { lat: 46.5, lng: 11.8 }, ...o }) as POI;
    const all = [p('Rifugio', POIType.REFUGE), p('Bivacco', POIType.BIVOUAC), p('Fontana', POIType.FOUNTAIN), p('Rifugio Senza Nome', POIType.REFUGE), p('Chiuso', POIType.REFUGE, { access: 'private' }), p('Tettoia', POIType.BIVOUAC, { categoryLabel: 'Ricovero' })];
    expect(bedsFrom(all, 'huts').map(b => b.name)).toEqual(['Rifugio']);
    expect(bedsFrom(all, 'bivouacs').map(b => b.name)).toEqual(['Bivacco']);
    expect(bedsFrom(all, 'both').map(b => [b.name, b.kind])).toEqual([['Rifugio', 'hut'], ['Bivacco', 'bivouac']]);
  });
  it('un giro troppo alto col rilievo vero si scarta e si chiede il successivo, senza ripetere', async () => {
    const all = ['a', 'b', 'c', 'd', 'e', 'f'].map(key => loop({ key })), high = new Set(['a', 'c']), asked: string[][] = [];
    const ask = async (skip: string[]) => { asked.push(skip); return answer({ loops: all.filter(l => !skip.includes(l.key)).slice(0, 3) }) as LoopAnswer; };
    expect(await searchLoops(ask, l => !high.has(l.key), [])).toMatchObject({ loops: [{ key: 'b' }, { key: 'd' }, { key: 'e' }], dropped: ['a', 'c'] });
    expect(asked).toEqual([[], ['a', 'c', 'b']]);
    const none = await searchLoops(async () => answer({ loops: all.slice(0, 3), minimum: { km: 9, hours: 3 } }) as LoopAnswer, () => false, []);
    expect(none).toMatchObject({ loops: [], why: 'nothing' }); expect(whyText(none, [], ' ', { limitEle: true, sleep: 'huts', days: 2 })).toMatch(/misura, giorni, difficoltà, quota massima/);
    expect(await searchLoops(async () => null, () => true, [])).toBeNull();
  });
  it('rifugi e bivacchi si accendono insieme, e uno resta sempre acceso', () => {
    expect(toggleSleep('huts', 'bivouacs')).toBe('both'); expect(toggleSleep('both', 'huts')).toBe('bivouacs'); expect(toggleSleep('both', 'bivouacs')).toBe('huts');
    expect(toggleSleep('huts', 'huts')).toBe('huts'); expect(sleepsIn('both', 'huts') && sleepsIn('both', 'bivouacs') && !sleepsIn('huts', 'bivouacs')).toBe(true);
  });
  it('ricorda la scelta; con la memoria rovinata riparte da valori buoni', () => {
    const f = { ...LOOP_DEFAULT, goals: ['hours', 'up'] as const, hours: 6.5, maxSac: 3, direction: 270, peaks: true, days: 4, sleep: 'bivouacs' as const, limitEle: true, maxEle: 2800 };
    saveLoopForm({ ...f, goals: [...f.goals] });
    expect(loadLoopForm()).toEqual(f);
    for (const bad of ['non json', 'null', '{"km":900,"goals":["x"],"maxSac":9,"roads":"boh","direction":45,"days":9,"sleep":"tenda","maxEle":99,"limitEle":"si"}']) {
      store.set('proexplorer_loop_form_v1', bad);
      expect(loadLoopForm()).toEqual(LOOP_DEFAULT);
    }
  });
});

describe('quello che si legge', () => {
  it('dice da dove parte e da dove passa', () => {
    const html = renderToStaticMarkup(<LoopFinder from="Passo Pordoi" through={['Rifugio Boè']} onSearch={async () => null} onPreview={() => {}} onUse={() => {}} />).replace(/<[^>]+>/g, '');
    expect(html).toContain('Da Passo Pordoi, passando da Rifugio Boè. Si torna alla partenza.');
  });
  it('senza giri dice perché e che cosa fare', () => {
    expect(whyText(null, [])).toMatch(/scaricala da Impostazioni › Mappe offline/);
    expect(whyText(answer({ why: 'no-trail' }), [])).toMatch(/sposta la partenza/);
    expect(whyText(answer({ why: 'no-trail' }), [], '')).toMatch(/chiudi con la X, sposta la mappa/);
    expect(whyText(answer({ why: 'via-too-far', unreachableVia: [1] }), ['Uno', 'Due'])).toMatch(/^Due: è lontana dai sentieri/);
    expect(whyText(answer({ why: 'nothing', minimum: { km: 14.25, hours: 5.5 } }), ['Uno'])).toMatch(/14,3 km, 5 h 30 min|14,2 km, 5 h 30 min/);
    expect(whyText(answer({ loops: [loop({})] }), [])).toBe('');
  });
  it('con la quota massima o più giorni il perché ne parla', () => {
    const f = { limitEle: true, sleep: 'huts' as const, days: 3 };
    expect(whyText(answer({ why: 'too-high' }), [], ' ', f)).toMatch(/sopra la quota massima/);
    expect(whyText(answer({ why: 'isolated' }), [], ' ', f)).toMatch(/questa quota massima.*alza i limiti/);
    expect(whyText(answer({ why: 'via-days' }), ['Rifugio'], ' ', f)).toMatch(/^Passando da Rifugio i giorni vengono più lunghi/);
    expect(whyText(answer({ why: 'no-ele' }), [], ' ', f)).toMatch(/quota della partenza non è nota/);
    expect(whyText(answer({ why: 'no-beds' }), [], ' ', f)).toMatch(/rifugi a una giornata.*anche i bivacchi/);
    expect(whyText(answer({ why: 'no-beds' }), [], ' ', { ...f, sleep: 'both' })).toMatch(/rifugi o bivacchi a una giornata.*meno giorni\.$/);
    expect(whyText(answer({ why: 'no-beds' }), [], ' ', { ...f, sleep: 'bivouacs' })).toMatch(/trovo bivacchi a una giornata.*anche i rifugi/);
  });
  it('scarti, strada, ripetizioni e difficoltà ignota si dicono; le piccolezze no', () => {
    expect(loopNotes(loop({ off: { km: 0.1 }, roadM: 300, repeatedM: 500 }))).toEqual([]);
    expect(loopNotes(loop({ off: { up: -0.3 }, roadM: 2000, repeatedM: 1500, unknownSacM: 4000, ferrata: true })))
      .toEqual(['meno salita di quanto chiesto', 'via ferrata', '15% sulla stessa strada', '20% su strada', 'difficoltà non indicata per il 40%']);
  });
  it('i numeri sono quelli del pianificatore, e lo scarto dalla richiesta si misura su quelli', () => {
    const l = asPlanned(loop({ upM: 900, off: { up: 0 } }), { ...LOOP_DEFAULT, goals: ['up'], up: 900 }, { totalDistance: 12.4, elevationGain: 720, elevationLoss: 718, totalTimeSeconds: 18000 });
    expect(l).toMatchObject({ lengthM: 12400, upM: 720, downM: 718, seconds: 18000 });
    expect(l.off.up).toBeCloseTo(-0.2); expect('km' in l.off).toBe(false);
    expect(loopNotes(l)).toContain('meno salita di quanto chiesto');
  });
  it('di più giorni: ogni giorno con i suoi numeri, e lo scarto è quello della giornata media', () => {
    const at = { lat: 46.5, lng: 11.8 }, leg = (distanceKm: number, elevationGain: number) => ({ distanceKm, elevationGain, elevationLoss: 10, durationMinutes: distanceKm * 20 });
    const l = loop({ stops: [at, at, { ...at, name: 'Rifugio', night: true }, at], days: [{ lengthM: 1, upM: 1, downM: 1, seconds: 1 }, { lengthM: 1, upM: 1, downM: 1, seconds: 1 }] });
    const got = asPlanned(l, { ...LOOP_DEFAULT, km: 12, days: 2 }, { totalDistance: 24, elevationGain: 600, elevationLoss: 40, totalTimeSeconds: 28800 }, [leg(5, 100), leg(6, 200), leg(6, 0), leg(7, 300)]);
    expect(got.days).toEqual([{ lengthM: 11000, upM: 300, downM: 20, seconds: 13200 }, { lengthM: 13000, upM: 300, downM: 20, seconds: 15600 }]);
    expect(got.off.km).toBeCloseTo(0);
  });
  it('se il giro comincia lontano dal punto scelto lo dice', () => {
    const l = loop({ stops: [{ lat: 46.4836, lng: 11.82 }] });
    expect(loopNotes(l, { lat: 46.48, lng: 11.82 })).toEqual(['parte a 400 m dal punto scelto']);
    expect(loopNotes(l, { lat: 46.4834, lng: 11.82 })).toEqual([]);
  });
});

describe('tappe del giro', () => {
  const stop = (id: string, name: string, lat: number, lng: number) => ({ id, name, lat, lng });
  const start = stop('a', 'Partenza', 46.48, 11.82), hut = { ...stop('b', 'Rifugio Boè', 46.51, 11.84), straight: true };
  it('passa dalle tappe messe a mano: non dalla partenza ripetuta, né da quelle di un giro di prima; al massimo cinque', () => {
    expect(loopVia([start, hut, stop('giro-x-1', 'Punto 3', 46.5, 11.9), stop('c', 'Partenza (ritorno)', 46.48, 11.82)])).toEqual({ via: [hut], dropped: 0 });
    const many = Array.from({ length: 7 }, (_, i) => stop(`m${i}`, `P${i}`, 46.4 + i / 50, 11.7));
    expect(loopVia([start, ...many])).toMatchObject({ dropped: 2 });
    expect(loopVia([start, ...many]).via).toHaveLength(5);
    expect(loopVia([])).toEqual({ via: [], dropped: 0 });
  });
  it('le tappe messe a mano tengono il nome e seguono i sentieri; le altre si riconoscono al giro dopo', () => {
    const got = loopStops({ stops: [{ lat: 46.48, lng: 11.82 }, { lat: 46.5, lng: 11.9 }, { lat: 46.5101, lng: 11.84 }] }, [start, hut], s => s, 'x');
    expect(got.map(s => s.name)).toEqual(['Partenza', 'Punto 2', 'Rifugio Boè']);
    expect(got[2]).toMatchObject({ id: 'b', lat: 46.5101 });
    expect('straight' in got[2] && got[2].straight).toBeFalsy();
    expect(loopVia(got).via.map(s => s.id)).toEqual(['b']);
  });
  it('una tappa portata sul sentiero a 300 m resta quella dell\'utente, sulla tappa del giro più vicina', () => {
    const got = loopStops({ stops: [{ lat: 46.48, lng: 11.82 }, { lat: 46.5135, lng: 11.84 }, { lat: 46.5127, lng: 11.84 }] }, [start, hut], s => s, 'x');
    expect(got.map(s => s.name)).toEqual(['Partenza', 'Punto 2', 'Rifugio Boè']);
    const away = loopStops({ stops: [{ lat: 46.4836, lng: 11.82 }, { lat: 46.5, lng: 11.9 }] }, [start], s => s, 'x');
    expect(away[0]).toMatchObject({ id: 'giro-x-0', lat: 46.4836 });
  });
  it('di più giorni le notti sono quelle del giro: una messa a mano altrove si toglie, in un giorno solo resta', () => {
    const mine = [start, { ...hut, night: '07:00' }], at = { lat: 46.51, lng: 11.84 }, away = { lat: 46.48, lng: 11.82 }, other = { lat: 46.55, lng: 11.9, name: 'Rifugio Due', night: true };
    expect(loopStops({ stops: [away, at, other] }, mine, s => s, 'x').map(s => (s as { night?: string }).night)).toEqual([undefined, undefined, '08:00']);
    expect(loopStops({ stops: [away, { ...at, night: true }, other] }, mine, s => s, 'x')[1]).toMatchObject({ id: 'b', night: '07:00' });
    expect(loopStops({ stops: [away, at] }, mine, s => s, 'x')[1]).toMatchObject({ night: '07:00' });
  });
});

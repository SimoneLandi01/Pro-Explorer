// «Dettagli» del pianificatore: ore di passaggio, notte, meteo, fondo e acqua (richiesta 32, passo 3).
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComputedTourRoute, TourWaypoint } from '../services/osmService';
import { terrainOf, terrainRuns, trailSegments } from '../services/elevationProfile';
import RouteProfile from '../components/RouteProfile';
import { plannedDeparture } from '../services/departure';
import { raiseTop, readForecast, weatherAlerts, weatherAlong, type Check } from '../services/routeWeather';
import type { LoadedTrack } from '../services/trackTypes';
import { POIType, type POI } from '../types';
import { lineKey } from '../utils/routeMarks';
import { outAndBack, placeStop } from '../utils/tourStops';
import { hutAt, legMarks, MAX_NIGHTS, nightsAt, nightsOf, passageAt, percents, sameLine, setNight, terrainKm, trackNights, tripChecks, tripDays, valueAt, walkClock, waterGap } from '../utils/tripPlan';

const stop = (name: string, lat = 46.48, lng = 11.8): TourWaypoint => ({ id: name, name, lat, lng, altitude: null });
const ABC = [stop('A'), stop('B', 46.5), stop('C', 46.52)];
const sleep = (s: TourWaypoint[], i: number, loop = false, at = '08:00') => setNight(s, loop, i, at);
/** 10 km: 5 in salita (+1000 m), 5 in discesa; un punto ogni 100 m */
const line = Array.from({ length: 101 }, (_, i) => ({ lat: 46.48 + i * 0.0009, lng: 11.8, dist: i / 10, ele: i <= 50 ? 1500 + i * 20 : 2500 - (i - 50) * 20 }));
const legs = [{ durationMinutes: 200 }, { durationMinutes: 120 }];
const marks = legMarks(line, [0, 50, 100], legs)!;
const clock = walkClock(line, marks);

describe('dove si dorme', () => {
  it('più notti, mai alla partenza o all\'arrivo; nell\'anello anche all\'ultima tappa', () => {
    expect(nightsAt(sleep(ABC, 1), false)).toEqual([1]);
    expect(nightsAt(sleep(ABC, 0), true)).toEqual([]);
    expect(nightsAt(sleep(ABC, 2), false)).toEqual([]);
    expect(nightsAt(sleep(sleep(ABC, 2, true), 1, true), true)).toEqual([1, 2]);
    expect(setNight(sleep(ABC, 1), false, 1, null).some(s => s.night)).toBe(false);
  });
  it('cinque giorni al massimo: la quinta notte non entra, cambiare ora a una che c\'è sì', () => {
    const many = Array.from({ length: 8 }, (_, i) => stop(`T${i}`, 46.4 + i / 100));
    const four = [1, 2, 3, 4].reduce((s, i) => setNight(s, true, i, '08:00'), many);
    expect(nightsAt(four, true)).toHaveLength(MAX_NIGHTS);
    expect(setNight(four, true, 5, '08:00')).toBe(four);
    expect(setNight(four, true, 4, '06:30')[4].night).toBe('06:30');
  });
  it('una notte rimasta all\'arrivo dopo aver riordinato non torna da sola', () => {
    const moved = [ABC[0], ABC[2], { ...ABC[1], night: '08:00' }];
    expect(nightsAt(setNight(moved, false, 1, '07:00'), false)).toEqual([1]);
    expect(setNight(moved, false, 1, '07:00')[2].night).toBeUndefined();
  });
  it('spostando la tappa la notte si toglie; il ritorno non ne aggiunge una seconda', () => {
    const s = sleep(ABC, 1);
    expect(placeStop(s, 1, 46.6, 11.9, 'x')[1].night).toBeUndefined();
    expect(outAndBack(s)!.filter(x => x.night)).toHaveLength(1);
  });
  it('scegliere la notte non fa ricalcolare il percorso, spostare una tappa sì', () => {
    expect(sameLine(ABC, sleep(ABC, 1))).toBe(true);
    expect(sameLine(ABC, placeStop(ABC, 1, 46.6, 11.9, 'x'))).toBe(false);
    expect(sameLine(ABC, ABC.slice(1))).toBe(false);
  });
  it('un rifugio entro 60 m dalla tappa è quella tappa', () => {
    const hut = { coordinates: { lat: 46.5003, lng: 11.8 } };
    expect(hutAt(ABC[1], [hut])).toBe(hut);
    expect(hutAt(ABC[0], [hut])).toBeUndefined();
  });
});

describe('ore di passaggio', () => {
  it('alle tappe sono quelle dell\'elenco, in mezzo crescono sempre', () => {
    expect(clock[0]).toBe(0);
    expect(clock[50]).toBeCloseTo(200 * 60);
    expect(clock[100]).toBeCloseTo(320 * 60);
    expect(clock.every((s, i) => !i || s > clock[i - 1])).toBe(true);
  });
  it('in salita il tempo va più piano che in piano, senza quote conta la distanza', () => {
    const half = line.map(p => ({ ...p, ele: p.dist < 5 ? 1500 : 1500 + (p.dist - 5) * 200 }));
    const one = [[0, 0], [10, 10000]] as [number, number][];
    expect(walkClock(half, one)[50]).toBeLessThan(4500);
    expect(walkClock(line.map(p => ({ ...p, ele: NaN })), one)[50]).toBeCloseTo(5000);
  });
  it('tappe e percorso non più uguali: nessun orario inventato', () => {
    expect(legMarks(line, [0, 100], legs)).toBeNull();
    expect(legMarks(line, undefined, legs)).toBeNull();
  });
  it('due giorni: il secondo riparte dal rifugio il mattino dopo', () => {
    const night = nightsOf(sleep(ABC, 1, false, '07:30'), false, marks);
    const days = tripDays(10, 320 * 60, night, '2026-12-31', '09:00');
    expect(days).toMatchObject([{ fromKm: 0, toKm: 5, sec: 12000, date: '2026-12-31', time: '09:00' }, { fromKm: 5, toKm: 10, sec: 7200, date: '2027-01-01', time: '07:30' }]);
    expect(passageAt(days, 5, clock[50])).toMatchObject({ day: 0, when: new Date('2026-12-31T12:20:00') });
    expect(passageAt(days, 10, clock[100])).toMatchObject({ day: 1, when: new Date('2027-01-01T09:30:00') });
  });
  it('cinque giorni: ognuno riparte da dove si è dormito, e un arrivo dopo mezzanotte sposta tutti i giorni dopo', () => {
    const nights = [2, 4, 6, 8].map((km, i) => ({ km, sec: (i + 1) * 7200, morning: '08:00' }));
    const days = tripDays(10, 36000, nights, '2026-12-30', '08:00');
    expect(days.map(d => [d.fromKm, d.toKm, d.sec, d.date])).toEqual([[0, 2, 7200, '2026-12-30'], [2, 4, 7200, '2026-12-31'], [4, 6, 7200, '2027-01-01'], [6, 8, 7200, '2027-01-02'], [8, 10, 7200, '2027-01-03']]);
    expect(passageAt(days, 6, 21600)).toMatchObject({ day: 2, when: new Date('2027-01-01T10:00:00') });
    expect(passageAt(days, 9, 32400)).toMatchObject({ day: 4, when: new Date('2027-01-03T09:00:00') });
    const late = tripDays(10, 36000, [{ km: 2, sec: 7200, morning: '08:00' }, { km: 6, sec: 7200 + 20 * 3600, morning: '09:00' }], '2026-12-30', '08:00');
    expect(late.map(d => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
  it('chi arriva al rifugio dopo l\'ora di ripartenza non riparte prima di essere arrivato', () => {
    const days = tripDays(10, 90000, [{ km: 5, sec: 12 * 3600, morning: '08:00' }], '2026-12-30', '22:00');
    expect(days[1].date).toBe('2027-01-01');
  });
  it('meteo: partenza, quota massima e arrivo di ogni giorno; senza quote la massima manca', () => {
    const night = [{ km: 7, sec: 15000, morning: '08:00' }];
    const c = tripChecks(line, clock, tripDays(10, 320 * 60, night, '2026-12-31', '09:00'));
    expect(c.map(x => `${x.day}${x.label}`)).toEqual(['0Partenza', '0Quota Max', '0Arrivo', '1Partenza', '1Quota Max', '1Arrivo']);
    expect(c[1].idx).toBe(50); expect(c[2].idx).toBe(70); expect(c[3].when).toEqual(new Date('2027-01-01T08:00:00'));
    expect(tripChecks(line.map(p => ({ ...p, ele: NaN })), clock, tripDays(10, 1, [], '2026-12-31', '09:00')).map(x => x.label)).toEqual(['Partenza', 'Arrivo']);
  });
  it('partenza proposta: le 8 di oggi se devono venire, se no di domani', () => {
    expect(plannedDeparture(new Date('2026-12-31T06:00:00'))).toEqual({ date: '2026-12-31', time: '08:00' });
    expect(plannedDeparture(new Date('2026-12-31T21:00:00'))).toEqual({ date: '2027-01-01', time: '08:00' });
  });
});

describe('percorso salvato', () => {
  const latlngs = line.map(p => [p.lat, p.lng] as [number, number]);
  const track = { latlngs, points: line, plan: { stops: sleep(ABC, 1), loop: false, key: lineKey(latlngs), marks } } as unknown as LoadedTrack;
  it('tiene la notte, con i tempi scalati sul passo di adesso', () => {
    expect(trackNights(track, 320 * 60)).toMatchObject([{ km: 5, sec: 12000 }]);
    expect(trackNights(track, 640 * 60)).toMatchObject([{ km: 5, sec: 24000 }]);
  });
  it('tagliato o invertito, o salvato prima di questa versione: nessuna notte', () => {
    expect(trackNights({ ...track, latlngs: latlngs.slice(0, 60) }, 100)).toEqual([]);
    expect(trackNights({ ...track, plan: { ...track.plan!, marks: undefined } }, 100)).toEqual([]);
  });
});

describe('fondo e acqua', () => {
  const attr = (surface: number) => surface << 6;
  it('il terreno si conosce anche dove il fondo manca (difetto 220); fuori dai sentieri si dice', () => {
    expect([0, 1, 2, 3, 4, attr(1), attr(3), attr(2), 1 | attr(1), 4 | attr(3)].map(terrainOf)).toEqual([3, 2, 2, 2, 5, 1, 4, 3, 1, 5]);
    expect(terrainKm([{ fromKm: 0, toKm: 2, attr: attr(1) }, { fromKm: 2, toKm: 5, attr: 0 }], 10)).toEqual([5, 2, 0, 3, 0, 0]);
    expect(terrainKm(undefined, 10)).toBeNull();
  });
  it('le percentuali sommano a 100', () => {
    for (const v of [[1, 1, 1], [2, 3, 0, 5], [0.1, 9.9, 3.3, 7]]) expect(percents(v).reduce((a, b) => a + b)).toBe(100);
    expect(percents([0, 0])).toEqual([0, 0]);
  });
  it('una fonte segnata non potabile non accorcia il tratto senza acqua', () => {
    const at = (dist: number, drinkable?: boolean) => ({ dist, poi: { drinkable } });
    expect(waterGap([at(5, false)], 10)).toBeNull();
    expect(waterGap([at(2, true), at(5, false), at(9)], 10)).toEqual({ fromKm: 2, km: 7 });
  });
  it('legge il valore al chilometro', () => expect(valueAt([0, 1, 2], [0, 10, 30], 1.5)).toBe(20));
});

describe('profilo colorato per terreno', () => {
  it('un tratto per terreno; tra un sentiero e l\'altro «fuori sentiero»; i pezzetti non fanno strisce', () => {
    const seg = [{ fromKm: 0, toKm: 4, attr: 0 }, { fromKm: 6, toKm: 8, attr: 3 << 6 }];
    expect(terrainRuns(line, seg)).toEqual([{ band: 3, from: 0, to: 40 }, { band: 0, from: 40, to: 60 }, { band: 4, from: 60, to: 80 }, { band: 0, from: 80, to: 100 }]);
    const fine = Array.from({ length: 1001 }, (_, i) => ({ lat: 46, lng: 11, dist: i / 100, ele: 1000 }));
    expect(terrainRuns(fine, [{ fromKm: 0, toKm: 5, attr: 0 }, { fromKm: 5, toKm: 5.05, attr: 64 }, { fromKm: 5.05, toKm: 10, attr: 0 }])).toEqual([{ band: 3, from: 0, to: 1000 }]);
  });
  it('traccia importata: i sentieri riconosciuti passano dai punti ai km', () => {
    expect(trailSegments(line, [{ from: 10, to: 20.5, attr: 128, ref: '601' }, { from: 90, to: 100, attr: 64, ref: '' }])).toEqual([
      { fromKm: 1, toKm: expect.closeTo(2.05), attr: 128, ref: '601' }, { fromKm: 9, toKm: 10, attr: 64, ref: '' }]);
  });
  it('un solo pulsantino cambia i colori, pendenza o terreno; senza sentieri non c\'è (proprietario, 31/12/2026)', () => {
    const html = (p: object) => renderToStaticMarkup(<RouteProfile points={line} totalSeconds={100} {...p} />);
    expect(html({})).not.toContain('profile-colors');
    const on = html({ findSegments: async () => null }); expect(on).toMatch(/Colori del profilo: pendenza/);
    expect(html({ findSegments: async () => null, compact: true })).not.toContain('profile-colors');
  });
});

describe('meteo all\'ora di passaggio', () => {
  afterEach(() => vi.unstubAllGlobals());
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-${31 + Math.floor(i / 24) > 31 ? '32' : '31'}T${String(i % 24).padStart(2, '0')}:00`);
  const data = (o = {}) => ({ elevation: 1500, hourly: { time, temperature_2m: time.map(() => 5), weather_code: time.map(() => 1), wind_speed_10m: time.map(() => 10), wind_gusts_10m: time.map(() => 20), precipitation_probability: time.map(() => 10), freezing_level_height: time.map(() => 2000) }, ...o });
  const when = new Date('2026-12-31T10:00:00');
  it('la temperatura si corregge con la quota; con quota ignota resta quella del modello (difetto 218)', () => {
    expect(readForecast(data(), 46.5, 11.8, 2500, when).temp).toBe(-1);
    expect(readForecast(data(), 46.5, 11.8, null, when).temp).toBe(5);
  });
  it('ora fuori dalla previsione: errore, mai il meteo di un altro giorno', () => {
    expect(() => readForecast(data(), 46.5, 11.8, 1500, new Date('2027-02-01T10:00:00'))).toThrow();
  });
  it('lo stesso posto si scarica una volta sola, e i due giorni si riconoscono', async () => {
    const get = vi.fn(async () => ({ ok: true, json: async () => data() }));
    vi.stubGlobal('fetch', get);
    const pts = [{ lat: 46.1, lng: 11.1, ele: 1500 }], c = (day: number) => ({ label: 'Partenza' as const, day, idx: 0, when });
    await weatherAlong(pts, [c(0)]);
    const { checks } = await weatherAlong(pts, [c(0), c(1)]);
    expect(get).toHaveBeenCalledTimes(1);
    expect(checks.map(x => x.day)).toEqual([1, 2]);
  });
  it('la quota ufficiale di una cima va solo al giorno che la tocca', () => {
    const c = (label: string, pointIndex: number, ele: number) => ({ label, pointIndex, ele }), pts = [1500, 2100, 1600, 2893, 1700, 2300].map(ele => ({ ele }));
    const all = [c('Partenza', 0, 1500), c('Quota Max', 1, 2100), c('Quota Max', 3, 2893), c('Quota Max', 5, 2300)];
    expect(raiseTop(all, pts, 2900).map(x => x.ele)).toEqual([1500, 2100, 2900, 2300]);
    expect(raiseTop(all.filter(x => x.pointIndex !== 3), pts, 2900).map(x => x.ele)).toEqual([1500, 2100, 2300]); // quel giorno è oltre la previsione
  });
  it('giorni oltre la previsione: si dicono, gli altri restano; il primo giorno fuori è un errore', async () => {
    const holes = data(); holes.hourly.freezing_level_height = time.map((_, i) => (i < 24 ? 2000 : null)) as number[];
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => holes })));
    const pts = [{ lat: 46.2, lng: 11.2, ele: 1500 }], c = (day: number, h: string) => ({ label: 'Partenza' as const, day, idx: 0, when: new Date(h) });
    const w = await weatherAlong(pts, [c(0, '2026-12-31T10:00:00'), c(1, '2027-01-01T10:00:00'), c(2, '2027-01-02T10:00:00')]);
    expect(w.checks.map(x => x.day)).toEqual([1]); expect(w.missing).toEqual([2, 3]);
    expect(weatherAlerts(w.checks, w.missing).map(a => a.message)).toEqual(['Condizioni meteo favorevoli negli orari stimati di passaggio', 'Giorni 2 e 3: la previsione non ci arriva ancora']);
    expect(weatherAlerts(w.checks, [3, 4, 5])[1].message).toMatch(/^Giorni 3, 4 e 5:/);
    await expect(weatherAlong(pts, [c(0, '2027-02-01T10:00:00')])).rejects.toThrow();
  });
  it('avvisi: ogni cima col suo zero termico', () => {
    const c = (o: Partial<Check>) => ({ label: 'Quota Max', ele: 2000, freezing: 3000, windGusts: 10, precipProb: 0, weatherCode: 1, ...o }) as Check;
    expect(weatherAlerts([c({})])[0].level).toBe('ok');
    expect(weatherAlerts([c({ ele: 2900 }), c({ ele: 2500, freezing: 1800 })])[0].message).toContain('Zero termico (1800 m) sotto la Quota Max (2500 m)');
    expect(weatherAlerts([c({ windGusts: 70 })])[0]).toMatchObject({ level: 'danger' });
  });
});

describe('quello che si legge in «Dettagli»', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  const { default: PlannerDetails } = await import('../components/PlannerDetails');
  const poi = (name: string, type: POIType, o: Partial<POI> = {}) => ({ id: name, name, type, coordinates: { lat: 46.5, lng: 11.8 }, altitude: 0, ...o }) as POI;
  const place = (p: POI, dist: number, kind: string) => ({ id: p.id, kind, name: p.name, lat: 46.5, lng: 11.8, dist, poi: p });
  const huts = [place(poi('Rifugio Uno', POIType.REFUGE), 5, 'rifugio'), place(poi('Fontana', POIType.FOUNTAIN, { drinkable: true }), 2, 'drinking')].reverse();
  const route = { points: line, legs: legs.map(l => ({ ...l, fromName: '', toName: '', distanceKm: 5, elevationGain: 500, elevationLoss: 500 })), legBreaks: [0, 50, 100], stats: { totalTimeSeconds: 19200, totalDistance: 10 }, segments: [{ fromKm: 0, toKm: 4, attr: 2 << 6, ref: '' }] } as unknown as ComputedTourRoute;
  const show = (stops: TourWaypoint[], o = {}) => renderToStaticMarkup(<PlannerDetails avalanche={{ set: null, regions: null, loading: false, error: null, refresh() {}, open() {} }} route={route} points={line} stops={stops} loop={false} places={huts} date="2026-12-31" time="08:00" offline={false}
    onDate={() => {}} onTime={() => {}} onSleep={() => {}} onMorning={() => {}} onShowPlace={() => {}} {...o} />).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  it('un giorno: arrivo e tramonto, acqua e rifugi con l\'ora, terreno col pezzo fuori sentiero', () => {
    const t = show(ABC);
    expect(t).toMatch(/Arrivo circa alle 13:20, partendo alle 08:00: .* prima del tramonto/);
    expect(t).toMatch(/Rifugio Uno km 5,0 · 11:20/); expect(t).toMatch(/potabile/); expect(t).toContain('Dormi qui');
    expect(t).toMatch(/Fuori sentiero 60% \(6,0 km\).*Sentiero 40% \(4,0 km\)/);
  });
  it('due giorni: un arrivo per giorno e l\'ora di ripartenza', () => {
    const t = show(sleep(ABC, 1));
    expect(t).toMatch(/Giorno 1, .* 5,0 km · 3 h 20 min .*A B circa alle 11:20/); expect(t).toMatch(/Giorno 2, .*Arrivo circa alle 10:00, partendo alle 08:00/);
    expect(t).toContain('Togli la notte'); expect(t).toContain('Due giorni');
  });
  it('tre giorni: tre arrivi, due notti e i numeri di ogni giorno', () => {
    const abcd = [...ABC, stop('D', 46.54)], leg = { fromName: '', toName: '', distanceKm: 3, elevationGain: 100, elevationLoss: 50, durationMinutes: 90 };
    const t = show(sleep(sleep(abcd, 1), 2, false, '07:00'), { route: { ...route, legs: [leg, { ...leg, distanceKm: 4 }, leg], legBreaks: [0, 30, 70, 100] } });
    expect(t).toContain('Tre giorni'); expect(t.match(/Togli la notte/g)).toHaveLength(2);
    expect(t).toMatch(/Giorno 1, .* 3,0 km .*A B circa alle 09:30.*Giorno 2, .* 4,0 km .*A C circa alle 09:30.*Giorno 3, .* 3,0 km .*Arrivo circa alle 08:30, partendo alle 07:00/);
  });
  it('senza rete il meteo dice che serve, il resto rimane; con salita ignota niente ore inventate', () => {
    expect(show(ABC, { offline: true })).toMatch(/Meteo quando passi.*Serve la rete.*Rifugio Uno/);
    const t = show(ABC, { route: { ...route, stats: { ...route.stats, elevationUnknown: true } } });
    expect(t).toContain('Salita non nota'); expect(t).not.toMatch(/11:20/); expect(t).not.toContain('Dormi qui');
  });
});

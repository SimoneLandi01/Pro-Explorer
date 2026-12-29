import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import DepartureFields from '../components/DepartureFields';
import { departureRange, forecastHour, forecastHourEnd, forecastIsOld, isFarDay, pickedDay, tripSeconds } from '../services/departure';

const now = new Date(2026, 11, 28, 14, 20);
const hours = (day: string, n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(`${day}T00:00:00`); d.setHours(i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:00`; });

describe('data e ora di partenza', () => {
  it('campi di Android: calendario e orologio, con i giorni della previsione', () => {
    const html = renderToStaticMarkup(<DepartureFields date="2026-12-30" time="08:00" onDate={() => {}} onTime={() => {}} />);
    expect(html).toMatch(/type="date"[^>]*value="2026-12-30"/); expect(html).toMatch(/type="time"[^>]*value="08:00"/);
    expect(html).toContain('min="'); expect(html).toContain('max="');
  });
  it('due settimane da oggi, anche a cavallo dell\'anno; «Cancella» non toglie la data', () => {
    expect(departureRange(now)).toEqual({ min: '2026-12-28', max: '2027-01-10' });
    expect(pickedDay('2027-01-02', now)).toBe('2027-01-02');
    expect(pickedDay('2026-12-01', now)).toBe('2026-12-28');
    expect(pickedDay('2027-03-01', now)).toBe('2027-01-10');
    expect(pickedDay('', now)).toBeNull();
    expect([isFarDay('2027-01-03', now), isFarDay('2027-01-04', now)]).toEqual([false, true]);
  });
  it('mai il meteo di un\'altra ora: oltre la previsione non c\'è (difetto 137)', () => {
    const t = hours('2026-12-28', 48);
    expect(t[forecastHour(t, new Date(2026, 11, 29, 8, 40))]).toBe('2026-12-29T09:00');
    expect(t[forecastHour(t, new Date(2026, 11, 28, 23, 45))]).toBe('2026-12-29T00:00');
    expect(forecastHour(t, new Date(2026, 11, 31, 8))).toBe(-1);
    expect(forecastHour(t, new Date(2026, 11, 27, 8))).toBe(-1);
    expect(forecastHour([], now)).toBe(-1);
    // Difetto 176: raffiche e pioggia delle 8-9 stanno alla riga delle 9, anche passando alle 8:10
    for (const min of [0, 10, 40]) expect(t[forecastHourEnd(t, new Date(2026, 11, 29, 8, min))]).toBe('2026-12-29T09:00');
  });
  it('orari di passaggio col proprio passo, non con quello di chi ha registrato (difetto 138)', () => {
    const s = { totalDistance: 8, elevationGain: 700, totalTimeSeconds: 3600 } as any, speeds = { horizKmh: 4, ascentMh: 350 };
    expect(tripSeconds({ ...s, isEstimatedTime: false }, speeds)).toBe(4 * 3600);
    expect(tripSeconds({ ...s, isEstimatedTime: true, totalTimeSeconds: 9000 }, speeds)).toBe(9000); // stima del pianificatore
  });
});

describe('previsione già scaricata (difetto 158)', () => {
  const ora = 1_000_000_000_000, ore = (n: number) => ora - n * 3600e3;
  it('vale due ore, poi si rifà', () => {
    expect([ore(0), ore(1.9), ore(2.1), ore(100)].map(t => forecastIsOld(t, ora))).toEqual([false, false, true, true]);
  });
  it('senza ora di scarico, o scaricata «nel futuro», si rifà', () => {
    expect(forecastIsOld(undefined, ora)).toBe(true);
    expect(forecastIsOld(ora + 1, ora)).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { directionLoss, estimateSignal, isNearDataEdge, LEVELS, terrainLoss, woodReader, type Antenna, type LatLng, type NetworkSignal } from '../services/signalModel';
import { signalReason, signalSummary } from '../utils/signalText';

const HERE = { lat: 46.5, lng: 11.8 };
const MAST: Antenna = [46.527, 11.8, 1]; // 3 km a nord, TIM
const flat = async (p: LatLng[]) => p.map(() => 1500);
/** Montagna di 600 m a metà strada */
const wall = async (p: LatLng[]) => p.map(q => (Math.abs(q.lat - 46.5135) < 0.002 ? 2100 : 1500));
const never = () => false;
const tim = async (...a: Parameters<typeof estimateSignal>) => ((await estimateSignal(...a)) as NetworkSignal[]).find(n => n.id === 'tim')!;

describe('stima del segnale per operatore', () => {
  it('la montagna in mezzo toglie il segnale, e lo dice', async () => {
    const open = await tim(HERE, [MAST], flat, never), behind = await tim(HERE, [MAST], wall, never);
    expect([open.level, open.best!.obstacle]).toEqual(['buono', 'vista']);
    expect([behind.level, behind.best!.obstacle]).toEqual(['assente', 'monte']);
    expect(signalReason(open)).toBe('antenna a 3,0 km, in vista');
    expect(signalReason(behind)).toBe('antenna a 3,0 km, montagna in mezzo');
  });

  it('il bosco indebolisce, meno della montagna', async () => {
    const open = await tim(HERE, [MAST], flat, never), trees = await tim(HERE, [MAST], flat, () => true), behind = await tim(HERE, [MAST], wall, never);
    expect(trees.best!.obstacle).toBe('bosco');
    expect(trees.dbm).toBeLessThan(open.dbm - 6);
    expect(trees.dbm).toBeGreaterThan(behind.dbm);
  });

  it('una cresta alta in mezzo costa più di una bassa, il piano quasi nulla', () => {
    const ridge = (h: number) => terrainLoss([{ d: 1, h: 0 }, { d: 2, h }, { d: 3, h: 0 }], 4, 30, 30);
    expect(ridge(0)).toBeLessThan(6);
    expect(ridge(60)).toBeGreaterThan(ridge(0) + 10);
    expect(ridge(400)).toBeGreaterThan(ridge(60) + 10);
  });

  it('antenna girata dall\'altra parte: meno segnale', () => {
    expect(directionLoss([0, 120], 5)).toBeLessThan(1);
    expect(directionLoss([350], 10)).toBeLessThan(2);
    expect(directionLoss([0], 180)).toBe(20);
  });

  it('ogni operatore ha le sue antenne; Zefiro Net vale per WindTre e Iliad', async () => {
    const r = (await estimateSignal(HERE, [MAST, [46.505, 11.8, 12]], flat, never)) as NetworkSignal[];
    expect(r.map(n => [n.id, Math.round((n.best?.km ?? -1) * 10) / 10])).toEqual([['tim', 3], ['vodafone', -1], ['windtre', 0.6], ['iliad', 0.6]]);
    expect(signalReason(r[1])).toBe('nessuna antenna entro 20 km');
  });

  it('non inventa: fuori zona, o senza rilievo, non c\'è stima', async () => {
    expect(await estimateSignal({ lat: 48, lng: 14 }, [MAST], flat, never)).toBe('fuori-zona');
    expect(await estimateSignal(HERE, [MAST], async p => p.map(() => null), never)).toBeNull();
  });

  it('mai parole vaghe senza un motivo, e il 112 è sempre spiegato', () => {
    const none = LEVELS.map(() => ({ id: 'tim', level: 'assente', dbm: -999 }) as NetworkSignal);
    expect(signalSummary(none, false)).toContain('anche per il 112');
    expect(signalSummary([{ id: 'tim', level: 'buono', dbm: -80 }], true)).toMatch(/qualunque rete.*confine/);
  });
});

describe('dati veri delle antenne e dei boschi', () => {
  const { sites } = JSON.parse(readFileSync('public/data/antenne.json', 'utf8')) as { sites: Antenna[] };
  it('tutte le reti in tutte e tre le zone', () => {
    const areas = { bolzano: [46.6, 46.9, 11, 12], trento: [45.9, 46.2, 10.8, 11.4], belluno: [46.1, 46.5, 12, 12.4] };
    for (const [name, [s, n, w, e]] of Object.entries(areas)) for (const bit of [1, 2, 4, 8])
      expect(sites.filter(a => a[2] & bit && a[0] > s && a[0] < n && a[1] > w && a[1] < e).length, `${name} rete ${bit}`).toBeGreaterThan(20);
    expect(sites.filter(a => a[3]?.length).length, 'direzioni del Trentino').toBeGreaterThan(700);
  });
  it('il confine si riconosce', () => {
    expect(isNearDataEdge({ lat: 46.477, lng: 11.77 }, sites)).toBe(false); // Canazei
    expect(isNearDataEdge({ lat: 47.0, lng: 11.5 }, sites)).toBe(true);     // Brennero
  });
  it('boschi al posto giusto', () => {
    const wood = woodReader(gunzipSync(readFileSync('public/data/bosco.dat')));
    expect(wood({ lat: 46.12, lng: 11.93 })).toBe(true);       // Val Canzoi
    expect(wood({ lat: 46.4347, lng: 11.851 })).toBe(false);   // Marmolada
    expect(wood({ lat: 46.488, lng: 11.812 })).toBe(false);    // Passo Pordoi
  });
});

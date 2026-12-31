// Richiesta 44: scheda completa del punto, prima la più confusa dell'app (riquadri in tre livelli, testi da 9, pulsanti da 27)
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';
import PoiDetailPanel from '../components/PoiDetailPanel';
import { processOsmElements } from '../services/osmService';
import { POIType } from '../types';
import { detailFacts, detailText, iceRisk, poiToPoint } from '../utils/mapPoint';
import { cleanDescription } from '../utils/poiText';

const point = (type: POIType, tags: Record<string, string>) =>
  processOsmElements([{ type: 'node', id: 7, lat: 46.48, lon: 11.81, tags: { ele: '2400', ...tags } }], [type])[0];
const hut = (tags = {}) => point(POIType.REFUGE, { tourism: 'alpine_hut', name: 'Rifugio Prova', ...tags });
const fountain = (tags = {}) => point(POIType.FOUNTAIN, { amenity: 'drinking_water', name: 'Fontana Prova', ...tags });
const picnic = (tags = {}) => point(POIType.PICNIC, { tourism: 'picnic_site', name: 'Tavoli', ...tags });
const hours = Array.from({ length: 24 }, (_, i) => ({ time: `${i}:00`, temp: 1, conditionCode: 61, precipProb: i * 4, windSpeed: 3, night: false }));
const weather = { temp: 1.4, conditionCode: 0, night: false, description: 'Cielo sereno', windSpeed: 12, windDirText: 'SO', freezingLevel: 2000, snowDepth: 0, hourly: hours };
const analysis: any = { exposure: 'Sud', terrainType: 'Versante Aperto', aqi: 20, weather };
const nothing = () => {};
const page = (poi: any, more = {}) => renderToStaticMarkup(<PoiDetailPanel {...{
  avalanche: { set: null, regions: null, loading: false, error: null, refresh() {}, open() {} },
  gpxPoint: null, mobileOperator: 'iliad', detailPanelRef: null, detailScrollRef: null, exportPoisToGpx: nothing, favorites: new Set<string>(), geoAnalysis: analysis,
  handleShowInList: nothing, handleShowOnMap: nothing, isDetailPanelOpen: true, isLoadingAnalysis: false, nearestWaterSources: [{ ...fountain(), distance: 0.18 }], poiDetailHistory: [],
  saveUserNote: async () => {}, selectedPoi: poi, setIsDetailPanelOpen: nothing, setPoiDetailHistory: nothing, setSelectedPoi: nothing, setUserNoteDraft: nothing, setViewMode: nothing,
  targetLock: null, toggleFavorite: nothing, toggleTarget: nothing, toggleWaypointInTour: nothing, tourWaypoints: [], userNoteDraft: '', ...more,
} as any} />);
const labels = (poi: any) => detailFacts(poi, null).map(f => f.label);

describe('dati del punto', () => {
  // Proprietario, 30/12/2026: rifugi e bivacchi con le informazioni della misura «Completa» (docs/info-disponibili.md)
  it('rifugio: telefono da toccare, orari, email e servizi, solo quelli che si sanno', () => {
    const p = hut({
      beds: '30', phone: '+39 0471 000000; +39 0471 000001;+39 0471 000002', 'contact:email': 'prova@example.it', opening_hours: 'Jun 15-Sep 30: open; "solo estate"',
      winter_room: 'yes', reservation: 'required', fee: 'yes', mattress: 'no', shower: 'hot', access: 'private', operator: 'CAI Prova',
    });
    const facts = detailFacts(p, null), of = (l: string) => facts.find(f => f.label === l);
    expect(p.capacity).toBe(30);
    expect(of('Telefono')).toEqual({ label: 'Telefono', value: '+39 0471 000000', href: 'tel:+390471000000' });
    expect(of('Altro telefono')?.href).toBe('tel:+390471000001');
    expect(of('Email')?.href).toBe('mailto:prova@example.it');
    expect(of('Orari')?.value).toBe('giu 15-set 30: aperto · solo estate');
    expect(['Locale invernale', 'Prenotazione', 'Costo', 'Materassi', 'Doccia', 'Accesso'].map(l => of(l)?.value))
      .toEqual(['Presente', 'Obbligatoria', 'A pagamento', 'Assenti', 'Calda', 'Privato']);
    expect(new Set(facts.map(f => f.label)).size).toBe(facts.length); // l'etichetta è la chiave della riga
    expect(poiToPoint(p, null, false).facts?.slice(0, 3).map(f => f.label)).toEqual(['Posti letto', 'Orari', 'Telefono']); // scheda piccola: le prime righe
    const html = page(p);
    expect(html).toContain('href="tel:+390471000000"');
    expect(html).toContain('conferma prima di partire');
    expect(html).not.toContain('Accesso privato/chiavi');
    expect(page(hut())).not.toContain('conferma prima di partire');
  });
  it('rifugio: valori sconosciuti o vuoti non diventano righe; numeri esteri senza lo zero italiano', () => {
    expect(labels(hut({ winter_room: 'boh', fee: 'unknown', access: 'yes', beds: '0', capacity: 'no', email: 'niente' }))).toEqual(['Acqua', 'Stufa']);
    expect(detailFacts(hut({ phone: '+43 (0)5254 0000' }), null)[0].href).toBe('tel:+4352540000');
    expect(detailFacts(hut({ phone: '+39 (0)471 0000' }), null)[0].href).toBe('tel:+3904710000');
    expect(detailFacts(hut({ phone: '0437 000000 - 338 0000000' }), null).slice(0, 2).map(f => f.href)).toEqual(['tel:0437000000', 'tel:3380000000']);
    expect(detailFacts(hut({ opening_hours: 'Jun-Sep: open "may open in Oct"' }), null)[0].value).toBe('giu-set: aperto may open in Oct');
    expect(labels(fountain({ phone: '1', access: 'private', opening_hours: '24/7' }))).toEqual(['Acqua']);
  });
  it('stufa e acqua «Non indicata» solo dove si dorme, mai per una fontana', () => {
    expect(labels(hut())).toEqual(['Acqua', 'Stufa']);
    expect(labels(fountain())).toEqual(['Acqua']);
    expect(labels(picnic())).toEqual([]);
  });
  it('area picnic: il focolare e l\'acqua che si conoscono restano, la frase tolta è sempre in una riga', () => {
    const p = picnic({ fireplace: 'yes', drinking_water: 'no' });
    expect(detailFacts(p, null)).toEqual([{ label: 'Acqua', value: 'Assente' }, { label: 'Focolare', value: 'Presente' }]);
    expect(detailText(p)).toBe('');
  });
  it('acqua: potabile solo se lo dice OpenStreetMap, nella scheda e tra le fonti vicine', () => {
    const water = (tags: Record<string, string>) => point(POIType.FOUNTAIN, { natural: 'spring', name: 'Sorgente', ...tags });
    expect(detailFacts(fountain(), null)[0].value).toBe('Potabile');
    expect(detailFacts(water({}), null)[0].value).toBe('Non si sa se è potabile');
    expect(detailFacts(water({ drinking_water: 'no' }), null)[0].value).toBe('Non potabile');
    expect(page(hut(), { nearestWaterSources: [{ ...water({ drinking_water: 'no' }), distance: 0.2 }] })).toContain('non potabile');
  });
  it('i posti di un\'area picnic o di una fontana non sono posti letto, nemmeno in un punto già salvato', () => {
    for (const p of [picnic({ capacity: '8' }), fountain({ capacity: '4' })]) {
      expect(p.capacity).toBeUndefined();
      expect(p.description).not.toContain('letto');
      expect(JSON.stringify([detailFacts({ ...p, capacity: 8 }, null), poiToPoint({ ...p, capacity: 8 }, null, false).facts])).not.toContain('Posti letto');
    }
    expect(poiToPoint(hut({ capacity: '40' }), null, false).facts).toEqual([{ label: 'Posti letto', value: '40' }]);
  });
  it('materiale e grado in italiano, versante quasi piano non scritto', () => {
    expect(detailFacts(hut({ material: 'wood', sac_scale: 'mountain_hiking' }), null, 'Vario').slice(2)).toEqual([{ label: 'Difficoltà', value: 'T2' }, { label: 'Materiale', value: 'Legno' }]);
  });
  it('nessuna frase vuota e niente ripetuto dalle righe', () => {
    expect(['Punto di interesse.', 'Struttura in quota.'].map(cleanDescription)).toEqual(['', '']);
    expect(detailText(hut({ operator: 'C.A.I. Prova', capacity: '40', fireplace: 'yes', access: 'private' }))).toBe(''); // c'è la riga «Accesso»
    expect(detailText(fountain({ access: 'private' }))).toBe('Accesso privato/chiavi.'); // qui la riga non c'è
    expect(detailText(hut({ description: 'Aperto da giugno.' }))).toBe('Aperto da giugno.');
    expect(detailText({ ...hut(), description: 'Rifugio' })).toBe('');
  });
  it('rischio ghiaccio: sopra lo zero termico con l\'aria vicina a zero', () => {
    expect([iceRisk(2400, weather), iceRisk(1900, weather), iceRisk(2400, { ...weather, temp: 5 })]).toEqual([true, false, false]);
    expect(page(hut())).not.toContain('sotto zero'); // con 1 grado diceva «Temperatura sotto zero (1°C)»
  });
});

describe('disegno della scheda', () => {
  vi.stubGlobal('navigator', { onLine: true });
  afterAll(() => { vi.unstubAllGlobals(); });
  const html = page(hut({ website: 'https://example.org' }));
  it('nome e quattro azioni in alto, poi meteo, acqua vicina e note', () => {
    const at = ['Rifugio Prova', '>Mappa<', '>Percorso<', '>Punta<', '>Preferito<', '>Stufa<', '>Meteo<', '>Acqua più vicina<', '>Le tue note<', 'Sito ufficiale'].map(t => html.indexOf(t));
    expect(at.every(i => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('un solo livello di riquadri', () => {
    let open = 0, max = 0;
    for (const [tag] of html.matchAll(/<section[^>]*data-box|<\/section>|<section/g)) { open += tag.startsWith('</') ? -1 : 1; max = Math.max(max, open); }
    expect(html.match(/data-box/g)!.length).toBe(4);
    expect(max).toBe(1);
  });
  it('testi da 12 in su, pulsanti da 44 in su', () => {
    expect(html).not.toMatch(/text-\[(8|9|10|11)px\]/);
    const small = [...html.matchAll(/<(?:button|a)\b[^>]*class="([^"]*)"/g)].map(m => m[1]).filter(c => !/min-h-1[12]|\bh-11\b|\btouch\b/.test(c));
    expect(small).toEqual([]);
  });
  it('dal punto d\'acqua la freccia dice dove torna', () => {
    expect(page(fountain(), { poiDetailHistory: [hut()] })).toContain('aria-label="Torna a Rifugio Prova"');
    expect(html).toContain('aria-label="Chiudi dettagli"');
  });
  it('nome lungo: qui si legge tutto', () => { expect(html).not.toMatch(/<h2[^>]*(line-clamp|truncate)/); });
  it('meteo salvato: l\'avviso c\'è, senza un secondo riquadro', () => {
    const saved = page(hut(), { geoAnalysis: { ...analysis, weather: { ...weather, savedAt: Date.now() } } });
    expect(saved.slice(saved.lastIndexOf('<div', saved.indexOf('Previsione salvata, non in diretta')), saved.indexOf('Previsione salvata, non in diretta'))).not.toMatch(/border|bg-/);
  });
  it('meteo che manca: con la rete si riprova, senza si dice che torna da solo', () => {
    for (const geoAnalysis of [{ ...analysis, weather: null }, null]) expect(page(hut(), { geoAnalysis })).toMatch(/non risponde.*Riprova/);
    vi.stubGlobal('navigator', { onLine: false });
    expect(page(hut(), { geoAnalysis: null })).toContain('si carica da solo');
    expect(page(hut(), { geoAnalysis: null })).not.toContain('Riprova');
    vi.stubGlobal('navigator', { onLine: true });
    expect(page(hut(), { geoAnalysis: { ...analysis, weather: null, expiredWeatherAt: 1 } })).toContain('troppo vecchia');
  });
});

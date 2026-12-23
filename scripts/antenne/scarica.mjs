// Elenco delle antenne dei telefoni per la stima del segnale (docs/stima-segnale.md).
// Legge i tre catasti ufficiali e scrive public/data/antenne.json. Da rifare ogni tanto:
//   node scripts/antenne/scarica.mjs
// Fonti: Provincia di Bolzano (CC0), APPA Trento, ARPAV Veneto (CC BY 4.0).
import { writeFileSync } from 'node:fs';

// Reti, un bit ciascuna: 1 TIM, 2 Vodafone (oggi Fastweb), 4 WindTre, 8 Iliad. Zefiro Net è la rete comune WindTre + Iliad.
const network = name => {
  const n = (name || '').toLowerCase();
  if (/zefiro/.test(n)) return 12;
  if (/^tim\b|telecom italia/.test(n)) return 1;
  if (/vodafone|^fastweb s/.test(n)) return 2;
  if (/wind/.test(n)) return 4;
  if (/iliad/.test(n)) return 8;
  return 0; // radio, TV, ferrovia, internet fisso via radio, gestori chiusi
};
const json = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const wfs = (base, layer) => json(`${base}?service=WFS&version=1.1.0&request=GetFeature&typeName=${layer}&outputFormat=application/json&srsName=EPSG:4326`).then(j => j.features);

const APPA = 'https://services5.arcgis.com/9T5RxYdubL4b1BrS/arcgis/rest/services/Stazioni_Radiobase/FeatureServer';
const arcgis = async layer => {
  const all = [];
  for (let more = true; more;) {
    const r = await json(`${APPA}/${layer}/query?where=1%3D1&outFields=*&outSR=4326&orderByFields=OBJECTID&resultOffset=${all.length}&f=json`);
    all.push(...r.features);
    more = !!r.exceededTransferLimit;
  }
  return all;
};

const [bz, ve, tnSites, tnRows] = await Promise.all([
  wfs('https://geoservices1.civis.bz.it/geoserver/p_bz-Infrastructures/ows', 'p_bz-Infrastructures:Telecommunications-Transmitters'),
  wfs('https://gaia.arpa.veneto.it/geoserver/ows', 'geonode:v_impianti_www'),
  arcgis(1), arcgis(6),
]);

const rows = []; // [zona, lat, lng, rete, direzioni]
for (const f of bz) if (/mobil/i.test(f.properties.SERVICE_CATEGORY)) rows.push(['BZ', f.geometry.coordinates[1], f.geometry.coordinates[0], network(f.properties.OPERATING_COMPANY), []]);
for (const f of ve) {
  if (!f.geometry || /indoor|galleria/i.test(f.properties.postazione)) continue; // dentro edifici e gallerie: fuori non servono
  const [lng, lat] = f.geometry.coordinates[0];
  rows.push(['VE', lat, lng, network(f.properties.gestore), []]);
}
const site = new Map(tnSites.map(s => [s.attributes.ID_Sostegno, s.geometry]));
for (const { attributes: a } of tnRows) {
  const g = site.get(a.Impianto);
  if (g) rows.push(['TN', g.y, g.x, network(a.Ragione_sociale), (a.Direzioni || '').split('/').map(s => parseInt(s, 10)).filter(d => d >= 0 && d <= 360)]);
}

// Stesso posto (circa 10 m) e stessa rete: una voce sola, con tutte le direzioni
const merged = new Map();
const count = { BZ: 0, TN: 0, VE: 0 };
for (const [zone, lat, lng, net, dirs] of rows) {
  if (!net || !(lat > 44.5 && lat < 47.3 && lng > 10 && lng < 13.3)) continue;
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${net}`;
  const old = merged.get(key);
  if (old) { for (const d of dirs) if (!old[3].includes(d)) old[3].push(d); continue; }
  merged.set(key, [+lat.toFixed(5), +lng.toFixed(5), net, [...dirs]]);
  count[zone]++;
}
for (const [zone, min] of [['BZ', 600], ['TN', 700], ['VE', 5000]]) if (count[zone] < min) throw new Error(`${zone}: solo ${count[zone]} antenne, il catasto è cambiato? File non scritto`);
const sites = [...merged.values()].sort((a, b) => a[0] - b[0]).map(s => (s[3].length ? [...s.slice(0, 3), s[3].sort((a, b) => a - b)] : s.slice(0, 3)));
const out = { date: new Date().toISOString().slice(0, 10), sites };
writeFileSync('public/data/antenne.json', JSON.stringify(out));
const per = bit => sites.filter(s => s[2] & bit).length;
console.log(count, `totale ${sites.length} | TIM ${per(1)} Vodafone ${per(2)} WindTre ${per(4)} Iliad ${per(8)} | ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);

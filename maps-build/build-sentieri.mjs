// Numeri e nomi dei sentieri per la mappa: legge il file OpenStreetMap e scrive data/sentieri.geojson, che
// montagna.yml mette nello strato `trails`. Il numero (CAI, SAT, AVS) sta quasi sempre sulla relazione del percorso.
// Uso: node maps-build/build-sentieri.mjs   (lo lancia npm run maps:build; circa un minuto)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readOsm } from './pbf.mjs';
import { climbAlong } from '../utils/climb.ts';
import { elevation } from './quote.mjs';
import { trailClimb, trailFeatures } from './sentieri.mjs';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const BBOX = [10.25, 44.75, 13.25, 47.25];
const rules = [
  { type: 'relation', key: 'route', values: ['hiking', 'foot', 'via_ferrata'] },
  { type: 'way', key: 'highway', values: ['path', 'bridleway', 'via_ferrata', 'footway', 'steps'], any: ['ref', 'name'] },
];
const { ways, routes, nodes } = await readOsm(path.join(DATA, 'nord-est-latest.osm.pbf'), rules, rels => rels.filter(r => r.tags.type === 'route'));
const { features, trails } = trailFeatures({ ways, relations: routes, nodes, climbOf: line => trailClimb(line, elevation, climbAlong), inBox: ([x, y]) => x >= BBOX[0] && x <= BBOX[2] && y >= BBOX[1] && y <= BBOX[3] });
fs.writeFileSync(path.join(DATA, 'sentieri.geojson'), JSON.stringify({ type: 'FeatureCollection', features }));
const count = f => trails.filter(f).length;
console.log(`sentieri.geojson: ${trails.length} sentieri (${count(t => t.ref)} con numero, ${count(t => t.name)} con nome, ${count(t => t.sign)} con segnavia, ${count(t => t.climb)} con salita e profilo, ${count(t => t.id[0] === 'w')} da vie), ${features.length} tratti`);

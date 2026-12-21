# Cosa funziona offline e cosa online

Bozza del 21/12/2026 (sera), da confermare con il proprietario all'inizio della prossima chat. Regola di fondo: **in montagna l'app deve funzionare senza rete** per tutto ciò che serve a orientarsi, cercare un posto e tornare a casa. La rete serve solo per dati che cambiano spesso (meteo, valanghe) o fuori zona.

Zona coperta offline: il riquadro del Nord-Est (sud 44,75 – nord 47,25, ovest 10,25 – est 13,25), lo stesso della mappa Montagna e dell'archivio dei punti.

## Sempre offline (dentro l'app o scaricato una volta)

| Cosa | Da dove | Stato |
|---|---|---|
| Mappa Montagna (sentieri CAI, ferrate, impianti, cime, laghi, icone) | `montagna-nordest.pmtiles`, Centro Mappe | fatto |
| Rilievo, curve di livello, pendenze, esposizione, 3D | `rilievo-nordest.pmtiles` | fatto |
| Calcolo dei percorsi (planner) e tempi | `sentieri-nordest.bin.gz` | fatto |
| Punti utili: rifugi, bivacchi, ricoveri, fontane, sorgenti, picnic, panorami | `public/data/poi-nordest.json` (nell'app) | fatto |
| **Ricerca per nome** di cime, passi, laghi, valli, paesi, torrenti, impianti, ferrate, sentieri con nome e locali | `public/data/nomi-nordest.json` (nell'app), ricavato dalla mappa Montagna | fatto nella 1.2.33, da provare sul telefono |
| Ricerca per coordinate GPS | calcolo nell'app | fatto |
| Posizione GPS, bussola, quota dal rilievo | telefono + rilievo | fatto |
| Tracce GPX: caricare, registrare, modificare, statistiche | telefono | fatto |
| Preferiti, note, percorsi salvati, impostazioni, backup | telefono | fatto |
| SOS: coordinate da dettare, chiamata 112 | telefono | fatto |

## Online (solo con rete)

| Cosa | Servizio | Se manca la rete |
|---|---|---|
| Meteo e previsioni, qualità dell'aria | Open-Meteo | messaggio chiaro; **da decidere:** tenere l'ultimo meteo scaricato con «aggiornato alle…» |
| Radar pioggia | RainViewer | strato non disponibile |
| Bollettini valanghe | avalanche.report, ARPA Veneto, Meteo FVG, ARPA Lombardia | **da decidere:** tenere l'ultimo bollettino scaricato con la data |
| Mappe online alternative (OSM, OpenTopoMap, satellite, Waymarked, OpenSnowMap) | server di tessere | si usa la mappa Montagna offline |
| Ricerca di indirizzi e luoghi fuori zona | Photon, Nominatim | solo i risultati dell'elenco offline |
| Punti fuori dall'archivio (fuori zona) | Overpass | nessun punto in più |
| Analisi del fondo delle tracce GPX | Overpass | analisi saltata, la traccia funziona lo stesso |
| Percorsi fuori zona | BRouter, routing.openstreetmap.de | solo dentro la zona |
| Aggiornamenti dell'app e delle mappe | GitHub | si continua con la versione installata |
| Foto e link (Wikipedia, Google Maps, meteoblue) | siti esterni | non disponibili |

**Overpass:** tolto dalla ricerca (decisione del proprietario, 21/12/2026). Resta solo per i punti fuori dall'archivio e per l'analisi delle tracce, sempre come aggiunta e mai indispensabile (vedi `docs/piano-qualita.md`, sezione Overpass).

## Piano approvato (21/12/2026): ricerca offline

1. **Elenco dei nomi nell'app** (`scripts/build-names.mjs`, nuovo): legge la mappa Montagna già generata (`maps-build/out/laghi/montagna-nordest.pmtiles`, zoom 14) con le librerie già presenti (`pmtiles`, `@mapbox/vector-tile`, `pbf`). Prende i nomi dei livelli `peaks` (cime, passi), `places` (paesi, frazioni, località), `pois` (laghi, stazioni, rifugi, sorgenti…), `waterway` (torrenti), valli. Per ogni nome: nome, tipo, lat, lng, quota. Toglie i doppioni (stesso nome e tipo entro 1 km). Risultato atteso 3–5 MB in `public/data/nomi-nordest.json`, caricato solo alla prima ricerca (come `services/poiBundle.ts`). In alternativa c'è `osm-pbf-parser-node` per leggere direttamente `maps-build/data/nord-est-latest.osm.pbf`.
2. **Ricerca** (`App.tsx` circa riga 1988, `searchOsmPoisByName` in `services/osmService.ts`): prima l'elenco offline (risultati subito, anche in aereo), poi Photon e Nominatim come aggiunta per indirizzi e fuori zona. Togliere `fetchOverpassRegexMatches` dalla ricerca.
3. **Prove sul telefono:** in modalità aereo cercare «Pordoi», «Fedaia», «Marmolada», «Canazei», un torrente e una stazione; confronto con Mapy. Misurare il tempo fino ai primi risultati.
   **Stato (21/12/2026, 1.2.33):** punti 1 e 2 fatti, punto 3 da fare sul telefono. Note:
   - Rifare l'elenco dopo ogni mappa nuova: `node scripts/build-names.mjs [file.pmtiles]` (circa 7 secondi). Le quote mancanti vengono dal rilievo in `maps-build/data/terrarium/12` (Lago di Fedaia: 2025 m, vero circa 2053).
   - Torrenti, valli e sentieri sono spezzati nelle tessere: i pezzi vicini con lo stesso nome diventano una voce sola.
   - In OpenStreetMap la cima si chiama solo «Punta Penia»: `ALIASES` nello script la chiama «Marmolada - Punta Penia». Altri nomi comuni mancanti vanno aggiunti lì.
   - Nel browser i risultati arrivano in 3–27 ms, dopo il primo caricamento del file.
   - Ordine: prima chi ha il nome cercato, poi chi lo contiene, in fondo chi è solo in quel comune (prima «Canazei» dava le fontane di Canazei).
4. **Da decidere col proprietario:** se salvare l'ultimo meteo e l'ultimo bollettino valanghe per mostrarli senza rete (con data ben visibile).

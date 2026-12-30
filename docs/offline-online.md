# Cosa funziona offline e cosa online

Scritto il 21/12/2026. Ricerca offline (1.2.33) e meteo e valanghe salvati (1.2.34) sono approvati e pubblicati. Neve stimata, foto Sentinel-2 e webcam (servono la rete; la neve si può salvare) sono solo in «Pro Explorer Test». Regola di fondo: **in montagna l'app deve funzionare senza rete** per tutto ciò che serve a orientarsi, cercare un posto e tornare a casa. La rete serve solo per dati che cambiano spesso (meteo, valanghe) o fuori zona.

Zona coperta offline: il riquadro del Nord-Est (sud 44,75 – nord 47,25, ovest 10,25 – est 13,25), lo stesso della mappa Montagna e dell'archivio dei punti.

## Sempre offline (dentro l'app o scaricato una volta)

| Cosa | Da dove | Stato |
|---|---|---|
| Mappa Montagna (sentieri CAI, ferrate, impianti, cime, laghi, icone) | `montagna-nordest.pmtiles`, tutta o, dalla 1.9.40, solo alcune zone (Alto Adige, Trentino, Belluno, Prealpi venete) | fatto |
| Rilievo, curve di livello, pendenze, esposizione, 3D | `rilievo-nordest.pmtiles`, tutto o a zone come la mappa | fatto |
| Foto dal satellite (dalla 1.9.18, se scaricata) | `satellite-nordest.pmtiles` 10 m ovunque; `satellite-dettaglio.pmtiles` 1,6 m solo Trentino e Alto Adige | fatto |
| Calcolo dei percorsi (planner) e tempi | `sentieri-nordest.bin.gz` | fatto |
| Punti utili: rifugi, bivacchi, ricoveri, fontane, sorgenti, picnic, panorami | `public/data/poi-nordest.json` (nell'app) | fatto |
| **Ricerca per nome** di cime, passi, laghi, valli, paesi, torrenti, impianti, ferrate, sentieri con nome e locali | `public/data/nomi-nordest.json` (nell'app), ricavato dalla mappa Montagna | fatto (1.2.33) |
| Ricerca per coordinate GPS | calcolo nell'app | fatto |
| Posizione GPS, bussola, quota dal rilievo | telefono + rilievo | fatto |
| Tracce GPX: caricare, registrare, modificare, statistiche | telefono | fatto |
| Preferiti, note, percorsi salvati, impostazioni, backup | telefono | fatto |
| SOS: coordinate da dettare, chiamata 112 | telefono | fatto |

## Online (solo con rete)

| Cosa | Servizio | Se manca la rete |
|---|---|---|
| Meteo e previsioni, qualità dell'aria | Open-Meteo | ultima previsione scaricata, con data e avviso (1.2.34), anche per ogni posto dell'elenco (1.9.25) |
| Radar pioggia, ultime 2 ore | RainViewer | voce grigia, «Serve la rete» |
| Pioggia prevista, circa 5 ore avanti | release `pioggia` (AROME di Météo-France, via Open-Meteo; `docs/radar-previsione.md`) | resta il radar misurato, la barra dice «Previsione non disponibile» |
| Bollettini valanghe | static.avalanche.report (raccolta EAWS) | ultimo bollettino scaricato; se scaduto, avviso rosso e zone grigie (1.2.34) |
| Mappe online alternative (OSM, OpenTopoMap, satellite, Waymarked) | server di tessere | si usano le mappe scaricate: Montagna, Neve, Satellite. «Neve satellite» solo con la rete |
| Ricerca di indirizzi e luoghi fuori zona | Photon, Nominatim | solo i risultati dell'elenco offline |
| Punti fuori dall'archivio (fuori zona) | Overpass | nessun punto in più |
| Analisi del fondo delle tracce GPX | Overpass | analisi saltata, la traccia funziona lo stesso |
| Percorsi fuori zona | BRouter, routing.openstreetmap.de | solo dentro la zona |
| Aggiornamenti dell'app e delle mappe | GitHub | si continua con la versione installata |
| Webcam | elenco e foto dai gestori | voce grigia, «Serve la rete» |
| Link ai siti (Wikipedia, Google Maps, meteoblue, sito del rifugio) | siti esterni | pulsante grigio, «Serve la rete» |

**Overpass:** tolto dalla ricerca (decisione del proprietario, 21/12/2026). Resta solo per i punti fuori dall'archivio e per l'analisi delle tracce, sempre come aggiunta e mai indispensabile (vedi `docs/piano-qualita.md`, sezione Overpass).

**«Forza modalità offline»** (Impostazioni › Dati e backup, difetto 156): blocca tutta la rete dell'app. Regola per il codice nuovo: `isOnline()` di `services/network.ts`, mai `navigator.onLine`; `nativeGet` al posto di `CapacitorHttp.get`; `assertNetworkAllowed()` prima dei download di Android. Fetch, immagini, tessere e worker li ferma `public/sw.js`. Una prova fallisce se un altro file fa da sé.

## Piano approvato (21/12/2026): ricerca offline

1. **Elenco dei nomi nell'app** (`scripts/build-names.mjs`, nuovo): legge la mappa Montagna già generata (`maps-build/out/laghi/montagna-nordest.pmtiles`, zoom 14) con le librerie già presenti (`pmtiles`, `@mapbox/vector-tile`, `pbf`). Prende i nomi dei livelli `peaks` (cime, passi), `places` (paesi, frazioni, località), `pois` (laghi, stazioni, rifugi, sorgenti…), `waterway` (torrenti), valli. Per ogni nome: nome, tipo, lat, lng, quota. Toglie i doppioni (stesso nome e tipo entro 1 km). Risultato atteso 3–5 MB in `public/data/nomi-nordest.json`, caricato solo alla prima ricerca (come `services/poiBundle.ts`). In alternativa c'è `osm-pbf-parser-node` per leggere direttamente `maps-build/data/nord-est-latest.osm.pbf`.
2. **Ricerca** (`App.tsx` circa riga 1988, `searchOsmPoisByName` in `services/osmService.ts`): prima l'elenco offline (risultati subito, anche in aereo), poi Photon e Nominatim come aggiunta per indirizzi e fuori zona. Togliere `fetchOverpassRegexMatches` dalla ricerca.
3. **Prove sul telefono:** in modalità aereo cercare «Pordoi», «Fedaia», «Marmolada», «Canazei», un torrente e una stazione; confronto con Mapy. Misurare il tempo fino ai primi risultati.
   **Stato (21/12/2026, 1.2.33):** punti 1 e 2 fatti; punto 3 fatto sul telefono con la rete assente simulata, restano la modalità aereo vera e il confronto con Mapy. Note:
   - Rifare l'elenco dopo ogni mappa nuova: `node scripts/build-names.mjs [file.pmtiles]` (circa 7 secondi). Le quote mancanti vengono dal rilievo in `maps-build/data/terrarium/12` (Lago di Fedaia: 2025 m, vero circa 2053).
   - Torrenti, valli e sentieri sono spezzati nelle tessere: i pezzi vicini con lo stesso nome diventano una voce sola.
   - In OpenStreetMap la cima si chiama solo «Punta Penia»: `ALIASES` nello script la chiama «Marmolada - Punta Penia». Altri nomi comuni mancanti vanno aggiunti lì.
   - Nel browser i risultati arrivano in 3–27 ms, dopo il primo caricamento del file.
   - Ordine: prima chi ha il nome cercato, poi chi lo contiene, in fondo chi è solo in quel comune (prima «Canazei» dava le fontane di Canazei).
4. **Meteo e valanghe senza rete:** deciso il 21/12/2026, si salvano (sezione sotto).

## Meteo e valanghe salvati (1.2.34, 21/12/2026)

Regola: un dato vecchio non deve mai sembrare attuale.

- **Meteo** (`services/analysisService.ts`): si salva la previsione oraria di 3 giorni degli ultimi 40 punti guardati, più tutti i posti dell'elenco del Meteo (1.9.25), che non si buttano mai. Senza rete si mostra il valore previsto per l'ora attuale, con l'avviso «Previsione salvata, non in diretta» e la data. Vale per lo stesso punto o entro 5 km (la distanza è scritta). Se la previsione non copre più l'ora attuale non si mostra: solo la data in cui era stata scaricata.
- Prima il meteo salvato compariva senza data, come se fosse in diretta, e un guasto della qualità dell'aria faceva sparire anche il meteo. Ogni richiesta ora aspetta al massimo 8 secondi.
- **Valanghe** (`services/avalancheService.ts`): i bollettini si riscaricano all'apertura, quando torna la rete e al rientro nell'app, se hanno più di 3 ore. Se una regione non risponde resta il suo bollettino precedente.
- **Bollettino scaduto:** avviso rosso, grado in grigio, nessun giudizio sul pendio, zone grigie sulla mappa. Prima la mappa restava colorata e il giudizio poteva restare verde.

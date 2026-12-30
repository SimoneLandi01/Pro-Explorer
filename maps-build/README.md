# Mappa offline "OSM Montagna"

Il pacchetto offline dell'app è fatto di due file [PMTiles](https://docs.protomaps.com/pmtiles/):

| File | Contenuto | Dimensione | Fonte |
|------|-----------|-----------|-------|
| `montagna-nordest.pmtiles` | Mappa vettoriale: sentieri con difficoltà CAI/SAC, ferrate, strade, carrarecce, impianti, piste, boschi, rocce, ghiacciai, acque, cime, località | ~340 MB | OpenStreetMap (estratto Geofabrik "Nord-Est"), licenza ODbL |
| `rilievo-nordest.pmtiles` | Quote del terreno (Terrarium, zoom 8-12) per curve di livello, ombreggiatura, pendenze ed esposizione | ~117 MB | Mapterhorn (rilievi ufficiali di Trento, Bolzano, Lombardia, Austria, Slovenia, TINITALY/INGV, Copernicus) |

Riquadro: 10.25-13.25 E, 44.75-47.25 N (Trentino, Alto Adige, Veneto e dintorni), uguale a quello dei punti di interesse in `public/data/poi-nordest.json`.

I server di OpenStreetMap, OpenTopoMap ed Esri vietano lo scaricamento in blocco delle loro immagini: per questo la mappa offline viene generata da noi dai dati grezzi.

Gli itinerari invernali (piste, fondo, scialpinismo, ciaspole) passano da `build-piste.mjs`: Planetiler con lo schema YAML non legge le relazioni di OpenStreetMap. Lo stesso vale per i sentieri interi (strato `trails`: numero, nome, lunghezza): `build-sentieri.mjs`, con le regole in `sentieri.mjs`; dettagli in `docs/gruppo-4-sentieri.md`. `npm run maps:build` lancia tutto.

## Rigenerare i file

Servono Java 21 e Node. I file grandi restano fuori dal repository (`maps-build/tools`, `data`, `out` sono in `.gitignore`).

1. Scarica gli strumenti e i dati (una volta, o per aggiornare i dati OSM):
   - `maps-build/tools/planetiler.jar`: Planetiler **v0.10.2** da <https://github.com/onthegomap/planetiler/releases>. Dalla v0.11 serve Java 25.
   - `maps-build/data/nord-est-latest.osm.pbf` da <https://download.geofabrik.de/europe/italy.html> (~600 MB). Controlla il file `.md5`.
2. Genera la mappa vettoriale (circa 2 minuti):
   ```
   npm run maps:build
   ```
3. Genera il rilievo. Le tessere scaricate restano in `maps-build/data/mapterhorn/`; il risultato va in `maps-build/out/rilievo/`.
   Poi `python maps-build/controlla-rilievo.py`: senza esito buono non si pubblica (`docs/rilievo-quote.md`):
   ```
   npm run maps:terrain
   ```
4. Genera la rete dei sentieri per il planner senza rete (circa 3 minuti, usa il rilievo del punto 3
   per il dislivello di ogni tratto):
   ```
   npm run maps:trails
   ```
   Esce `sentieri-nordest.bin.gz` (~70 MB): sentieri, carrarecce, ferrate e strade minori con grado SAC,
   fondo e numero del sentiero. Il formato è descritto in cima a `build-trails.mjs`.
5. Se è cambiata la mappa o il rilievo, rifare le zone (Alto Adige, Trentino, Belluno, Prealpi venete): di ognuna scrive in
   `services/mapZones.json` quali byte servono dei file pubblicati. Non crea file da pubblicare. Va fatto **sui file identici a quelli
   pubblicati** e insieme a `OUTDOOR_LATEST_SIZES`: `tests/zone.test.ts` fallisce se le dimensioni non tornano.
   ```
   node maps-build/confini.mjs maps-build/data/nord-est-latest.osm.pbf maps-build/out/confini.json
   npm run maps:zone
   ```
6. I file finiscono in `maps-build/out/`.

Lo stile (quali dati entrano nel file e da che zoom) è in `montagna.yml`. I colori sono in `services/maplibreStyle.ts`.

## Mettere i file sul telefono

- **Importa file**: copia i due `.pmtiles` nel telefono (Google Drive, USB…), poi Centro Mappe Offline, "Importa file .pmtiles", e selezionali entrambi.
- **Scarica**: l'app scarica la mappa dalla release GitHub `mappe-2026-12-29-sentieri` (`OUTDOOR_VECTOR_RELEASE` in `services/appShared.ts`, con la dimensione in `OUTDOOR_LATEST_SIZES`), rilievo e rete sentieri dalla `mappe-2026-12-16` (`OUTDOOR_RELEASE`). Per aggiornarli: nuova release con i file e nuovo indirizzo.

Per le prove dal PC: `npm run maps:serve` serve `out/` su <http://localhost:8090> con CORS. Va bene nel browser. Nell'APK no, perché Android blocca `http`.

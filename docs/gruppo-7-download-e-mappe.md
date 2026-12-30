# Gruppo 7: download da vera app, mappa online uguale all'offline, mappa Montagna divisa

Richieste 45, 46 e 47 di `docs/richieste-27-12-2026.md`. Il proprietario, 30/12/2026: «scarico le mappe ed esco dall'app o spengo lo schermo, ci dovrebbe essere una notifica di stato download»; «la online la vorrei come la offline», con «qualcosa in più» quando c'è rete; «la mappa montagna pesa, sarebbe meglio dividerla, così ognuno decide quante cose avere offline».

## Misure del 30/12/2026, prima di iniziare

**Perché online e offline sono diverse.** Senza `montagna-nordest.pmtiles` sul telefono la mappa Montagna non c'è: `applyBaseVisibility` (`services/mainMap.ts`) mostra le immagini di OpenStreetMap, disegnate da altri. Lo stesso vale per la Neve.

**La nostra mappa si può leggere dalla rete senza scaricarla tutta.** Il file su GitHub risponde alle richieste di un pezzo (`Range`, 206): 0,2–0,5 s con il rimando, 0,07–0,1 s con l'indirizzo finale, che scade (rileggerlo). Misurato dal computer, non dal telefono. Manca l'intestazione CORS, quindi la richiesta la deve fare Android, non la pagina. GitHub dichiara nessun limite di traffico per le release, file sotto i 2 GiB, al massimo 1000 file per release.

**Quanto pesa la Montagna: 1.210 MB**

| File | MB | Di cui |
|---|---|---|
| Rilievo fine | 794 | 537 nell'ultimo livello di zoom (14) |
| Mappa (sentieri, boschi, case, nomi) | 345 | strade e sentieri 29%, boschi e prati 28%, edifici 27%, itinerari 9%, il resto 7% (campione, zoom 13 e 14) |
| Rete per i percorsi | 70 | |

Il rilievo a 26 m di prima pesa 122 MB in tutto.

**Per zona** (riquadri approssimati, non i confini veri; mappa + rilievo fine): Alto Adige 241 MB, Trentino 277, Belluno 97, il resto (pianura, Friuli, confini) 504. Vista generale 20 MB, sempre necessaria.

## Download con notifica

- Prima della 1.9.39 i pezzi li chiedeva la pagina: se Android la fermava, il download si fermava; chiudendo l'app ripartiva da zero.
- Serviva un servizio Android in primo piano (tipo `dataSync`), come `RecorderService`. Notifica con nome, percentuale, MB, «Pausa» e «Annulla»; alla fine «Mappe pronte». Riprende dal punto in cui era, anche dopo la chiusura dell'app o senza rete. Vale anche per l'APK.
- Il telefono di prova ha Android 13. Da Android 15 un servizio `dataSync` può durare 6 ore al giorno; da Android 14 esistono i «download avviati dall'utente», da valutare.

## Come è fatto (richiesta 45, 1.9.39 e APK 1.1.10)

- **Android:** `DownloadQueue.java` (coda e pezzi da 8 MB su disco, `DownloadQueueTest`), `DownloadService.java` (servizio `dataSync`, notifica con «Pausa» e «Annulla», riprova da solo quando torna la rete, dopo 30 minuti senza rete si mette in pausa), `DownloadPlugin.java`.
- **Pagina:** `services/downloads.ts` ritira i pezzi in ordine; `services/pieceWriter.worker.ts` li scrive al loro posto nel file `….scarico` e solo dopo il pezzo si cancella. Così non serve il doppio dello spazio e chi ha già le mappe non riscarica niente.
- **Aggiornamento dell'app:** stesso servizio, file intero; l'installatore si apre quando l'app è davanti.
- **Schermo spento, misurato il 30/12/2026** (Android 13, dati mobili, risparmio energetico acceso, nessuna restrizione tolta): quasi 1 GB in 94 secondi, senza fermarsi. Per i download l'avviso sul risparmio energetico quindi non serve più; resta per avvisi meteo e widget. Android 14 e 15 non provati.
- **Prove:** `tests/downloads.test.ts`, scenario `annulla-download` (circa 80 MB: annullamento, modalità aereo vera, uscita dall'app, pausa dalla notifica, chiusura forzata, file identico).

## Come è fatta la mappa online (richiesta 46, 1.9.39)

- `services/onlineArchive.ts`: un `PMTiles` che chiede i pezzi ad Android con `Range` (`nativeGet`), dallo stesso file che si scarica, per mappa e rilievo. `refreshOutdoorArchives` (`App.tsx`) lo usa solo per i file che mancano. Stile, simboli, schede, curve e 3D sono quindi gli stessi.
- Le parti viste restano nella memoria `mountpro-mappa-online-v1` (al massimo 10.000 pezzi, i più vecchi escono all'avvio). Il nome sta anche in `public/sw.js`: se no gli aggiornamenti la cancellerebbero.
- Rete lenta: dopo 1,5 s l'app parte con OpenStreetMap e passa alla Montagna appena risponde. Senza rete: chi ha salvato delle zone rivede quelle, gli altri le parti già viste.
- Fuori zona resta OpenStreetMap. Webcam, radar pioggia e bollettino valanghe si accendevano già su ogni mappa.
- **Misurato sul telefono (30/12/2026):** livelli identici alla mappa salvata; Canazei 1,5 MB; quattro spostamenti con zoom 13–15 in 0,3–1,3 s, 1,3 MB in tutto. Prove: `tests/onlineArchive.test.ts`, scenario `mappa-online`.

## Scelte del proprietario (30/12/2026)

- **Divisione:** quattro zone, sempre con il rilievo più preciso (la scelta «fine o leggero» è stata tolta lo stesso giorno).
- **Con la rete, «Completa»:** dettaglio massimo ovunque anche senza scaricare, mappa del mondo fuori zona, più webcam, valanghe e pioggia che si accendono sulla stessa mappa.
- **Dati mobili:** sì, la mappa si legge dalla rete anche lì; le parti già viste restano in memoria. Misurare il consumo e dirglielo.

## Come è fatta la Montagna a zone (richiesta 47, 1.9.40 e APK 1.1.11)

**Nessun file nuovo pubblicato.** Il file su GitHub è ordinato: una zona sta in poche decine di tratti. `npm run maps:zone` (`maps-build/build-zone.mjs`, confini da `maps-build/confini.mjs`) li scrive in `services/mapZones.json`. **Dopo ogni mappa nuova va rilanciato**: se no `tests/zone.test.ts` fallisce.

- **Android:** `DownloadQueue.java` accetta un elenco di tratti; con l'APK vecchio si può scaricare solo tutta la Montagna.
- **Sul telefono:** un file per zona e per tipo (`vectorbz.zona`, `terrainbz.zona`…), con in fondo la mappa di provenienza e i suoi tratti. `services/mapZones.ts`: `ZoneSource` legge da lì e chiede alla rete quello che manca, dallo stesso posto. Quindi al bordo la mappa non cambia.
- **Aggiungere o togliere una zona** non tocca le altre. Le tessere di confine sono salvate in tutte e due le zone vicine: tutte e quattro insieme occupano circa 790 MB, non i 648 della tabella, che le conta una volta sola. Chi le vuole tutte fa prima a scaricare la mappa intera.
- **Chi ha già il file intero** non riscarica niente. Quando il file intero è a posto, i file delle zone si cancellano da soli.
- **Mappa nuova:** le zone salvate si aggiornano insieme. Se l'aggiornamento resta a metà, ogni zona si legge dalla mappa che ha.
- **Senza rete e fuori dalle zone:** avviso «Mappa qui non salvata» accanto al meteo; pendenze ed esposizione non si colorano (difetto 202); chi ha vecchie aree salvate rivede quelle.
- **Prove:** `tests/zone.test.ts`, `tests/pendenze.test.ts`, `DownloadQueueTest`, scenario `zone` (Belluno, circa 200 MB dalla rete vera: app chiusa a forza a metà, file identico byte per byte, modalità aereo vera, stessi livelli della mappa intera).

### Misure e scelta

Misurato di nuovo il 30/12/2026 con i **confini veri** delle province (`maps-build/confini.mjs`, da OpenStreetMap, 14 secondi) più un riquadro di margine (circa 1,7 km). I riquadri approssimati di prima gonfiavano i pesi:

| Zona | Mappa | Rilievo 26 m (zoom 12) | Rilievo 13 m (zoom 13) | Rilievo 6,6 m (zoom 14) | Totale 26 / 13 / 6,6 m |
|---|---|---|---|---|---|
| Alto Adige | 66 MB, 45 pezzi | 33 MB | 63 MB | 176 MB, 149 pezzi | 99 / 129 / 242 MB |
| Trentino | 65 MB, 66 pezzi | 27 MB | 52 MB | 145 MB, 116 pezzi | 92 / 117 / 210 MB |
| Belluno | 39 MB, 70 pezzi | 19 MB | 34 MB | 88 MB, 97 pezzi | 58 / 73 / 127 MB |
| Prealpi venete (Verona, Vicenza, Treviso) | 113 MB, 101 pezzi | 23 MB | 38 MB | 94 MB, 110 pezzi | 136 / 151 / 207 MB |
| Tutte e quattro | 234 MB | 71 MB | 142 MB | 414 MB | 305 / 376 / 648 MB |
| Tutto il file | 329 MB | 117 MB | 246 MB | 757 MB | 446 / 575 / 1086 MB |

In più, una volta sola, la rete per i percorsi (67 MB). Zone dimezzate (Alto Adige e Trentino in ovest ed est): 115-140 MB l'una col rilievo a 6,6 m. MB da 1024×1024, come li mostra l'app.

**Deciso dal proprietario (30/12/2026):** quattro zone (Alto Adige, Trentino, Belluno, Prealpi venete), una o più a scelta, oppure tutto il file. **Niente rilievo leggero:** «per montagna va bene la massima precisione»; fine e leggero restano solo per il satellite. Supera la scelta «rilievo fine o leggero» scritta sopra.

La mappa di una zona comprende la vista generale (zoom 0-9). La rete per i percorsi (70 MB) è un file solo per tutte: i giri passano da una zona all'altra.

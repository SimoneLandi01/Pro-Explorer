# Gruppo 7: download da vera app, mappa online uguale all'offline, mappa Montagna divisa

Richieste 45, 46 e 47 di `docs/richieste-27-12-2026.md`. Il proprietario, 30/12/2026: «scarico le mappe ed esco dall'app o spengo lo schermo, ci dovrebbe essere una notifica di stato download»; «la online la vorrei come la offline», con «qualcosa in più» quando c'è rete; «la mappa montagna pesa, sarebbe meglio dividerla, così ognuno decide quante cose avere offline».

## Misure del 30/12/2026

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

- Oggi i pezzi li chiede la pagina: se Android la ferma, il download si ferma; se si chiude l'app riparte da zero.
- Da fare: un servizio Android in primo piano (tipo `dataSync`), come `RecorderService`. Notifica con nome, percentuale, MB, «Pausa» e «Annulla»; alla fine «Mappe pronte». Riprende dal punto in cui era, anche dopo la chiusura dell'app o senza rete. Vale anche per l'APK.
- Il telefono di prova ha Android 13. Da Android 15 un servizio `dataSync` può durare 6 ore al giorno; da Android 14 esistono i «download avviati dall'utente», da valutare.
- Da decidere nel codice: gli archivi stanno nella memoria della pagina (OPFS), dove il servizio non scrive. O si leggono da file Android, o si copiano alla fine (serve il doppio dello spazio). Chi ha già le mappe non deve riscaricarle.
- Serve un APK nuovo.

## Come è fatto (richiesta 45, in prova dal 30/12/2026)

- **Android:** `DownloadQueue.java` (coda e pezzi da 8 MB su disco, `DownloadQueueTest`), `DownloadService.java` (servizio `dataSync`, notifica con «Pausa» e «Annulla», riprova da solo quando torna la rete, dopo 30 minuti senza rete si mette in pausa), `DownloadPlugin.java`.
- **Pagina:** `services/downloads.ts` ritira i pezzi in ordine; `services/pieceWriter.worker.ts` li scrive al loro posto nel file `….scarico` e solo dopo il pezzo si cancella. Così non serve il doppio dello spazio e chi ha già le mappe non riscarica niente.
- **Aggiornamento dell'app:** stesso servizio, file intero; l'installatore si apre quando l'app è davanti.
- **Prove:** `tests/downloads.test.ts`, scenario `annulla-download` (circa 80 MB: annullamento, modalità aereo vera, uscita dall'app, pausa dalla notifica, chiusura forzata, file identico).

## Come fare la mappa online (richiesta 46)

Tutta la mappa passa dall'archivio salvato (`outdoorArchive` in `App.tsx`, `registerLocalProtocols` in `services/maplibreProtocols.ts`). Se manca il file, dargli un `PMTiles` con una sorgente che chiede i pezzi ad Android con `Range` (`nativeGet`), per mappa e rilievo: stile, simboli, schede e curve restano gli stessi. Tenere in memoria le parti già viste. `hasOutdoor` diventa vero anche con la rete; fuori zona resta OpenStreetMap (`outOfZone`).

## Scelte del proprietario (30/12/2026)

- **Divisione:** per zone e, per ogni zona, rilievo fine o leggero.
- **Con la rete, «Completa»:** dettaglio massimo ovunque anche senza scaricare, mappa del mondo fuori zona, più webcam, valanghe e pioggia che si accendono sulla stessa mappa.
- **Dati mobili:** sì, la mappa si legge dalla rete anche lì; le parti già viste restano in memoria. Misurare il consumo e dirglielo.

## Ordine proposto

1. Download con notifica (APK nuovo).
2. Mappa online uguale all'offline, letta a pezzi; fuori zona resta OpenStreetMap.
3. Mappa divisa: file nuovi da pubblicare, quindi con il suo consenso.

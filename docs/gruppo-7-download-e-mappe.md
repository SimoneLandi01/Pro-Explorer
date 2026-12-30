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

- **Divisione:** per zone e, per ogni zona, rilievo fine o leggero.
- **Con la rete, «Completa»:** dettaglio massimo ovunque anche senza scaricare, mappa del mondo fuori zona, più webcam, valanghe e pioggia che si accendono sulla stessa mappa.
- **Dati mobili:** sì, la mappa si legge dalla rete anche lì; le parti già viste restano in memoria. Misurare il consumo e dirglielo.

## Prossimo lavoro: Montagna divisa per zone (richiesta 47)

I passi 1 e 2 (richieste 45 e 46) sono pubblicati con la 1.9.39. Resta questo.

**Proposta tecnica: nessun file nuovo da pubblicare.** Si scaricano solo i pezzi della zona dallo stesso file già su GitHub, come fa già la mappa online. Il file è ordinato, quindi una zona sta in poche decine di pezzi contigui. Misurato il 30/12/2026 con `maps-build/misura-zone.mjs`, unendo i buchi fino a 64 KB. Riquadri approssimati che si sovrappongono, per questo pesano più della stima sopra:

| Zona | Mappa | Rilievo leggero (zoom 12) | Rilievo medio (zoom 13) | Rilievo fine (zoom 14) |
|---|---|---|---|---|
| Alto Adige | 85 MB, 30 pezzi | 46 MB, 35 pezzi | 97 MB, 53 pezzi | 294 MB, 97 pezzi |
| Trentino | 100 MB, 56 pezzi | 35 MB, 27 pezzi | 70 MB, 53 pezzi | 200 MB, 128 pezzi |
| Belluno | 66 MB, 78 pezzi | 26 MB, 26 pezzi | 49 MB, 55 pezzi | 133 MB, 113 pezzi |

La mappa di una zona comprende la vista generale (zoom 0-9). La rete per i percorsi (70 MB) resta un file unico: i giri passano da una zona all'altra.

**Come farlo (da verificare, niente è ancora scritto):**

1. Dal file pubblicato leggere intestazione e indice (0,06 MB), scegliere le tessere della zona e unirle in pezzi.
2. Salvarli in un file compatto con l'elenco «posto nel file originale, lunghezza, posto nel file salvato». Una `Source` di pmtiles legge da lì; quello che manca lo chiede a `RangeSource` (`services/onlineArchive.ts`). Così zona salvata e resto online sono la stessa mappa, senza bordi.
3. `DownloadQueue.java` oggi taglia un file intero in pezzi da 8 MB: deve accettare un elenco di tratti. Quindi APK nuovo; con l'APK vecchio lasciare solo «tutta la Montagna».
4. Aggiungere o togliere una zona non deve rovinare le altre: le tessere in comune si tengono finché servono a una zona.
5. Chi ha già il file intero resta com'è e non riscarica niente.
6. Se esce una mappa nuova, i tratti cambiano: la zona salvata vale solo per la versione da cui viene, e va riproposta come oggi (`outdoorStale`).
7. Senza rete e fuori dalle zone salvate: dirlo, non lasciare vuoto senza spiegazione. Controllare anche quote (`fetchAltitudes`), Neve, Satellite e copertura, che usano la Montagna o il rilievo.

**Da chiedere al proprietario prima di scrivere codice:** quali zone proporre (Alto Adige, Trentino, Belluno, resto; oppure più piccole) e se bastano due dettagli, leggero e fine, come ha scelto, visto che esiste anche quello medio. Mostrare i pesi della tabella.

**Prove:** tutti gli scenari (cambia la memoria delle mappe), più uno nuovo: zona salvata, modalità aereo vera, disegno identico al file intero dentro la zona, avviso fuori.

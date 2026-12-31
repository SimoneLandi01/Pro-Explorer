# Pro Explorer

App Android privata (React 19, Vite, Capacitor, MapLibre) per montagna in Trentino, Alto Adige, Veneto.
Rispondere in italiano, semplice e breve. Commit in italiano.

## Prima di tutto
- Leggere `docs/stato-lavori.md` tutto (piano, stato, regole), poi la scheda del prossimo lavoro indicata lì. Prima di usare il telefono: `docs/prove-telefono.md`. Piano generale: `docs/piano-fasi.md`.
- Salvare ogni scoperta o decisione nei file `docs/` subito, non a fine lavoro.
- Una chat per compito: a fine compito aggiornare `docs/stato-lavori.md` (solo stato e prossimi lavori, circa 20 KB: quelli chiusi vanno in `docs/storia-lavori.md`).
- **Prima di proporre una chat nuova** (richiesta del proprietario, 27/12/2026): documenti completi e riletti, scheda del prossimo lavoro pronta, tutto su GitHub, versione pubblicata uguale a quella provata, `npm run documenti` senza errori. Altrimenti non proporla.

## Lavorare come un professionista senior (richiesta del proprietario, 27/12/2026)
- **Capire prima di toccare:** trovare la causa vera nel codice o con una misura, poi correggere quella, non il sintomo.
- **Dire «fatto» solo se verificato.** Quello che non è provato o resta aperto si dice subito, senza che lo debba chiedere lui.
- **Pensare alle conseguenze:** chi altro usa quel codice, dati già salvati, assenza di rete, file rovinati, versioni vecchie dell'app.
- **Modifiche piccole e pulite:** niente codice doppio, niente aggiunte non richieste, nomi e commenti chiari.
- **Coerenza in tutta l'app** (proprietario, 27/12/2026): prima di disegnare icone, pulsanti o gesti cercare com'è già fatto e riusare quello stesso codice. Una cosa sola per ogni significato: la stessa icona, la stessa scheda, lo stesso tocco ovunque. Niente varianti nuove senza chiederlo: confondono e rendono l'app complessa.
- **Meno pulsanti** (proprietario, 31/12/2026): niente pulsanti per «tutti», «nessuno» o «entrambi»: le scelte si accendono insieme o si spengono ritoccandole; «non deve essere per forza tutto visibile». Regole in `docs/regole-interazione.md`, «Stile scelto».
- **Stessi dati su tutte le mappe** (proprietario, 30/12/2026): «le mappe cambiano, ma i dati sono gli stessi, non ci devono essere differenze». Un punto ha lo stesso simbolo, nome e scheda su Montagna, Satellite, Neve e nella Lista. Chi cambia un dato o un simbolo lo controlla su tutte.
- **Proporre quali e quante informazioni usare** (proprietario, 30/12/2026): vale per tutto, cioè punti, meteo, tracce, funzioni, impostazioni, dati. Se per una cosa se ne possono avere tante, guardare nei dati veri che cosa esiste e proporgli tre misure (Essenziale, Completa, Tutto) con una consigliata, prima di scrivere codice: decide lui, per rendere l'app completa dove serve di più. Misure e scelte in `docs/info-disponibili.md`.
- **Avere un parere:** segnalare rischi, contraddizioni con decisioni passate e alternative migliori, anche se scomodo. Le decisioni importanti restano sue.
- **Rileggere il proprio lavoro** prima di consegnarlo: codice, testi mostrati nell'app e documenti. Una nota superata va corretta quando la si trova.
- **Chiudere il lavoro:** prove, pubblicazione, documenti, GitHub, telefono rimesso com'era.

## Risparmiare token
- `App.tsx` è enorme: cercare con Grep e leggere solo intervalli (`offset`/`limit`), mai tutto.
- Telefono: per leggere lo schermo usare `Snapshot` di Android-MCP (testo). Schermata solo se serve la grafica, ridotta a 300 px.
- Niente subagenti se non richiesti.

## Comandi
- adb: `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d`
- Node: `export PATH="/c/Program Files/nodejs:$PATH"`; build `npm run build`.
- Provare sul telefono **senza pubblicare**: `bash scripts/test-telefono/prova.sh` compila e installa «Pro Explorer Test» (`it.mountpro.explorer.test`) accanto all'app vera. Si pubblica solo a lavoro finito e provato lì.
- APK nuovo (solo se cambia `android/`): `bash scripts/apk.sh --prova` per gli scenari, `bash scripts/apk.sh` per `release/ProExplorer.apk`.
- Quali prove fare (decisione del 22/12/2026): non sempre tutti gli scenari di `scripts/test-telefono/scenari.mjs`, ma `npm run verifica` + `avvio mappa-offline indietro` + quelli della parte toccata:
  - Aggiornamenti: `aggiornamento`; profilo personale: `peso`; Impostazioni e «I miei percorsi»: `impostazioni svuota aspetto` (`aspetto`: le tre grandezze dei testi su tutte le schermate, da rifare a ogni modifica grafica); permessi: `permessi`; rete e modalità offline: `senza-rete offline-forzato bassi-consumi` (serve la rete vera); preset sport: `sport sport-profilo sport-backup`
  - GPX e tracce: `scheda-traccia traccia-altezze maniglie punti-gpx partenza ripara dislivello gpx-valido gpx-da-fuori registrazione gpx-rotto gpx-enorme chiusura-forzata copia-personale`, poi `node scripts/test-telefono/tracce-vere.mjs` (tracce vere, modalità aereo vera, due dita vere; un minuto)
  - Mappe e livelli: `sentieri legenda montagna-assente rilievo invernale avviso-neve 3d bussola webcam copertura filtri preferiti acqua mappa-incompleta centro-mappe annulla-download mappa-online zone` (gli ultimi tre vogliono la rete vera)
  - Scheda di un punto, segnale: `scheda scheda-completa rifugio-info meteo-in-ritardo quota goccia vibrazione vibrazione-segnaposto ricovero gruppi segnale`; casa e distanza: `casa`
  - Ricerca: `ricerca ricerca-tipo servizi rete-assente`; Lista: `lista lista-inizio` (posizione spenta)
  - Meteo: `meteo radar meteo-scaduto posti-meteo avvisi-meteo widget bollettino` (serve la rete vera)
  - Disegno percorso: `disegno disegno-avviso pulsanti pianificatore giri trekking giornata finestre`; posizione dei pulsanti e Aspetto: `disposizione disposizioni stato-mappa sistema sistema-numeri configurabile bussola valanghe`; schermate che si aprono o si chiudono: `animazioni animazioni-schede` (nessun salto, da rifare a ogni modifica grafica); posizione: `gps`; pannelli e tocchi: `tocchi-veloci pulsanti`; guida e novità: `guida novita`; pulsanti «i»: `info`
  - Tutti: modifiche grandi o su più parti, librerie aggiornate, o se non è chiaro cosa è coinvolto. Un APK nuovo li richiede solo se cambia parti comuni: mappa, rete, permessi, posizione, memoria dell'app o `MainActivity` (proprietario, 30/12/2026: «cerchiamo di ottimizzare i tempi»); altrimenti bastano i tre fissi e quelli della parte toccata.
  - Si lanciano una volta sola, a lavoro finito. Se poi si corregge qualcosa, si rifanno solo gli scenari caduti e quelli toccati dalla correzione.
- Pubblicare aggiornamenti dell'app è approvato una volta per tutte (decisione del 21/12/2026): dopo modifiche e test, subito versione in `package.json`, voce in cima a `services/changelog.json` (frasi semplici, per chi usa l'app: le legge dopo l'aggiornamento), documenti aggiornati e riletti (`npm run documenti`: se non tornano, la pubblicazione si ferma), build, `node scripts/publish-update.mjs`, commit e `git push` su `main`, senza chiedere.

## Regole
- Peso: l'app deve essere affidabile e fluida, non leggera (proprietario, 24/12/2026). Tra due dati scegliere il più preciso; contano solo la fluidità misurata e lo spazio libero sul telefono.
- Quote: una sola fonte, il rilievo (`fetchAltitudes`); mai valori inventati. Rilievo nuovo solo se `maps-build/controlla-rilievo.py` lo promuove (`docs/rilievo-quote.md`).
- Ogni difetto corretto riceve subito una prova automatica (test in `tests/` o scenario in `scenari.mjs`) che fallisce con il difetto e passa con la correzione, e una riga in `docs/problemi-minori.md` con il nome della prova (richiesta del proprietario, 22/12/2026).
- Mai PIN, password, chiavi di firma, token. Mai luoghi o coordinate del proprietario (Canazei e Pordoi sì, per le prove).
- A ogni messaggio del proprietario, come prima cosa (sua richiesta, 27/12/2026): telefono sempre acceso col cavo (`adb shell svc power stayon usb`, prima leggere `settings get global stay_on_while_plugged_in`). Fine lavori: rimettere il valore letto (di solito `0`). Dettagli in `docs/stato-lavori.md`.
- Non toccare dati delle altre app né altre impostazioni del telefono. La posizione si può attivare senza chiedere quando serve a una prova (decisione del 24/12/2026): leggere prima `settings get secure location_mode` e rimetterla com'era. Lo stesso vale per la modalità aereo (27/12/2026): `cmd connectivity airplane-mode`, poi rimetterla com'era. Per le tracce usare anche quelle vere in `Download/GPX` e `Download/saved`, senza scriverne nomi o luoghi. Filtro punti salvato: rimetterlo com'era dopo le prove.

# Stato dei lavori (per ripartire in una chat nuova)

Aggiornato: 29 dicembre 2026. Leggere questo file prima di iniziare. Va aggiornato dopo ogni passo, così una chat nuova non perde il contesto. Ordine: piano, stato attuale, regole e comandi, decisioni. I lavori già chiusi stanno in `docs/storia-lavori.md`.

## Piano del 27/12/2026 (richieste del proprietario, da qui si riparte)

Elenco completo, una riga per richiesta, con schermate descritte e controlli che aspettano il proprietario: `docs/richieste-27-12-2026.md` (da aggiornare a ogni richiesta fatta). Approvate nell'ordine sotto. «Basta nuove funzioni» non vale più in senso stretto, ma **prima viene l'affidabilità: ogni cosa ben provata, senza esagerare**.

1. **Correzioni: fatte con la 1.9.6** (difetti 120-123: dislivello, peso, aggiornamenti, filtro vicino al percorso; 224 test e 16 scenari sul telefono passati). Nero della tastiera: per il proprietario con la 1.9.5 va molto meglio.
2. **Scheda GPX: fatta con la 1.9.7** (`docs/gruppo-2-scheda-gpx.md`): ridotta a un terzo di schermo, due punti a confronto, punti principali sul profilo e sulla mappa. Dalla 1.9.8 anche «Ripara» sui sentieri.
   - **2 bis: fatto con la 1.9.11** (`docs/gruppo-2bis-gpx-punti-e-dati.md`): riparazione, punti dentro il GPX, percorso in breve; con la 1.9.12 partenza da calendario e orologio.
3. **Menu e profilo**, **prossimo: richiesta 44** (`docs/gruppo-3-menu-profilo.md`, schermate deboli). Fatti: senza rete in grigio (24, 1.9.24), posti del meteo (13, 1.9.25), vibrazione (36, 1.9.26), scheda completa del punto e Meteo (44, 1.9.27 e 1.9.28). Pulsanti «i» fatti con la 1.9.22. Fatto con la 1.9.15: Impostazioni nella Lista e divise in gruppi, «I miei percorsi». Con la 1.9.16: sport dall'omino, mappe offline solo nelle Impostazioni, conferma di «Rimuovi». Con la 1.9.17: sport praticati scelti nel profilo e preset personale con nome a scelta. Con la 1.9.18: mappe offline a scelta (Montagna, Neve, Satellite) e Impostazioni solo nella Lista. Con la 1.9.19: legenda della mappa. Resta:
   - Impostazioni: voci meteo e notifiche insieme alle loro funzioni;
   - insieme: schermate deboli (`docs/analisi-grafica.md`, punto 5).
4. **Nomi e numeri dei sentieri:** come PeakVisor («512», T3). Toccando un sentiero si evidenzia **tutto il sentiero**, non solo il tratto (scelta del proprietario). Oggi la mappa ha solo il `ref` del singolo tratto; probabilmente il numero sta sulla relazione del percorso in OSM: da verificare, serve una mappa nuova. Nella mappa nuova separare acqua potabile e fontane (150). Alla fine aggiungere nomi e numeri anche alla legenda (`services/mapLegend.ts`, sezione `sentieri`).
5. **Un solo APK nuovo:** navigazione e registrazione a schermo bloccato (configurabile), avviso fuori sentiero con sensibilità, notifiche meteo (posizione e, a scelta per ogni posto, l'elenco del meteo della richiesta 13) e di rete presente o assente, aggiornamenti solo Wi-Fi, bassi consumi (solo quelli dell'app; per il resto si apre il risparmio energetico di Android), widget, icona dell'app (scelta ancora da fare). Orologi: di solito ripetono già le notifiche del telefono. **Aprire i GPX da Esplora file:** Pro Explorer non compare tra le app, perché nel manifest manca l'intent-filter per i GPX (segnalato il 27/12/2026).
6. **Pianificatore:** difetti noti e studio di Komoot, poi generatore di giri da partenza, dislivello, distanza, tempo, difficoltà e punti di passaggio.
7. **Progetti grandi:** riconoscimento cime con la fotocamera, Garmin (accordo da verificare, altrimenti esportazione GPX), posizione degli amici (serve un server). Chat: sconsigliata, il proprietario è d'accordo; basta condividere il giro.
8. **Alla fine:** armadio virtuale e controllo di tutto il codice.

In parallelo: radar (il proprietario sa che non è semplice, si affronta più avanti).

## Stato attuale

- **Versione pubblicata: web 1.9.28** (29/12/2026), APK 1.1.7 (versionCode 9). Novità: Meteo ridisegnato. Tutto su `main`, niente lasciato a metà. Sul telefono «Pro Explorer Test» ha la stessa 1.9.28. Blocco di 20 s nelle prove (28/12 `ricerca` e `filtri`, 29/12 `posti-meteo`, poi passato 3 volte su 3): il 29 la pagina ha risposto subito a un collegamento nuovo, quindi pare il canale di prova, non l'app. Se torna, l'errore dice se la pagina è viva o bloccata.
- Prova in modalità aereo vera della 1.9.18: **passata il 28/12/2026** (`mappa-offline satellite-salvato centro-mappe`, `bash scripts/test-telefono/aereo.sh`). Se dà «fetch failed», l'app è stata riavviata: rifare `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`.
- **Prossimo lavoro: richiesta 44** in `docs/gruppo-3-menu-profilo.md`, punto 6 (schermate deboli, una per versione; fatti la scheda completa del punto e il Meteo, ora la Lista). Aperto il difetto 157 (grado CAI/SAC). Del 162 il caso «la mappa Montagna non unisce tutte le tappe» è provato solo con il test automatico, non sul telefono.
- Mappe pubblicate: indirizzi e dimensioni in `services/appShared.ts`. Mappa e rilievo fine: `mappe-2026-12-24-fine`; rilievo a 26 m (`TERRAIN_BASE`, usato da neve, copertura e profili): `mappe-2026-12-24`; rete dei sentieri a 0,5 m: `mappe-2026-12-28`; satellite a 10 m e a 1,6 m: `mappe-2026-12-28-satellite`.
- Gli aggiornamenti si scaricano da soli ma si attivano solo con «Riavvia ora» (dalla 1.9.6). Il passaggio dalla 1.9.5 alla 1.9.6 avviene ancora da solo.
- Come sono fatti i lavori già chiusi (radar, webcam, neve, ricerca, icone, rilievo, schede): `docs/storia-lavori.md` e i documenti dedicati in «Dove sono le cose».

### Aperti fuori dal piano

- **Radar:** al primo giorno di pioggia confrontare le ore previste col radar misurato. GitHub avvia il flusso di rado (ogni 3-7 ore), il modello tedesco copre i buchi. `docs/radar-previsione.md`.
- **Dislivello:** tarato col Garmin (1.9.14); manca il confronto con Mapy. `docs/dislivello.md`.
- **Rilievo:** `maps-build/cime-da-guardare.json`, due conche dubbie, scialpinismo e altezze delle webcam sul rilievo vecchio. `docs/rilievo-quote.md`.
- **Memoria:** 500-570 MB in uso, obiettivo sotto 400 (difetto 64). In `App.tsx` restano funzioni dei vecchi pacchetti non più raggiungibili: col controllo di tutto il codice.
- **Icona:** in corso in un'altra chat, vedi l'ultima sezione. La cartella `docs/icona/` è solo sul PC, non su GitHub (repo pubblico).
- **Per ora no:** messaggio ad AGEA per foto più recenti (`docs/messaggio-agea.md`: lo manderà lui, non richiederlo), percorsi MTB, Play Store, server Overpass nostro. Idee lontane: un'app sola con modalità separate (`docs/scheda-prodotto.md`); armadio virtuale, modello indicato https://baseweight.live/ (da analizzare prima di progettare).
- **Pianificatore (gruppo 6), difetti visti dal proprietario:** riordinare le tappe è poco pratico; invertendo la direzione le tappe si mescolano; dopo la seconda tappa la barra cresce e il mirino si sposta. Prima di riprogettarlo studiare a fondo Komoot e salvare l'analisi in `docs/`.
- **Controlli che aspettano il proprietario:** in fondo a `docs/richieste-27-12-2026.md`.

## L'app

- Pro Explorer: app Android privata per il proprietario e pochi amici. Non va sugli store.
- Attività: escursionismo, alpinismo e ferrate, scialpinismo e ciaspole.
- Zone: Trentino, Alto Adige, Veneto.
- Tecnologia: React 19, Vite 6, TypeScript, Capacitor 9.2, appId `it.mountpro.explorer`.
- Mappa: MapLibre GL 6 (Leaflet è stato tolto il 17/12/2026), pmtiles, maplibre-contour, supercluster.
- Rispondere in italiano. Messaggi di commit in italiano, che finiscono con la riga `Co-Authored-By` indicata dal sistema.

## Come vuole lavorare il proprietario

- Ha poca esperienza di sviluppo: spiegare in parole semplici e proporre un piano, non solo il codice.
- Fare domande mentre si ragiona, se servono per un risultato migliore. Le decisioni importanti le prende lui.
- A fine risposta dire a che punto siamo e qual è il prossimo passo.
- Usa l'app da smartphone: ogni modifica va provata sul telefono (fluidità, tocco, gesti).
- Vuole finire l'app prima di condividerla con gli amici.
- Le chat costano: usare pochi token, schermate ridotte, e aprire chat nuove partendo da questo file.
- Salvare nei file del progetto tutto ciò che serve (decisioni, richieste, proposte, stato) dopo ogni passo, non solo alla fine.
- Si possono aprire e usare sul telefono Mapy, OsmAnd, Komoot e PeakVisor per confronti, senza cambiare i suoi dati.
- **Pubblicare senza chiedere (decisione del 21/12/2026):** dopo qualche modifica e i test, pubblicare (`publish-update.mjs`, commit, push) senza chiedere il permesso. Le prove sul telefono si fanno prima, con l'app di prova; si pubblica a lavoro finito.
- **Test da utente vero (21/12/2026):** non basta misurare. Provare come farebbe un utente: cercare, scegliere il punto, vederlo sulla mappa, aprire la scheda, chiudere, tornare indietro, cambiare filtri, ripetere in fretta (test sotto stress). Confrontare sempre con Mapy e OsmAnd sul telefono.
- **Docs sempre aggiornati (21/12/2026):** ogni decisione o richiesta del proprietario va scritta subito qui o nei file `docs/`, così non deve ripeterla in un'altra chat.

## Regole da rispettare sempre

- Non scrivere mai il PIN o le password del telefono: chiedere al proprietario di sbloccarlo. Se gli scenari si fermano subito su `topResumedActivity`, il telefono è bloccato.
- Non descrivere la posizione del proprietario da schermate o log: niente coordinate né nomi di luoghi visti sulla mappa del telefono o nelle altre app.
  - Canazei e Pordoi si possono usare: è l'area scelta per le prove.
- Non citare nomi di cartelle, app personali o contatti visti sul telefono.
- Non toccare i dati del proprietario nelle altre app. Non cambiare le impostazioni di sistema del telefono (eccezioni: schermo sempre acceso, sotto, e posizione quando serve a una prova).
- **Telefono attivo durante il lavoro (richiesta del proprietario, 21/12/2026; dal 27/12/2026 a ogni suo messaggio, come prima cosa):** a inizio lavori leggere il valore attuale (`adb shell settings get global stay_on_while_plugged_in`, valore normale `0`) e tenere lo schermo acceso col cavo: `adb shell svc power stayon usb`. A fine lavori rimetterlo com'era: `adb shell settings put global stay_on_while_plugged_in <valore letto>` (di solito `0`). Il timeout schermo resta `60000` e non si tocca. Se il telefono è bloccato, chiedere al proprietario di sbloccarlo.
- Non premere «Chiama 112». Non confermare mai l'installazione di un APK al posto del proprietario. Non mandare nulla con «Condividi».
- Le chiavi di firma non vanno mai mostrate né salvate nel repository: `android/pro-explorer.keystore`, `android/keystore.properties`, `keys/live-update-private.pem`.
- Il token GitHub si usa solo con `git credential fill` dentro uno script, senza stamparlo.
- Pubblicare gli aggiornamenti dell'app (`publish-update.mjs`, commit, push) è approvato una volta per tutte dal 21/12/2026: farlo subito dopo modifiche e test. Altre pubblicazioni (nuove release di mappe, file diversi) richiedono il via libera. Già approvati: lo script `publish-update.mjs`, i file delle mappe sulle release `mappe-2026-12-16`, `mappe-2026-12-17` e `mappe-2026-12-21-laghi`; per `mappe-2026-12-28` il via libera valeva solo per la rete dei sentieri a 0,5 m, già caricata.

## Pubblicare un aggiornamento

1. Aumentare `version` in `package.json` e scrivere la voce in cima a `services/changelog.json`: `nuovo`, `migliorato` o `corretto`, frasi semplici e senza parole tecniche. L'app la mostra dopo l'aggiornamento e in Informazioni; senza, test e pubblicazione si fermano.
2. Aggiornare i documenti **prima** di pubblicare, poi `npm run documenti`: controlla versione, date, file citati e prossimo lavoro. Se qualcosa non torna, la pubblicazione si ferma. Legge le righe «Aggiornato», «Versione pubblicata», «Prossimo lavoro» e «prossimo:» nel piano: cambiarne i valori, non la forma.
3. `npm run build`.
4. `node scripts/publish-update.mjs` (la nota è la voce del registro).
5. Commit in italiano e `git push` su `main`. Regola del proprietario (21/12/2026): «pubblica» vuol dire tutti questi passi insieme, senza chiedere ogni comando.

Serve un APK nuovo solo se cambiano i plugin nativi o la cartella `android/`: aumentare `versionCode` e `versionName` in `android/app/build.gradle`, poi `bash scripts/apk.sh` (crea `release/ProExplorer.apk` firmato). Con `--prova` installa lo stesso codice compresso al posto di «Pro Explorer Test», per fare gli scenari prima di pubblicare.
Il link fisso dell'APK è `.../releases/latest/download/ProExplorer.apk`.

## Come si prova sul telefono

- **App di prova (dal 21/12/2026, metodo normale):** `bash scripts/test-telefono/prova.sh` compila e installa «Pro Explorer Test» (`it.mountpro.explorer.test`, build debug) in circa un minuto e apre la porta 9333. Ha dati, impostazioni e mappe separati dall'app vera, e gli aggiornamenti automatici sono spenti (`isTestApp` in `services/appUpdater.ts`). Mappe copiate via cavo con `bash scripts/test-telefono/mappe.sh`: serve solo la prima volta o quando cambiano. Le note sotto su `CapacitorUpdater.reset()` e sui pacchetti scaricati valgono solo per l'app vera.
- **Tailwind** legge le classi da `App.tsx`, `services/` e `components/` (`tailwind.config.js`): un file con classi in un'altra cartella va aggiunto lì, altrimenti le classi mancano (es. pannello sotto i pulsanti).
- **Tasto Indietro nelle prove:** i clic fatti via CDP (`el.click()`) non contano come tocchi veri, e Android non torna alla voce di cronologia del pannello: l'Indietro chiude l'app. Per provare l'Indietro aprire il pannello con un tocco vero (`input tap`). Prima di ogni tocco controllare che l'app sia in primo piano (`dumpsys activity activities | grep topResumedActivity`), per non toccare altre app.

- Telefono collegato via cavo: `adb -d` prende quello, senza scrivere il numero di serie (il repo è pubblico).
- adb: `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d`.
- Node: `export PATH="/c/Program Files/nodejs:$PATH"`.
- Il debug della pagina (CDP) passa dalla porta 9333, con `scripts/test-telefono/cdp.mjs`. In pagina la mappa è `window.__mlMap`.
- **Prove con adb**: niente `input swipe` che parte sotto y≈2250 (è il gesto Home di Android: l'app va in background e i tocchi dopo finiscono sulla Home). Indietro con niente aperto apre la domanda «Uscire da Pro Explorer?». Prima di ogni tocco controllare che l'app sia in primo piano (`dumpsys activity activities | grep topResumedActivity`).
- **App vera, dopo una pubblicazione:** il pacchetto nuovo si scarica da solo e dalla 1.9.6 si attiva solo con «Riavvia ora». Una build installata a mano sull'app vera non gira finché non si fa `CapacitorUpdater.reset()` (successo il 21/12/2026: prove fatte per sbaglio sul codice pubblicato). Controllare sempre `CapacitorUpdater.current()` prima di provare.
- Attenzione: il telefono usa il pacchetto web scaricato (l'ultimo attivato), non quello dell'APK appena installato. Per provare la build: `Capacitor.Plugins.CapacitorUpdater.reset()` via CDP; finita la prova, rimettere il pacchetto con `CapacitorUpdater.set({id})` (l'id si legge con `CapacitorUpdater.list()`).
- Per provare il download automatico: cancellare `proexplorer_update_last_check_v2` da localStorage, aspettare qualche secondo, poi uscire e rientrare nell'app (non chiuderla di forza: la modifica a localStorage andrebbe persa e il controllo salterebbe per il limite di un minuto). Dalla 1.9.6 scarica e mostra l'avviso, senza attivare.
- **Provare la mappa offline nel browser integrato:** avviare `maps-files` (porta 8090) e `pro-explorer-preview`, poi nella pagina copiare `montagna-nordest.pmtiles` e `rilievo-nordest.pmtiles` con `fetch` + `createWritable` nella cartella OPFS `offline-maps` e ricaricare. Il pannello del browser deve essere visibile, altrimenti la mappa non finisce di caricare. A fine prova cancellare `offline-maps`.
- **Pubblicazione:** se `publish-update.mjs` dà «Connect Timeout» verso api.github.com, rilanciarlo con `NODE_OPTIONS="--dns-result-order=ipv4first"` (21/12/2026).
- **Gradle «Unable to establish loopback connection»** (21/12/2026): Java non riesce a creare i socket locali nella cartella temporanea. Soluzione, da PowerShell fuori sandbox: `$env:JAVA_TOOL_OPTIONS='-Djdk.net.unixdomain.tmpdir=C:\Claude\Pro-Explorer\android\.gtmp'` poi `.\gradlew.bat assembleDebug -q --no-daemon`. Script CDP minimo: `scripts/test-telefono/cdp.mjs` (`node cdp.mjs "<espressione>"`, porta 9333); il 21/12 la porta di debug non rispondeva con il telefono bloccato.
- Per compilare, installare e avviare la build di prova c'è `bash scripts/test-telefono/prova.sh`. 
- Il filtro dei punti dell'app vera è del proprietario: non toccarlo e non rimettere valori vecchi. Le prove si fanno in «Pro Explorer Test», che ha un filtro suo: se una prova lo cambia, leggere prima il valore (`localStorage` `mountpro_startup_filters_v1`) e alla fine rimetterlo. Attenzione: nelle prove con CDP cercare i pulsanti solo dentro il pannello giusto (un pulsante «Bivacco» del filtro esiste anche a pannello chiuso).
- **Indietro (21/12/2026):** in `index.tsx` c'era un secondo ascoltatore `backButton` che faceva `minimizeApp`: toglieva effetto a ogni gestione in `App.tsx`. Ora c'è un solo ascoltatore, in `App.tsx`. La posizione del telefono si può accendere senza chiedere quando serve a una prova (decisione del 24/12/2026), poi si rimette com'era: vedi `CLAUDE.md`.
- Nelle prove si può aprire il selettore file e caricare i GPX di `Download/GPX` (permesso del proprietario, 21/12/2026, ripetuto il 27/12/2026: **usare tracce vere, non solo finte**). Mai scrivere nei documenti nomi, luoghi o coordinate di quelle tracce.
- **Modalità aereo vera: si può accendere senza chiedere** quando serve a una prova (permesso del proprietario, 27/12/2026). Prima leggere `adb shell cmd connectivity airplane-mode`, poi `... enable`, e alla fine rimettere il valore letto. Il cavo e adb continuano a funzionare.
- Prove con Android-MCP (21/12/2026): `Type` prova a installare una tastiera e fallisce, usare `adb shell input text`; `LongClick` non fa la pressione lunga nella mappa, usare `input swipe x y x y 900`. Scorrere le pagine partendo da un punto senza cursori (uno scorrimento sopra un cursore cambia il valore). Il tocco su «Aggiungi Traccia GPX» apre il selettore dei file del telefono: chiuderlo con Indietro senza scegliere.
- Schermate ridotte (432 px) con adb: `screencap`, poi ridimensionare (PowerShell `System.Drawing`) prima di guardarle. Lo zoom con un dito si fa con `input tap` seguito da `input motionevent DOWN/MOVE/UP`.

Strumenti pronti (dal 21/12/2026): `scripts/test-telefono/` con README (collegamento alla WebView con `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`, lettura della pagina, tocchi per testo, misure dei tempi).

## Dove sono le cose

| File | A cosa serve |
|---|---|
| `App.tsx` | Stato e logica dell'app, mappa (circa 5400 righe) |
| `components/*.tsx` (pannelli) | Pannelli estratti da App.tsx il 20/12/2026: `SettingsPage`, `OfflineManager`, `CustomAreaPicker`, `WeatherPanel`, `PoiDetailPanel`, `TrackPanel`, `TrackRepair` («Ripara»), `TrackList` (elenco dei percorsi), `SideMenu` (filtri), `SearchOverlay`, `TourPlannerPanel`, `DrawRouteBar`, `InspectedPointCard`, `TargetLockCard`, `WeatherMapStrip`. Ricevono da App lo stato e le funzioni che usano (`<Nome {...{ a, b }} />`), senza logica propria |
| `services/appShared.ts` | Costanti e tipi usati da App e dai pannelli (indirizzi delle mappe, dimensioni, `MapPointInfo`, `TapChoice`) |
| `services/mainMap.ts` | Mappa principale: stile, icone HTML (`ProMarker`), livelli per tracce, planner e valanghe, radar, zoom |
| `services/mapContent.ts` | Elenco «Cosa mostrare»: voci, livelli accesi da ogni voce, scelte salvate |
| `services/maplibreStyle.ts` | Stile vettoriale «classica» (OSM Montagna) |
| `services/maplibreProtocols.ts` | Lettura offline di mappe e rilievo, pendenze ed esposizione disegnate nel telefono |
| `services/contourLayer.ts` | Rilievo: quota, pendenza, esposizione |
| `services/mapIcons.ts`, `services/mapImages.ts` | Icone dei punti e immagini dello stile |
| `services/poiBundle.ts`, `scripts/build-poi-data.mjs` | Dati dei punti di interesse |
| `components/MapsSheet.tsx` | Menu a quattro mappe, neve, scialpinismo e webcam |
| `components/LegendPage.tsx`, `services/mapLegend.ts` | Legenda della mappa, letta dallo stile vero |
| `services/localSearch.ts` | Ricerca tra i punti dell'app a ogni lettera scritta (deve restare veloce) |
| `services/snowData.ts`, `services/snowPaint.ts`, `scripts/neve/` | Neve stimata: lettura, disegno e calcolo di ogni notte su GitHub |
| `services/webcams.ts`, `components/WebcamCard.tsx`, `scripts/webcam/` | Webcam: elenco, foto e controllo di ogni giorno su GitHub |
| `docs/prova-neve.md`, `docs/stili-mappe.md` | Neve stimata; stili, menu delle mappe e richieste ancora da fare |
| `maps-build/` | Come si rigenera il file della mappa (`montagna.yml`, Planetiler) |
| `scripts/publish-update.mjs` | Pubblica un aggiornamento (release GitHub «latest») |
| `docs/problemi-minori.md` | Tutti i difetti trovati, aperti e corretti, con la prova di ognuno |
| `services/elevationProfile.ts`, `components/RouteProfile.tsx` | Unico profilo altimetrico: calcoli e disegno |
| `docs/stima-segnale.md` | Segnale per operatore e copertura: come sono fatti, affidabilità, come aggiornare le antenne |
| `docs/analisi-grafica.md` | Problemi di grafica e coerenza in ordine di importanza, con le proposte |
| `utils/climb.ts`, `docs/dislivello.md` | Salita e discesa: unico calcolo, verifica e limiti |
| `docs/storia-lavori.md` | Lavori già chiusi, nel dettaglio: cercarci dentro, non leggerlo tutto |
| `docs/richieste-27-12-2026.md` | Richieste con lo stato |
| `docs/gruppo-3-menu-profilo.md` | Schede dei prossimi lavori, in ordine |
| `services/gpxFile.ts`, `services/trackWaypoints.ts`, `services/trackFacts.ts` | GPX: leggere ed esportare, punti aggiunti, percorso in breve (`docs/gruppo-2bis-gpx-punti-e-dati.md`) |
| `services/trackMatch.ts`, `services/trailGraph.ts`, `maps-build/build-trails.mjs` | «Ripara», rete dei sentieri e come si rigenera |
| `services/profilePlaces.ts`, `docs/gruppo-2-scheda-gpx.md` | Punti sul percorso; com'è fatta la scheda GPX |
| `docs/offline-online.md` | Cosa funziona sempre offline e cosa solo online; piano della ricerca offline |
| `docs/chiavi-di-firma.md` | Spiega le chiavi di firma salvate su Drive |

Zoom: MapLibre usa tessere da 512 px, quindi zoom MapLibre = zoom app − 1.
L'app salva e ragiona in «zoom app». Le funzioni di conversione sono `toMapZoom`, `toAppZoom` e `getAppZoom`.

## Cose che deve fare il proprietario

- ~~Chiavi di firma su Drive~~: fatto. Il 22/12/2026 il proprietario ha mostrato la cartella «Pro Explorer - chiavi di firma (NON CONDIVIDERE)» con tutti e tre i file.
- Vecchia chiave Gemini (finisce con `1BY8`, ancora nella storia di git, tolta dal codice il 16/12/2026): il 22/12/2026 il proprietario ha guardato in Google Cloud e non ha trovato chiavi API, quindi probabilmente è già eliminata. Non è stata provata. Se ricompare in un altro progetto o account Google, eliminarla: l'app non la usa.

## Stato di git

- Si lavora su `main`. Prima di iniziare guardare `git status` e `git log origin/main..main`.
- Al 28/12/2026 tutto è caricato su GitHub. Restano modificati solo `android/app/capacitor.build.gradle` e `android/capacitor.settings.gradle`: li riscrive Capacitor a ogni build, non vanno caricati. Non tracciate di proposito: `.claude/` e `docs/icona/`.
- I flussi «Neve di oggi» e «Webcam» aggiornano da soli le release `neve` e `webcam`. L'indirizzo «latest» deve restare quello dell'app.

## Decisioni prese (in ordine di tempo)

- **Richieste del 21/12/2026 (sera, proprietario):** barra dello zoom stile Mapy allineata in basso con i pulsanti a destra; poi difetto 57; nomi delle stazioni degli impianti e icona dei laghetti; **percorsi MTB per ora no**; più avanti rivedere gli stili delle mappe. Overpass: piano in 4 punti in `docs/piano-qualita.md` (server Overpass nostro scartato per ora, costi).
- **Mappe con i dettagli di Mapy (21/12/2026, proprietario):** confrontare bene con Mapy (anche icone differenziate) guardando le schermate delle due app, poi rigenerare le mappe. Fatto: release `mappe-2026-12-21`. Pubblicare nuove release di mappe richiede ancora il via libera, caso per caso.
- **Distribuzione (21/12/2026, decisione del proprietario):** niente Play Store per ora. L'app resta privata per lui e pochi amici: APK + aggiornamenti da GitHub (`publish-update.mjs`). In futuro forse un test interno di Play solo su invito.

- **Richieste del 21/12/2026 (sera), tutte fatte** (difetti 42, 49–57 e 59 in `docs/problemi-minori.md`; il 42 dipende dai server Overpass ed è aggirato):
  - Controllare gli aggiornamenti a ogni apertura dell'app (se c'è internet), non più al massimo ogni 15 minuti; pulsante per forzare la ricerca di aggiornamenti.
  - Correggere i difetti 42 (server Overpass) e 49 (etichette) di `docs/problemi-minori.md`.
  - L'icona di caricamento si muove su e giù: va sistemata.
  - Togliere «© OpenStreetMap contributors» dal mezzo della mappa: spostarlo in «Mappa e Livelli» o nella pagina delle mappe offline.
  - Come Mapy e OsmAnd, mostrare anche panchine, tavoli da picnic ecc. Studiare bene Mapy e OsmAnd sul telefono.
  - Test della ricerca da utente vero e sotto stress (vedi «Come vuole lavorare»).

- **15–16/12/2026, avvio.**
  - Solo Android, APK privato, niente store.
  - Funzioni principali: trovare rifugi, bivacchi e acqua; mappe offline; meteo e sicurezza.
  - Registrare la traccia a schermo spento è «utile, non essenziale»: rimandato allora, **ora è nel gruppo 5 del piano**.
- **Mappe offline.** Basate su OpenStreetMap: il proprietario le preferisce. Le genera Planetiler e si scaricano dalle release GitHub (indirizzi di oggi in `services/appShared.ts`).
- **Aggiornamenti.** Si scaricano da soli dopo `publish-update.mjs`; dalla 1.9.6 li attiva l'utente. Serve un APK nuovo solo per modifiche native.
- **Planner (16/12/2026).**
  - Deve funzionare anche offline; online può avere più funzioni.
  - Funzioni: tocco sulla mappa, profilo e tipo di fondo, modifica GPX.
  - Ordine: prima MapLibre e 3D, poi il planner.
  - Rete dei sentieri come file a parte (circa 70 MB dal 28/12/2026): approvato.
  - Formula dei tempi CAI/DIN: approvata.
- **Stile mappa (17/12/2026).**
  - Scelto lo stile «classica».
  - Più dettagli come in Mapy: stradine di paese, valli e località, fontane, sorgenti, picnic, campeggi, fermate, stazioni degli impianti, trame di rocce e ghiaioni. Fatto e caricato.
  - Pericolo valanghe: riempimento verde tenuto, ma più chiaro.
- **Mappa principale.** MapLibre al posto di Leaflet, per la fluidità del tocco vista nella mappa 3D di prova. Pubblicata nella versione 1.2.0 del 17/12/2026. Il branch `fix/sicurezza-dati-prestazioni` è unito su `main`, e ora si lavora su `main`.
- **3D.** Desiderato come in PeakVisor, anche con il satellite 3D. Dalla 1.2.15 è nella mappa principale (interruttore «Rilievo 3D» in Mappa e Livelli). Il 22/12/2026 il proprietario ha chiesto anche un pulsante 3D sulla mappa: fatto lo stesso giorno, vedi `docs/stili-mappe.md`.
- **Icone e punti (17/12/2026).** Vedi `docs/storia-lavori.md`, «Prossimi lavori» punti 1 e 2.
- **Plugin (17/12/2026).** Disinstallati quelli non usati per consumare meno. Il proprietario può spegnere su claude.ai i connettori che non usa (Vercel, engineering, design e altri).

## Guida dell'app (tour) — pubblicata come 1.2.5 il 17/12/2026
- File: `components/AppTour.tsx`, oggetto `TOURS` con una guida per sezione: main, filters, list, layers, trails, offline, planner, card (scheda del punto), detail (scheda completa), weather, settings.
- La guida principale (13 passi) si apre da sola alla prima apertura, a mappa pronta. La guida di un menu parte la prima volta che lo apri, dopo la guida principale (effetto `sectionOpen` / `sectionKey` in `App.tsx`). Non parte mai mentre è aperto l'SOS.
- Bersaglio di un passo: `data-tour="..."` sull'elemento (search, list, offline, filters, trails, layers, sos, locate, weather-chip) oppure `text:Etichetta`, cioè il più piccolo pulsante o titolo visibile il cui testo comincia così. Il menu scorre da solo fino all'elemento. La scheda della guida sta sul lato opposto dello schermo rispetto all'elemento.
- Passi visti: localStorage `proexplorer_tour_seen_v1`. Chi ha già visto una guida, dopo un aggiornamento, vede solo i passi nuovi con l'etichetta «Novità».
- Impostazioni → «Guida completa»: rivede la principale e fa ripartire le guide dei menu (`resetSectionTours`). Sotto, un pulsante per ogni menu (`TOUR_SECTION_LABELS`, `openSectionGuide` in `App.tsx`): apre il menu e la sua guida; per scheda del punto, scheda completa e pianificatore la guida riparte alla prossima apertura (`forgetTourSection`).
- **REGOLA:** ogni nuova funzione visibile riceve un passo nella guida della sua sezione, con un id nuovo e `since` uguale alla versione che la pubblica.
- La guida è montata con `createPortal` su `document.body`: dentro l'app il riquadro risultava spostato.
- **Telefono:** dopo le prove lasciare in «Pro Explorer Test» l'ultima versione di prova. L'app vera segue solo le versioni pubblicate. Si pubblica senza chiedere, a lavoro finito e provato (decisione del 21/12/2026).

## Icona dell'app (23/12/2026, in corso)
- L'icona attuale su Android è quella predefinita di Capacitor: da sostituire.
- Quattro proposte in `docs/icona/` (`proposte.png`; si rigenerano con `node genera.mjs`): A tre torri, B curve di livello, C sentiero in cima (consigliata), D segnavia. Il proprietario preferisce la C ma più moderna e digitale: quattro varianti C1-C4 in `proposte-c.png` (`bash docs/icona/foto.sh` le rigenera), consigliata C4. Poi il proprietario ha portato un'immagine fatta con Gemini (`riferimento-gemini.webp`: montagna verde scuro, traccia arancione accesa): tre icone ricavate da lì, G1-G3 in `proposte-g.png` (`bash docs/icona/foto.sh g`), consigliata G2. Infine riferimenti da Pinterest (emblemi piatti, spigolosi, a due colori): quattro emblemi originali P1-P4 in `proposte-p.png` (`bash docs/icona/foto.sh p`), consigliata P1. I loghi di Pinterest sono di altri: prendere solo lo stile, mai le forme. Manca la scelta.
- Dopo la scelta: icona adattiva, versione a tema, favicon, sfondo diverso per l'app di prova, APK nuovo.

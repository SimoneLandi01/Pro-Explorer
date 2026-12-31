# Stato dei lavori (per ripartire in una chat nuova)

Aggiornato: 31 dicembre 2026. Leggere questo file prima di iniziare. Va aggiornato dopo ogni passo, così una chat nuova non perde il contesto. Ordine: piano, stato attuale, regole e comandi, decisioni. I lavori già chiusi stanno in `docs/storia-lavori.md`.

## Piano del 27/12/2026 (richieste del proprietario, da qui si riparte)

Elenco completo, una riga per richiesta, con schermate descritte e controlli che aspettano il proprietario: `docs/richieste-27-12-2026.md` (da aggiornare a ogni richiesta fatta). Approvate nell'ordine sotto. «Basta nuove funzioni» non vale più in senso stretto, ma **prima viene l'affidabilità: ogni cosa ben provata, senza esagerare**.

Gruppi 1-6 finiti; come sono andati: `docs/storia-lavori.md`, «Piano del 27/12/2026». Restano:

- App configurabile (62, 66), fatta con la 1.18.0 (`docs/gruppo-9-configurabile.md`). Registrazione dell'uscita, **prossimo: richiesta 72** (`docs/gruppo-10-registrazione.md`), poi la tenda (48, `docs/gruppo-8-tenda.md`).
- **Progetti grandi:** riconoscimento cime con la fotocamera, Garmin (accordo da verificare, altrimenti esportazione GPX), posizione degli amici (serve un server). Chat: sconsigliata, il proprietario è d'accordo; basta condividere il giro.
- **Alla fine:** armadio virtuale, collegamento con Claude o ChatGPT (richiesta 67) e controllo di tutto il codice.

In parallelo: radar (il proprietario sa che non è semplice, si affronta più avanti).

## Stato attuale

- **Versione pubblicata: web 1.18.0** (31/12/2026), APK 1.1.12 (versionCode 14); «Pro Explorer Test» ha la stessa 1.18.0. Novità: schermate che si sistemano come la home del telefono (62, 66), tasto valanghe (71), simbolo dello sport acceso (73), filtri attivi e avviso senza rete nella prima fila (74). La 1.17.0, dello stesso giorno: giri proposti da due a cinque giorni, con al massimo un incrocio come un «8» e notti in rifugi, bivacchi o tutti e due; quota massima; percorsi fino a cinque giorni (32, 68); ricerca per categoria sulla mappa visibile, con tutte le icone anche senza nome (69); meno pulsanti in tutta l'app (70). La 1.16.0, dello stesso giorno: stile unico e Impostazioni › Aspetto con la grandezza dei testi (65, 66).
- Se una prova dà «fetch failed», l'app è stata riavviata: rifare `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`.
- **Prossimo lavoro: registrazione dell'uscita, richiesta 72** in `docs/gruppo-10-registrazione.md`. L'analisi è finita, nessun codice scritto: il proprietario deve scegliere una delle tre misure (Essenziale, Completa consigliata, Tutto) e l'elenco delle attività; poi le correzioni, compreso il difetto 255. Da chiedergli anche se il pianificatore deve seguire il passo dello sport (75) e se vale la pena «Tutto» per l'app configurabile. Aperto anche il difetto 253. Dopo: la **tenda** (48, `docs/gruppo-8-tenda.md`). **Prove della 1.18.0:** 777 test automatici; sul telefono `stato-mappa`, `animazioni` (tre volte), i tre fissi, `disposizione`, `disposizioni`, `sistema`, `sport`, `filtri`, `lista`, `valanghe`, `pianificatore`, `guida`, `novita` sulla versione finale; schede delle tracce, registrazione, meteo, casa, 3D e testi poco prima degli ultimi ritocchi alla prima fila. Non rifatti `finestre`, `giri` e `tracce-vere.mjs`. **Prove della 1.17.0:** sul telefono gli scenari di giri, pianificatore, ricerca, filtri, legenda, spiegazioni, guida, novità, testi, casa, impostazioni e avvio, più `registrazione` con l'avviso fuori percorso spento e riacceso a uscita in corso; quelli delle parti non toccate sono passati con la 1.16.0, tranne `zone`, `centro-mappe`, `annulla-download` e `mappa-online`, non rifatti. Caduti e poi sempre passati, causa ignota: `info` (29/12), `sport-profilo` e `sport-backup` una volta (30/12: la pagina non trovava un suo file; 3 ripetizioni buone). Aperto il difetto 157 (grado CAI/SAC). Il 162 è provato solo con il test automatico. **Non provato:** download su Android 14 e 15; scaricamento vero dentro l'app della mappa del 29/12 (345 MB), provati invece la rete dei sentieri (70 MB, identica) e 1,7 GB a schermo spento.
- Mappe pubblicate: indirizzi e dimensioni in `services/appShared.ts`. Mappa Montagna: `mappe-2026-12-29-sentieri`; rilievo fine: `mappe-2026-12-24-fine`; rilievo a 26 m (`TERRAIN_BASE`, usato da neve, copertura e profili): `mappe-2026-12-24`; rete dei sentieri a 0,5 m: `mappe-2026-12-28`; satellite a 10 m e a 1,6 m: `mappe-2026-12-28-satellite`.
- Gli aggiornamenti si scaricano da soli ma si attivano solo con «Riavvia ora» (dalla 1.9.6). Il passaggio dalla 1.9.5 alla 1.9.6 avviene ancora da solo.
- Come sono fatti i lavori già chiusi (radar, webcam, neve, ricerca, icone, rilievo, schede): `docs/storia-lavori.md` e i documenti dedicati in «Dove sono le cose».

### Aperti fuori dal piano

- **Radar:** al primo giorno di pioggia confrontare le ore previste col radar misurato. GitHub avvia il flusso di rado (ogni 3-7 ore), il modello tedesco copre i buchi. `docs/radar-previsione.md`.
- **Dislivello:** tarato col Garmin (1.9.14); manca il confronto con Mapy. `docs/dislivello.md`.
- **Rilievo:** `maps-build/cime-da-guardare.json`, due conche dubbie, scialpinismo e altezze delle webcam sul rilievo vecchio. `docs/rilievo-quote.md`.
- **Memoria:** 500-570 MB in uso, obiettivo sotto 400 (difetto 64). In `App.tsx` restano funzioni dei vecchi pacchetti non più raggiungibili: col controllo di tutto il codice.
- **Icona:** G1 dalla 1.1.8; nell'app di prova cielo blu notte. Per rifarla: `docs/icona/proposta-G1.svg`. La cartella `docs/icona/` è solo sul PC, non su GitHub (repo pubblico).
- **Per ora no:** messaggio ad AGEA per foto più recenti (`docs/messaggio-agea.md`: lo manderà lui, non richiederlo), percorsi MTB, Play Store, server Overpass nostro. Idee lontane: un'app sola con modalità separate (`docs/scheda-prodotto.md`); armadio virtuale, modello indicato https://baseweight.live/ (da analizzare prima di progettare).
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
- **Stile scelto (31/12/2026):** cinque testi, tre angoli, pochi arancioni e verdi, una testata sola per le schede. Regole in `docs/regole-interazione.md`, «Stile scelto»; le controlla `tests/stile.test.ts`. Le schermate nuove o molto cambiate gli si mostrano (immagine) prima di pubblicare; il resto si pubblica come sempre.
- **App configurabile (31/12/2026):** per ogni cosa nuova chiedersi che cosa vorrebbe regolare la persona, e proporlo.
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
- Pubblicare gli aggiornamenti dell'app (`publish-update.mjs`, commit, push) è approvato una volta per tutte dal 21/12/2026: farlo subito dopo modifiche e test. Altre pubblicazioni (nuove release di mappe, file diversi) richiedono il via libera. Già approvati: lo script `publish-update.mjs`, i file delle mappe sulle release `mappe-2026-12-16`, `mappe-2026-12-17` e `mappe-2026-12-21-laghi`; per `mappe-2026-12-28` il via libera valeva solo per la rete dei sentieri a 0,5 m, già caricata, e per `mappe-2026-12-29-sentieri` solo per la mappa Montagna, già caricata.

## Pubblicare un aggiornamento

- Aumentare `version` in `package.json` e scrivere la voce in cima a `services/changelog.json`: `nuovo`, `migliorato` o `corretto`, frasi semplici e senza parole tecniche. L'app la mostra dopo l'aggiornamento e in Informazioni; senza, test e pubblicazione si fermano.
- Aggiornare i documenti **prima** di pubblicare, poi `npm run documenti`: controlla versione, date, file citati e prossimo lavoro. Se qualcosa non torna, la pubblicazione si ferma. Legge le righe «Aggiornato», «Versione pubblicata», «Prossimo lavoro» e «prossimo:» nel piano: cambiarne i valori, non la forma.
- `npm run build`.
- `node scripts/publish-update.mjs` (la nota è la voce del registro).
- Commit in italiano e `git push` su `main`. Regola del proprietario (21/12/2026): «pubblica» vuol dire tutti questi passi insieme, senza chiedere ogni comando.

Serve un APK nuovo solo se cambiano i plugin nativi o la cartella `android/`: aumentare `versionCode` e `versionName` in `android/app/build.gradle`, poi `bash scripts/apk.sh` (crea `release/ProExplorer.apk` firmato). Con `--prova` installa lo stesso codice compresso al posto di «Pro Explorer Test», per fare gli scenari prima di pubblicare.
Il link fisso dell'APK è `.../releases/latest/download/ProExplorer.apk`.

## Come si prova sul telefono

Tutto in `docs/prove-telefono.md`: leggerlo prima di usare il telefono.

## Dove sono le cose

| File | A cosa serve |
|---|---|
| `App.tsx` | Stato e logica dell'app, mappa (circa 5600 righe) |
| `components/*.tsx` (pannelli) | Pannelli estratti da App.tsx il 20/12/2026: `SettingsPage`, `OfflineManager`, `CustomAreaPicker`, `WeatherPanel`, `PoiDetailPanel`, `TrackPanel`, `TrackRepair` («Ripara»), `TrackList` (elenco dei percorsi), `SideMenu` (filtri), `SearchOverlay`, `PlannerBar` e `StopList` (pianificatore), `OfflineTag`, `InspectedPointCard`, `TargetLockCard`, `WeatherMapStrip`. Ricevono da App lo stato e le funzioni che usano (`<Nome {...{ a, b }} />`), senza logica propria |
| `services/appShared.ts` | Costanti e tipi usati da App e dai pannelli (indirizzi delle mappe, dimensioni, `MapPointInfo`, `TapChoice`) |
| `services/mainMap.ts` | Mappa principale: stile, icone HTML (`ProMarker`), livelli per tracce, planner e valanghe, radar, zoom |
| `services/mapContent.ts` | Elenco «Cosa mostrare»: voci, livelli accesi da ogni voce, scelte salvate |
| `services/maplibreStyle.ts` | Stile vettoriale «classica» (OSM Montagna) |
| `services/maplibreProtocols.ts` | Lettura offline di mappe e rilievo, pendenze ed esposizione disegnate nel telefono |
| `services/onlineArchive.ts`, `services/downloads.ts` | Mappa Montagna letta dalla rete; download portati avanti da Android |
| `services/mapZones.ts`, `services/mapZones.json`, `maps-build/build-zone.mjs` | Montagna a zone; dopo una mappa nuova `npm run maps:zone` |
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
| `tailwind.config.js`, `index.css`, `components/PanelUi.tsx`, `components/LookSettings.tsx` | Stile: testi, angoli, colori, testata `SheetHeader`, pagina Aspetto (`docs/regole-interazione.md`, «Stile scelto»; pagina campione `docs/stile/campione.html`) |
| `docs/gruppo-10-registrazione.md` | Schede dei prossimi lavori, in ordine: registrazione dell'uscita, poi `docs/gruppo-8-tenda.md` |
| `docs/gruppo-6-pianificatore.md` | Pianificatore: scelte, misure e com'è fatto |
| `services/loopGenerator.ts`, `services/tripGenerator.ts`, `utils/loopForm.ts`, `utils/tripPlan.ts` | Giri proposti di uno o più giorni; notti e giorni di un percorso |
| `docs/gruppo-7-download-e-mappe.md` | Download, mappa online, Montagna a zone |
| `docs/gruppo-5-apk-nuovo.md` | Registrazione, avvisi meteo, widget, bassi consumi: decisioni e com'è fatto |
| `services/gpxFile.ts`, `services/trackWaypoints.ts`, `services/trackFacts.ts` | GPX: leggere ed esportare, punti aggiunti, percorso in breve (`docs/gruppo-2bis-gpx-punti-e-dati.md`) |
| `services/trailSign.ts`, `maps-build/build-sentieri.mjs`, `maps-build/sentieri.mjs` | Segnavia e sentieri interi (`docs/gruppo-4-sentieri.md`) |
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
- Al 31/12/2026 tutto è caricato su GitHub. Restano modificati solo `android/app/capacitor.build.gradle` e `android/capacitor.settings.gradle`: li riscrive Capacitor a ogni build, non vanno caricati. Non tracciate di proposito: `.claude/` e `docs/icona/`.
- I flussi «Neve di oggi» e «Webcam» aggiornano da soli le release `neve` e `webcam`. L'indirizzo «latest» deve restare quello dell'app.

## Decisioni prese (in ordine di tempo)

- **Richieste del 21/12/2026 (sera, proprietario):** barra dello zoom stile Mapy allineata in basso con i pulsanti a destra; poi difetto 57; nomi delle stazioni degli impianti e icona dei laghetti; **percorsi MTB per ora no**; più avanti rivedere gli stili delle mappe. Overpass: piano in 4 punti in `docs/piano-qualita.md` (server Overpass nostro scartato per ora, costi).
- **Mappe con i dettagli di Mapy (21/12/2026, proprietario):** confrontare bene con Mapy (anche icone differenziate) guardando le schermate delle due app, poi rigenerare le mappe. Fatto: release `mappe-2026-12-21`. Pubblicare nuove release di mappe richiede ancora il via libera, caso per caso.
- **Distribuzione (21/12/2026, decisione del proprietario):** niente Play Store per ora. L'app resta privata per lui e pochi amici: APK + aggiornamenti da GitHub (`publish-update.mjs`). In futuro forse un test interno di Play solo su invito.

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

- **Stile nostro (30/12/2026, proprietario):** «se un giorno pubblico l'app non deve essere uguale alle altre, usiamo le altre app per prendere le cose migliori». Dai confronti si prende come funziona una cosa, non colori e aspetto.

## Guida dell'app (tour) — pubblicata come 1.2.5 il 17/12/2026
- File: `components/AppTour.tsx`, oggetto `TOURS` con una guida per sezione: main, filters, list, layers, trails, offline, planner, card (scheda del punto), detail (scheda completa), weather, settings.
- La guida principale (13 passi) si apre da sola alla prima apertura, a mappa pronta. La guida di un menu parte la prima volta che lo apri, dopo la guida principale (effetto `sectionOpen` / `sectionKey` in `App.tsx`). Non parte mai mentre è aperto l'SOS.
- Bersaglio di un passo: `data-tour="..."` sull'elemento (search, list, offline, filters, trails, layers, sos, locate, weather-chip) oppure `text:Etichetta`, cioè il più piccolo pulsante o titolo visibile il cui testo comincia così. Il menu scorre da solo fino all'elemento. La scheda della guida sta sul lato opposto dello schermo rispetto all'elemento.
- Passi visti: localStorage `proexplorer_tour_seen_v1`. Chi ha già visto una guida, dopo un aggiornamento, vede solo i passi nuovi con l'etichetta «Novità».
- Impostazioni → «Guida completa»: rivede la principale e fa ripartire le guide dei menu (`resetSectionTours`). Sotto, un pulsante per ogni menu (`TOUR_SECTION_LABELS`, `openSectionGuide` in `App.tsx`): apre il menu e la sua guida; per scheda del punto, scheda completa e pianificatore la guida riparte alla prossima apertura (`forgetTourSection`).
- **REGOLA:** ogni nuova funzione visibile riceve un passo nella guida della sua sezione, con un id nuovo e `since` uguale alla versione che la pubblica.
- La guida è montata con `createPortal` su `document.body`: dentro l'app il riquadro risultava spostato.
- **Telefono:** dopo le prove lasciare in «Pro Explorer Test» l'ultima versione di prova. L'app vera segue solo le versioni pubblicate. Si pubblica senza chiedere, a lavoro finito e provato (decisione del 21/12/2026).

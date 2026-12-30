# Gruppo 5 – Un solo APK nuovo

Richieste 6, 17, 18, 20, 21, 25, 26, 28, 30 e 33 di `docs/richieste-27-12-2026.md`. Iniziato il 30/12/2026. Serve un APK nuovo perché cambia la cartella `android/`: farne **uno solo** per tutto il gruppo.

## Cosa vuole il proprietario

| N. | Richiesta | Parte nativa |
|---|---|---|
| 6 | Bassi consumi: spegnere tutto tranne la posizione (solo ciò che fa l'app; per il resto si apre il risparmio energetico di Android) | schermata di Android |
| 17 | Navigazione dei GPX e registrazione dell'attività | posizione in secondo piano |
| 18 | Avvisi meteo per la posizione attuale o i posti salvati (elenco del meteo, richiesta 13) | notifiche e lavoro in secondo piano |
| 20 | Notifiche sugli orologi: di solito ripetono quelle del telefono | da provare |
| 21 | Aggiornamenti solo con il Wi-Fi | tipo di rete |
| 25 | Navigazione visibile a schermo bloccato, configurabile | notifica fissa |
| 26 | Avviso fuori sentiero, con sensibilità configurabile | come 17 |
| 28 | Notifica quando il telefono è online o offline, configurabile | notifiche |
| 30 | Widget dell'app | widget Android |
| 33 | Aprire i GPX da Esplora file | `intent-filter` nel manifest |

## Punto di partenza (letto il 30/12/2026)

- Permessi in `android/app/src/main/AndroidManifest.xml`: rete, installazione, posizione ad app aperta, vibrazione. Mancano notifiche, posizione in secondo piano e servizio in primo piano.
- Codice nativo nostro: `MainActivity.java` e `LocationEnablerPlugin.java`.
- Posti del meteo: in `docs/gruppo-3-menu-profilo.md`, punto 13, c'è cosa aggiungere per le notifiche.

- Controllato il 30/12/2026: nel codice la posizione si segue solo ad app aperta (`startLocationWatch` in `App.tsx` si ferma quando l'app va in secondo piano). Il telefono di prova ha Android 13: per le notifiche serve il permesso `POST_NOTIFICATIONS`, chiesto solo quando si accende una funzione che le usa.

## Decisioni del proprietario (30/12/2026)

1. **Icona: G1 «Fedele»** (`docs/icona/proposta-G1.svg`, `proposte-g.png`): montagna verde scuro con la traccia arancione, ricavata dalla sua immagine. In piccolo ha molti dettagli: controllarla sul telefono alle dimensioni vere.
2. **Widget: meteo e pulsanti.** Meteo di un posto scelto, con l'ora dell'ultimo dato, e due pulsanti: apri mappa e registra. Durante un'uscita mostra tempo, distanza e dislivello.
3. **Avvisi meteo: solo pericoli, controllo ogni 3 ore.** Temporali, pioggia o neve forte, vento forte e gelo nelle prossime 24 ore. Si accendono o spengono per ogni posto salvato. Per la posizione si usa l'ultima vista dall'app, così non serve il permesso di seguire sempre il telefono.
4. **Batteria: scelta nelle Impostazioni**, tre modalità: «Giornata intera» (già scelta, obiettivo 10-12 ore con riserva, un punto ogni pochi secondi), «Massima precisione» (un punto al secondo), «Due giorni» (punti più radi). Sono obiettivi: il consumo vero va misurato sul telefono.
5. **Dati durante l'uscita: «Tutto»** (con la regola delle tre misure). Tempo, distanza, salita, quota, tempo in movimento, velocità di salita e discesa, passi, pressione dell'aria, pendenza del tratto, velocità massima, ora del tramonto. Se segue un GPX: km e salita che mancano, ora d'arrivo stimata.
6. **Notifica a schermo bloccato: «Completa»**, configurabile. Tempo, distanza e salita; se segue un GPX quanto manca e quanto è lontano dalla traccia. Pulsanti Pausa e Ferma.
7. **Fuori sentiero: «Normale»**, oltre 50 m per circa 20 secondi, con vibrazione e suono, e di nuovo al rientro. Nelle Impostazioni anche 30 m e 100 m.
8. **Pulsante per registrare: nel menu Percorsi**, in cima accanto a «Pianifica». Mentre registra, una barra piccola con tempo e distanza; nessun pulsante nuovo sulla mappa.

Il telefono di prova ha GPS, barometro e contapassi. Su un telefono senza barometro o contapassi quelle voci non si mostrano.

## Decisioni per il passo 3 (proprietario, 30/12/2026)

- **Avvisi meteo:** «tutto, ma lo vorrei configurare». Otto pericoli, ognuno con il suo interruttore: temporali, pioggia forte, neve, raffiche, primo gelo, pioggia che gela, nebbia, freddo percepito. Soglie e misura di un anno in `docs/info-disponibili.md`.
- **Rete presente o assente:** solo durante l'uscita, **spento di partenza**; si accende nelle Impostazioni.

## Piano a passi

Un passo alla volta, con l'app di prova; l'APK si pubblica una volta sola, alla fine.

| Passo | Richieste | Cosa | Stato |
|---|---|---|---|
| 1 | 33, 21 | Aprire i GPX da Esplora file; aggiornamenti solo con il Wi-Fi | **fatto e provato il 30/12/2026**, non ancora pubblicato |
| 2 | 17, 25, 26 | Registrazione e navigazione con lo stesso servizio di posizione, notifica a schermo bloccato, avviso fuori sentiero | **fatto e provato il 30/12/2026**, anche a schermo spento; manca una camminata vera |
| 3 | 18, 28, 20 | Avvisi meteo, avviso di rete presente o assente, prova con l'orologio | **fatto e provato il 30/12/2026** tranne l'orologio |
| 4 | 6, 30, icona | Bassi consumi, widget, icona G1 | **fatto e provato il 30/12/2026** |
| 5 | tutte | Tutti gli scenari, APK 1.1.8, documenti, pubblicazione | **fatto il 30/12/2026**: 72 scenari passati con la versione compressa, tracce vere in modalità aereo, novità nascoste con l'APK vecchio |

## Passo 1, com'è fatto (30/12/2026)

- **GPX da Esplora file (33):** `intent-filter` nel manifest, `GpxOpenPlugin.java` copia il file nella cache e avvisa la pagina, `services/gpxOpen.ts` lo legge, `App.tsx` chiude i pannelli e lo carica con lo stesso codice di «Carica GPX» (`loadGpxFile`). Aspetta che le tracce salvate siano rilette, se no verrebbe sostituito da quelle.
- Sul telefono molti GPX hanno il tipo generico `application/octet-stream`: per questo Pro Explorer compare anche per altri file generici. Il plugin guarda dentro il file; se non è un GPX l'app lo dice.
- **Solo Wi-Fi (21):** acceso di partenza, interruttore in Impostazioni › Informazioni. Sui dati l'app controlla ma non scarica; «Cerca aggiornamenti» propone «Scarica ora». Il tipo di rete lo dà già la pagina (`navigator.connection.type`), senza codice nativo.
- **Prove:** `tests/aggiornamenti.test.ts`, `tests/gpxDaFuori.test.ts`, scenario `gpx-da-fuori` (app chiusa, app aperta sulle Impostazioni, file che non è un GPX, tracce già salvate, nessun doppione dopo il riavvio). Provato anche a mano da Esplora file di Samsung, ad app chiusa e in modalità aereo vera: il percorso si apre.
- **Da vedere solo sull'app vera:** l'avviso «si scarica da sola con il Wi-Fi» con il pulsante «Scarica ora». Nell'app di prova gli aggiornamenti sono spenti: è provata la logica, non la schermata.

## Passo 2, com'è fatto (30/12/2026)

- **Chi fa cosa:** `RecorderService.java` (Android) prende i punti, scrive ogni punto su file, tiene la notifica e avvisa fuori percorso, anche con la pagina chiusa. `RecorderPlugin.java` prende i comandi della pagina. `Recording`, `TrackMath` e `RouteFollower` fanno i conti, senza Android dentro. Nella pagina: `services/recorder.ts`, `hooks/useRecorder.ts`, `components/RecordCard.tsx`, `components/RecordSettings.tsx`.
- **App chiusa a metà:** riaprendola l'uscita riprende dai file. L'originale si cancella solo quando la traccia salvata è stata riletta dalla memoria del telefono.
- **Pulsanti:** «Registra l'uscita» nel menu Percorsi, «Segui e registra» nella scheda di una traccia. Seguire vuol dire anche registrare: senza il servizio acceso l'avviso non funzionerebbe a schermo spento. Con un APK vecchio i pulsanti non compaiono.
- **Quote:** in diretta quella del punto viene dal rilievo; salita e discesa dal barometro. Nella traccia salvata le differenze sono del barometro e l'altezza del rilievo.
- **Telefono fermo:** il GPS in casa si sposta anche di 30 m, più della precisione che dichiara, ma la velocità misurata resta 0. Prima contava 15–44 m in 45 secondi, ora 0 (`minStep` in `TrackMath.java`, prove `fermoMentreIlGpsBalla` e `pianissimoSiContaLoStesso`).
- **Dopo una pausa** la linea sulla mappa si interrompe, ma nella traccia salvata i due pezzi sono uniti da una linea dritta: il formato delle tracce dell'app ha una linea sola.
- **«Mancano»** vale nel verso del percorso, dalla partenza all'arrivo.
- **Prove:** 23 prove Java (`gradlew testDebugUnitTest --tests 'it.mountpro.explorer.*'`), `tests/registrazione.test.ts`, scenario `registrazione`. GPS vero in modalità aereo con l'app in secondo piano: riceve la posizione ogni secondo.
- **Schermo spento (GPS vero, telefono bloccato):** dopo 65 secondi l'ultima posizione aveva 2 secondi; il telefono fermo ha contato 0 metri in 7 minuti.

## Passo 3, com'è fatto (30/12/2026)

- **Avvisi meteo (18):** `WeatherWatchJob.java` si fa svegliare da Android ogni 3 ore, solo con la rete, anche dopo aver riacceso il telefono. Chiede tutti i posti con una richiesta sola; `WeatherRisk.java` trova i pericoli e scrive le frasi. Senza posti accesi non c'è nessun controllo pianificato.
- **Dove si accende:** nel meteo, sotto il nome di un posto salvato, e in Impostazioni › Avvisi meteo, con gli otto pericoli, «Vicino a te» e l'esito dell'ultimo controllo.
- **Niente doppioni:** lo stesso pericolo non suona di nuovo se comincia entro 6 ore dalla fine di quello già segnalato. Dalle 22 alle 6 la notifica arriva senza suono.
- **Vicino a te:** ultima posizione vista dall'app, arrotondata a un centesimo di grado; nessun permesso «sempre».
- **Offline forzato** mette in pausa anche gli avvisi: l'app promette di non usare la rete.
- **Rete assente o tornata (28):** `NetworkWatch.java`, solo durante l'uscita, dopo un minuto di conferma. Si guarda a ogni punto GPS: a schermo spento i timer si fermano.
- **Prove:** `WeatherRiskTest`, `NetworkWatchTest`, `tests/avvisiMeteo.test.ts`, scenario `avvisi-meteo`. A mano: controllo vero di Canazei scaricato da Android; «Rete assente» con la modalità aereo vera dopo 65 secondi.

## Decisioni per il passo 4 (30/12/2026)

- **Widget:** misura «Completa»: temperatura, cielo, minima e massima, pioggia, raffiche, tramonto e pericolo meteo. Il proprietario: «per ora va bene questo, ma in futuro ne faremo altri, anche configurabili». Ogni widget nuovo avrà la sua classe come `HomeWidget.java`; le scelte stanno in Impostazioni › Widget.
- **Icona dell'app di prova:** cielo blu notte. Lo sfondo arancione non gli piaceva; nell'app vera il cielo è scuro.

## Passo 4, com'è fatto (30/12/2026)

- **Bassi consumi (6):** `withLowPower` in `services/settingsService.ts` dà le scelte come valgono davvero, senza cambiare quelle salvate: rete dell'app spenta, un punto ogni 20 secondi, avvisi e meteo del widget in pausa. Si spengono anche bussola e 3D. Un pulsante apre il risparmio energetico di Android.
- **Widget (30):** `HomeWidget.java` lo disegna, `WidgetJob.java` scarica la previsione una volta l'ora, solo se il widget c'è. `WidgetWeather.java` ricava dalla previsione salvata il meteo dell'ora presente, così resta giusto anche senza rete, per circa due giorni. Durante l'uscita si ridisegna al massimo ogni 15 secondi e solo a schermo acceso; il tempo scorre da solo.
- **Tocchi del widget:** evento «widgetTap», gestito in `App.tsx` dopo aver chiuso i pannelli aperti. Con un disegno in corso «Mappa» apre l'app e basta.
- **Icona G1:** adattiva, con la versione a un colore per le icone a tema. Tolte le immagini fisse di Capacitor: da Android 8 non si usano.
- **Comandi delle prove** (`feed`, `look`): valgono solo in «Pro Explorer Test», anche nella variante compressa. `look` disegna il widget dentro l'app, senza toccare la schermata principale di chi usa il telefono.
- **Prove:** `WidgetWeatherTest`, `tests/widget.test.ts`, `tests/bassiConsumi.test.ts`, scenari `widget` e `bassi-consumi`. `npm run verifica` ora lancia anche le prove Java.

## Non ancora provato

- Una camminata vera: distanza, salita, avviso fuori percorso, consumo della batteria nelle tre modalità.
- Notifiche sull'orologio (20).
- Widget messo davvero sulla schermata principale: provato disegnandolo dentro l'app.

## Rete dell'app a schermo spento (misurato il 30/12/2026)

- **Prima prova, blocco attivo:** mappa da 67 MB nell'app di prova, schermo spento dopo 8 MB. Per 80 secondi nessun dato («Failed to connect to server»); allo sblocco è ripartita da sola e il file è identico. In quel momento `dumpsys netpolicy` dava `blocked=BATTERY_SAVER` per l'app vera, in secondo piano.
- **Seconda prova, stessa mattina:** nessun blocco. A schermo spento 9 richieste su 9 riuscite senza permesso (35 s) e 8 su 8 con il permesso (altri 32 s). Con l'app dietro alla schermata iniziale, APK scaricato e avvisi meteo controllati in tutti e due i casi.
- **Che cosa è cambiato in mezzo: non si sa.** Il proprietario ha controllato: non aveva toccato niente. Il risparmio energetico risultava acceso in tutte e due le prove (`low_power` 1), ma nella seconda `Restrict power: false`. Quindi il blocco può comparire e sparire da solo: i download non devono dipendere dalla pagina aperta.
- **Quindi:** il risparmio acceso non basta da solo a dire che la rete si ferma. Per questo l'avviso nell'app dice «può fermarsi».
- **Non provato:** che il permesso «batteria senza restrizioni» sblocchi la rete quando il blocco c'è. Il blocco non si è più ripresentato.
- **Superato con la 1.9.39 (APK 1.1.10):** mappe e APK li scarica un servizio di Android. Quasi 1 GB a schermo spento con il risparmio acceso e senza permesso (`docs/gruppo-7-download-e-mappe.md`). Restano legati al blocco solo avvisi meteo e widget.

## Permessi al primo avvio e avviso nei download (richiesta del proprietario, 30/12/2026)

- **Primo avvio:** finestra «Permessi di Pro Explorer» prima di novità e guida, una volta sola e solo se manca qualcosa: posizione, notifiche, attività fisica, batteria senza restrizioni. «Consenti tutto» fa le domande di Android una dopo l'altra; «Più tardi» e si usa l'app lo stesso.
- **Impostazioni › Permessi:** stesso elenco, più la pagina di Android.
- **Avviso** in Avvisi meteo e Widget (con l'APK vecchio anche in Mappe offline e aggiornamento dell'APK): compare solo con il risparmio acceso e senza il permesso batteria. Pulsanti «Togli le restrizioni» e «Spegni il risparmio».
- **Codice:** `AppPermissionsPlugin.java`, `services/appPermissions.ts`, `hooks/usePermissions.ts`, `components/PermissionList.tsx`. Prove: `tests/permessi.test.ts`, scenario `permessi`.

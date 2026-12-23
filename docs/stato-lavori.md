# Stato dei lavori (per ripartire in una chat nuova)

Aggiornato: 23 dicembre 2026. Leggere questo file prima di iniziare. Va aggiornato dopo ogni passo, così una chat nuova non perde il contesto. Ordine: stato attuale, poi regole e comandi, poi decisioni, piani e storia.

## Stato attuale

- **Radar con le ore previste (23/12/2026, pubblicato con la 1.7.0):** dopo «Adesso» circa 5 ore di pioggia e neve previste nel Nord-Est, dal modello francese AROME. Fonte, motivi e limiti in `docs/radar-previsione.md`; codice in `hooks/useRadar.ts`, `services/rainForecast.ts`, `components/WeatherMapStrip.tsx`, `scripts/pioggia/`. Automatismo `.github/workflows/pioggia.yml` acceso col sì del proprietario (due avvii l'ora, release `pioggia`); primo giro riuscito in 72 s, file vero letto sul telefono in meno di 2 s. Senza quel file la barra dice «Previsione non disponibile». Da verificare in un giorno di pioggia vera. Verifica completa e 9 scenari passati; una revisione ha trovato 4 difetti prima della pubblicazione (ore scadute mostrate come «adesso», copia salvata ignorata, ora scelta persa agli aggiornamenti, celle spostate di mezzo chilometro), corretti con prove in `tests/radar.test.ts`.
- **Webcam (22/12/2026, nell'app vera dalla 1.3.0):** richiesta del proprietario («aggiungi le webcam che funzionano»). Interruttore «Webcam» nel pannello Mappe, per tutte e quattro le mappe; un tocco sull'icona apre foto, luogo, quota, ora dello scatto e link al sito. Icona piena: foto nell'app; bianca: si apre solo il sito (Panomax, feratel e altri vietano il riuso). Circa 800 webcam, metà con foto; elenco rifatto ogni giorno dal flusso «Webcam» nella release `webcam`. Fonti, regole e limiti in `scripts/webcam/README.md`; codice in `services/webcams.ts` e `components/WebcamCard.tsx`. Android 13 non riconosce il certificato delle webcam stradali trentine: la correzione (`android/app/src/main/res/xml/network_security_config.xml`) è nell'APK 1.1.7, perché non passa con gli aggiornamenti web.
- **Ricerca che si bloccava (1.2.42, 22/12/2026):** segnalato dal proprietario («prende solo la prima lettera», su entrambe le app). Difetto 66: il controllo dei doppioni confrontava ogni risultato con tutti gli altri; «ma» fermava la pagina 4 s, «fon» oltre 90 s. Ora la ricerca tra i punti dell'app sta in `services/localSearch.ts`, con test sui 25.690 punti veri (`tests/ricercaLocale.test.ts`); risultati identici a prima. Lo scenario `ricerca` scrive una lettera alla volta: scrivere la parola tutta insieme nascondeva il difetto.
- **Versione:** web 1.7.0 (radar con le ore previste; dalla 1.6.3 novità dopo l'aggiornamento e registro in Informazioni; goccia grande, gruppi divisi per tipo e colore; dalla 1.6.0 scheda in basso per tutti i punti, aspetto uguale, contrasto), 23/12/2026, e APK 1.1.7 (versionCode 9, certificato per le webcam trentine), 22/12/2026. La 1.3.2 ha tolto il menu Mappe vecchio. La 1.3.0 ha portato il menu Mappe nuovo a tutti. L'APK 1.1.7 è installato sul telefono del proprietario. Ultima versione pubblicata: `.../releases/latest/download/update.json`. L'APK compresso ha passato tutti i 23 scenari su Android 13; firma uguale alla 1.1.6, quindi si installa sopra e i dati restano. Mappa Montagna: release `mappe-2026-12-22` (320 MB, con scialpinismo completo e ciaspole; rilievo e rete sentieri restano su `mappe-2026-12-16`). Il proprietario ha scaricato la mappa nuova (22/12/2026).
- **Fatto di recente (21/12/2026):** ricerca riparata e provata da utente sul telefono (difetti 28, 37, 40–56 in `docs/problemi-minori.md`); rilievo 3D nella mappa principale (1.2.15); aggiornamenti controllati a ogni apertura, avviso «Riavvia ora», pulsante «Cerca aggiornamenti» in Profilo → Informazioni; crediti OSM spostati in «Mappa e Livelli»; strumenti di prova sul telefono salvati in `scripts/test-telefono/` (vedi README lì); confronto icone con Mapy e mappa rigenerata con panchine, alberghi, bagni, croci, chiesette, antenne, bacheche, telefoni SOS e ristorante/bar/caffè distinti (difetto 59, sezione in fondo a `docs/studio-app.md`). Le mappe si pubblicano con `node scripts/publish-map.mjs mappe-AAAA-MM-GG <file>` (release non «latest»), poi indirizzo e dimensione in `services/appShared.ts`.
- **Scala delle distanze stile Mapy (1.2.26):** il proprietario per «barra di stato dello zoom» intendeva la scala, non i pulsanti (chiarito il 21/12/2026). Ora la scala è un righello a due tratti (bianco e scuro) con «0 – metà – totale» sopra, senza riquadro, in basso a sinistra sotto il meteo, col fondo allineato all'ultimo pulsante a destra (`components/ScaleBar.tsx`, al posto dello ScaleControl di MapLibre). La barra ▲▼ della 1.2.24–1.2.25 è stata tolta: tornati + e − (scelta del proprietario).
- **Ricerca compatta (1.2.27):** difetto 57 fatto, righe stile Mapy in `components/SearchOverlay.tsx`; con la tastiera aperta 6 righe (prima 2–3). Il pulsante tondo della mappa copre in parte il «+» della sesta riga.
- **Stazioni e laghi (1.2.28–1.2.30):** nomi delle stazioni degli impianti da zoom app 15 (prima 17), in grassetto. Laghi e laghetti con nome: nuova voce in `maps-build/montagna.yml` (tipo `lake`, punto dentro il lago), livello `poi-lake` (tondo blu con onde bianche e nome in corsivo blu, da zoom app 14), pressione lunga mostra «Lago». Provato sul telefono al Lago di Fedaia. Mappa pubblicata con il via libera del proprietario sulla release `mappe-2026-12-21-laghi` (1.2.30): chi ha la mappa vecchia vede l avviso «Mappa aggiornata disponibile».
- **Difetto 60 (1.2.31):** la X della ricerca ora toglie dalla mappa i punti rossi dei risultati.
- **Overpass più robusto (1.2.32):** punto 3 del piano Overpass fatto (vedi `docs/piano-qualita.md`). Anche i punti 1 (file dei punti nell'app) e 2 (ricerca senza Overpass) sono fatti: vedi sotto.
- **Offline e online (21/12/2026, sera):** il proprietario ha approvato la ricerca offline e ha deciso di **togliere Overpass dalla ricerca**. Divisione tra ciò che è sempre offline e ciò che è online, con il piano passo per passo, in `docs/offline-online.md` (approvato e fatto con la 1.2.33 e la 1.2.34).
- **Ricerca offline (1.2.33, 21/12/2026):** pubblicata e provata nel browser e sul telefono (rete assente simulata dentro l'app); Overpass tolto dalla ricerca. Elenco di 110.311 nomi (4,7 MB) in `public/data/nomi-nordest.json`, creato da `scripts/build-names.mjs` e letto da `services/nameIndex.ts`. Dettagli in `docs/offline-online.md`. Sul telefono le prime righe arrivano in 0,5–0,7 s (240 ms sono l'attesa dopo la digitazione). **Restano:** una prova in modalità aereo vera (è un'impostazione di sistema, la attiva il proprietario) e il confronto con Mapy.
- **Meteo e valanghe senza rete (1.2.34, 21/12/2026):** approvato dal proprietario («Sì, salvali»). Provato nel browser e sul telefono (senza rete simulata, anche 20 ore dopo con bollettino scaduto). Regole in `docs/offline-online.md`, sezione «Meteo e valanghe salvati».
- **Satellite unico (1.2.35, 21/12/2026):** il proprietario ha confermato tre mappe (Montagna, Satellite, Invernale) e l'elenco «Cosa mostrare» (`docs/stili-mappe.md`). Fatto il Satellite: foto con sopra i nostri sentieri, punti, strade, nomi, impianti e curve, ognuno con il suo interruttore; «Ibrida» tolta. Dove la foto manca si vede il fondo di Montagna. Provato nel browser e sul telefono.
- **App di prova (21/12/2026, richiesta del proprietario):** «Pro Explorer Test», icona arancione, installata accanto all'app vera. Le prove sul telefono non richiedono più la pubblicazione. Vedi «Come si prova sul telefono».
- **OpenSnowMap tolto (1.2.40, 22/12/2026):** piste, scialpinismo e ciaspole vengono solo dai nostri dati, nella mappa Invernale. «Modalità Scialpinismo» accende Invernale, scialpinismo, curve e pendenze.
- **Nuovo menu mappe, neve e scialpinismo (22/12/2026): acceso per tutti dalla 1.3.0. Il proprietario lo ha provato e approvato («va bene il nuovo menu»).** Quattro mappe in un pannello dal basso, neve disegnata sulla foto con bosco, ombre e pareti, foto Sentinel-2 a 10 m, 308 itinerari. Gli itinerari di scialpinismo sono in `components/dati/scialp.json` (in git) ed entrano nella compilazione insieme al menu. I dati della neve si aggiornano da soli ogni notte su GitHub (`.github/workflows/neve.yml`, a mano `node scripts/neve/avvia.mjs`) e finiscono nella release `neve`. Dettagli: `docs/prova-neve.md` (sezioni 6–8), `scripts/neve/README.md`, `docs/stili-mappe.md`.
  - Provato sul telefono il 22/12/2026: dati veri dalla release, 60 fotogrammi al secondo a zoom 13 e 15, 3D, foto Sentinel-2, pendenze, salvataggio (27 MB in 11 s), neve salvata visibile con la rete tolta alla pagina; 9 scenari su 9 (`avvio mappa-offline indietro invernale filtri mappa-incompleta centro-mappe annulla-download tocchi-veloci`).
  - Isolinee: sulla neve satellite erano bianche e coperte dalla neve, insieme a pendenze ed esposizione. Ora la neve sta sotto e le curve sono blu scuro con bordo chiaro. Anche nella mappa Invernale pubblicata sono più marcate (1.2.41).
- **Da qui si riparte (23/12/2026, dopo la 1.6.3).** Lavori aperti, in ordine consigliato; dettagli nelle «Richieste aperte del proprietario»:
  1. Grafica, punto 5 di `docs/analisi-grafica.md`: schermate deboli, una alla volta. Prima la scheda completa del punto (`components/PoiDetailPanel.tsx`), poi Meteo, Lista e Filtri. Insieme conviene alzare i testi ancora sotto i 12 punti.
  2. Icona dell'app: in corso in un'altra chat (sezione «Icona dell'app»).
  3. Pianificatore: **rimandato dal proprietario** (23/12/2026), lavoro lungo e complesso. Non iniziarlo se non lo chiede lui.
  4. Controllo professionale di tutto il codice: per ultimo, ad app pronta.
  - Da provare dal proprietario all'aperto, con il sole: Impostazioni → Mappa → «Contrasto alto» (di partenza è spento; se lo preferisce, si può accendere per tutti).
  - Da provare dal proprietario: «Casa» col pulsante della posizione, mentre è a casa (con la 1.5.0, non provato nelle prove automatiche).
- **Passi precedenti (22/12/2026):** il proprietario prova la ricerca in modalità aereo vera, con la 1.2.42. Pulsante 3D sulla mappa, voci di «Cosa mostrare» a tocco in due colonne e miniature vere: fatti e provati sul telefono il 22/12/2026 in «Pro Explorer Test» (`docs/stili-mappe.md`, «Nuovo menu delle mappe»); il proprietario le ha approvate. Il 22/12/2026 ha chiesto anche: bussola a sinistra sopra il meteo, menu di nuovo al 74%, webcam doppie e punto viola dopo la ricerca (fatti, difetti 68-70 in `docs/problemi-minori.md`). Le webcam doppie spariscono con l'elenco del giorno dopo (GitHub, in tarda mattina).
- **Regola del 22/12/2026 (richiesta del proprietario):** ogni difetto corretto riceve una prova automatica che fallisce con il difetto e passa con la correzione, più la riga in `docs/problemi-minori.md` con il nome della prova.
- Avviso se GitHub sospende il calcolo della neve: fatto (`docs/prova-neve.md`, ultima sezione). Il menu vecchio (`LayersMenu`, passi vecchi della guida, interruttore `NEVE_PROVA`) è stato tolto nella 1.3.2, dopo il sì del proprietario (22/12/2026); se serve si ritrova nel commit della 1.3.1. Guida del menu nuovo e itinerari inclusi: fatti e provati sul telefono il 22/12/2026 (scenario `guida`, `tests/guida.test.ts`, `tests/scialpinismo.test.ts`). Difetti aperti in `docs/problemi-minori.md`.
- **Lavoro notturno (21–22/12/2026): concluso.** Esito e decisioni da prendere in `docs/rapporto-notte.md`.
- **Mappa Invernale (1.2.37, 22/12/2026):** approvata dal proprietario, unita in `main` e pubblicata. Piste, fondo e scialpinismo dai nostri dati, anche senza rete, con l'elenco «Cosa mostrare». Com'è fatta: «Passo 2» in `docs/stili-mappe.md`.
- **GPX rovinati (1.2.38, 22/12/2026):** il proprietario ha dato il permesso di correggere il lettore GPX bloccato in `App.tsx`. File tagliati, quote non numeriche e punti senza posizione non falsano più la traccia e danno un avviso. Dal 22/12/2026 le parti `[LOCKED FEATURE]` di `App.tsx` si possono modificare senza chiedere, con cambi piccoli e provati (`npm run verifica`, scenari sul telefono).
- **1.2.36 (22/12/2026):** «Annulla» ferma subito il download, avviso «Mappa danneggiata sul telefono», radar solo con immagini vere, quote e nomi più leggibili, tolti i vecchi pacchetti di mappe. Comando `npm run verifica` (tipi, test, build) da lanciare prima di pubblicare; prove sul telefono con `scripts/test-telefono/scenari.mjs`. In `App.tsx` restano funzioni non più raggiungibili dei vecchi pacchetti (`startOfflinePackageDownload`, `downloadMapArea`, `CustomAreaPicker`): da togliere in un lavoro a parte.
- **Richieste aperte del proprietario:**
  - Percorsi MTB: per ora no.
  - Overpass inaffidabile (1 successo su 8): tolto dalla ricerca (1.2.33) e reso più robusto (1.2.32). Rifugi, bivacchi, fontane, picnic e panorami sono già nell'app (`public/data/poi-nordest.json`). Overpass resta solo per i punti fuori zona e per l'analisi del fondo delle tracce. Niente server nostro per ora.
  - Filtro del telefono del proprietario: solo «Punto Panoramico», quota 493–4292 m; forse acceso dal difetto 40, chiesto a lui.
  - Da osservare: difetto 58 (primo tocco su «Riavvia ora» a vuoto), mitigato in 1.2.22 con un secondo tentativo automatico.
  - Profilo utente (richieste del 22 e 23/12/2026): **fatto, 1.4.0**. «Casa» nel profilo: dalla 1.5.0 si parte dal paese (cercato solo nell'elenco dentro l'app, niente in rete) e si mette il mirino sull'edificio; sulla mappa appare l'icona. Filtro «Distanza da casa» (10, 25, 50, 100 km in linea d'aria). La casa sta in `mountpro_home_v1` (`services/homePlace.ts`): solo sul telefono, mai nel backup. Prove: `tests/casa.test.ts`, scenario `casa`.
  - Pulsanti che spariscono (segnalazione del 23/12/2026): **fatto, 1.5.0**. Restano sempre, anche nel disegno. Regole nuove in `docs/regole-interazione.md`, prova: scenario `pulsanti`.
  - Analisi della grafica e dell'interfaccia (richiesta del 22/12/2026): **analisi fatta il 23/12/2026 in `docs/analisi-grafica.md`. Fatti lo stesso giorno i punti 1, 2 e 7 (difetti 73–78): dati che ingannano, profilo altimetrico unico (aspetto del visualizzatore GPX, soglie 10/20/30%), barra di scorrimento. Fatti con la 1.6.0 il punto 3 (elementi uguali) e il contrasto. Prossimo: punto 5 (schermate deboli).** Obiettivo: l'app deve risultare moderna e professionale, non caotica. Ordine proposto, con i plugin già installati: `design:design-critique` sulle schermate principali di «Pro Explorer Test» (mappa, menu mappe, ricerca, scheda del punto, meteo, profilo), confrontate con Mapy; `design:design-system` per uniformare colori, spazi, icone e pulsanti; `design:accessibility-review` per la leggibilità al sole e con i guanti; `frontend-design:frontend-design` per ridisegnare solo le schermate deboli, una alla volta. Prima solo analisi, senza cambiare codice: problemi in ordine di importanza in `docs/analisi-grafica.md`, poi sceglie il proprietario. Leggere prima `docs/regole-interazione.md`.
  - Segnale per operatore e livello «Copertura del telefono» (richieste del 23/12/2026): **fatti, 1.4.0**. Resta possibile, con un APK nuovo, misurare il segnale vero durante una camminata (`docs/stima-segnale.md`).
  - Pianificatore del percorso (planner) da controllare nel dettaglio (richiesta del 23/12/2026): **rimandato dal proprietario lo stesso giorno, è complesso e lungo; si riprende solo quando lo chiede lui.** Secondo il proprietario ora non funziona molto bene. Da fare: provarlo tutto sul telefono (disegno, tappe, calcolo sui sentieri, tempi, anello e inversione, analisi, esportazione GPX), registrare i difetti in `docs/problemi-minori.md`.
    - Problemi visti dal proprietario (23/12/2026), da riprodurre: (1) ~~durante il disegno il tocco singolo aggiunge un punto, quindi non si possono far riapparire i pulsanti nascosti~~ **fatto, 1.5.0**; (2) ~~se si cerca un luogo da aggiungere, il menu del planner copre la ricerca~~ **fatto, 1.5.0**; (3) riordinare le tappe è poco pratico; (4) invertendo la direzione le tappe si mescolano da sole; (5) dopo la seconda tappa la barra di disegno cresce e il mirino si sposta (visto durante le prove).
    - Prima di riprogettarlo: analizzare a fondo il pianificatore di Komoot, che per il proprietario funziona bene (aggiungere, spostare, riordinare e togliere tappe, inversione, ricerca durante la pianificazione, pulsanti e gesti sulla mappa). Salvare l'analisi in `docs/`.
  - Popup dei punti sulla mappa (richiesta del 23/12/2026): **fatto, 1.6.0**. Scelta del proprietario: niente fumetto, scheda in basso uguale per tutti i punti, con il segnale della sola rete del profilo. Prova: scenario `scheda`.
  - Goccia per ogni punto scelto, anche non filtrato (richiesta del 23/12/2026): **fatto, 1.6.1**; dalla 1.6.2 l'icona piccola sotto sparisce. Si aprono tenendo premuto: il tocco singolo non lo vuole. Prova: scenario `goccia`.
  - Gruppi di punti divisi per tipo, col colore del filtro (richiesta del 23/12/2026): **fatto, 1.6.2**. Prova: scenario `gruppi`.
  - Cosa cambia dopo un aggiornamento (richiesta del 23/12/2026, l'app ce l'ha anche un amico): **fatto, 1.6.3**. Finestra «Novità» una volta sola, elenco di tutte le versioni in Impostazioni, Informazioni. Prova: scenario `novita`, `tests/novita.test.ts`.
  - Più contrasto nell'interfaccia (richiesta del 23/12/2026): **fatto, 1.6.0**, base 4,5 per tutti e «Contrasto alto» in Impostazioni → Mappa. Resta la prova del proprietario all'aperto. Prova: `tests/contrasto.test.ts`.
  - Radar meteo: **fatto con la 1.7.0**, vedi «Stato attuale» (richiesta del 23/12/2026): **più importante: ora si ferma ad «Adesso», deve andare anche qualche ora in avanti.** Spunti indicati dal proprietario: 3B Meteo, Meteoblue, The Weather Channel; per dati affidabili probabilmente Meteo Aeronautica. Sono tutte sul suo telefono e si possono aprire per confronto, senza cambiare i suoi dati. Da fare prima del codice: guardare come mostrano passato e previsione, e cercare una fonte di previsione usabile (copertura delle Alpi, ore in avanti, licenza, costo). Oggi le immagini vengono da RainViewer: verificare se offre ancora la previsione. Nella barra distinguere bene il misurato (radar) dal previsto (stima). Codice: `components/WeatherMapStrip.tsx` (barra), `services/mainMap.ts` (livello sulla mappa); prova: scenario `radar`.
  - Più avanti: armadio virtuale (richiesta del 23/12/2026): elenco della propria attrezzatura e una lista per ogni attività (per esempio escursione, bivacco, scialpinismo). Modello indicato dal proprietario: https://baseweight.live/, da analizzare prima di progettare (non ancora guardato).
  - A app pronta, come ultimo lavoro (richiesta del 23/12/2026): controllo professionale di tutto il codice. Comprende ricerca di errori e sicurezza, ottimizzazione (velocità, memoria: difetto 64), compattazione (codice doppio o non usato, `App.tsx` da dividere in parti), commenti chiari per trovare facilmente i difetti. Il comportamento dell'app non deve cambiare: tutte le prove prima e dopo, a piccoli passi.
  - Idea a lungo termine, solo nota (22/12/2026): un'app sola al posto di tutte, con modalità separate, anche per l'arrampicata. Non iniziarla senza una sua richiesta; vedi `docs/scheda-prodotto.md`.
  - «Basta nuove funzioni»: chiudere con correzioni e consolidamento, poi piano lungo di test (`docs/piano-qualita.md`).
- **Distribuzione:** niente Play Store per ora (decisione del 21/12/2026, vedi «Decisioni prese»).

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

- Non scrivere mai il PIN o le password del telefono: chiedere al proprietario di sbloccarlo.
- Non descrivere la posizione del proprietario da schermate o log: niente coordinate né nomi di luoghi visti sulla mappa del telefono o nelle altre app.
  - Canazei e Pordoi si possono usare: è l'area scelta per le prove.
- Non citare nomi di cartelle, app personali o contatti visti sul telefono.
- Non toccare i dati del proprietario nelle altre app. Non cambiare le impostazioni di sistema del telefono (unica eccezione: schermo sempre acceso, sotto).
- **Telefono attivo durante il lavoro (richiesta del proprietario, 21/12/2026):** a inizio lavori leggere il valore attuale (`adb shell settings get global stay_on_while_plugged_in`, valore normale `0`) e tenere lo schermo acceso col cavo: `adb shell svc power stayon usb`. A fine lavori rimetterlo com'era: `adb shell settings put global stay_on_while_plugged_in <valore letto>` (di solito `0`). Il timeout schermo resta `60000` e non si tocca. Se il telefono è bloccato, chiedere al proprietario di sbloccarlo.
- Non premere «Chiama 112». Non confermare mai l'installazione di un APK al posto del proprietario. Non mandare nulla con «Condividi».
- Le chiavi di firma non vanno mai mostrate né salvate nel repository: `android/pro-explorer.keystore`, `android/keystore.properties`, `keys/live-update-private.pem`.
- Il token GitHub si usa solo con `git credential fill` dentro uno script, senza stamparlo.
- Pubblicare gli aggiornamenti dell'app (`publish-update.mjs`, commit, push) è approvato una volta per tutte dal 21/12/2026: farlo subito dopo modifiche e test. Altre pubblicazioni (nuove release di mappe, file diversi) richiedono il via libera. Già approvati: lo script `publish-update.mjs`, i file delle mappe sulle release `mappe-2026-12-16`, `mappe-2026-12-17` e `mappe-2026-12-21-laghi`.

## Pubblicare un aggiornamento

1. Aumentare `version` in `package.json` e scrivere la voce in cima a `services/changelog.json`: `nuovo`, `migliorato` o `corretto`, frasi semplici e senza parole tecniche. L'app la mostra dopo l'aggiornamento e in Informazioni; senza, test e pubblicazione si fermano.
2. `npm run build`.
3. `node scripts/publish-update.mjs` (la nota è la voce del registro).
4. Commit in italiano e `git push` su `main`. Regola del proprietario (21/12/2026): «pubblica» vuol dire tutti questi passi insieme, senza chiedere ogni comando.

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
- **Dopo ogni pubblicazione** il telefono scarica e attiva da solo il pacchetto nuovo: le build di prova installate dopo non girano finché non si fa `CapacitorUpdater.reset()` (successo il 21/12/2026: prove fatte per sbaglio sul codice pubblicato). Controllare sempre `CapacitorUpdater.current()` prima di provare.
- Attenzione: il telefono usa il pacchetto web scaricato (aggiornamento automatico, dal 17/12/2026 la 1.2.2), non quello dell'APK appena installato. Per provare la build: `Capacitor.Plugins.CapacitorUpdater.reset()` via CDP; finita la prova, rimettere il pacchetto con `CapacitorUpdater.set({id})` (l'id si legge con `CapacitorUpdater.list()`).
- Per provare il download automatico: cancellare `proexplorer_update_last_check_v2` da localStorage, aspettare qualche secondo, poi uscire e rientrare nell'app (non chiuderla di forza: la modifica a localStorage andrebbe persa e il controllo salterebbe per il limite di un minuto). Verificato il 17/12/2026 con la 1.2.2: scarica e attiva da solo.
- **Provare la mappa offline nel browser integrato:** avviare `maps-files` (porta 8090) e `pro-explorer-preview`, poi nella pagina copiare `montagna-nordest.pmtiles` e `rilievo-nordest.pmtiles` con `fetch` + `createWritable` nella cartella OPFS `offline-maps` e ricaricare. Il pannello del browser deve essere visibile, altrimenti la mappa non finisce di caricare. A fine prova cancellare `offline-maps`.
- **Pubblicazione:** se `publish-update.mjs` dà «Connect Timeout» verso api.github.com, rilanciarlo con `NODE_OPTIONS="--dns-result-order=ipv4first"` (21/12/2026).
- **Gradle «Unable to establish loopback connection»** (21/12/2026): Java non riesce a creare i socket locali nella cartella temporanea. Soluzione, da PowerShell fuori sandbox: `$env:JAVA_TOOL_OPTIONS='-Djdk.net.unixdomain.tmpdir=C:\Claude\Pro-Explorer\android\.gtmp'` poi `.\gradlew.bat assembleDebug -q --no-daemon`. Script CDP minimo: `scripts/test-telefono/cdp.mjs` (`node cdp.mjs "<espressione>"`, porta 9333); il 21/12 la porta di debug non rispondeva con il telefono bloccato.
- Per compilare, installare e avviare la build di prova c'è `bash scripts/test-telefono/prova.sh`. Non serve più uno script `deploy.sh` nella cartella temporanea.
- Il filtro dei punti dell'app vera è del proprietario: non toccarlo e non rimettere valori vecchi. Le prove si fanno in «Pro Explorer Test», che ha un filtro suo: se una prova lo cambia, leggere prima il valore (`localStorage` `mountpro_startup_filters_v1`) e alla fine rimetterlo. Attenzione: nelle prove con CDP cercare i pulsanti solo dentro il pannello giusto (un pulsante «Bivacco» del filtro esiste anche a pannello chiuso).
- **Indietro (21/12/2026):** in `index.tsx` c'era un secondo ascoltatore `backButton` che faceva `minimizeApp`: toglieva effetto a ogni gestione in `App.tsx`. Ora c'è un solo ascoltatore, in `App.tsx`. Il GPS del telefono può essere spento (posizione di sistema disattivata): non accenderlo, è un'impostazione di sistema.
- Nelle prove si può aprire il selettore file e caricare i GPX di `Download/GPX` (permesso del proprietario, 21/12/2026).
- Prove con Android-MCP (21/12/2026): `Type` prova a installare una tastiera e fallisce, usare `adb shell input text`; `LongClick` non fa la pressione lunga nella mappa, usare `input swipe x y x y 900`. Scorrere le pagine partendo da un punto senza cursori (uno scorrimento sopra un cursore cambia il valore). Il tocco su «Aggiungi Traccia GPX» apre il selettore dei file del telefono: chiuderlo con Indietro senza scegliere.
- Schermate ridotte (432 px) con adb: `screencap`, poi ridimensionare (PowerShell `System.Drawing`) prima di guardarle. Lo zoom con un dito si fa con `input tap` seguito da `input motionevent DOWN/MOVE/UP`.

Strumenti pronti (dal 21/12/2026): `scripts/test-telefono/` con README (collegamento alla WebView con `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`, lettura della pagina, tocchi per testo, misure dei tempi).

## Dove sono le cose

| File | A cosa serve |
|---|---|
| `App.tsx` | Stato e logica dell'app, mappa (circa 5100 righe dopo la divisione del 20/12/2026) |
| `components/*.tsx` (pannelli) | Pannelli estratti da App.tsx il 20/12/2026: `SettingsPage`, `OfflineManager`, `CustomAreaPicker`, `WeatherPanel`, `PoiDetailPanel`, `TrackPanel`, `SideMenu` (filtri), `SearchOverlay`, `TourPlannerPanel`, `DrawRouteBar`, `InspectedPointCard`, `TargetLockCard`, `WeatherMapStrip`. Ricevono da App lo stato e le funzioni che usano (`<Nome {...{ a, b }} />`), senza logica propria |
| `services/appShared.ts` | Costanti e tipi usati da App e dai pannelli (indirizzi delle mappe, dimensioni, `MapPointInfo`, `TapChoice`) |
| `services/mainMap.ts` | Mappa principale: stile, icone HTML (`ProMarker`), livelli per tracce, planner e valanghe, radar, zoom |
| `services/mapContent.ts` | Elenco «Cosa mostrare»: voci, livelli accesi da ogni voce, scelte salvate |
| `services/maplibreStyle.ts` | Stile vettoriale «classica» (OSM Montagna) |
| `services/maplibreProtocols.ts` | Lettura offline di mappe e rilievo, pendenze ed esposizione disegnate nel telefono |
| `services/contourLayer.ts` | Rilievo: quota, pendenza, esposizione |
| `services/mapIcons.ts`, `services/mapImages.ts` | Icone dei punti e immagini dello stile |
| `services/poiBundle.ts`, `scripts/build-poi-data.mjs` | Dati dei punti di interesse |
| `components/MapsSheet.tsx` | Menu a quattro mappe, neve, scialpinismo e webcam |
| `services/localSearch.ts` | Ricerca tra i punti dell'app a ogni lettera scritta (deve restare veloce) |
| `services/snowData.ts`, `services/snowPaint.ts`, `scripts/neve/` | Neve stimata: lettura, disegno e calcolo di ogni notte su GitHub |
| `services/webcams.ts`, `components/WebcamCard.tsx`, `scripts/webcam/` | Webcam: elenco, foto e controllo di ogni giorno su GitHub |
| `docs/prova-neve.md`, `docs/stili-mappe.md` | Neve stimata; stili, menu delle mappe e richieste ancora da fare |
| `maps-build/` | Come si rigenera il file della mappa (`montagna.yml`, Planetiler) |
| `scripts/publish-update.mjs` | Pubblica un aggiornamento (release GitHub «latest») |
| `docs/problemi-minori.md` | Problemi trovati dal proprietario, ancora aperti |
| `services/elevationProfile.ts`, `components/RouteProfile.tsx` | Unico profilo altimetrico: calcoli e disegno |
| `docs/stima-segnale.md` | Segnale per operatore e copertura: come sono fatti, affidabilità, come aggiornare le antenne |
| `docs/analisi-grafica.md` | Problemi di grafica e coerenza in ordine di importanza, con le proposte |
| `docs/offline-online.md` | Cosa funziona sempre offline e cosa solo online; piano della ricerca offline |
| `docs/chiavi-di-firma.md` | Spiega le chiavi di firma salvate su Drive |

Zoom: MapLibre usa tessere da 512 px, quindi zoom MapLibre = zoom app − 1.
L'app salva e ragiona in «zoom app». Le funzioni di conversione sono `toMapZoom`, `toAppZoom` e `getAppZoom`.

## Cose che deve fare il proprietario

- ~~Chiavi di firma su Drive~~: fatto. Il 22/12/2026 il proprietario ha mostrato la cartella «Pro Explorer - chiavi di firma (NON CONDIVIDERE)» con tutti e tre i file.
- Vecchia chiave Gemini (finisce con `1BY8`, ancora nella storia di git, tolta dal codice il 16/12/2026): il 22/12/2026 il proprietario ha guardato in Google Cloud e non ha trovato chiavi API, quindi probabilmente è già eliminata. Non è stata provata. Se ricompare in un altro progetto o account Google, eliminarla: l'app non la usa.

## Stato di git

- Si lavora su `main`. Prima di iniziare guardare `git status` e `git log origin/main..main`.
- Al 22/12/2026 tutto è caricato su GitHub. Restano modificati solo `android/app/capacitor.build.gradle` e `android/capacitor.settings.gradle`: li riscrive Capacitor a ogni build, non vanno caricati.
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
  - Registrare la traccia a schermo spento è «utile, non essenziale»: rimandato.
- **Mappe offline.** Basate su OpenStreetMap: il proprietario le preferisce. Le genera Planetiler e si scaricano dalle release GitHub `mappe-2026-12-17` (mappa) e `mappe-2026-12-16` (rilievo, rete sentieri).
- **Aggiornamenti.** Arrivano da soli tramite `publish-update.mjs`. Serve un APK nuovo solo per modifiche native.
- **Planner (16/12/2026).**
  - Deve funzionare anche offline; online può avere più funzioni.
  - Funzioni: tocco sulla mappa, profilo e tipo di fondo, modifica GPX.
  - Ordine: prima MapLibre e 3D, poi il planner.
  - Rete dei sentieri come file a parte (circa 42 MB): approvato.
  - Formula dei tempi CAI/DIN: approvata.
- **Stile mappa (17/12/2026).**
  - Scelto lo stile «classica».
  - Più dettagli come in Mapy: stradine di paese, valli e località, fontane, sorgenti, picnic, campeggi, fermate, stazioni degli impianti, trame di rocce e ghiaioni. Fatto e caricato.
  - Pericolo valanghe: riempimento verde tenuto, ma più chiaro.
- **Mappa principale.** MapLibre al posto di Leaflet, per la fluidità del tocco vista nella mappa 3D di prova. Pubblicata nella versione 1.2.0 del 17/12/2026. Il branch `fix/sicurezza-dati-prestazioni` è unito su `main`, e ora si lavora su `main`.
- **3D.** Desiderato come in PeakVisor, anche con il satellite 3D. Dalla 1.2.15 è nella mappa principale (interruttore «Rilievo 3D» in Mappa e Livelli). Il 22/12/2026 il proprietario ha chiesto anche un pulsante 3D sulla mappa: da fare, vedi `docs/stili-mappe.md`.
- **Icone e punti (17/12/2026).** Vedi «Prossimi lavori» punti 1 e 2.
- **Plugin (17/12/2026).** Disinstallati quelli non usati per consumare meno. Il proprietario può spegnere su claude.ai i connettori che non usa (Vercel, engineering, design e altri).

## Piano generale in 5 fasi

Il primo piano del progetto (definire il prodotto, base sicura, dati affidabili, prova con persone, pubblicazione) è in `docs/piano-fasi.md`.

## Piano del prodotto (`docs/scheda-prodotto.md`)

1. APK: fatto.
2. Punti di interesse (POI): fatto.
3. Mappe offline: fatto.
4. Meteo e sicurezza: fatto.
5. Prova sul campo: la fa il proprietario, più avanti.
6. MapLibre e 3D: mappa principale fatta. Il 3D è nella mappa principale dalla 1.2.15.
7. Planner e modifica GPX, stile Komoot: fatto il 20/12/2026 (pianificatore 1.2.6–1.2.7; modifica GPX, andatura e tappa in mezzo nella 1.2.8). Dettagli in `docs/piano-planner.md`.
   - Deve funzionare offline. Si tocca la mappa per aggiungere tappe, che si possono trascinare.
   - Deve mostrare profilo altimetrico, tipo di fondo, grado SAC e tempo (formula CAI/DIN).
   - Usa il file della rete dei sentieri `sentieri-nordest.bin.gz` (circa 42 MB).

## Storia recente: cambio di rotta e lavori del 21/12/2026

Basta nuove funzioni. Si chiude il piano attuale solo con correzioni e consolidamento, poi parte un piano lungo di debug e test (obiettivo: competere con Mapy, OsmAnd, Komoot e superarle), e solo a app molto solida si aggiungono funzioni. Bozza in `docs/piano-qualita.md` (Parte A chiusura, Parte B test). Il pulsante 3D è congelato. Tutto va scritto nei file, mai solo in chat.
**A4.1–A4.4 pubblicati come 1.2.9 il 21/12/2026; regole di coerenza (`docs/regole-interazione.md`) pubblicate come 1.2.10; dopo, corretti dito sul profilo e Indietro nel taglio traccia (pubblicati come 1.2.11)** (release `v1.2.9`; info di sentieri e punti ora con la pressione lunga; da provare ancora sul telefono: dito sul profilo e taglia/unisci) (dettagli in `docs/piano-qualita.md`). Il proprietario prova spesso l'app dopo le modifiche: filtri cambiati sul telefono possono essere suoi, non vanno rimessi. **A4.5 fatto il 21/12/2026: problemi 23–38 in `docs/problemi-minori.md`. Fatti, provati sul telefono e pubblicati come 1.2.12 il 21/12/2026 (release `v1.2.12`; sul telefono gira la build di prova 1.2.12, uguale alla pubblicata): 23 cursori sicuri, 24 SOS col GPS, 25 contatori mappe, più la conferma prima di uscire con Indietro (richiesta del proprietario). Poi (21/12/2026, richiesta del proprietario) il tasto «La mia posizione» con la posizione del telefono spenta mostra la finestra di sistema di Google «Attivare la posizione?» (plugin nativo `android/.../LocationEnablerPlugin.java` + `services/locationEnabler.ts`, dipendenza `play-services-location:21.3.0`): serve l'APK nuovo 1.1.6 (versionCode 8); web 1.2.13. Provato sul telefono con «No, grazie» (compare l'avviso, la posizione resta spenta); pubblicato come 1.2.13 + APK 1.1.6 il 21/12/2026 (release `v1.2.13`, APK di release da `assembleRelease` copiato in `release/ProExplorer.apk`); il proprietario deve installare l'APK nuovo dall'avviso dell'app. Sul telefono ora c'è la build di prova (debug) 1.2.13. Con l'APK vecchio il web nuovo funziona come prima. SOS col GPS acceso provato il 21/12/2026 (mostra «GPS ±4 m», non il centro mappa); il proprietario ha provato «Attiva» nella finestra della posizione: funziona. Problemi 26–34, 36, 38, 39 pubblicati come 1.2.14 il 21/12/2026, provati nel browser integrato (`pro-explorer-preview`, vista telefono): sul telefono c'è l'APK di release 1.1.6, sopra il quale una build debug non si installa (firma diversa) e il pacchetto web non si scarica dal PC (Android blocca http). Resta 35: «Prova la nuova mappa» NON va tolto finché il 3D non è nella mappa principale (decisione del proprietario, 21/12/2026) e 37 (ricerca online lenta). 1.2.14 controllata sul telefono. Decisioni del proprietario (21/12/2026) per il 3D: interruttore «Rilievo 3D» nel pannello Mappa e Livelli (non un pulsante sulla mappa); la mappa «Invernale / Neve (3D)» si chiama «Invernale / Neve» (non era 3D). Dopo, togliere «Prova la nuova mappa» da Informazioni. 3D fatto il 21/12/2026 nella 1.2.15 (pubblicata il 21/12/2026, release `v1.2.15`): interruttore «Rilievo 3D» in Mappa e Livelli (`is3dTerrain` in App.tsx: `setTerrain` dem ×1,3, cielo, inclinazione 60°, due dita inclinano solo in 3D; si riapplica a ogni cambio di stile; senza file del rilievo avvisa), voce «Novità» nella guida dei Livelli, tolta «Prova la nuova mappa» da Informazioni (la pagina `?maplibre=1` resta nel codice). Provato nel browser integrato copiando i file da `maps-build/out` (server `maps-files`) nella memoria del browser, poi cancellati. 3D provato sul telefono il 21/12/2026 (acceso: rilievo, 60°, due dita inclinano; spento: torna piatta). Il 21/12/2026 (pomeriggio e sera) pubblicate 1.2.16 → 1.2.19 (release `v1.2.16`…`v1.2.19`), sul telefono gira la 1.2.19: ricerca riparata (difetti 37, 40, 41, 43–48, 53–56: Photon, ordine, doppioni, comuni, Invio, GPS, Indietro, tastiera), numeri e unità (28), etichette (49), rotellina (50), crediti OSM in «Mappa e Livelli» (51), aggiornamenti a ogni apertura con «Riavvia ora» e pulsante «Cerca aggiornamenti» in Profilo → Informazioni (52, provato sul telefono: funziona). Overpass (42) aggirato. Aperti: 57 (righe compatte stile Mapy), 58 (primo tocco su «Riavvia ora»), 59 (panchine: serve rigenerare le mappe, decisione del proprietario). Filtro del telefono del proprietario: solo «Punto Panoramico», quota 493–4292 m (forse acceso dal difetto 40: chiesto al proprietario). Strumenti di prova: la WebView dell'app è ispezionabile (`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` + Chrome DevTools Protocol, script in uno scratchpad: `cdp.mjs`, `t.sh`) per leggere la pagina, misurare i tempi e toccare gli elementi per testo; server di sviluppo `pro-explorer-dev` (porta 5174) in `C:/Claude/.claude/launch.json` per chiamare le funzioni (es. `import('/services/osmService.ts')`). Perché non si installa più la build di prova sul telefono: c'è l'APK di release 1.1.6 e una build debug ha firma diversa; ora si pubblica subito e si prova la versione pubblicata (decisione del 21/12/2026). Prossimo passo: 57 (righe compatte), poi decisione sulle panchine (59).** Leggere prima `docs/regole-interazione.md`: ogni modifica deve rispettarle. (tasto Indietro nel pianificatore chiude l'app), poi A4.2 Impostazioni, A4.3 albero dei menu da far approvare, A4.4 pulsanti che spariscono col tocco sulla mappa. Difetti 19–22 in `docs/problemi-minori.md`. Il proprietario dà pieno controllo per usare Komoot, OsmAnd, PeakVisor e Mapy sul telefono per prendere spunto (privacy come da regole sotto).

## Prossimi lavori (elenco del 17/12/2026, ora storia: lo stato attuale è in cima)

1. Studio di Mapy, OsmAnd e Komoot: fatto il 17/12/2026, note e 14 proposte ordinate in `docs/studio-app.md`. Scelte del proprietario (17/12/2026): per primi «tocco e nomi» (lista di scelta quando il dito prende più punti, nome con quota), il pianificatore e la ricerca migliore. Il profilo interattivo non è tra i primi.
2. Icone dei punti: causa trovata (sezione in fondo a `docs/studio-app.md`): la mappa di base non contiene rifugi né bivacchi, e i segnaposto HTML compaiono solo per i tipi del filtro. Anteprime in `docs/anteprime-icone.html` (icone A tonde / B quadrate, regole per zoom, lista di scelta al tocco). Scelte del proprietario (17/12/2026): rifugi e bivacchi sempre visibili come livello MapLibre costruito dai dati già nell'app (`poiBundle`), senza nuovo file mappa; icone stile B (quadrato arrotondato per rifugi e bivacchi, tondo per acqua e panorami); regole per zoom come nella tabella dell'anteprima. I filtri restano per evidenziare e per la lista. **Pubblicato come 1.2.1 il 17/12/2026, poi rivisto su richiesta del proprietario** («i rifugi sono troppo visibili»): ora tutte le icone della mappa sono discrete come in Mapy, solo il simbolo colorato con bordo bianco, circa 16 px, senza tondo o quadrato pieno (`glyphIcon` in `services/mapImages.ts`, vale anche per acqua, panorami, impianti). Rifugi e bivacchi: un solo livello `ov-huts` (`addHutLayers` in `services/mainMap.ts`), icona da zoom app 13, nome e quota da 15, sotto i nomi di cime, paesi e valli (`hutsBelow`). I tipi scelti nei filtri diventano segnaposto grandi (marker HTML come prima) e non si ripetono nel livello. Pubblicata come 1.2.2 il 17/12/2026, attiva sul telefono. Lista di scelta quando il tocco prende più punti (come Mapy): fatta il 17/12/2026, non ancora pubblicata. Tocca rifugi e bivacchi del livello `ov-huts` e i punti della mappa Montagna (`BASE_POI_LAYERS`: acqua, sorgenti, campeggi, panorami, impianti, grotte, bus, picnic) con `featuresAt` in `services/mainMap.ts`; un punto solo si apre subito, più punti mostrano la lista (`tapChoices`, `mapPoiTapRef` in `App.tsx`). I punti della mappa Montagna aprono la scheda del punto toccato (coordinate, quota, meteo), con nome e tipo del punto (commit 34ca37a). Il 17/12/2026 confronto approfondito con Mapy su cosa si può toccare in mappa: vedi `docs/studio-app.md`, sezione «Cosa si può toccare sulla mappa», proposte A–G. Il proprietario ha scelto A–F: fatte e provate sul telefono il 17/12/2026 (dettagli in `docs/studio-app.md`, sezione «Fatto il 17/12/2026»). **Pubblicate come 1.2.3 il 17/12/2026**, con la mappa nuova sulla release GitHub `mappe-2026-12-17` (`OUTDOOR_VECTOR_RELEASE` in `App.tsx`; rilievo e rete sentieri restano su `mappe-2026-12-16`). Download automatico verificato: 1.2.3 attiva sul telefono, mappa nuova già importata. Chi ha già scaricato la mappa vecchia non riceve quella nuova da solo: l'app non controlla se il file mappa è cambiato (risolto dopo, vedi sotto).

**1.2.4 (17/12/2026, pubblicata):**
- **Icone che sparivano:** a zoom app 16 (MapLibre 15–15,5) alcune fonti d'acqua sparivano. Causa misurata sul telefono con un giro di zoom a passi di 0,25: perdevano lo spazio contro `poi-minor` (bus, parcheggi, ristori) e contro i nomi delle strade (`label-road`). In MapLibre vince il livello più in alto. Ora in `services/maplibreStyle.ts` l'ordine è: nomi di strade e sentieri, poi `poi-minor`, poi `poi-main` (con `symbol-sort-key`: prima acqua e sorgenti, poi cartelli e ripari), poi rifugi (`ov-huts`, `hutsBelow` = `peak-dot`), poi cime e paesi. Dopo la correzione nessuna icona manca da zoom 13 a 17.
- **Niente mirino:** l'elemento scelto si evidenzia sulla mappa. Icona: alone rosso sotto l'icona. Linea: tratto rosso. Punto vuoto: piccolo cerchio rosso. Tutto nel livello `ov-highlight-point` / `ov-highlight-line` (sorgente `OVERLAY.highlight`) in `services/mainMap.ts`. `handleSelectMapPoint` non crea più il marker HTML.
- **Avviso «Mappa aggiornata disponibile»:** `OUTDOOR_LATEST_SIZES` in `App.tsx` tiene le dimensioni dei file pubblicati e va aggiornato a ogni nuova mappa. Se il file sul telefono ha un'altra dimensione: un riquadro sulla mappa con «Aggiorna» (apre il Centro Mappe) e «Più tardi» (non lo mostra più per quella versione, chiave `proexplorer_map_update_dismissed_v1`); nel Centro Mappe la riga dice «Aggiornamento disponibile» e il pulsante «Aggiorna». Il file nuovo sostituisce il vecchio.
- **Difetto trovato e corretto:** dopo aver importato o scaricato una mappa lo schermo diventava nero. `applyBaseVisibility` leggeva `map.getStyle().layers` durante il cambio di stile, quando lo stile non c'è ancora. Ora in `services/mainMap.ts` gli accessi passano da `styleLayers` / `styleSources`, che danno liste vuote in quel momento. Per provare una mappa senza il selettore di file: `adb push` in `/sdcard/Android/data/it.mountpro.explorer/files/`, poi CDP `DOM.setFileInputFiles` sul campo `.pmtiles` del Centro Mappe (script `setfile.mjs` nello scratchpad).
3. 3D nella mappa principale: **fatto** nella 1.2.15 (interruttore «Rilievo 3D» in Mappa e Livelli).
4. Planner (passo 7): **chiuso**, pubblicato tra la 1.2.6 e la 1.2.8. Storia: disegno sulla mappa e calcolo senza rete fatti e provati sul telefono il 20/12/2026 (non pubblicati, sul telefono c'è la versione di prova) (vedi `docs/piano-planner.md`, ultima sezione). Poi: profilo da tenere premuto, quote dal rilievo, mirino per i guanti, modifica GPX.
5. Avviso «Mappa aggiornata disponibile»: **fatto** nella 1.2.4.
6. Dividere `App.tsx`: **fatto** il 20/12/2026 (pannelli in `components/`).


## Guida dell'app (tour) — pubblicata come 1.2.5 il 17/12/2026
- File: `components/AppTour.tsx`, oggetto `TOURS` con una guida per sezione: main, filters, list, layers, trails, offline, planner, card (scheda del punto), detail (scheda completa), weather, settings.
- La guida principale (13 passi) si apre da sola alla prima apertura, a mappa pronta. La guida di un menu parte la prima volta che lo apri, dopo la guida principale (effetto `sectionOpen` / `sectionKey` in `App.tsx`). Non parte mai mentre è aperto l'SOS.
- Bersaglio di un passo: `data-tour="..."` sull'elemento (search, list, offline, filters, trails, layers, sos, locate, weather-chip) oppure `text:Etichetta`, cioè il più piccolo pulsante o titolo visibile il cui testo comincia così. Il menu scorre da solo fino all'elemento. La scheda della guida sta sul lato opposto dello schermo rispetto all'elemento.
- Passi visti: localStorage `proexplorer_tour_seen_v1`. Chi ha già visto una guida, dopo un aggiornamento, vede solo i passi nuovi con l'etichetta «Novità».
- Impostazioni → «Guida completa»: rivede la principale e fa ripartire le guide dei menu (`resetSectionTours`). Sotto, un pulsante per ogni menu (`TOUR_SECTION_LABELS`, `openSectionGuide` in `App.tsx`): apre il menu e la sua guida; per scheda del punto, scheda completa e pianificatore la guida riparte alla prossima apertura (`forgetTourSection`).
- **REGOLA:** ogni nuova funzione visibile riceve un passo nella guida della sua sezione, con un id nuovo e `since` uguale alla versione che la pubblica.
- La guida è montata con `createPortal` su `document.body`: dentro l'app il riquadro risultava spostato.
- **Telefono:** dopo le prove lasciare in «Pro Explorer Test» l'ultima versione di prova. L'app vera segue solo le versioni pubblicate. Si pubblica senza chiedere, a lavoro finito e provato (decisione del 21/12/2026).

**1.2.7 (20/12/2026, pubblicata):** tratti dritti tratteggiati, ricerca migliore, profilo nel pianificatore.
- Tratti in linea retta tratteggiati sulla mappa.
- Ricerca: con la barra vuota, un chip (Rifugio, Bivacco, Fontana / Sorgente) mostra i 40 punti più vicini di quel tipo, anche senza rete. Ogni risultato ha un pulsante «+» per aggiungerlo al percorso (✓ se c'è già, ritocca per toglierlo). Il pulsante mappa in basso mostra tutti i risultati come pallini rossi (`OVERLAY.highlight`, `spot`) e porta la vista su di loro; con un solo risultato lo apre.

**1.2.8 (20/12/2026, pubblicata):** andatura regolabile, tappa in mezzo toccando la linea, App.tsx diviso in pannelli, guida che si chiude col suo menu, modifica delle tracce GPX. Corretto un difetto vecchio: le tracce GPX caricate sparivano a ogni riavvio (il salvataggio della lista vuota iniziale arrivava prima della lettura; ora si salva solo dopo, con `tourLoadedRef`).
**Prove GPX con tracce vere (20/12/2026, sul telefono):** caricate 3 tracce della cartella Download/GPX del telefono (copie temporanee, poi cancellate; originali non toccati). Per caricarle senza il selettore di file: script `gpxinject.mjs <file> <nome>` nello scratchpad (testo del GPX passato via CDP con DataTransfer; `DOM.setFileInputFiles` con un percorso del telefono non funziona per il campo `.gpx`). Difetti trovati e corretti:
- Menu «Tracce GPX» e «Livelli» uscivano dallo schermo in alto con il pannello traccia aperto: altezza massima calcolata dal pulsante (`menuMaxHeight` in App.tsx).
- Frecce di direzione: nere su linea arancione, quasi invisibili sul satellitare: ora bianche con bordo scuro.
- Colori della pendenza nel profilo a strisce alternate: pendenza ora misurata su circa 100 m (prima tra 3 punti vicini, rumore GPS).
- Con «Filtra vicino al percorso» acceso ogni modifica della traccia bloccava la pagina 33 secondi (ogni punto d'interesse contro ogni segmento): ora riquadro + linea sfoltita (`trackFilterShapes`), 92 ms.
- Le tracce salvano quota e ora di ogni punto (`eles`, `times` in LoadedTrack), così le modifiche non ricostruiscono le quote dal profilo ridotto.
- «Punti» tirava linee dritte tra le tappe (10,8 km diventavano 9,0): ora ogni tappa porta la forma del tratto (`via` in TourWaypoint, estremi compresi; usata solo se gli estremi sono ancora entro 100 m dalle tappe). 12 tappe al massimo, linea piena. Inverti e Andata e ritorno spostano `via` sul tratto giusto (`reverseWaypointLegs`); la tappa in mezzo divide `via`.
- Dislivello del pianificatore diverso col verso (stessa traccia 1084 m o 955 m). Causa vera: in `services/demSample.ts` si leggeva `bmp.height` dopo `bmp.close()` (vale 0), quindi `getImageData` falliva e le quote del rilievo non arrivavano mai: si usavano 80 quote dalla rete più stime. Corretto. In più salita e discesa ora con soglia di 5 m (`climbWithThreshold` in osmService.ts) e ogni tappa si aggancia al primo passaggio vicino della linea (prima, su un anello, poteva finire su un passaggio dopo). Ora: 987 m e 963 m.
- Unisci con tracce lontane: unisce lo stesso con un salto in linea retta e lo dice nel messaggio.



## Icona dell'app (23/12/2026, in corso)
- L'icona attuale su Android è quella predefinita di Capacitor: da sostituire.
- Quattro proposte in `docs/icona/` (`proposte.png`; si rigenerano con `node genera.mjs`): A tre torri, B curve di livello, C sentiero in cima (consigliata), D segnavia. Il proprietario preferisce la C ma più moderna e digitale: quattro varianti C1-C4 in `proposte-c.png` (`bash docs/icona/foto.sh` le rigenera), consigliata C4. Poi il proprietario ha portato un'immagine fatta con Gemini (`riferimento-gemini.webp`: montagna verde scuro, traccia arancione accesa): tre icone ricavate da lì, G1-G3 in `proposte-g.png` (`bash docs/icona/foto.sh g`), consigliata G2. Infine riferimenti da Pinterest (emblemi piatti, spigolosi, a due colori): quattro emblemi originali P1-P4 in `proposte-p.png` (`bash docs/icona/foto.sh p`), consigliata P1. I loghi di Pinterest sono di altri: prendere solo lo stile, mai le forme. Manca la scelta.
- Dopo la scelta: icona adattiva, versione a tema, favicon, sfondo diverso per l'app di prova, APK nuovo.

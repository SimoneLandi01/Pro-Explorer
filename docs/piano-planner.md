# Nuovo planner dei tour (passo 7)

**Storico.** Fatto a dicembre 2026 e poi rifatto con la 1.10.0: vale `docs/gruppo-6-pianificatore.md`.

Proposta scritta il 16/12/2026 dopo aver provato il planner di Komoot sul telefono.

## Cosa fa bene Komoot

- Si tocca la mappa: compare la scheda "Punto di passaggio" con due tasti, "Inizia qui" e "Vai qui".
  Il percorso si vede subito, prima ancora di confermare.
- Barra in basso sempre visibile: distanza, tempo stimato, dislivello in salita e in discesa.
- Tirando su la barra: difficoltà, andatura modificabile, profilo altimetrico, superfici
  (asfalto, sterrato, sconosciuto, in %), tipi di strada, meteo lungo il percorso.
- Tasti a sinistra: annulla l'ultima modifica, nascondi la linea, altre opzioni.
- Le tappe si trascinano sulla mappa; il tratto si ricalcola sui sentieri.

## Cosa manca oggi in Pro Explorer

- Le tappe si aggiungono solo da un punto già presente (rifugio, cima…), massimo 10.
- Il percorso si calcola solo con la rete (BRouter, OSRM); senza rete è una linea retta.
- Non si possono trascinare le tappe né modificare una traccia GPX importata.
- Nessun "annulla", nessun dettaglio di fondo e di grado SAC lungo il percorso.

## Come lo farei

### Percorsi senza rete: una rete dei sentieri dentro l'app

1. Uno script (`maps-build/`) estrae da OpenStreetMap, per Trentino, Alto Adige e Veneto, solo
   sentieri, mulattiere, strade forestali, piste e strade minori, con grado SAC, fondo, tipo e
   vie ferrate.
2. Ne fa un file compatto (nodi, tratti, lunghezze, attributi), scaricabile dal Centro Mappe Offline
   come le mappe. Stima: 20–40 MB.
3. Nel telefono un "worker" (un calcolo in parallelo, che non blocca la mappa) cerca il percorso
   migliore tra due punti (algoritmo A*), con pesi diversi per escursionismo, alpinismo e
   scialpinismo. Le quote arrivano dal file del rilievo già scaricato.
4. Con la rete si può ancora usare BRouter per i giri lunghi o fuori zona.

Alternativa scartata: leggere i sentieri dalle tessere della mappa. Sono tagliate a quadretti e
semplificate, quindi i collegamenti tra sentieri non sono affidabili.

### Interfaccia (sulla nuova mappa MapLibre)

- Tocco sulla mappa: scheda con "Parti da qui", "Aggiungi tappa", "Arriva qui".
- Tappe trascinabili; toccando la linea si inserisce una tappa in mezzo.
- Barra in basso: distanza, tempo (formula CAI/DAV), salita, discesa.
- Tirandola su: profilo altimetrico interattivo (il dito sul profilo mostra il punto sulla mappa),
  fondo, tipo di strada, grado SAC per tratto, punti critici (ferrate, tratti T5–T6).
- Annulla e ripeti.
- Modifica GPX: spostare o cancellare punti, tagliare, invertire, unire due tracce,
  "rifai sui sentieri" un tratto disegnato a mano.
- Salvataggio nei tour dell'app ed esportazione GPX (menu Condividi).

## Stato (17/12/2026)

Prima prova fatta, nella pagina della nuova mappa (tasto "Pianifica"):

- Rete costruita da OSM: 1,9 milioni di tratti, 70 MB compressi dal 28/12/2026 (curve a 0,5 m, prima 42 MB a 4 m).
- Sul Galaxy S20: caricamento 2,4 s (nel worker, la mappa resta fluida), un percorso con due tratti
  in 36 ms. Memoria dell'app circa 320 MB.
- Tocco = tappa, tappe trascinabili, annulla, profilo escursionismo/alpinismo, totali, tipo, fondo,
  grado massimo e numeri dei sentieri.
- Il profilo escursionismo evita ferrate e tratti T5–T6 se c'è un'alternativa ragionevole.
- **Superato** (la rete si scarica dal Centro Mappe dal 20/12/2026). Allora mancava: scaricare la rete dal Centro Mappe Offline (oggi la pagina la cerca in `/data`, solo per la
  prova), profilo altimetrico, scheda "Parti da qui / Aggiungi tappa / Arriva qui", modifica GPX.
- Da verificare sul campo: i tempi della formula DIN risultano più lunghi dei cartelli in salita.

## Ordine

1. Rete dei sentieri e calcolo nel worker, provati da soli (tempi sul telefono).
2. Mappa MapLibre nell'app (passo 6) con tappe trascinabili.
3. Barra, profilo, dettagli.
4. Modifica GPX.

## Domande per Simone (risposte del 16–17/12/2026)

- Il file della rete dei sentieri va bene da scaricare a parte? **Sì.** Oggi si scarica dal Centro Mappe Offline (70 MB).
- Andatura: va bene la formula CAI (salita 300 m/h, 4 km/h in piano), regolabile? **Sì.**

## Stato nella mappa principale (17/12/2026, versione 1.2.0)

- Il planner della mappa principale funziona: tappe da «+Tour», percorso calcolato, linea sulla mappa, «Analizza Profilo & Meteo» con profilo e pendenze.
- **Superato:** il planner offline è nella mappa principale dal 20/12/2026 (1.2.6 e 1.2.7), vedi la sezione qui sotto.

## Pianificatore nella mappa principale (20/12/2026, pubblicato con la 1.2.6 e la 1.2.7)

- **Calcolo senza rete nella mappa principale:** `services/trailRouting.ts` carica la «Rete sentieri» (file `trails` del Centro Mappe) nel worker `trailRouter.worker.ts` al primo percorso, e si azzera quando il file cambia (`trailsSigRef` in `refreshOutdoorArchives`, `App.tsx`). `computeHikingTourRoute` (`services/osmService.ts`) la prova per prima: se tutti i tratti sono sui sentieri non chiama più BRouter/OSRM e prende salita, discesa e tempi dai tratti (`routingSource: 'offline_trails'`). Tratti senza sentiero vicino: con rete si provano i router in rete, senza rete restano in linea retta (`gapLegs`).
- **Disegna sulla mappa (come Komoot):** Tracce GPX → «Pianifica sulla mappa», oppure la matita nel pannello del pianificatore. Ogni tocco è una tappa (se tocchi un rifugio, una cima o una fonte prende il suo nome). Tappe trascinabili (`ProMarker` con `onDragEnd`), un tocco sulla tappa la toglie.
- **Barra in basso:** km, tempo, salita, discesa; Annulla (qualsiasi modifica, fino a 50 passi), Inverti, Andata e ritorno, Anello, Escursionismo/Alpinismo (salvato in `proexplorer_tour_profile_v1`), Fine (apre il pianificatore).
- Tappe massime: da 10 a 30.
- La linea parte e arriva sulle tappe toccate: dal punto toccato al sentiero più vicino c'è un tratto dritto (prima la linea partiva dal sentiero e la tappa sembrava staccata).
- Prova del 20/12/2026 sul telefono (zona Col Rodella): 3 tappe 1,1 km / 40 min / ↑92 ↓110; andata e ritorno 2,2 km; Annulla, trascinamento, tocco per togliere, Fine con «Sentieri (calcolo nel telefono)»: tutto funziona. Calcolo nel telefono, senza chiamate in rete.
- Guida: sezione `draw` in `components/AppTour.tsx` (passi `since: '1.2.6'`).
- **Profilo da tenere premuto (20/12/2026, provato sul telefono):** `components/RouteProfile.tsx` nella barra del disegno. Colorato per pendenza (verde <10%, giallo <20%, arancio <30%, rosso oltre). Dito sul profilo: km, quota, pendenza, tempo dalla partenza, tipo/grado/fondo/numero del sentiero (da `segments` di `ComputedTourRoute`), e pallino sulla mappa (livello `OVERLAY.highlight`, `spot`).
- **Quote dal rilievo:** `services/demSample.ts` legge le quote dalle tessere Terrarium del file del rilievo (o dalla rete), zoom = `maxZoom` del file (`setDemSampleZoom`). Usato in `computeHikingTourRoute` prima di Open-Meteo e della stima IDW.
- **Difetto corretto:** il tour salvato si cancellava all'avvio (il salvataggio della lista vuota iniziale arrivava prima della lettura). Ora si salva solo dopo la lettura (`tourLoadedRef`).
- **Mirino per i guanti (20/12/2026, provato sul telefono):** mentre si disegna c'è un mirino fisso al centro della mappa visibile (tra il riquadro del tour, `data-tour="tour-header"`, e la barra in basso; posizione in `crossPos`). Il pulsante «Aggiungi tappa al mirino» mette la tappa lì (stesse regole del tocco: nome del rifugio o della cima se c'è).
- **Tratti in linea retta (20/12/2026, provato sul telefono):** `TourWaypoint.straight` = il tratto che arriva a quella tappa va dritto. Nel disegno il pulsante «Prossimi tratti: Sui sentieri / Linea retta» vale per le tappe nuove; nel pianificatore ogni tratto ha il suo pulsante «Sentiero / Linea retta» (`toggleLegStraight`). In `computeHikingTourRoute` i tratti dritti sono punti ogni ~20 m; salita, discesa e tempo vengono dalle quote del rilievo; con tratti dritti non si usano i router in rete. «Andata e ritorno» ripete il tipo di ogni tratto.
- Tratti dritti tratteggiati sulla mappa (`legBreaks` di `ComputedTourRoute`). Pubblicato tutto come 1.2.6 il 20/12/2026, tranne il tratteggio (dopo).
- **Profilo nel pianificatore (20/12/2026, provato sul telefono):** lo stesso `RouteProfile` sopra l'elenco delle tappe (`data-tour="planner-profile"`, passo guida `planner.profile`); il pallino sulla mappa usa `showProfilePointOnMap`, condiviso con la barra del disegno. Limite: col pannello aperto il pallino può stare sotto il pannello.
- **Andatura (20/12/2026, provato):** nel pannello del pianificatore «Andatura: Lenta / Normale / Veloce» (fattore 1.25 / 1 / 0.8 sui tempi, `computeHikingTourRoute(..., pace)`, salvata in `proexplorer_tour_pace_v1`). Prova: 13 min normale, 17 lenta, 11 veloce.
- **Tappa in mezzo (20/12/2026, provato):** nel disegno, toccando la linea del percorso (non un punto con nome) si inserisce «Tappa in mezzo» nel tratto più vicino (`insertTapOnLineRef`, usa `legBreaks`); prende il tipo del tratto (sentiero o linea retta). Sul tratto di rientro dell'anello va in fondo.
- **Modifica GPX (20/12/2026, provato sul telefono):** nel pannello della traccia la fila «Inverti / Taglia / Unisci / Punti / Annulla» (`components/TrackEditBar.tsx`, calcoli in `services/trackEdit.ts`). Taglia: si tocca il profilo, poi «Tieni l'inizio» o «Tieni la fine». Unisci: la traccia scelta va in coda (girata se le estremità sono più vicine così; un salto diventa linea retta). Annulla: più passi (`trackUndoRef`). «Punti»: la traccia diventa fino a 30 tappe (Douglas-Peucker) con tratti in linea retta, nel disegno; lì si spostano, si tolgono, si cambiano in «Sentiero» (rifare sui sentieri) e si salva di nuovo come traccia dal pianificatore. Le tappe non prendono le quote GPX (con il rilievo davano picchi falsi). Ricalcolo: senza ore valide il tempo è stimato con le velocità delle Impostazioni; l'analisi del fondo della traccia si azzera e va rifatta. Guida: sezione `track`.
  - Prove con tracce vere: «Punti» ora segue la forma della traccia tra le tappe (campo `via`), filtro vicino al percorso veloce, frecce e colori pendenza più leggibili. Dettagli in `stato-lavori.md`.
- **Corretto insieme:** il tempo minimo di un tratto era 5 minuti (con tanti tratti corti i tempi si gonfiavano): ora 1 minuto.

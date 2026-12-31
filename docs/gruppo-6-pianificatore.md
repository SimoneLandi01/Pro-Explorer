# Gruppo 6: pianificatore (richiesta 32)

Scheda preparata il 30/12/2026, prima di iniziare. Com'è fatto oggi: `docs/piano-planner.md`.

## Cosa vuole il proprietario

- **Richiesta 32:** da una partenza generare un giro con dislivello, distanza, tempo e difficoltà voluti, che passi per certi punti.
- **Difetti che ha visto:** riordinare le tappe è poco pratico; invertendo la direzione le tappe si mescolano; dopo la seconda tappa la barra cresce e il mirino si sposta.

- **30/12/2026, durante il lavoro:** «è da rivedere quasi tutto il pianificatore, simile a Komoot e magari lo miglioriamo: Inverti, Andata e ritorno, Escursionismo in un pulsante con i tre puntini. Abbiamo carta bianca su tutto».
- **30/12/2026:** provare a spostare i punti sulla mappa, metterne uno prima di un altro, aggiungerne in mezzo: «capitava che tirasse linee dritte tra i punti».

- **30/12/2026:** provare Komoot e i giri ad anello a fondo, «fai tutte le analisi che servono, poi decidiamo cosa fare nella nostra app».

- **30/12/2026:** la barra di ricerca può diventare un pulsante quadrato su tutte le schermate; rivedere lo stato senza rete. Proposta nello studio.

## Scelte del proprietario (30/12/2026)

- Misura **Tutto** di `docs/studio-pianificatore.md`: dislivello, punti obbligati, tre giri a confronto, direzione, cime o rifugi preferiti, quanta strada, fondo e acqua sul giro, meteo lungo il percorso, più giorni.
- Il pianificatore è **un ambiente a sé**: mentre è aperto non servono SOS, percorsi, meteo e gli altri pulsanti dell'app. Restano ricerca, **Filtri** (richiesti dal proprietario il 30/12/2026: servono a scegliere le tappe), Mappe, 3D e posizione.
- Ricerca: pulsante quadrato su tutte le schermate. Senza rete: una sola targhetta in alto. Approvati come proposti nello studio.

## Passi

1. Pianificatore nuovo (barra bassa, menu con tre puntini, elenco con maniglia), i sei difetti, ricerca e targhetta. **Fatto con la 1.10.0** (30/12/2026). Com'è fatto:
   - Una schermata sola, `isDrawingTour`; `plannerView` dice se è aperta la barra, il menu o il pannello. Il vecchio `isTourPlannerOpen` non c'è più.
   - «Salva» mette nella traccia anche il piano (`plan`: tappe, anello, chiave della linea): «Punti» riapre le stesse tappe finché la linea non è stata tagliata, invertita o riparata.
   - Tappa trascinata: anteprima con `routeOnTrailGraph` sui soli tratti toccati, percorso di prima in grigio (strato `ov-tour-old`).
   - Pannello aperto: fondo pieno, pulsanti a destra nascosti, percorso inquadrato nella mappa che resta sopra (richiesta del proprietario, 30/12/2026).
   - Verso e chilometri: strati `ov-tour-arrow` e `ov-tour-km`; tratti ripetuti: `utils/routeMarks.ts`.
2. Generatore di giri, anche senza rete. **Fatto con la 1.11.0** (30/12/2026). Com'è fatto:
   - «Proponi un giro» nei tre puntini: `plannerView` `'loop'`, schermata `components/LoopFinder.tsx`, scelte e tappe in `utils/loopForm.ts`.
   - Il calcolo è in `services/loopGenerator.ts`, dentro il worker dei sentieri (`generateLoopsOffline`). Prove: `tests/giri.test.ts`, `tests/schermataGiri.test.tsx`, scenario `giri`; misure con `scripts/misura-giri.mjs`.
   - Parte dalla prima tappa, o dal mirino se non ce ne sono; le tappe messe a mano sono obbligate, al massimo cinque.
   - Il giro scelto diventa tappe: il pianificatore ricalcola gli stessi chilometri e «Annulla» riporta le tappe di prima.
   - I numeri dei tre giri vengono dal calcolo del pianificatore (`asPlanned`), quindi la salita è quella del rilievo.
   - Misure (6 zone, 60 partenze per richiesta, T3, sul computer): entro il 15% nel 100% dei casi per 8 km o 5 ore; 98% per 10 km e 500 m; 87–90% per le richieste più difficili (12 km e 900 m, 6 h e 1000 m). Sul telefono dal Pordoi 3,8 secondi, compreso il calcolo finale.
   - Regole: difficoltà massima e ferrate sono divieti; una tappa a più di 30 m da un sentiero permesso perché quello vicino è vietato dà «non ci si arriva»; la direzione è solo una preferenza.
   - Limiti noti: con tappe obbligate spesso escono uno o due giri; nei centri abitati resta molta strada; ad Asiago e sulla Paganella può mancare la salita chiesta, e lo scarto si scrive sotto il giro.
3. Meteo, fondo, acqua e rifugi lungo il percorso, più giorni.
   Misurato il 30/12/2026 su 158 giri veri (6 zone, 18 partenze, T3), prima di scrivere codice:

   | Giro | Fondo non indicato (metà dei giri sta sotto) | Fontane sicure entro 100 m | Senza fontane sicure | Senza rifugi entro 300 m | Rifugio a metà strada |
   |---|---|---|---|---|---|
   | 10 km | 51% | 0 | 52% | 48% | 16% |
   | 20 km | 43% | 2 | 22% | 28% | 31% |
   | 12 ore (due giorni) | 43% | 3 | 15% | 26% | 33%, e 15% solo un bivacco |

   - C'è già per le tracce salvate, da riusare e non rifare: tratto più lungo senza acqua e senza rifugi, segnale, arrivo e tramonto (`components/TrackFacts.tsx`), fondo e meteo lungo il percorso (`components/TrackPanel.tsx`).
   - Il fondo manca per quasi metà del percorso: va sempre scritta la parte «non indicata».
   - Per due giorni il giro deve passare da un posto dove dormire scelto prima: a caso capita in meno di metà dei giri.
   - Le misure si rifanno con `scripts/misura-lungo-giri.mjs`.
   - **Scelta del proprietario (30/12/2026): prima la «Completa», poi il resto di «Tutto».** Ogni parte si prova e si pubblica da sola:
     1. **Completa, fatta con la 1.12.0** (31/12/2026): acqua, rifugi e fondo lungo il percorso già nel pianificatore; meteo all'ora di passaggio; arrivo rispetto al tramonto; una notte in un rifugio o bivacco scelto dall'utente, con le tappe divise per giorno. Com'è fatta:
        - Terza linguetta «Dettagli» nel pannello del pianificatore: `components/PlannerDetails.tsx`. Partenza proposta: le 8 di oggi se devono ancora venire, se no di domani.
        - La notte è il campo `night` della tappa: contiene l'ora di ripartenza. Mai alla partenza o all'arrivo (nell'anello va bene l'ultima tappa). Si sceglie con «Dormi qui» o con la luna nell'elenco; non fa ricalcolare il percorso. Conti in `utils/tripPlan.ts`: va bene qualunque tappa, quindi anche la tenda.
        - Ore di passaggio: `walkClock`, distribuite tra una tappa e l'altra, uguali a quelle dell'elenco. La traccia salvata tiene `plan.marks` e `plan.segments`: orari, notte e fondo restano dopo «Salva», finché la linea non viene tagliata, invertita o riparata.
        - Meteo: `services/routeWeather.ts`, lo stesso per tracce e pianificatore: partenza, quota massima e arrivo di ogni giorno.
        - Tipo di profilo (`components/RouteProfile.tsx`): «Pendenza» o «Terreno», scelta unica per tutta l'app. Per un GPX importato il fondo si trova riconoscendo i sentieri sotto la traccia (`matchTrack`), solo quando si tocca «Fondo»; serve la rete dei sentieri scaricata.
        - Prove: `tests/giornata.test.tsx`, `tests/ripara.test.ts`, scenario `giornata`, e il tipo di profilo in `scheda-traccia`.
     2. **Resto di «Tutto», fatto con la 1.17.0** (31/12/2026): quota massima come limite nella ricerca dei giri, fino a cinque giorni, giri di più giorni proposti dall'app. Com'è fatto:
        - **Più notti:** fino a quattro, sempre con il campo `night` della tappa (`MAX_NIGHTS` in `utils/tripPlan.ts`). `tripDays` divide il percorso; ogni giorno ha ora di partenza, chilometri e meteo suoi. I giorni oltre la previsione si dicono («la previsione non ci arriva ancora») e gli altri restano.
        - **Quota massima** (`services/loopGenerator.ts`): la rete dei sentieri ha solo salita e discesa di ogni tratto, ma la loro differenza è esatta. Basta quindi la quota di un incrocio, letta dal rilievo (`loopAnchor`, `anchorEle`), per avere quella di tutti gli incroci; quella della partenza, spesso a metà di un tratto, si legge a parte. Errore 2–3 m a metà dei punti, sotto 8 m nel 95%, 12,7 m al peggio. Un tratto è vietato se inizio più salita supera il limite meno 10 m. Poi l'app ricontrolla la quota vera del percorso (`searchLoops` in `utils/loopForm.ts`), scarta chi la supera e chiede i successivi. Misurato su 354 giri, 58 dei quali con partenza a metà di un tratto ripido: nessuno sopra; senza limite ci sarebbero andate 37 richieste su 120.
        - **Giri di più giorni** (`services/tripGenerator.ts`): misure «al giorno»; ogni notte in un posto diverso, in rifugi, bivacchi o tutti e due (due pulsanti che si accendono anche insieme), mai in quelli privati o senza nome. Le tappe con la luna messe a mano restano notti obbligate; un rifugio che è già una tappa conta una volta sola. Se sono le tappe obbligate ad allungare troppo i giorni, lo si dice. Al massimo 5 secondi di ricerca e 30 tappe.
        - **Al massimo un incrocio, come un «8»** (proprietario, 31/12/2026: «finché è un 8 può andare bene, ma non di più»). `utils/crossings.ts` conta sulla linea disegnata quante volte il giro ripassa da un posto dove è già stato; un tratto rifatto conta una volta, le code avanti e indietro (il sentierino del rifugio, il primo tratto rifatto al ritorno) non contano. Chi ne ha di più non si propone. Per trovarne abbastanza la ricerca evita i posti già toccati e rifà un giorno per volta tenendo fermi gli altri. Prima i giri di più giorni ne avevano quasi sempre due o più (4 giorni: 76 su 85 con tre o più). Se tutti si incrociano troppo, l'app lo dice. Vale per i giri di più giorni: quelli di un giorno non sono stati misurati.
        - **Misure** (6 zone, 30 partenze per richiesta, T3, solo rifugi, `scripts/misura-giri-giorni.mjs` con 1,5 secondi di tempo): almeno un giro con ogni giorno entro il 25% da quanto chiesto nel 97% per 2 giorni da 5 ore, 100% per 2 da 12 km, 97% per 3 da 5 ore, 73% per 3 da 12 km e 800 m, 93% per 4 da 6 ore, 73% per 5 da 5 ore; nessun giro con più di un incrocio. Tempo sul computer: 0,1–0,4 secondi di solito, 1,2 al massimo. Sul telefono dal Pordoi, tre giorni senza rete: 5–6 secondi compreso il calcolo finale.
        - **Solo bivacchi:** esce un giro buono in pochi casi (dal 3 al 33% delle partenze), perché bivacchi a una giornata l'uno dall'altro ce ne sono pochi: fra le sei zone solo attorno ad Asiago e alla Civetta. L'app lo dice e propone di aggiungere i rifugi.
        - **Limiti noti:** l'app non sa se un rifugio è aperto o ha posto, e lo scrive; sull'Ortles i rifugi sono pochi e cinque giorni spesso non escono.
        - Prove: `tests/giri.test.ts`, `tests/schermataGiri.test.tsx`, `tests/giornata.test.tsx`, scenario `trekking`.
   - Dopo viene la tenda (richiesta 48, `docs/gruppo-8-tenda.md`). Nel dividere i giorni tenere conto che il posto dove si dorme potrà essere anche un punto qualunque sulla mappa, non solo un rifugio.

## Ordine

1. Riprodurre i tre difetti sul telefono, trovarne la causa e correggerli, ognuno con la sua prova.
2. Completare lo studio di Komoot cominciato in `docs/piano-planner.md` (idee, non l'aspetto).
3. Prima di scrivere il generatore proporre al proprietario quali e quante scelte mostrare (Essenziale, Completa, Tutto), misurate sui dati veri: `docs/info-disponibili.md`.
4. Generatore di giri, anche senza rete: usa la rete dei sentieri già sul telefono e il rilievo per il dislivello.

## Cose utili già pronte

- Rete dei sentieri a 0,5 m (`mappe-2026-12-28`) e quote dal rilievo (`fetchAltitudes`, unica fonte).
- Un giro generato può diventare una traccia da seguire con la registrazione (`docs/gruppo-5-apk-nuovo.md`).

## Fatto significa

Ogni funzione provata sul telefono anche senza rete, ogni difetto corretto con la sua prova automatica, `npm run verifica` e `npm run documenti` passano, documenti aggiornati.

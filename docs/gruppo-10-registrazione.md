# Gruppo 10: registrazione dell'uscita (richiesta 72)

Aggiornato: 31 dicembre 2026. **Solo analisi**, scelta del proprietario: «per ora facciamo l'analisi, per le correzioni faremo dopo». Nessun codice cambiato.

## Che cosa ha detto il proprietario

- «Ci sono cose da vedere sul registra attività»; «magari da distinguere il tipo di attività da registrare»; di solito usa il Garmin, quindi per il telefono si affida a noi, guardando anche le altre app.
- «Hai visto che la posizione esce dalla vista mappa? Non si gira in direzione di dove si va».

## Il video della prova (30/12/2026, 2 minuti, in auto)

Il proprietario conferma: registrava mentre era in macchina. I valori da auto (velocità, passi a zero) sono quindi giusti; **l'auto era solo per la prova e non serve come tipo di attività** (proprietario, 31/12/2026).

Sta fuori dal repository: niente luoghi qui dentro.

| | Che cosa si vede | Perché |
|---|---|---|
| 1 | La posizione esce dallo schermo tre volte in due minuti; va ricentrata a mano | Nessuna parte del codice segue la posizione: il pulsante Posizione centra una volta sola (`handleLocateUser` in `App.tsx`) |
| 2 | La mappa resta sempre col nord in alto | La mappa si gira solo con due dita |
| 3 | La freccia è storta rispetto alla marcia, sempre dello stesso tanto | Viene solo dalla bussola: indica dove punta il telefono, non dove si va. La direzione e la velocità date dal GPS arrivano ma non vengono mai lette |
| 4 | La linea finisce dietro al pallino, a volte attaccata e a volte no | Pallino e linea hanno due orologi diversi. Nel GPX c'è un punto ogni 3 secondi (non 5: Android ne dà anche prima del tempo chiesto): in macchina sono 44 m, a piedi 3 o 4. Camminando si nota poco |
| 5 | Posizione riporta sempre allo stesso ingrandimento | Lo zoom è fisso a 16: si perde quello scelto |
| 6 | Durante la registrazione si apre la scheda di un locale | **Non è un difetto:** l'ha aperta il proprietario per provare. La scheda e la registrazione convivono |
| 7 | «Passi 0» e velocità da auto | **Non è un difetto:** valori giusti per una prova in macchina. Resta vero che l'app non sa quale attività si registra |
| 8 | Salita 7 m durante l'uscita, +1 m appena salvata | **Trovato e riprodotto.** Durante l'uscita la salita viene dal barometro. Al salvataggio `trueAltitudes` (`services/recorder.ts`) scarta tutto il barometro se anche un solo punto non ha quota, e usa il rilievo. Il primo punto può arrivare prima del barometro: nell'app di prova è successo in una registrazione vera su tre. Nel GPX le quote sono solo 19 e 20 m, senza decimali: sono quelle del rilievo |
| 9 | Appena salvata, nella scheda si leggono i nomi di altre due tracce e non quello dell'uscita | I nomi sono in fila e quello nuovo resta fuori dallo schermo |
| 10 | «Arrivo: circa alle…» su un'uscita già fatta | Il conto vale per una traccia da percorrere, non per una percorsa |
| 11 | Allargando la scheda la guida la copre subito | La guida parte la prima volta che si apre, anche a uscita appena salvata |
| 12 | Dopo il salvataggio si accende da solo un filtro sui punti | È quello «vicino al percorso», come per ogni GPX caricato |

## Il GPX della prova (il file sta fuori dal repository)

- 94 punti in 4 minuti e 42 secondi, uno ogni 3 secondi, mai più di 5: **nessun buco**. 4,1 km, media 52,8 km/h, come nell'app.
- Nelle 25 attività del Garmin del proprietario c'è un punto ogni 3–4 secondi: come frequenza siamo pari.
- Le quote sono quelle del rilievo, non del barometro (cosa 8 della tabella). È la cosa più importante da correggere: in montagna si perde la misura più precisa della salita.
- Manca il tipo di attività (`<type>`).

Altre cose trovate leggendo il codice, non visibili nel video:

- Iniziare una registrazione non accende il pallino: se non si è mai premuto Posizione, sulla mappa c'è la linea ma non dove ci si trova.
- Posizione centra sullo schermo intero: con una scheda aperta sotto, il pallino può finire dietro la scheda.
- Le pause contano nel tempo e nella velocità media dell'uscita salvata, mentre durante l'uscita no.
- Il tipo di attività ha già un posto: il GPX lo può contenere (`<type>`), l'app lo legge e lo mostra nei GPX del Garmin, ma non lo scrive nelle proprie uscite.
- Oltre 144 km/h i punti sono scartati; niente altro distingue un'auto da una persona a piedi.

## Come fanno le altre app

Letto nei manuali e nel codice pubblico (31/12/2026), le parti che contano ricontrollate alla fonte. Provate anche sul telefono, da fermi, il 31/12/2026: vedi sotto.

| | Che cosa fanno |
|---|---|
| Seguire la posizione | OsmAnd e Organic Maps: la mappa segue finché non la si sposta. Nessuna delle due comincia a seguire perché parte la registrazione |
| Dopo averla spostata | Durante una registrazione semplice OsmAnd e Organic Maps non tornano da sole: si tocca Posizione. Tornano da sole solo in navigazione (15–20 s). Locus Map ha un ritorno dopo 5 s, da accendere |
| Girare la mappa | Organic Maps e Mapy: primo tocco su Posizione segue col nord in alto, secondo tocco gira. OsmAnd usa un pulsante a parte |
| Con quale direzione | Quella del GPS quando ci si muove (OsmAnd da 1,8 km/h, Organic Maps da 2,5), la bussola da fermi (Organic Maps, dopo 3 s). Mapy gira con la bussola e un utente si lamenta che la mappa «impazzisce» |
| Punto sullo schermo | Al centro col nord in alto; più in basso quando la mappa gira, per vedere più strada davanti (OsmAnd, Locus) |
| Tipo di attività | Scelto prima di partire (Strava, Garmin, Locus), correggibile dopo (Strava, Mapy). Cambia i numeri mostrati, a volte quanti punti si salvano |
| Riconoscerlo da soli | Android sa dire solo: a piedi, di corsa, in bici, in auto, fermo. Niente sci, ciaspole, ferrata, impianti. Può arrivare in ritardo |
| Auto finita per sbaglio nell'uscita | Strava la controlla dopo il caricamento e chiede di tagliare. Locus taglia inizio, fine o un pezzo in mezzo |
| Pausa automatica | Strava la sconsiglia per camminate ed escursioni: ci si ferma troppo spesso. L'app fa già bene così: non si ferma e conta a parte il tempo in movimento |

Visto sul telefono (da fermi, niente registrato o salvato):

- **Mapy:** primo tocco su Posizione centra col nord in alto, secondo tocco gira la mappa. Dopo averla spostata non torna da sola (aspettati 7 secondi); il pulsante cambia disegno: pieno quando segue, vuoto quando no. Avviare la registrazione non riporta la mappa sulla posizione. Prima di partire non chiede l'attività, offre solo la pausa automatica (spenta). Durante: distanza, tempo e velocità in una barra. Avvisa se è acceso il risparmio energetico.
- **OsmAnd:** spostata la mappa il pulsante diventa blu pieno, cioè «toccami per tornare»; non torna da sola (aspettati 8 secondi).
- **Komoot:** l'attività si sceglie accanto al pulsante «Inizia», già compilata con l'ultima. Avvisa del risparmio energetico.
- **Strava:** non provata, all'apertura chiedeva di completare un'attività vera del proprietario.
- **Da provare in movimento:** se la mappa segue bene camminando e con che direzione si gira.

Due idee da tenere: il disegno del pulsante che dice se la mappa sta seguendo, e l'attività già compilata accanto a «Inizia».

## Proposta, da scegliere

| Misura | Che cosa contiene |
|---|---|
| **Essenziale** | La mappa segue la posizione mentre si registra. Posizione: un tocco segue col nord in alto, il secondo gira la mappa verso dove si va, spostare la mappa ferma tutto. Resta l'ingrandimento scelto; il pallino sta nella parte libera sopra le schede. Freccia: direzione del GPS in movimento, bussola da fermi. Linea attaccata al pallino. Quote del barometro tenute anche se manca al primo punto. Dopo il salvataggio: nome dell'uscita in vista, niente guida sopra, niente «Arrivo» |
| **Completa** (consigliata) | In più il **tipo di attività**: proposto dallo Sport già scelto, si cambia prima o dopo, scritto nel GPX. Decide i numeri della scheda (per esempio passi solo a piedi, velocità sugli sci). Niente auto. Taglio di inizio e fine dell'uscita. Stessa salita durante e dopo |
| **Tutto** | In più riconoscimento automatico dell'attività, risalite in funivia separate da sole, ingrandimento che cambia con la velocità, precisione diversa per ogni attività |

Perché Completa: risolve quello che il proprietario ha segnalato e la richiesta del tipo di attività senza pulsanti nuovi (Posizione c'è già, il tipo sta nella scheda di partenza). Di «Tutto» il riconoscimento automatico è la parte più debole: Android non conosce gli sport di montagna.

Da rispettare quando si farà: mai spostare la mappa da sola con il mirino acceso (pianificatore, scelta della casa) o con la scheda di un punto aperta; il pulsante che rimette il nord deve fermare anche il giro; oggi sotto 3,5 gradi la mappa scatta a nord da sola e disturberebbe chi cammina verso nord; Bassi consumi spegne la bussola.

**Quali attività avere: da decidere insieme** (proprietario, 31/12/2026: «poi decideremo anche che attività avere»). Base di partenza: gli Sport già nell'app; auto esclusa. Portargli un elenco con una proposta prima di scrivere codice.

## Da fare per finire l'analisi

- Direzione e velocità del GPS nella pagina: da fermi arrivano vuote (misurato). In movimento non ancora provato: serve una camminata o la prossima uscita.

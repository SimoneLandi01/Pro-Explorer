# Regole di interazione (coerenza dell'app)

Richiesta del proprietario (21/12/2026): «molta coerenza». Queste regole valgono per tutta l'app; ogni modifica nuova le deve rispettare. Se una regola cambia, si cambia qui prima del codice.

## Tre tipi di elementi

| Tipo | Quali sono | Si chiude con | Il tocco sulla mappa |
|---|---|---|---|
| **Menu** (a comparsa, temporanei) | Mappa e Livelli, Percorsi, Filtri, ordine della Lista, lista di scelta quando il dito prende più cose | tocco fuori, X, Indietro | chiude il menu e basta |
| **Schede** (informazioni che si consultano) | scheda del punto tenuto premuto (anche sentieri, cime, rifugi in basso), scheda completa del punto, scheda della traccia (statistiche), pianificatore, meteo, destinazione «Punta» | **solo X** (o la freccia) e Indietro | **non le chiude** |
| **Pagine intere** | Impostazioni, Centro Mappe, SOS, Legenda | freccia in alto e Indietro | — |

## Pulsanti della mappa

Disposizione scelta dal proprietario il 30/12/2026, provata da lui (misure in `docs/richieste-27-12-2026.md`):

- in alto, prima fila: Lista, Cerca, targhetta «Senza rete», 3D, Filtri; seconda fila: Sport sotto la Lista, filtri attivi (chip) in mezzo, Percorsi sotto i Filtri;
- in basso a destra, dall'alto: Bussola (solo a mappa girata), Mappe, Posizione, + e −;
- in basso a sinistra, dall'alto: bollettino valanghe (dal 31/12/2026, solo dove c'è), SOS, meteo, scala nell'angolo.

È la disposizione di partenza: ognuno la cambia da Impostazioni › Aspetto (`docs/gruppo-9-configurabile.md`).

**Schermate da sistemare** (31/12/2026): un gesto solo ovunque, come la home del telefono. Trascinare sposta, toccare toglie o rimette, i posti buoni sono tratteggiati. Una schermata nuova da sistemare usa `components/Arranger.tsx`, niente elenchi con maniglie.

**Movimenti** (31/12/2026: «sale e scende un pochino», «i pulsanti non si muovono in modo fluido»): aprendo o chiudendo qualcosa niente salta e niente torna indietro. Lo misurano gli scenari `animazioni` e `animazioni-schede`; una schermata nuova che si apre sulla mappa va aggiunta lì.

1. **Tocco sulla mappa**: non nasconde nulla, i pulsanti restano sempre. (Cambiato il 23/12/2026, scelta del proprietario: prima il tocco li nascondeva tutti.)
2. **Si apre una scheda** (pressione lunga): la scheda è larga come lo schermo e i pulsanti le salgono sopra, come con la scheda della traccia (proprietario, 30/12/2026; prima la scheda lasciava libera la colonna). Se manca il posto spariscono solo + e −. Con la scheda allargata i pulsanti restano sotto: si riduce o si chiude la scheda.
3. **Spostare, zoomare, ruotare la mappa** non cambia i pulsanti.
4. **Il pianificatore è un ambiente a sé** (proprietario, 30/12/2026). Il tocco sulla mappa mette le tappe; con un menu, il pannello o una tappa scelta aperti, il primo tocco li chiude e basta. Restano ricerca, Filtri, 3D, Mappe e posizione, sopra la barra. Non ci sono Lista, omino, percorsi, + −, SOS e meteo: si ritrovano chiudendolo con la X, e le tappe restano in sospeso nella riga verde in alto. La barra è alta sempre uguale, così il mirino sta fermo: avvisi e domande («Aggiungi …», «Togli») compaiono sopra la barra. Indietro chiude una cosa alla volta. Dal 31/12/2026 il pannello è largo come lo schermo e si trascina a tre altezze (ridotto, due terzi, tutto schermo: `hooks/useSheetDrag.ts`); quello che si è già trovato, come i giri proposti, si riduce e si riapre, non si perde. **Tenere premuto** apre la scheda del punto senza mettere tappe; lì «Tappa» lo aggiunge.
   **Mentre si sceglie la casa** restano Mappe, posizione e SOS.
   **Taglia, unisci o ripara traccia e dito sul profilo**: i pulsanti spariscono e tornano da soli a lavoro finito.
   Il tocco che chiude un menu non fa altro: non mette e non toglie tappe.
5. **Ricerca**: un pulsante quadrato uguale su Mappa e Lista, arancione se c'è un testo cercato; apre la ricerca a tutto schermo. **Ricerca aperta**: la barra in alto è sempre visibile.

## Tocco e pressione lunga

- **Tocco su un segnaposto** (rifugio, bivacco, fontana, punto panoramico…): apre la scheda in basso, uguale per tutti i punti (scelta del proprietario, 23/12/2026; prima un fumetto sopra la mappa). Mentre si disegna aggiunge una tappa; mentre si sceglie la casa non fa nulla.
- **Tocco singolo** sulla mappa: chiude il menu aperto, se c'è. Non apre informazioni e non nasconde i pulsanti.
- **Zona del pericolo valanghe** (proprietario, 31/12/2026): con il livello acceso e la mappa lontana (zoom sotto 12) il tocco apre il bollettino della zona. Non con una scheda o un menu aperti.
- **Trascinare una scheda** (difetto 227): la testata intera ha la classe `sheet-grip` (`index.css`), che prende anche 16 px sopra il bordo, in mezzo. Un tocco sulla barretta allarga o riduce. Una scheda nuova usa la stessa classe e si prova con dita vere (scenario `maniglie`).
- **Pressione lunga**: apre la scheda di quello che c'è sotto il dito (punti, tracce, sentieri, ferrate, impianti; sul vuoto quota, coordinate e meteo). Una nuova pressione lunga sostituisce la scheda aperta. I punti non accesi nei Filtri si aprono solo così, non col tocco singolo (confermato dal proprietario, 23/12/2026).
- Eccezioni dove il tocco agisce: disegno del percorso (mette tappe), scelta della casa (porta lì il mirino), scelta della destinazione di «Punta», segnaposto grandi dei tipi scelti nei Filtri, icone delle webcam (per ora solo in «Pro Explorer Test»).

- **Profilo della traccia** (proprietario, 27/12/2026): un dito mostra i dati del punto, due dita confrontano due punti; il confronto resta leggibile quando si alzano. **Scheda ridotta:** nessun pulsante, profilo a tutta larghezza, un nuovo tocco con un dito chiude il confronto. **Altri profili (scheda intera, pianificatore, giri proposti):** sotto il profilo tre pulsantini uguali ovunque, punti, confronto e colori (proprietario, 31/12/2026); da accesi i punti si vedono anche sulla mappa lungo la traccia, pure a scheda chiusa, come gocce uguali a quelle dei filtri: il tocco apre la scheda del punto; col confronto acceso un dito sposta il punto più vicino.

## Altri pulsanti con una scheda aperta

- Aprire un menu (Livelli, Percorsi, Filtri): il menu si apre sopra, la scheda resta; chiuso il menu, la scheda è ancora lì.
- Aprire una pagina intera (Impostazioni, Centro Mappe, SOS): copre tutto; tornando, la scheda è ancora lì.
- La mia posizione, + e −: agiscono sulla mappa, la scheda resta.

## Stile scelto

Scelto dal proprietario il 31/12/2026 sulla pagina campione (`docs/stile/campione.html`). Vale per tutto quello che si disegna da qui in poi.

- **Testi:** cinque grandezze, 11, 12, 13, 15 e 18 px («piccoli»); chi vuole li ingrandisce in Impostazioni › Aspetto (medi 12, 13, 14, 16, 20; grandi 13, 14, 16, 18, 22).
- **Arancione e verde:** quelli di oggi, in poche tonalità: arancione pieno, testo, bordo e sfondo leggero; verde pieno, testo e sfondo, solo per «va bene» e percorso pianificato.
- **Angoli:** 16 px le schede, 12 px pulsanti e riquadri, tondo il resto.
- **Testata delle schede:** una sola per tutte, titolo a sinistra, barretta al centro della scheda, X a destra.
- **Pulsanti:** alti 36 px con la zona di tocco da 44; uno solo principale per scheda, arancione pieno.
- **Meno pulsanti** (proprietario, 31/12/2026: «basta rifugi e bivacchi, posso selezionarli entrambi: è più dinamico e risparmi un pulsante. Anche il resto dell'app deve seguire questa filosofia, non deve essere per forza tutto visibile»):
  - niente pulsanti per «tutti», «nessuno», «entrambi», «spento»: se le scelte stanno insieme si accendono insieme, se ne vale una sola ritoccarla la spegne;
  - un sì o no è un pulsante solo, non due;
  - due pulsanti restano solo per alternative vere, dove uno dei due serve sempre (Oggi o Domani, Escursionismo o Alpinismo);
  - quello che si usa di rado sta in un gruppo chiuso (`MenuGroup`), con il numero delle scelte accese.
  - Applicata nella 1.17.0 a: Proponi un giro, Filtri, Legenda, tipi nella Ricerca, Avviso fuori percorso, «linea retta» del pianificatore. La controlla `tests/stile.test.ts`.
- **Dove sta nel codice:** testi e angoli in `tailwind.config.js`, misure in `index.css` (`--testo-1`…`--testo-5`), testata in `SheetHeader` (`components/PanelUi.tsx`). `tests/stile.test.ts` ferma ogni classe fuori tabella; sul telefono lo scenario `aspetto` cerca scritte tagliate con le tre grandezze. Le caselle da spuntare e le targhette hanno angoli da 6 px: con 12 diventerebbero tonde.
- **Schermate nuove o molto cambiate:** mandare l'immagine al proprietario prima di pubblicare. Le correzioni piccole si pubblicano come sempre.
- **App configurabile:** è la direzione dei prossimi lavori. Per ogni cosa nuova chiedersi se la persona vorrebbe regolarla, e proporlo. Un pulsante nuovo della mappa entra in `services/layoutChoices.ts`; se si può togliere, il suo menu si apre dalla cima della Lista (`RemovedButtons`).

## Aspetto uguale

Deciso il 23/12/2026 (punto 3 di `docs/analisi-grafica.md`). La stessa cosa si disegna e si chiama sempre allo stesso modo. Controllo automatico: `tests/aspetto.test.ts` e `tests/contrasto.test.ts`.

| Cosa | Regola | Dove sta |
|---|---|---|
| Scheda di un punto | sempre in basso, larga come la barra in alto (`--scheda-punto` alza i pulsanti della mappa); quattro pulsanti uguali (Dettagli, Percorso, Punta, Preferito); meteo e segnale della sola rete scelta nel profilo | `components/InspectedPointCard.tsx`, `utils/mapPoint.ts` |
| Scheda completa | nome e quota nella testata; quattro pulsanti uguali a quelli della scheda in basso (Mappa, Percorso, Punta, Preferito), poi dati, meteo, luce, acqua, segnale, note, «Altro». Mai un riquadro dentro un altro; testi da 12, pulsanti da 44 | `components/PoiDetailPanel.tsx`, `Action` in `components/PanelUi.tsx` |
| Riga di un punto in un elenco | simbolo e distanza con freccia a sinistra, nome e quota, poi tipo e comune; a destra un solo pulsante. Uguale nella Lista e nella ricerca | `components/PoiRow.tsx` |
| Meteo di un posto | stessi riquadri e stesse parole della scheda completa; prima adesso e le ore, poi gli altri valori. Parole intere, mai sigle; accanto a un indice (UV, aria) la parola che lo spiega | `components/WeatherPanel.tsx`, `components/WeatherNow.tsx`, `utils/weatherText.ts` |
| Pulsanti | **bassi da vedere, comodi da toccare** (proprietario, 29/12/2026: quelli grandi occupano spazio e sono brutti). Alti 36–40, ma il dito li prende su almeno 44 grazie a una zona invisibile. Tra due pulsanti uno sopra l'altro servono 8 px. Testi da 12 in su. Dalla 1.9.32 in tutti i pannelli; restano com'erano i pulsanti sopra la mappa, la barra di disegno, SOS, i campi della partenza e le righe di solo testo | classi `touch` e `touch-all` in `index.css` |
| Punto scelto | sulla mappa diventa una goccia grande col suo simbolo, per ogni tipo (rifugi, panchine, cartelli, bagni, parcheggi, cime…), acceso o no nei Filtri; l'icona piccola sotto sparisce (il nome resta) e torna chiudendo la scheda. Il cerchietto resta solo per un punto vuoto | `services/mapIcons.ts` |
| Novità | dopo un aggiornamento si aprono da sole una volta, prima della guida e mai sopra SOS; X, «Ho capito» o Indietro le chiudono. «Fammi vedere come funziona» apre i menu cambiati e mostra i soli passi nuovi della guida. Elenco completo in Impostazioni, Informazioni | `components/WhatsNew.tsx`, `services/changelog.json` |
| Gruppi di punti | un pallino nero per ogni tipo, col numero e il bordo del colore del tipo; stesso colore dell'icona nei Filtri. Il tocco ingrandisce | `services/mapIcons.ts` (`POI_COLORS`) |
| X per chiudere, maniglia, titoli, caselle | un solo disegno: X da 44, titolo come «Mappe», mai tutto maiuscolo | `components/PanelUi.tsx` |
| Salita e discesa | salita arancione, discesa azzurra (rosso solo per pericolo) | – |
| Tempo | «27 min», «3 h», «3 h 14 min» | `fmtDuration` in `utils/poiText.ts` |
| Numeri | virgola; se il dato manca «–», mai 0 | `fmtNum`, `fmtMax` in `utils/poiText.ts` |
| Elenco dei percorsi | lo stesso nel menu Percorsi e in Impostazioni › I miei percorsi: tocco sul nome = sulla mappa, poi mostra/nascondi, statistiche, rimuovi | `components/TrackList.tsx` |
| Legenda | simboli della mappa col loro bordo bianco (`mapIconSvg`), linee e colori letti dallo stile vero della mappa; mai disegni o colori riscritti. Un simbolo o una linea nuova sulla mappa riceve la sua voce: `tests/legenda.test.tsx` fallisce se manca | `services/mapLegend.ts`, `components/LegendPage.tsx` |
| Pulsante «i» | spiega una funzione poco comune: «i» grigia a destra del nome, tocco da 44, apre dal basso una scheda con A cosa serve, Da dove viene, Cosa non dice. Non cambia mai la voce accanto; X, tocco fuori o Indietro tornano a quello che c'era sotto. Gli avvisi di sicurezza restano sulla schermata, non dentro la «i» | `InfoButton` in `components/PanelUi.tsx`, `services/infoTexts.ts` |
| Posti del meteo | elenco a parte dai preferiti: mai la stella, che vuol dire preferito. Striscia in alto nel Meteo, un tocco apre la previsione; «Aggiungi» e «Togli» accanto al nome | `components/WeatherPlaces.tsx` |
| Cercare un luogo dentro l'app | nome, poi tipo, quota e paese; non usa la rete. Lo stesso per «Casa» e Meteo | `components/PlaceSearch.tsx` |
| Senza rete | ciò che senza rete non mostra niente resta al suo posto, grigio, con scritto «Serve la rete»; mai nascosto (29/12/2026). Se era acceso si può ancora spegnere, la «i» resta premibile. Chi ha dati salvati non si spegne: dice quanto sono vecchi. In alto un solo segnale, la targhetta «Senza rete» o «Modalità offline» (arancione se qui la mappa non è salvata): toccandola dice che cosa funziona (30/12/2026). Un sito si apre solo con `SiteLink` | `off` di `Tile`, `NEEDS_NET` e `OFF_LOOK` in `components/PanelUi.tsx`, `components/SiteLink.tsx`, `hooks/useOnline.ts` |
| Aggiornamento pronto | un pallino arancione solo: sulla mappa sul pulsante della Lista, nella Lista sull'ingranaggio delle Impostazioni. Mai sull'omino (28/12/2026) | `UpdateDot` in `components/UpdateChecker.tsx` |
| Parole | «percorso»; mai «Tour», «Giro», «Itinerario» (gli itinerari di scialpinismo restano itinerari) | – |
| Contrasto | testi almeno 4,5; con «Contrasto alto» (Impostazioni → Aspetto) almeno 7 | colori in `index.css`, usati da `tailwind.config.js` |

Le X piccole che non chiudono (svuotare una casella, togliere una tappa) possono essere diverse.

## Tasto Indietro

Chiude l'elemento più in alto, uno alla volta: pagina intera → menu → scheda → lista. In una sotto-pagina delle Impostazioni torna all'elenco. Nel disegno termina il disegno. In taglia/unisci traccia esce dal lavoro (il pannello resta); chiudere il pannello della traccia esce sempre dal lavoro. Senza niente aperto chiede «Uscire da Pro Explorer?» (Resta / Esci); Indietro di nuovo o un tocco fuori chiude la domanda, «Esci» manda l'app in background (21/12/2026, per evitare uscite con tocchi involontari). L'unico gestore di Indietro è in `App.tsx` (ascoltatore `backButton` di `@capacitor/app`); in `index.tsx` non ce n'è più.

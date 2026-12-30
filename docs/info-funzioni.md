# Pulsanti «info»: elenco delle funzioni da spiegare (richiesta 8)

**Stato: fatto con la 1.9.22 (29/12/2026).** Le 16 consigliate sono state approvate dal proprietario il 28/12/2026, il disegno il 29/12/2026 con la «i». Le 4 facoltative restano fuori.

## Regola usata per scegliere

- Entra una funzione se è complessa o poco comune **e** la schermata oggi non la spiega. La guida si vede una volta sola: non basta.
- Resta fuori ciò che ha già la spiegazione accanto, per non dire due volte la stessa cosa.
- Ogni «info» dice tre cose, in poche righe: a cosa serve, da dove viene il numero, cosa **non** dice.
- Gli avvisi di sicurezza restano sempre visibili: non si nascondono dentro «info».

## Approvate (16)

| # | Dove | Funzione | Cosa spiega |
|---|---|---|---|
| 1 | Mappe | Pendenze oltre 30° | I colori sono fasce di pendenza: sotto 30° niente colore. Calcolate dal rilievo: salti e canalini stretti possono mancare. Un punto senza colore può stare sotto un pendio ripido |
| 2 | Mappe | Esposizione dei versanti | Verso dove guarda il pendio: nord tiene neve e ghiaccio, est riceve presto il sole, sud scalda di più. Accenderla spegne le pendenze |
| 3 | Mappe | Neve stimata | Meteo da metà settembre corretto con le foto dal satellite (niente storico degli inverni). Dice solo se c'è neve, non quanta. Meno sicura nel bosco e subito dopo una nevicata |
| 4 | Mappe e scheda del punto | Copertura e segnale del telefono | Stima da antenne vere, montagne e boschi in mezzo. Non sa di guasti, 4G o 5G. Non è una misura |
| 5 | Scheda del punto | Valanghe | Il cerchietto mostra i versanti critici. Il riquadro confronta pendenza, quota e versante del punto con il bollettino. Verde non vuol dire sicuro |
| 6 | Traccia GPX | Fondo e difficoltà CAI / SAC | Cosa vogliono dire T, E, EE, EEA e T1–T4+. Dove la mappa non ha il dato, l'app lo ricava da pendenza e quota |
| 7 | Traccia GPX | VAM, pendenza massima, velocità | VAM = metri di salita in un'ora, solo con le ore registrate («–» altrimenti). Senza ore la velocità è stimata col passo del profilo |
| 8 | Traccia GPX | Ripara | Riporta la linea sui sentieri; dove non ce ne sono resta com'è. Prima si vede in verde, poi si decide |
| 9 | Traccia GPX | Modifica i punti | La traccia diventa una serie di tappe da spostare; tra le tappe la linea resta l'originale |
| 10 | Traccia GPX | Meteo sul percorso | Tre punti: partenza, quota massima, arrivo, ognuno all'ora prevista di passaggio. Il resto del percorso non è controllato |
| 11 | Disegna percorso | Sentiero o linea retta, escursionismo o alpinismo | Linea retta non guarda il terreno. Escursionismo evita ferrate e tratti T5–T6 se c'è un'alternativa, alpinismo no; vale solo con la mappa Montagna scaricata, altrimenti la barra di disegno avvisa (dalla 1.9.23) |
| 12 | Scheda del punto | Punta | Direzione e distanza in linea d'aria. Il tempo aggiunge un quarto di strada: non segue un sentiero vero |
| 13 | Il mio profilo | Passo | Come nascono i tempi: strada e dislivello insieme, senza soste. Dove valgono, e che il disegno del percorso usa invece la sua (lenta, normale, veloce) |
| 14 | Filtri | Dotazioni | I dati vengono da OpenStreetMap e spesso mancano: con «Nascondi privati» e «Nascondi a pagamento» chi non ha il dato resta, con tetto, stufa e posti letto no. L'acqua è cercata entro 300 m in linea d'aria |
| 15 | Dati e backup | Forza modalità offline | Blocca tutta la rete dell'app: si usano solo i dati salvati. Cosa smette di aggiornarsi e quando conviene |
| 16 | Dati e backup | Svuota database locale | Cancella tracce, punti creati, luoghi cercati e percorso in corso; restano mappe scaricate, impostazioni e note (provato il 29/12/2026). Fare prima un backup |

**Aggiunte con la 1.9.37 (30/12/2026):** registrazione dell'uscita, avvisi di pericolo meteo, bassi consumi e widget. In tutto 20 testi, controllati allo stesso modo.

## Facoltative (4), fuori per decisione del 28/12/2026

| # | Dove | Funzione | Perché è in dubbio |
|---|---|---|---|
| 17 | Meteo | Zero termico, punto di rugiada, AQI, UV | Parole tecniche, ma comuni nelle app meteo |
| 18 | Il mio profilo | Dispendio stimato | È solo peso più zaino per un numero fisso: forse meglio toglierlo che spiegarlo |
| 19 | Dettagli del percorso | Andatura lenta, normale, veloce | Si capisce quasi da sola |
| 20 | Preset sport | Cosa ricorda ogni sport | La pagina ha già due righe che lo dicono |

## Fuori

SOS (deve restare immediato), webcam, radar, scialpinismo, mappe offline e qualità del satellite, distanza da casa, operatore, bottoni della scheda: la spiegazione c'è già. Simboli e colori della mappa: c'è la legenda.

## Com'è fatto

- **Icona:** «i» nel cerchio, scelta dal proprietario. Vuol dire solo «spiegazione» o «Dettagli» (scheda del punto): «Il percorso in breve» aveva la stessa icona senza essere un pulsante, ora ha quella del percorso.
- **Pulsante:** `InfoButton` in `components/PanelUi.tsx`, grigio, senza bordo, tocco da 44. Riquadri e gruppi lo ricevono con `info="..."` (`Tile`, `MenuGroup`): sta sopra o accanto, mai dentro un altro pulsante, e non accende né spegne la voce.
- **Scheda:** `components/InfoSheet.tsx`, una sola per tutta l'app, aspetto di «Novità». Si chiude con X, tocco fuori o Indietro; quello che c'era sotto resta com'era.
- **Testi:** `services/infoTexts.ts`, sempre «A cosa serve», «Da dove viene», «Cosa non dice», una o due frasi l'uno. Se cambia una di queste funzioni si rilegge anche il suo testo. Chi corregge il difetto 157 cambia la voce `grade`.
- **Dove sta la «i» quando la funzione è in più posti:** segnale nel menu Mappe e nella scheda del punto; passo nel profilo e nel preset dello sport; «Punta» solo nella barra della destinazione, dove si legge il tempo (dalla 1.9.27 non più nella scheda completa) (nella scheda in basso i quattro pulsanti non lasciano spazio). VAM, pendenza massima e velocità hanno una «i» sola, accanto a VAM.
- **Traccia:** Ripara, Inverti, Taglia, Unisci, Punti e Annulla stanno su due righe da tre, altrimenti la «i» non ci entrava.
- **Rilettura del 29/12/2026:** ogni frase confrontata col codice; 13 testi corretti e trovati i difetti 158–162. Un testo nuovo o cambiato va controllato allo stesso modo.
- **Prove:** `tests/info.test.tsx` (20 testi, tre parti, ogni testo ha il suo pulsante, numeri uguali al codice) e scenario `info` (tutte e 20 toccate davvero sul telefono).

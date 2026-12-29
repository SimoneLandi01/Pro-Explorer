# Pulsanti «info»: elenco delle funzioni da spiegare (richiesta 8)

**Stato: le 16 consigliate sono approvate dal proprietario (28/12/2026), le 4 facoltative restano fuori. I pulsanti sono ancora da costruire. I difetti 152–156, trovati preparando l'elenco, sono corretti con la 1.9.21.**

## Regola usata per scegliere

- Entra una funzione se è complessa o poco comune **e** la schermata oggi non la spiega. La guida si vede una volta sola: non basta.
- Resta fuori ciò che ha già la spiegazione accanto, per non dire due volte la stessa cosa.
- Ogni «info» dice tre cose, in poche righe: a cosa serve, da dove viene il numero, cosa **non** dice.
- Gli avvisi di sicurezza restano sempre visibili: non si nascondono dentro «info».

## Approvate (16)

| # | Dove | Funzione | Cosa spiega |
|---|---|---|---|
| 1 | Mappe | Pendenze oltre 30° | I colori sono fasce di pendenza: sotto 30° niente colore. Calcolate dal rilievo: salti e canalini stretti possono mancare. Un punto senza colore può stare sotto un pendio ripido |
| 2 | Mappe | Esposizione dei versanti | Verso dove guarda il pendio: nord tiene neve e ghiaccio, sud scalda prima. Accenderla spegne le pendenze |
| 3 | Mappe | Neve stimata | Unisce foto dal satellite, meteo e inverni passati. Dice solo se c'è neve, non quanta. Meno sicura nel bosco e subito dopo una nevicata |
| 4 | Mappe e scheda del punto | Copertura e segnale del telefono | Stima da antenne vere, montagne e boschi in mezzo. Non sa di guasti, 4G o 5G. Non è una misura |
| 5 | Scheda del punto | Valanghe | Il cerchietto mostra i versanti critici. Il riquadro confronta pendenza, quota e versante del punto con il bollettino. Verde non vuol dire sicuro |
| 6 | Traccia GPX | Fondo e difficoltà CAI / SAC | Cosa vogliono dire T, E, EE, EEA e T1–T4+. Dove la mappa non ha il dato, l'app lo ricava da pendenza e quota |
| 7 | Traccia GPX | VAM, pendenza massima, velocità | VAM = metri di salita in un'ora, solo con le ore registrate («–» altrimenti). Senza ore la velocità è stimata col passo del profilo |
| 8 | Traccia GPX | Ripara | Riporta la linea sui sentieri; dove non ce ne sono resta com'è. Prima si vede in verde, poi si decide |
| 9 | Traccia GPX | Modifica i punti | La traccia diventa una serie di tappe da spostare; tra le tappe la linea resta l'originale |
| 10 | Traccia GPX | Meteo sul percorso | Tre punti: partenza, quota massima, arrivo, ognuno all'ora prevista di passaggio. Il resto del percorso non è controllato |
| 11 | Disegna percorso | Sentiero o linea retta, escursionismo o alpinismo | Linea retta non guarda il terreno. Escursionismo evita ferrate e tratti T5–T6 se c'è un'alternativa, alpinismo no |
| 12 | Scheda del punto | Punta | Direzione e distanza in linea d'aria. Il tempo aggiunge un quarto di strada: non segue un sentiero vero |
| 13 | Il mio profilo | Passo | Come nascono i tempi: strada e dislivello insieme, senza soste. Dove valgono, e che il disegno del percorso usa invece la sua andatura |
| 14 | Filtri | Dotazioni | I dati vengono da OpenStreetMap e spesso mancano: con «Nascondi privati» e «Nascondi a pagamento» chi non ha il dato resta, con tetto, stufa e posti letto no. L'acqua è cercata entro 300 m in linea d'aria |
| 15 | Dati e backup | Forza modalità offline | Blocca tutta la rete dell'app: si usano solo i dati salvati. Cosa smette di aggiornarsi e quando conviene |
| 16 | Dati e backup | Svuota database locale | Cancella anche tracce, punti salvati, note e percorso in corso. Fare prima un backup |

## Facoltative (4), fuori per decisione del 28/12/2026

| # | Dove | Funzione | Perché è in dubbio |
|---|---|---|---|
| 17 | Meteo | Zero termico, punto di rugiada, AQI, UV | Parole tecniche, ma comuni nelle app meteo |
| 18 | Il mio profilo | Dispendio stimato | È solo peso più zaino per un numero fisso: forse meglio toglierlo che spiegarlo |
| 19 | Dettagli del percorso | Andatura lenta, normale, veloce | Si capisce quasi da sola |
| 20 | Preset sport | Cosa ricorda ogni sport | La pagina ha già due righe che lo dicono |

## Fuori

SOS (deve restare immediato), webcam, radar, scialpinismo, mappe offline e qualità del satellite, distanza da casa, operatore, bottoni della scheda: la spiegazione c'è già. Simboli e colori della mappa: c'è la legenda.

## Da dove partire

- Per la 6 tenere conto del difetto 157: la pendenza può alzare il grado anche dove lo dice la mappa.
- Un solo pulsante uguale ovunque, preso dallo stile già in uso, e un solo elenco di testi. Il disegno va fatto vedere al proprietario.
- Prima di scrivere il testo definitivo ricontrollare ogni frase nel codice; per la 16 provare in «Pro Explorer Test» cosa resta davvero.

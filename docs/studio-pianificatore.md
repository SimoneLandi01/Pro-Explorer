# Studio del pianificatore e dei giri ad anello

30/12/2026. Prove vere sul telefono: Komoot 2026.50.5 e «Pro Explorer Test», zona Passo Pordoi. In Komoot non è stato salvato niente. Scheda del lavoro: `docs/gruppo-6-pianificatore.md`. **Il proprietario decide che cosa entra nell'app** («fai tutte le analisi che servono, poi decidiamo»).

## Komoot provato a fondo (fino a 17 tappe)

| Prova | Risultato |
|---|---|
| Aggiungere una tappa | Tre tocchi: mappa, «Aggiungi alla fine» o «lungo il percorso», conferma. Prima di confermare mostra l'anteprima del tratto. Ricorda l'ultima scelta |
| «Lungo il percorso» | Può scegliere il tratto sbagliato: tappa messa su un sentiero già percorso, da 3,83 a 4,54 km senza motivo |
| Punto lontano dai sentieri | Va al sentiero più vicino, senza avviso |
| Spostare una tappa | Pressione lunga, tocco del posto nuovo, conferma. Il percorso di prima resta in grigio. Lo stesso gesto vale sulla linea |
| Riordinare | Maniglia nell'elenco. La partenza non ha maniglia. Le tappe si chiamano tutte «Punto di passaggio» |
| Inverti | Giusto: numeri rifatti, salita e discesa scambiate. In un giro chiuso la partenza resta ferma |
| «Andata e ritorno» | Torna alla partenza per la via più rapida: non ripassa per le tappe e non cerca un anello |
| Fuori rete | Linea dritta anche attraverso le pareti di Torre Roma, nessun avviso, salita uguale a prima |
| Otto tappe di fila dopo «Fuori rete» | Molti tratti sono diventati dritti e la partenza è cambiata. Causa non accertata: le linee dritte a sorpresa capitano anche a loro |
| Senza rete | Non aggiunge tappe: «Connessione internet assente» |
| Annulla | Un passo alla volta, sempre visibile. Svuotare chiede conferma |
| Dettagli | Quattro numeri, difficoltà (facile, moderato, difficile), andatura, profilo colorato per pendenza, superfici, tipi di strada, quota massima e minima. Meteo a pagamento |
| Preferenze | Migliore, meno dislivello, tranquillo, panoramico, più breve, tecnico. Evita: traghetti, terreno accidentato, salite ripide, scale. Nessuna scelta su ferrate o grado |
| Avvisi | Segnala «breve tratta di andata e ritorno» di 10 m, ma non i chilometri rifatti sulla stessa via |

**Anelli in Komoot.** Da Passo Pordoi al Rifugio Viel del Pan con «Andata e ritorno»: 6,34 km, tutti rifatti sulla stessa via. Aggiungendo a mano un punto sulla cresta: 6,35 km, ritorno diverso. L'anello c'era, ma bisogna già conoscerlo.

## Il nostro pianificatore con le stesse prove

Già corretto nel codice, **non ancora pubblicato** (prove in `tests/tappe.test.ts`):
- linee dritte tra le tappe: 0 tratti senza sentiero su 288 in sei zone; prima fino a 7 su 60;
- numeri e nomi mescolati dopo Inverti; partenza che cambiava invertendo un anello.

Da correggere, visti in queste prove:
1. La barra cresce da 221 a 329 punti su 800: il mirino si sposta e i tocchi nella metà bassa finiscono sulla barra.
2. Riordinare le tappe con freccine da 20 punti.
3. Toccando la scritta di una cima la tappa salta sulla cima, anche a decine di punti dal dito, e resta un pezzo dritto fuori sentiero.
4. Toccando la linea vicino a un nome (rifugio) la tappa va in fondo e non in mezzo: 4 km in più nella prova.
5. Una tappa con nome, trascinata altrove, tiene il nome vecchio.
6. Toccare il segnaposto di una tappa la toglie subito, senza avviso.

Già meglio di Komoot: una tappa con un tocco, calcolo senza rete, scelta Escursionismo o Alpinismo, pezzi fuori sentiero tratteggiati e segnalati.

Tutti e sei corretti con la 1.10.0: `components/PlannerBar.tsx` (barra sempre alta uguale, menu con tre puntini, pannello) e `components/StopList.tsx` (elenco con maniglia).

## Generatore di giri: misura sui nostri sentieri

Prototipo fuori dall'app: rete della zona attorno alla partenza, punti di svolta su incroci veri in direzioni diverse, ritorno che evita i tratti già fatti, taglio delle code, difficoltà massima come divieto. Partenze: incroci tra strada e sentiero in sei zone (Canazei, Pordoi, Paganella, Civetta, Asiago, Ortles). Difficoltà massima T3, ferrate escluse.

| Richiesta | Partenze | Entro 10% | Entro 15% | Tre giri buoni e diversi | Tempo tipico (computer) |
|---|---|---|---|---|---|
| 8 km | 60 | 100% | 100% | 90% | 35 ms |
| 5 ore | 60 | 100% | 100% | 98% | 64 ms |
| 10 km e 500 m | 60 | 75% | 88% | 63% | 38 ms |
| 12 km e 900 m | 60 | 68% | 73% | 47% | 129 ms |
| 6 ore e 1000 m | 24 | 29% | 67% | 29% | 328 ms |
| 20 km e 1200 m | 24 | 71% | 96% | 50% | 657 ms |

- «Buono»: scarto entro il 15% e meno del 20% di strada rifatta. Con meno del 10% rifatto: tra l'83% e il 97% dei casi.
- Con due obiettivi le richieste cadute sono quasi tutte a Paganella e Asiago. Dove il terreno non dà quella salita (Asiago: 675 m su 900) va mostrato il giro più vicino con lo scarto, senza rifiutare e senza nasconderlo.
- Il telefono è circa due volte più lento del computer (misurato). Casi peggiori fino a 10 secondi sul computer: serve un tempo massimo, tenendo il giro migliore trovato.
- Pordoi con passaggio a Viel del Pan: 6,3 km e 376 m, rifatto il 3%. È l'anello che Komoot non propone.
- Non ancora misurato: bellezza del giro, sentieri paralleli vicinissimi, stagione e neve, velocità dentro l'app.

## Le altre app (fonti lette e riverificate)

- Garmin: distanza e direzione, tre proposte. Strava: distanza e preferenza per le salite. Outdooractive: durata, solo sul sito. Mapy: partenza, attività e lunghezza, anche senza rete. MapPlanner: fino a tre giri da distanza o tempo.
- Trail Router mette in confronto più giri; la correzione dei giri troppo corti o lunghi ha portato i risultati entro il 10% dal 72,5% all'89,3% (dati loro, Regno Unito).
- I metodi «punti in cerchio» (GraphHopper, openrouteservice) non tengono conto del dislivello e lasciano code avanti e indietro.
- Un brevetto Naver (USA, Giappone, Corea) riguarda giri con dislivello calcolati da un servizio in rete: il nostro calcolo è nel telefono e con un altro metodo. Non è un parere legale.
- Non verificabile, da non usare: date e risultati del rifacimento di Komoot.

## Tre misure da scegliere

**Scelta del proprietario (30/12/2026): Tutto.** Approvate anche la ricerca a pulsante e la targhetta senza rete; il pianificatore diventa un ambiente a sé.

| | Essenziale | Completa (consigliata) | Tutto |
|---|---|---|---|
| Pianificatore | Sei difetti corretti, barra sempre bassa, menu con tre puntini, elenco con maniglia | In più: anteprima mentre si sposta una tappa col percorso di prima in grigio, avviso sui tratti rifatti, frecce e chilometri sulla linea | In più: preferenze (meno salita, più breve, evita strade), meteo lungo il percorso, più giorni |
| Giri: che cosa si chiede | Partenza, distanza **oppure** ore, difficoltà massima | In più: dislivello, due obiettivi insieme, punti obbligati | In più: direzione, cime o rifugi preferiti, quanta strada accettare |
| Giri: che cosa si vede | Un giro alla volta, «Un altro» | Tre giri diversi con km, salita, ore, difficoltà, parte rifatta e scarto dalla richiesta | In più: fondo, quota massima, punti d'acqua e rifugi lungo il giro |

Perché la Completa: è tutto quello che chiede la richiesta 32 e i dati la reggono. Tre obiettivi insieme (distanza, dislivello e ore) no: sono legati tra loro e spesso non esiste un giro che li rispetti.

## Barra di ricerca e stato senza rete (idea del proprietario, 30/12/2026)

«Possiamo anche trasformare la barra di ricerca in un pulsante quadrato normale, per tutte le schermate, e lo stato di offline che ora è nella barra lo rivediamo».

**Com'è oggi.** La barra è larga 202 punti su 360, ma toccandola si apre già la ricerca a schermo intero: nella barra non si scrive mai davvero. Lo stato senza rete compare in quattro posti: «Cerca (offline)», icona nella barra, «Meteo solo salvato» e «Mappa qui non salvata» in basso a sinistra. Nessuno dice se la rete manca o se è accesa la modalità offline.

**Proposta.**
- Ricerca: pulsante quadrato di 40 punti accanto a Lista, uguale agli altri, su Mappa e Lista. Apre la stessa ricerca di oggi. Libera circa 160 punti di mappa. Arancione quando c'è un testo cercato, come già fa il pulsante Filtri.
- Senza rete: un solo segnale, una targhetta «Senza rete» (o «Modalità offline») nello spazio liberato in alto, visibile solo quando serve. Toccandola dice che cosa funziona qui: mappa salvata sì o no, sentieri, meteo salvato con la sua data.
- I due riquadri in basso spariscono: al loro posto resta il meteo salvato, con la data.

Da toccare: `App.tsx` (barra e riquadri in basso), `components/SearchOverlay.tsx`, guida (`components/AppTour.tsx`, passo «search»), gli scenari che usano `data-tour="search"` (anche il controllo «mappa pronta» di `scripts/test-telefono/telefono.mjs`).

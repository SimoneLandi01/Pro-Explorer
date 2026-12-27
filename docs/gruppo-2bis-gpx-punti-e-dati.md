# Gruppo 2 bis: punti dentro il GPX e più dati dal file (idee, codice non iniziato)

Richieste 34, 35 e 37 del proprietario, notte tra il 27 e il 28/12/2026. Proposte da confermare con lui prima di scrivere codice.

## 34. Aggiungere punti al GPX

Richiesta: da «Cerca vicino al percorso» scegliere dei punti, aggiungerli allo stesso GPX, chiedere di salvare. Idea buona. Proposta:

- Nella scheda di un punto, con una traccia aperta, un pulsante «Aggiungi al percorso»; vale da ricerca vicino al percorso, gocce e mappa: un modo solo.
- Il punto entra nel file come `wpt` (standard GPX: di solito lo leggono anche orologi e altre app). **La linea non cambia:** niente deviazione verso il punto.
- Salvataggio nell'app subito e da solo, con «Annulla». La domanda solo per il file: «Esporta GPX», copia nuova, mai sopra l'originale.
- I punti aggiunti sono gocce come le altre e restano visibili anche con «Punti sul percorso» spento.

Oggi: `handleGpxUpload` in `App.tsx` legge i `wpt` solo per correggere la quota massima e ne butta nome e posizione: prima cosa da sistemare. Una traccia caricata non si può esportare; esistono l'esportazione dei punti (`exportPoisToGpx`) e del percorso pianificato, da riusare.

## 35. Più dati dal file

Letti il 27/12/2026 i 21 file veri del telefono (19 Outdooractive, 2 Komoot):

| Cosa c'è | In quanti | L'app la usa |
|---|---|---|
| Nome, quote | 21 | sì |
| Link alla pagina del percorso | 21 | no |
| Tipo (escursionismo o alpinismo) | 19 | no |
| Autore | 17 | no |
| Descrizione, fino a 800 caratteri | 13 | no |
| Orari sui punti | 2 | sì |
| Battito, cadenza, temperatura, `wpt` | 0 | battito e temperatura sì |

Dal file quindi: descrizione, tipo, link. Il resto si calcola da posizione e quote con dati già nell'app: tratto più ripido (dove e quanto lungo), salita più lunga, chilometri per fascia di quota, distanza tra un punto d'acqua o d'appoggio e il successivo, copertura del telefono lungo il percorso, anello o andata e ritorno, ora di arrivo rispetto al tramonto.

## 37. Riparare il GPX seguendo i sentieri

Richiesta: spesso un GPX registrato dal GPS non combacia coi sentieri; poterlo agganciare a quelli veri. Proposta:

- Pulsante «Segui i sentieri» accanto a Inverti, Taglia, Unisci, Punti. Prima un'anteprima: originale e riparata insieme, metri cambiati, poi conferma. «Annulla» sempre; l'originale non si perde.
- Si aggancia solo dove il sentiero è vicino e va nella stessa direzione. Dove non c'è (neve, scialpinismo, tracce fuori sentiero, sentieri mancanti in OSM) la linea resta com'è, segnata con un altro colore: **mai portare qualcuno su un sentiero che non ha fatto.**
- Un tratto alla volta, scelto coi due punti a confronto, oltre a tutta la traccia.
- Insieme: togliere i salti del GPS e i grovigli delle soste; quote rifatte dal rilievo (`fetchAltitudes`) dove la linea si sposta; orari conservati in proporzione.

**Già pronto nell'app, senza rete:** rete dei sentieri con `snapToTrail` e `findRoute` (`services/trailGraph.ts`), modifica e «Annulla» (`services/trackEdit.ts`). **Manca** l'aggancio dell'intera traccia: agganciare ogni punto al sentiero più vicino sbaglia ai bivi, sui tornanti e tra sentieri paralleli; serve scegliere la sequenza di tratti più probabile (map matching, modello di Markov nascosto). Idea già prevista in `docs/piano-planner.md` («rifai sui sentieri»).

**Prima di scrivere codice, misurare** sulle 21 tracce vere quanto distano dai sentieri: molte sono di Outdooractive, forse già disegnate sui sentieri; per la prova servono registrazioni GPS vere, per esempio dal Garmin. Si parte dalla lettura delle posizioni, senza scrivere nei documenti nomi o luoghi.

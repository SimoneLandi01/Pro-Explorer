# Gruppo 2 bis: riparazione (fatta), punti dentro il GPX e più dati dal file (da fare)

Richieste 34, 35 e 37 del proprietario, notte tra il 27 e il 28/12/2026. Confermate da lui il 28/12/2026 («parti dai GPX»): fatta la 37, prossima la 34, poi la 35.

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

## 37. Riparare il GPX seguendo i sentieri: fatto con la 1.9.8 (28/12/2026)

**Migliorato con la 1.9.9**, segnalato dal proprietario guardando la mappa: la verde ora segue ogni curva. Rete dei sentieri rifatta a 0,5 m (`mappe-2026-12-28`), prima 4 m.

Pulsante «Ripara» nella scheda intera. Anteprima sulla mappa: traccia originale più linea verde, intera sui sentieri e tratteggiata dove resta com'era; poi «Usa quella verde» o «Tieni l'originale». Con due punti a confronto ripara solo quel tratto. «Annulla» rimette l'originale anche dopo aver chiuso l'app (`LoadedTrack.beforeRepair`). Senza rete.

- **Calcolo:** `services/trackMatch.ts`, nel worker della rete dei sentieri. Sceglie la sequenza intera di sentieri più probabile (modello di Markov nascosto, Viterbi) tra «su questo sentiero» e «fuori sentiero». Un sentiero oltre circa 25-30 m non cattura la traccia: **mai portare qualcuno su un sentiero che non ha fatto.**
- **Quote e orari** restano quelli della traccia, riportati sui punti nuovi: mescolarli col rilievo creerebbe gradini falsi.
- **Come Komoot** (due scelte: originale o adattata, tratteggio dove il sentiero manca), ma Komoot può spostare partenza e arrivo o deviare tratti; qui fuori dai sentieri la linea non si tocca.

Misure del 28/12/2026:

| Prova | Risultato |
|---|---|
| 21 tracce di `Download/GPX`, distanza dal sentiero | di solito 1-9 m; una per il 44% lontana dai sentieri |
| Percorsi noti sporcati con errore GPS di 4 / 8 / 14 m, parte sbagliata | 0,6% / 1-2% / 8% (punto per punto: 2% / 8% / 22%) |
| 63 tracce vere riparate | nessun pezzo perso (al massimo 53 m dalla linea originale), quota massima uguale entro 2,3 m |
| Verde rispetto al sentiero, 63 tracce vere | 1.9.8: 95% entro 2,6 m, massimo 20 m; 1.9.9: massimo 0,01 m (sul telefono 0,6 m dal disegno della mappa) |
| Sentieri ad anello veri, percorsi nei due versi con rumore GPS | 128 su 128 riparati bene |
| Tempo | 5-50 ms per traccia; sul telefono 3-4,5 s la prima volta, per caricare la rete |

**Limiti:** con errori GPS forti (14 m e oltre) può sbagliare un bivio: per questo c'è l'anteprima. I salti isolati del GPS lontano da ogni sentiero restano, tratteggiati (2 in 63 tracce): senza orari non si distinguono da una cima raggiunta fuori sentiero.

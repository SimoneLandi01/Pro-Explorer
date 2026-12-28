# Gruppo 2 bis: riparazione, punti dentro il GPX e più dati dal file (fatto)

Richieste 34, 35 e 37 del proprietario, notte tra il 27 e il 28/12/2026, confermate da lui il 28/12/2026. Fatte: la 37 con la 1.9.8, la 34 e la 35 con la 1.9.11, la 41 con la 1.9.12.

## 34. Punti dentro il GPX (1.9.11)

- **Aggiungere:** «Aggiungi al GPX» nella scheda di un punto, in basso e completa (`components/GpxPointButton.tsx`), con il nome della traccia. C'è solo con una traccia visibile e scelta, a non più di 10 km dal punto. Un secondo tocco toglie. Non si chiama «Aggiungi al percorso» perché quel pulsante esiste già e aggiunge una tappa al pianificatore.
- **Salvataggio:** subito e da solo in `LoadedTrack.waypoints` (IndexedDB e copia personale), con «Annulla». **La linea non cambia mai.**
- **Esportare:** «Esporta GPX» nella scheda intera della traccia: copia nuova, l'originale non si tocca. Ci sono linea intera, quote, orari, punti, descrizione, attività e pagina. Non c'è il battito: l'app lo tiene solo per i punti del grafico.
- **Sulla mappa:** gocce come le altre, di tutte le tracce visibili, anche con «Punti sul percorso» spento. Sul profilo quelli entro 100 m dalla traccia. Se si coprono vince il punto del GPX. Se l'app conosce già il posto (stesso nome entro 30 m; 5 m se il nome è generico, come «Panchina») apre la scheda dell'app e non disegna due gocce.
- **Leggere e scrivere i file:** `services/gpxFile.ts`, usato anche per i punti filtrati e per il percorso pianificato. Il simbolo viene da `<type>` o `<sym>`, mai dal nome. Massimo 500 punti a traccia, con avviso.
- **Unire due tracce** unisce anche i punti; invertire, tagliare e riparare li tengono (`services/trackWaypoints.ts`).

## 35. «Il percorso in breve» (1.9.11)

Riquadro nella scheda intera (`components/TrackFacts.tsx`, calcoli in `services/trackFacts.ts`), senza rete:

| Dato | Come |
|---|---|
| Descrizione, attività, pagina | dal file, solo se ci sono; la pagina solo se è un indirizzo web e non la pagina iniziale del sito |
| Tratto più ripido, anche «Pendenza Max» | almeno 200 m, sulle quote mediate; si allunga finché la pendenza resta quasi quella. «Pendenza Max» e «punta» sono i 200 m più ripidi |
| Salita più lunga | una discesa sotto 30 m, o sotto un decimo di quanto si è saliti, non la spezza; il piano prima e dopo non conta |
| Km per quota | fasce di 500 m |
| Senza acqua, senza rifugi | tratto più lungo tra un punto e il successivo entro 100 m, partenza e arrivo compresi |
| Segnale | stima (`docs/stima-segnale.md`) in un punto per km circa, massimo 20; rete del profilo, altrimenti la migliore |
| Forma | andata e ritorno se il 70% della seconda metà ripassa entro 50 m dalla prima |
| Arrivo e tramonto | partenza scelta per il meteo e **andatura del profilo**, senza soste: mai gli orari del file, che sono di chi l'ha registrato. Rosso se si arriva col buio |

File veri del telefono (28/12/2026, 66): 63 con una traccia, 3 con un solo punto e nessuna linea (l'app avvisa: «Nessuna traccia valida trovata»). Descrizione in 45, attività in 53, link in 56, `wpt` in uno solo dei 63 (29 punti, più 3 doppioni). Tutti i 63, esportati e riletti, danno la stessa linea (scarto massimo 6 cm), la stessa salita e gli stessi punti. La pendenza massima vecchia, tra punti vicini, arrivava al 98% dove il tratto vero è sotto il 37%.

Le quote della linea cambiano solo per cime e passi scritti nel file e raggiunti davvero (entro 60 m e 40 m di quota): un parcheggio o un rifugio non le tocca.

Prove: `tests/gpx.test.ts`, `tests/puntiGpx.test.ts`, `tests/datiTraccia.test.ts`, scenario `punti-gpx`.

## 41. Partenza con calendario e orologio (1.9.12)

Richiesta del 28/12/2026. Nel meteo sul percorso si toccano data e ora e si aprono le finestre di Android (`components/DepartureFields.tsx`, regole in `services/departure.ts`): niente da scrivere, stesso aspetto del telefono, nessuna libreria in più. Prima erano due caselle di testo.

- **Giorni:** da oggi, 14 in tutto. Open-Meteo ne dà 16, ma negli ultimi due mancano dei valori (visto il 28/12/2026). Dall'ottavo giorno un avviso dice che la previsione è indicativa.
- **Mai il meteo di un'altra ora:** se la previsione non copre la partenza scelta, o il servizio risponde male, l'app lo dice. Prima prendeva l'ora più vicina, anche di un altro giorno, o valori fissi (10°, zero termico 3200 m).
- **Previsione salvata** di un'altra partenza (senza rete): si vede ancora, ma con scritto di quale partenza è.
- **Orari di passaggio** col passo del profilo, come la riga «Arrivo» (`tripSeconds`). Si rifanno se cambia la traccia o l'andatura.
- App aperta da ieri: la partenza torna ad adesso.

Prove: `tests/partenza.test.tsx`, scenario `partenza`.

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

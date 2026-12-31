# Come si calcola il dislivello

Codice: `utils/climb.ts`, un solo calcolo per GPX caricati, tracce modificate e pianificatore. Metodo di oggi: dalla 1.9.14 (28/12/2026).

1. **Quanto sono rumorose le quote?** Si contano salita e discesa due volte: con una media corta (20 m di percorso, soglia 3 m) e con una lunga (100 m, soglia 5 m). Se i due totali sono quasi uguali (rapporto fino a 1,08) le quote sono pulite; se sono lontani (1,3 o più) sono molto rumorose.
2. **Media delle quote** da 20 m (pulite) a 150 m (molto rumorose), in proporzione. Partenza e arrivo restano esatti, i punti radi non si toccano.
3. Un cambio tra salita e discesa conta solo da 3 m in su.

Pianificatore: una quota del rilievo almeno ogni 25 m, fino a 1600 punti (dalla 1.17.0 fino a 8000 oltre i 30 km: i percorsi di più giorni tornavano a una quota ogni 60-80 m), senza i salti finti sotto le pareti e con le cime ufficiali (sotto), poi lo stesso calcolo. I tempi restano quelli della rete dei sentieri. Senza rilievo valgono salita e discesa scritte nella rete.

Le tracce già salvate si correggono da sole all'apertura (`refreshClimb`).

## Quote dei file corrette prima del calcolo (1.9.14)

Codice: `services/trackElevation.ts` e `services/summitCalibration.ts`. Si fa una volta per traccia, anche per quelle già salvate (`elesChecked`); senza rilievo si riprova quando torna la rete.

1. **File lisciati (Komoot).** Komoot fa la media delle quote su circa 400 m: la somiglianza col rilievo è massima proprio lì, uguale nei 5 file provati. Così sparivano le cime e circa il 14% della salita. L'app li riconosce dalle quote: il loro dettaglio è 0,5-0,8 volte quello del rilievo lisciato allo stesso modo, in tutti gli altri file e negli orologi da 2,3 in su. Le quote devono anche somigliare al terreno di quel posto (scarto medio entro 40 m; nei file Komoot 10-23). A questi file si somma il dettaglio del rilievo (differenza dalla sua media su 400 m), al massimo 20 m: sotto le pareti il rilievo sbaglia di più e farebbe salite finte.
2. **Cime.** Se la linea passa a meno di 10 m dal punto della cima, vale la quota ufficiale anche con molto scarto (fino a 120 m). Nei file scaricati mancavano fino a 108 m; nei giri registrati con l'orologio mai più di 25. Oltre i 10 m resta la regola di prima: 60 m di distanza e 40 di quota.
3. Le quote misurate non si toccano: nessuno dei 21 giri del Garmin viene scambiato per un file lisciato.

| Errore sulla salita | Prima | 1.9.14 | Peggiore, prima | Peggiore, 1.9.14 |
|---|---|---|---|---|
| File Komoot veri, 6 tratti in comune con 2 giri registrati | 14,1% | 6,6% | 32% | 64% (un traverso di 2 km sotto una parete, 200 m) |
| 15 giri veri lisciati come fa Komoot | 13,5% | 3,1-4,4% | 22% | 7-10% |
| Pianificatore, stessi 15 giri | 5,9% | 4,5% | 18% | 10% |

## Verifica col Garmin (28/12/2026)

25 attività vere del proprietario (escursioni e scialpinismo), registrate con un orologio col barometro. Riferimento: la salita di Garmin, più i salti di quota durante le pause, che Garmin non conta. Un giro è quasi solo discesa e non entra nelle percentuali. In 21 giri salita, discesa e quote del riferimento tornano tra loro entro 20 m: su questi si è tarato.

| Errore sulla salita | Prima | Ora | Peggiore, prima | Peggiore, ora |
|---|---|---|---|---|
| Quote del file, barometro (21 giri) | 5,3%, sempre in meno | 1,1% | 10,9% | 4,7% |
| Quote del rilievo sulla traccia registrata (21) | 8,8% | 7,3% | 28,6% | 24% |
| Pianificatore: stesso giro rifatto sulla rete dei sentieri (15) | 11,7% | 6,0% | 41% | 18% |

Controllo contro la taratura su misura: i valori scelti su metà dei giri sono gli stessi scelti sull'altra metà; sui giri mai usati per tarare l'errore col barometro è 0,9% e 1,3%.

**Cause degli errori di prima**
- La media fissa su 100 m tagliava le salite vere: con un barometro l'app stava il 5-10% sotto. Era stata scelta il 27/12 confrontando file e rilievo tra loro, senza una misura vera.
- Il pianificatore sommava la salita di ogni pezzetto della rete, compresi i piccoli su e giù del rilievo; per il profilo aveva al massimo 420 punti.

## Limiti

- **Ferrate, pareti, boschi ripidi:** il rilievo ha celle di circa 26 m e il GPS sbaglia di qualche metro: lungo la traccia la differenza dall'orologio arriva a 100 m e oltre. Quindi per un file registrato si usano sempre le sue quote, mai quelle del rilievo.
- **File Komoot sotto le pareti:** su un traverso alla base di una parete la salita del tratto può restare gonfiata. Sul giro intero l'errore è di pochi punti.
- **Fuori dalla zona delle mappe scaricate e senza rete** un file lisciato resta com'è finché non c'è il rilievo.
- **Dossi molto fitti e regolari** (per esempio 8 m ogni 250 m) somigliano al rumore e si contano in parte. Nei giri veri non è successo.
- **Pause dell'orologio:** se durante una pausa si sale, il file ha un salto e l'app lo conta; Garmin no. In due giri fa oltre 100 m di differenza: non è un errore dell'app.
- Rumore da telefono provato solo aggiungendo errori finti alle quote buone (2 e 4 m): errore medio 3-4%.
- **Mapy:** nessun confronto diretto, mancano i suoi valori per questi giri.
- La scelta della strada e i tempi del pianificatore usano ancora salita e discesa scritte nella rete (`maps-build/build-trails.mjs`, soglia 8 m).
- «Pendenza max» si misura su almeno 200 m (`steepestStretch` in `services/trackFacts.ts`); i colori del profilo usano 100 m.

I file delle attività non stanno nel repository e qui non si scrivono nomi, date o luoghi.

# Come si calcola il dislivello

Codice: `utils/climb.ts`, un solo calcolo per GPX caricati, tracce modificate e pianificatore. Metodo di oggi: dalla 1.9.13 (28/12/2026).

1. **Quanto sono rumorose le quote?** Si contano salita e discesa due volte: con una media corta (20 m di percorso, soglia 3 m) e con una lunga (100 m, soglia 5 m). Se i due totali sono quasi uguali (rapporto fino a 1,08) le quote sono pulite; se sono lontani (1,3 o più) sono molto rumorose.
2. **Media delle quote** da 20 m (pulite) a 150 m (molto rumorose), in proporzione. Partenza e arrivo restano esatti, i punti radi non si toccano.
3. Un cambio tra salita e discesa conta solo da 3 m in su.

Pianificatore: una quota del rilievo almeno ogni 25 m, fino a 1600 punti, poi lo stesso calcolo. I tempi restano quelli della rete dei sentieri. Senza rilievo valgono salita e discesa scritte nella rete.

Le tracce già salvate si correggono da sole all'apertura (`refreshClimb`).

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
- **File con quote già lisciate** (Komoot): la salita tolta da chi ha fatto il file non si recupera. Un giro vero da confrontare: 927 m contro 1081.
- **Dossi molto fitti e regolari** (per esempio 8 m ogni 250 m) somigliano al rumore e si contano in parte. Nei giri veri non è successo.
- **Pause dell'orologio:** se durante una pausa si sale, il file ha un salto e l'app lo conta; Garmin no. In due giri fa oltre 100 m di differenza: non è un errore dell'app.
- Rumore da telefono provato solo aggiungendo errori finti alle quote buone (2 e 4 m): errore medio 3-4%.
- **Mapy:** nessun confronto diretto, mancano i suoi valori per questi giri.
- La scelta della strada e i tempi del pianificatore usano ancora salita e discesa scritte nella rete (`maps-build/build-trails.mjs`, soglia 8 m).
- «Pendenza max» si misura su almeno 200 m (`steepestStretch` in `services/trackFacts.ts`); i colori del profilo usano 100 m.

I file delle attività non stanno nel repository e qui non si scrivono nomi, date o luoghi.

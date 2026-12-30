# Gruppo 4 – Nomi e numeri dei sentieri

Richiesta 27 di `docs/richieste-27-12-2026.md`. Lavoro del 29 e 30/12/2026, app 1.9.33. Lo stato aggiornato è in `docs/stato-lavori.md`.

## Cosa vuole il proprietario

- Sulla mappa i sentieri numerati come PeakVisor; toccandone uno si evidenzia **tutto il sentiero**, non solo il tratto toccato.
- **29/12/2026, dopo aver visto la prima prova: «sono troppo ingombranti, guarda su PeakVisor com'è».** La prima versione scriveva numeri, difficoltà e nome lungo la linea («601 · AV2 · VA-B22 T1 / Viel del Pan»).
- **30/12/2026, dopo la seconda prova (cartellino con il numero): «osserva meglio peakvisor».** Confronto fatto con lo stesso sentiero aperto nelle due app.

- **30/12/2026, dopo la 1.9.33 (solo disegno, come PeakVisor): «mi piaceva il numero o sigla del sentiero nel simbolo».** Dalla 1.9.34 il numero è di nuovo dentro il segnavia.

## Com'è PeakVisor (guardato sul telefono il 29 e il 30/12/2026)

- **Segnavia:** quadratino di circa 10 px con il disegno vero dipinto sul posto (strisce orizzontali o verticali, sigle come E7 e AV8), ripetuto ogni 70-130 px. **Mai il numero dei sentieri del posto sulla mappa**, nemmeno da vicinissimo.
- **Sentiero scelto:** fascia viola larga e trasparente **sotto** la linea, continua anche dove il sentiero segue una strada. I segnavia restano visibili.
- **Scheda:** difficoltà, segnavia, numero, profilo, tempo, lunghezza, salita e discesa. Aprendola: grado per esteso, quote, pendenza media, esposizione.

## Cosa fa l'app

- **Segnavia** di 10,5 px con il disegno di `osmc:symbol` (`services/trailSign.ts`: un disegno solo per mappa, scheda e legenda; livello `label-trail` in `services/maplibreStyle.ts`), dallo zoom 12 di MapLibre. Da lontano solo il disegno; dallo zoom 13 di MapLibre (alto 13 px) c'è dentro il numero o la sigla, fino a 6 caratteri: tra le due strisce, oppure accanto agli altri disegni. Il numero si legge da `info` con un'espressione dello stile (`signImage`), quindi non è servita una mappa nuova. Vale solo se segnavia e numero sono dello stesso sentiero. Nome e difficoltà restano nella scheda.
- Senza `osmc:symbol`: strisce bianche e rosse se il sentiero è del CAI, della SAT o dell'AVS o ha un numero di 3-4 cifre; altrimenti la sigla corta in un riquadro bianco (`signOf` in `maps-build/sentieri.mjs`). Con più sentieri sullo stesso tratto vale quello del posto.
- **Pressione prolungata** (il gesto di tutta la mappa): fascia turchese su tutto il sentiero (colore nostro, scelto il 30/12/2026: il proprietario vuole le idee delle altre app, non lo stesso aspetto; provato anche l'arancione, si perdeva su strade e linee rosse), sopra le strade e sotto i sentieri (`ov-highlight-*` in `services/mainMap.ts`). Se ne passano più d'uno si sceglie dalla lista.
- **Scheda:** segnavia e nome, lunghezza, salita, discesa, tempo con l'andatura del profilo personale, profilo altimetrico (`RouteProfile`, lo stesso dei GPX), quote, grado del tratto più difficile e, se diverso, quello dove si è premuto («Qui»), grado CAI, partenza e arrivo.
- Salita, discesa e profilo ci sono solo se il sentiero è una linea continua (11.588 su 12.744): negli altri si legge solo la lunghezza, senza numeri inventati.
- Funziona senza rete: tutto sta nella mappa scaricata. Con la mappa vecchia l'app si comporta come prima e propone quella nuova.
- Rispetto a PeakVisor mancano pendenza media ed esposizione del sentiero.

## Dati misurati (estratto OSM del 16/12/2026)

| Cosa | Quanti |
|---|---|
| Relazioni a piedi (`route=hiking` e `foot`) | 11.583 |
| … con numero / solo con nome | 9.796 / 1.603 |
| Vie `path` | 161.012 |
| … con il numero sulla via | 701 |
| … con il numero sulla relazione | 41.677 (26%) |
| … con più numeri | 8.838 |
| Sentieri nella mappa | 12.744: 7.048 con numero, 7.439 con nome, 7.368 con segnavia, 11.588 con salita e profilo |

## Come è fatta la mappa

- `maps-build/build-sentieri.mjs` legge OSM (`pbf.mjs`, in comune con `build-piste.mjs`) e scrive `data/sentieri.geojson`; le regole stanno in `sentieri.mjs`, provate da `tests/sentieriMappa.test.ts`.
- Strato `trails`: un elemento per gruppo di vie con gli stessi sentieri e la stessa difficoltà. `ids` («,123,456,») serve a colorare il sentiero intero con un filtro, `sign` è il segnavia («sfondo|colore_disegno|scritta»), `info` l'elenco per la scheda.
- Le tappe con lo stesso numero, o senza numero, sono un sentiero solo. Le varianti si colorano ma non contano nella lunghezza.
- Quote dal rilievo già scaricato (`quote.mjs`, in comune con `build-trails.mjs`), un punto ogni 20 m; salita e discesa con `utils/climb.ts`, lo stesso calcolo dei GPX. Il profilo ha al massimo 49 quote, due caratteri l'una.
- Controllo sul sentiero confrontato: lunghezza, salita e quote uguali a PeakVisor e a OSM entro 3 m.
- Nella stessa mappa l'acqua potabile è separata dalle fontane (punto 150 di `docs/problemi-minori.md`).

## Pubblicazione

Via libera del proprietario il 30/12/2026. Mappa nella release `mappe-2026-12-29-sentieri` (345.244.135 byte), app 1.9.33 subito dopo. Numero nel segnavia: app 1.9.34, stessa mappa.

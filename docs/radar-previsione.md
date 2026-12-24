# Radar: ore previste dopo «Adesso»

Richiesta del proprietario, 23/12/2026: il radar si fermava ad «Adesso», deve andare avanti di qualche ora.

## Fonte scelta: AROME France HD, 15 minuti

- Modello di Météo-France, griglia 0,01° (circa 1 km), passi di 15 minuti, +6 ore, una corsa ogni ora. Esce circa 31 minuti dopo l'ora della corsa. Copre tutto il Nord-Est, pianura compresa.
- Si legge dai file aperti di Open-Meteo su Amazon S3 (`data_spatial/meteofrance_arome_france_hd_15min`), senza chiave. Licenza CC BY 4.0: citare Météo-France e Open-Meteo.
- È un **modello**, non il radar spinto in avanti: tra l'ultima misura e il primo istante previsto la pioggia può «saltare». Per questo nell'app misurato e previsto sono sempre distinti.
- Ogni immagine prevista è la pioggia caduta nei 15 minuti prima dell'ora scritta, come nella fonte.
- Sotto 0,1 mm in 15 minuti (0,4 mm/h) la fonte scrive zero: la pioviggine debole non si vede.

## Perché non le altre (provate il 23/12/2026)

| Fonte | Motivo |
|---|---|
| RainViewer | nessuna previsione: l'elenco `nowcast` è vuoto |
| GeoSphere Austria, nowcast 1 km | **perde pioggia sul Bellunese.** Ottobre 2026 a Belluno: pluviometro ARPAV 94 mm, analisi austriaca 17, AROME 128. Inoltre si ferma a circa 45,6° N |
| Protezione Civile | solo osservazioni, nessuna previsione |
| DWD (radar tedesco), MeteoSwiss | la previsione a breve non arriva alle Dolomiti |
| Meteoblue | +2 ore, a pagamento |
| Rainbow.ai, Tomorrow.io | servono account e chiave |
| API di Open-Meteo dal telefono | un punto = una richiesta: griglia troppo larga per i limiti gratuiti |

Dopo AROME: ICON-D2-RUC del servizio tedesco (2 km, +27 ore), dalla 1.9.3. Vedi «Modello tedesco».

## Come funziona

1. `.github/workflows/pioggia.yml` parte due volte l'ora. `scripts/pioggia/prepara.mjs` ritaglia 44,7–47,2° N, 10–14° E e scrive `pioggia.json` (26 KB in un giorno quasi asciutto) nella release `pioggia`, mai «latest».
2. L'app scarica il file quando si accende il radar (`services/rainForecast.ts`), lo colora con la stessa scala di RainViewer e aggiunge gli istanti dopo l'ultima misura (`hooks/useRadar.ts`).
3. Gli istanti già passati si tolgono, anche senza rete. Se il download fallisce resta l'ultima copia salvata finché ha ore utili; poi il radar misurato resta e la barra dice «Previsione non disponibile». Un aggiornamento non sposta l'ora scelta.
4. Fuori dalla zona, e dove manca il dato, la mappa si scurisce: il vuoto non deve sembrare «asciutto».

Il lettore dei file (`@openmeteo/file-reader`) è GPL-2.0: sta solo in `scripts/pioggia`, mai dentro l'app.

## Aspetto

Visti sul telefono: The Weather Channel (linea con «Now», +6 ore), Meteoblue (passi da 15 minuti, legenda a parole, ma misurato e previsto uguali). Da MeteoSwiss l'idea di dire sempre a parole se è misurato o previsto.

- Linea grigia = misurato, arancione a righe = previsto, segno bianco su «Adesso».
- Scritta grande: «Misurato», «Adesso» o «Previsto», con l'ora e quanto manca. Se l'ultima misura ha più di 25 minuti diventa arancione.
- L'animazione si ferma un momento su «Adesso» e alla fine.

## Da verificare

- La bontà nelle ore successive in un giorno di pioggia vera: il 23/12/2026 era quasi asciutto. Confrontare con il radar misurato.
- **Difetto aperto:** GitHub salta quasi tutti gli avvii automatici (uno solo in circa 10 ore il 23/12/2026), quindi le ore utili sono spesso meno di 5. Strade possibili in `docs/stato-lavori.md`, «Da qui si riparte».

## Aggiornamento puntuale: misure e strade (24/12/2026)

- **Avvii veri:** in 28 ore 4 avvii automatici su circa 56 previsti (19:43, 23:52, 03:56, 11:52 UTC), tutti riusciti, distanti da 4 a 8 ore. Alle 17:25 UTC il file pubblicato era scaduto da 25 minuti.
- **La fonte è puntuale:** 161 corse su 161 in 7 giorni, complete tra il minuto 30 e il 49 (metà entro il 33). Il problema è solo l'avvio su GitHub, che dichiara di poter ritardare o saltare gli avvii a orario; aggiungere altri orari non aiuta.
- **Strada consigliata: catena con attesa.** Ogni giro, finito il lavoro, avvia il successivo; l'attesa di circa 50 minuti la fa un «environment» di GitHub con il timer, senza tenere occupato un computer. Serve una nuova impostazione del repository (decisione del proprietario). L'orario attuale resta per far ripartire la catena se si rompe. Prima di fidarsi: provarla con un timer di 2-3 minuti, controllare che non nascano due catene, bloccare la ripartenza se il timer manca, poi osservarla 24 ore.
- **Scartata:** un avvio che dorme ore. Funziona senza impostazioni, ma occupa un computer di GitHub giorno e notte: rischia di violare le regole d'uso (lettura nostra, non una risposta di GitHub).
- **Rete di sicurezza possibile:** il modello tedesco ICON-D2-RUC (`dwd_icon_d2_ruc_native_15min` nello stesso archivio) arriva a +27 ore ogni 15 minuti, circa 2 km. Va in un file a parte, perché le versioni installate mostrerebbero tutte le ore in più. Da solo nasconde i buchi, non li chiude.
- **Difetti dell'app visti leggendo il codice, da riprodurre:** la barra non dice quanto è vecchia la previsione né che è scaduta; se RainViewer non risponde sparisce anche la previsione; una copia più vecchia può sostituire quella salvata.

## Modello tedesco, dalla 1.9.3 (25/12/2026)

Scelta del proprietario: niente impostazioni nuove su GitHub, si coprono i buchi con una previsione più lunga. La catena con attesa resta possibile, non fatta.

- **Fonte:** `dwd_icon_d2_ruc_native_15min` nello stesso archivio di Open-Meteo. Una corsa ogni ora, 108 istanti da 15 minuti. Esce circa 70 minuti dopo l'ora della corsa. Dati del Deutscher Wetterdienst (DWD), da citare.
- **Dove sta:** nello stesso `pioggia.json`, campo `later`. Le versioni fino alla 1.9.2 lo ignorano. Il flusso `pioggia.yml` non cambia. File di circa 470 KB, 35-45 secondi per prepararlo.
- **Griglia a triangoli:** il file non contiene le posizioni. `scripts/pioggia/griglia-tedesca.json` dice quale triangolo copre ogni cella da 0,02°; lo crea `griglia-tedesca.mjs` dai file ufficiali CLAT e CLON. Se il DWD cambia griglia, `prepara.mjs` scrive «griglia cambiata» e tiene la parte vecchia.
- **Controlli fatti:** rilievo tedesco e francese combaciano (somiglianza 0,98, massima senza spostamento oltre mezza cella); quattro quarti d'ora fanno un'ora (91.113 contro 98.703 di ICON-D2).
- **Nell'app:** prima AROME finché ha istanti, poi il tedesco: ogni 15 minuti fino a 6 ore da adesso, poi una media all'ora. La barra dice modello e ora del calcolo.
- **Se una fonte non risponde** si ripubblica la sua parte precedente.
- **Limite:** con gli avvii saltati la previsione c'è, ma può essere calcolata anche 8 ore prima, quindi meno precisa.
- **Misurato sul telefono:** pronta in 2,5 secondi, 56 istanti, 60 immagini al secondo.

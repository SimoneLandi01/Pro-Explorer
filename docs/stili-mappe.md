# Stili delle mappe: analisi e proposta

Scritto il 21/12/2026. **Passo 1 (Satellite) pubblicato nella 1.2.35.** La tabella «Com'è oggi» descrive la situazione prima. La prima proposta (quattro mappe, con la Scura) è superata. Analisi fatta leggendo il codice, senza confronto visivo nel browser o sul telefono.

## Com'è oggi

| Voce nel menu | Da dove viene | Senza rete |
|---|---|---|
| Montagna | nostra mappa vettoriale (`services/maplibreStyle.ts`) | sì |
| Standard | immagini OSM online con i colori invertiti (scura) | non garantita |
| Invernale | le stesse immagini OSM online, più chiare e meno sature, con il rilievo | non garantita |
| Satellite | foto Esri con i nomi Esri | non garantita |
| Ibrida | foto Esri con nomi e strade Esri e sentieri Waymarked Trails | non garantita |

«Non garantita»: si vedono solo le zone scaricate prima con i vecchi pacchetti a tessere, se ci sono.

Perché sembrano diversi e poco coerenti: icone, nomi, sentieri e colori arrivano da quattro fornitori diversi. Solo Montagna usa la nostra grafica.

Perché sembrano troppo simili: Standard e Invernale sono la stessa immagine ricolorata; Satellite e Ibrida sono la stessa foto.

Nel codice (`services/mapThemes.ts`) ci sono già due varianti di colore di Montagna, «chiara» (tipo Mapy) e «topo» (tipo carta svizzera), ma si scelgono solo dalla pagina di prova.

## Richieste del proprietario (21/12/2026)

- Tre mappe: Montagna, Satellite, Invernale. **Via la versione scura.**
- Passaggio automatico tra online e offline. Montagna online è la copia di quella offline, magari con più dati (da approfondire).
- Montagna: curve di livello sì o no; chiede consigli su altre scelte.
- Satellite: scegliere se vedere sentieri, punti, strade ecc.; stima accurata della neve.
- Invernale: piste da sci più visibili, scialpinismo, scelta per curve e sentieri.
- Icone di punti e sentieri: sempre quelle della mappa Montagna.
- Accetta consigli su come suddividere diversamente.

## Proposta 2 (confermata il 21/12/2026, superata il 22/12/2026 dal menu a quattro mappe: vedi «Nuovo menu delle mappe»)

**Un solo elenco «Cosa mostrare», uguale per le tre mappe**, e ogni mappa ricorda le sue scelte: sentieri, punti, strade, curve di livello, impianti e piste, pendenze.

| Mappa | Acceso di partenza | Senza rete |
|---|---|---|
| Montagna | sentieri, punti, strade, curve | tutto |
| Satellite | sentieri, punti | sentieri, punti e nomi; al posto della foto il fondo di Montagna |
| Invernale | piste, impianti, scialpinismo, curve; sentieri estivi spenti | tutto, tranne neve e bollettini nuovi |

- **Montagna online:** stessa mappa e stessi dati. La rete aggiunge ciò che cambia (meteo, valanghe, neve) e la mappa OSM fuori zona o quando Montagna non è scaricata.
- **Neve:** un livello unico, da accendere su Invernale e Satellite, sempre con la data del dato.

## Verifiche del 21/12/2026

- **Piste:** `downhill`, `nordic` e `skitour` sono già nella nostra mappa offline (`maps-build/montagna.yml`, tipo `piste`). Lo stile ha un livello per `downhill`; per gli altri due va controllato. Completezza degli itinerari di scialpinismo non verificata.
- **Neve, copertura:** Copernicus «Fractional Snow Cover», 20 m, da Sentinel-2. Dice quanta parte del terreno è coperta, **non quanti cm**. L'indirizzo WMS trovato nel catalogo (`https://cryo.land.copernicus.eu/wms/FSC`) risponde 403 a una richiesta senza accesso: serve capire se basta una registrazione o se c'è un altro servizio.
- **Neve, altezza:** non trovata una mappa giornaliera aperta per tutta la zona. Nell'app c'è già `snow_depth` nel meteo del punto (`services/analysisService.ts`): è un modello, quindi solo indicativo. Non chiamarla «accurata» e non usarla per decidere la sicurezza.
- **Foto offline:** secondo una risposta nella comunità Esri, il servizio World Imagery normale non è pensato per l'uso offline. Alternativa: ortofoto provinciali. Alto Adige 2020 a 20 cm, CC BY 4.0; per il Trentino trovata solo la 2015; Veneto niente ancora. Licenze e peso dei file da verificare.

## Passi

1. Satellite unico (via Ibrida) con i nostri sentieri, punti, strade e nomi, e l'elenco «Cosa mostrare». **Fatto nella 1.2.35.**
   - Voci: sentieri e ferrate, punti e rifugi, strade e forestali, cime e paesi, impianti e piste, curve. Accese all'inizio: sentieri, punti, cime e paesi.
   - Bordo bianco sotto sentieri e forestali per leggerli sulla foto.
   - La foto sta sopra colori del suolo, acque, edifici e rilievo: dove manca, si vede la mappa Montagna.
   - Senza la mappa Montagna scaricata si usano strade e nomi Esri e i sentieri Waymarked Trails (con rete).
   - Da fare: il Centro Mappe propone ancora i vecchi pacchetti «Ibrida» (aprendoli si passa al Satellite).
2. Invernale dai nostri dati, con piste e scialpinismo più visibili. **Fatto, approvato dal proprietario e pubblicato come 1.2.37 il 22/12/2026.** Vedi «Passo 2: com'è fatto».
3. Montagna con lo stesso elenco e senza Standard (scura): **fatto solo in «Pro Explorer Test»**, con il nuovo menu a quattro mappe (vedi «Nuovo menu delle mappe»). La versione pubblicata ha ancora OSM Standard.
4. Neve: **fatta con una stima nostra**, calcolata ogni notte su GitHub (`docs/prova-neve.md`, sezione 8). Per ora solo in «Pro Explorer Test».
5. Foto offline: solo se licenze e peso lo permettono.

Dopo ogni passo: prova nel browser, prova sul telefono con «Pro Explorer Test» a Canazei/Pordoi, confronto con Mapy, poi pubblicazione. Il confronto del Satellite con Mapy non è ancora stato fatto.

## Appunti per il passo 2 (Invernale) — storia: lavoro fatto nella 1.2.37, vedi «Passo 2: com'è fatto»

- Oggi `winter` in `applyBaseVisibility` (`services/mainMap.ts`) mostra `base-osm` schiarita più `hillshade`. Va passata ai livelli vettoriali (`outdoor`), con OSM online solo come ripiego se `hasOutdoor` è falso, come fatto per il Satellite.
- Colori: `services/mapThemes.ts` ha già il meccanismo delle palette, ma si applica quando si costruisce lo stile. Per cambiare mappa senza ricostruirlo serve ricolorare i livelli al volo (come `recolor` / `savedPaint` in `mainMap.ts`).
- Elenco «Cosa mostrare»: `services/mapContent.ts` ha per ora solo le scelte del Satellite (`loadSatelliteContent`, chiave `mountpro_content_satellite_v1`; in `App.tsx` lo stato `satelliteContent`). Va reso valido per più mappe, con partenza per l'Invernale: piste, impianti, scialpinismo e curve accesi, sentieri estivi spenti. Gli interruttori sono in `components/LayersMenu.tsx`.
- Piste: il livello `piste` disegna solo `downhill`, con opacità 0,45. Mancano `skitour` e `nordic`, che nei dati ci sono.
- C'è già un livello piste online (`ovl-pistes`, OpenSnowMap) nel gruppo «Inverno e scialpinismo»: sostituito dai nostri dati e tolto con la 1.2.40.
- Ordine dei livelli: `contour-label` è la prima scritta dello stile, quindi pendenze, valanghe e piste online stanno sotto acque e strade. Tenerne conto prima di spostare livelli.

## Passo 2: com'è fatto (1.2.37, 22/12/2026)

- Con la mappa Montagna scaricata l'Invernale usa i nostri dati, anche senza rete. Senza, resta OSM online schiarita (e si possono scegliere solo le curve).
- Colori e linee in `services/winterStyle.ts`. I colori da neve si cambiano al volo in `applyBaseVisibility` e tornano quelli originali sulle altre mappe.
- Piste: blu facile, rossa media, nera difficile, gialla fuoripista (come Mapy), grigia senza difficoltà. Fondo: verde tratteggiato. Scialpinismo: viola tratteggiato. Tutte con bordo bianco; nome della pista da vicino. Si toccano per la scheda.
- «Cosa mostrare»: scelte sue in `mountpro_content_winter_v1`. All'inizio tutto acceso tranne i sentieri estivi.
- «Modalità Scialpinismo» ora accende anche la voce Scialpinismo.
- Confronto con Mapy (versione web) a Canazei e Pordoi: stesse piste e stessi impianti. Mapy disegna fasce larghe trasparenti, noi linee sottili che lasciano leggere curve e nomi.
- Limiti dei dati: vicino a Canazei e Pordoi OpenStreetMap non ha itinerari di scialpinismo. Numeri aggiornati in «Confronto con OpenSnowMap».
- OpenSnowMap (`ovl-pistes`) tolto con la 1.2.40 (22/12/2026), su decisione del proprietario.
- Prove: `tests/invernale.test.ts` e scenario `invernale` (senza rete, 14 cambi di mappa, colori di Montagna e Satellite identici). Schermate in `docs/screenshot/invernale-*.png`.

## Confronto con OpenSnowMap (22/12/2026)

Fatto sul file OpenStreetMap del Nord-Est del 16/12/2026 (quello della nostra mappa). OpenSnowMap parte dagli stessi dati OpenStreetMap.

| Tipo | Nella nostra mappa | Che ci manca |
|---|---|---|
| Scialpinismo | 198 km (117 vie) | circa 83 km (204 vie) |
| Passeggiate invernali e ciaspole (`hike`) | niente | circa 276 km |
| Fondo | 1.031 km | circa 85 km |
| Discesa | 2.633 km | niente (i circa 187 km contati all'inizio erano bordi di aree sciabili, raccordi e impianti) |

- **Causa:** `maps-build/montagna.yml` legge `piste:type` solo sulle vie, con valore esatto. Mancano gli itinerari descritti come relazione (34 di scialpinismo, con il loro nome) e i valori multipli come `nordic;hike;skitour`.
- **OpenSnowMap li disegna:** controllati 16 tratti sulle sue immagini, 8 che abbiamo e 8 che ci mancano: ci sono tutti e 16.
- **Vicino a Canazei e Pordoi (10 km):** nessun itinerario di scialpinismo in nessuna delle due fonti.
- **Fatto con la 1.2.39 (22/12/2026):** mappa rigenerata, release `mappe-2026-12-22`. `maps-build/build-piste.mjs` legge vie e relazioni e prepara `data/piste.geojson`, che `montagna.yml` mette nello strato `piste`. Nel riquadro della mappa, prima e dopo: scialpinismo 196 → 276 km, fondo 1.010 → 1.099 km, ciaspole e passeggiate 0 → 277 km, discesa invariata (2.039 km). Più tratti hanno il nome, preso dalla relazione. Tutti gli altri strati sono identici.
- **Nell'app:** voce «Ciaspole e passeggiate» (arancione scuro, punteggiata). Le piste ora ci sono da zoom app 11 (prima 13) nell'Invernale; Montagna e Satellite come prima.
- **OpenSnowMap:** tolto con la 1.2.40 (22/12/2026), su decisione del proprietario. Si perdono le piste da slitta (circa 250 vie) e le piste per chi non ha la mappa Montagna scaricata.

## Nuovo menu delle mappe (richiesta del proprietario, 22/12/2026)

**Chiesto da lui:**
- Le mappe sono molte e articolate: serve una gestione più comoda.
- Il menu può aprirsi a schermo intero, o a 3/4 dal basso lasciando vedere un pezzo di mappa come anteprima.
- Quattro mappe principali: **Montagna, Satellite, Neve, Neve satellite**.
- Per ognuna si sceglie cosa mostrare, con più o meno voci secondo la mappa.
- Per la neve non gli serve lo storico degli inverni: basta la più recente, da guardare il giorno prima o il giorno stesso dell'uscita.

**Proposta, confermata dal proprietario il 22/12/2026** (chiede anche salite e discese di scialpinismo sulle mappe invernali, come in Skida, che si può studiare sul telefono):
- Pannello dal basso a 3/4, trascinabile a tutto schermo. In alto le quattro mappe con miniatura, sotto «Cosa mostrare» della mappa scelta. Le modifiche si vedono subito nel pezzo di mappa sopra.
- Ogni mappa ricorda le sue scelte.
- Neve = l'attuale Invernale, con la neve stimata come voce. Neve satellite = foto satellitare con la neve stimata sopra.
- Rilievo 3D, pendenze ed esposizione valgono per tutte le mappe e stanno in fondo, in «Per tutte le mappe».
- OSM Standard esce dall'elenco e resta solo come riserva automatica, dove Montagna non c'è.

**Fatto il 22/12/2026, solo in «Pro Explorer Test»:** `components/MapsSheet.tsx` (acceso da `__NEVE_PROVA__`). La versione pubblicata ha ancora `LayersMenu`. Le scelte nuove sono salvate in `mountpro_prova_mappe_v2`. Itinerari di scialpinismo: pressione lunga sulla linea per la scheda. La guida del menu nuovo è fatta (22/12/2026): due novità all'avvio (Mappe, Vista 3D) e sette passi nel menu, in `components/AppTour.tsx`; nell'app pubblicata resta quella vecchia finché resta il menu vecchio. Il proprietario ha approvato il menu il 22/12/2026. La neve si aggiorna già da sola ogni notte (`docs/prova-neve.md`, sezione 8). Gli itinerari di scialpinismo sono in `components/dati/scialp.json`: 1,3 MB, circa 340 KB nell'aggiornamento, solo quando c'è il menu nuovo. Per le webcam nell'app vera serve un APK nuovo.

**Fatto e provato sul telefono il 22/12/2026 (richiesta del proprietario):** in «Cosa mostrare», per ogni mappa, togliere l'interruttore a destra di ogni voce.
- Si tocca la voce intera per accenderla o spegnerla. Accesa = riquadro evidenziato, spenta = riquadro neutro.
- Voci in due colonne, così il menu è più corto e resta visibile più mappa.
- Lo stato non deve dipendere solo dal colore (per esempio anche una spunta) e va mantenuto per i lettori di schermo (`aria-checked`). Altezza minima da toccare 48 px, nomi lunghi su due righe.
- Com'è fatto: `Tile` in `components/MapsSheet.tsx`, riquadro arancione con la spunta; le voci con note lunghe (neve, foto dal satellite, webcam) occupano tutta la larghezza. Il pannello copre il 74% dello schermo: provato il 64%, il proprietario preferisce vedere più menu e meno mappa (22/12/2026).

**Fatto e provato sul telefono il 22/12/2026 (osservazione del proprietario):** le miniature delle quattro mappe in alto nel menu (disegni SVG) non gli piacevano. **Ha scelto i ritagli veri.**
- Stesso punto (Pordoi) e stesso ingrandimento nelle quattro mappe, così si vede subito la differenza.
- Quattro immagini piccole dentro l'app, visibili anche senza rete. Nome sotto, bordo arancione su quella scelta.
- Prima di includere il ritaglio del Satellite controllare la licenza della foto Esri; se non lo permette, usare Sentinel-2 citando la fonte.
- Com'è fatto: quattro ritagli in `components/miniature/` (50 KB in tutto), Passo Pordoi, disegnati dall'app senza scritte. Per le foto si è usata Sentinel-2 (19/09/2025 e 15/12/2026, citata in fondo al menu) al posto di Esri, senza verificare la licenza Esri. In «Neve satellite» si vede la foto vera, non la neve disegnata.

**Fatto il 22/12/2026, provato sul telefono, solo nell'app di prova (richiesta del proprietario):** un pulsante più comodo per attivare il 3D. Prima era solo in fondo al menu Mappe.
- Com'è fatto: in `App.tsx` (`data-tour="view3d"`), sopra Percorsi; la bussola sta in basso a sinistra, sopra il meteo (accanto al 3D era in mezzo alla mappa: scartata dal proprietario). Con lo schermo in orizzontale il 3D sta a sinistra della colonna. Riga tolta dal menu nuovo; in quello vecchio resta l'interruttore. Scenario `3d`.
- Richiesta di partenza: pulsante fisso sulla mappa, insieme agli altri pulsanti rotondi. Scritta «3D»; quando è acceso diventa «2D», evidenziato.
- Un tocco accende il rilievo e inclina subito la mappa, così l'effetto si vede; un altro tocco torna in piano. Il nord e il punto al centro non cambiano.
- Senza il file del rilievo: stesso messaggio di oggi, con un pulsante per aprire il Centro Mappe.
- Con il pulsante sulla mappa, togliere la riga dal menu per non avere due comandi uguali.
- Controllare che non copra altri pulsanti o schede, anche in orizzontale, e che non si tocchi per sbaglio. Area minima 48 px.

## Isolinee sulla neve (22/12/2026)

- Mappa Invernale/Neve: curve `#4a6592`, quote `#3d5480`, spessore 1,3 (principali) e 0,7, opacità 0,85 e 0,5.
- Neve satellite (solo app di prova): curve `#24406e` con bordo bianco sottile, leggibili sia sulla neve sia sul bosco scuro.
- La neve si inserisce subito sopra la foto e sotto le curve: così pendenze, esposizione, valanghe e tracce restano sempre visibili senza spostare altri livelli.

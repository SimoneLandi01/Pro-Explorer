# Gruppo 3: menu e profilo

Richieste 1, 2, 4, 5, 7, 8, 13, 14, 24, 31 e 36 di `docs/richieste-27-12-2026.md`. Preparata il 27/12/2026. **Punti 1 e 2 fatti (1.9.15, 1.9.16 e 1.9.17). Punto 3 fatto (1.9.18, 1.9.19 e 1.9.22). Del punto 4 fatta la 24 (1.9.24); prossimo: il meteo con posizioni preferite (13).** Una versione per punto, nell'ordine sotto. Leggere prima `docs/regole-interazione.md` e `docs/mappa-menu.md`.

## Ordine

1. **Impostazioni divise e pulsante nella Lista** (parte di 1 e 2, 5): **fatto con la 1.9.15**.
   - Nella Lista, al posto dell'omino, c'è l'ingranaggio `data-tour="settings"`, a sinistra dei Filtri. Dalla 1.9.18 è l'unico ingresso delle Impostazioni.
   - Pallino degli aggiornamenti (`UpdateDot`) anche sul pulsante della Lista.
   - Elenco delle Impostazioni in tre gruppi: Tu, Sicurezza, App (`GROUPS` e `SUB_PAGES` in `SettingsPage.tsx`).
   - «I miei percorsi» (sotto-pagina `tracks`): stesso elenco del menu Percorsi, `components/TrackList.tsx`, con `roomy` per la pagina.
   - Meteo, Preset sport e Notifiche: nessuna voce vuota, ognuna arriva con la sua funzione (punti 2 e 4, gruppo 5).
2. **Preset sport** (14, resto di 1 e 2, parte di 7): **fatto con la 1.9.16 e la 1.9.17**.
   - Omino (`data-tour="profile"`): menu con Explorer, gli sport praticati e il preset personale. La riga «Impostazioni» e il pallino dell'aggiornamento sono stati tolti con la 1.9.18 (richiesta del 28/12/2026). Bordo arancione se è acceso uno sport diverso da Explorer. Stessa scelta (`components/SportChoice.tsx`) in Impostazioni › Preset sport (`components/SportPage.tsx`).
   - `services/sportPresets.ts`: ogni sport ha uno stato completo (`SportState`: mappa, scelte del menu Mappe, livelli, filtri, passo). Cambiando sport si mette da parte quello di adesso e si rimette l'altro; chiave `mountpro_sport_v1`. Le scelte in uso restano nelle chiavi di prima, quindi il resto dell'app non sa nulla degli sport.
   - Scialpinismo di partenza: mappa Neve, pendenze oltre 30°, rifugi e bivacchi, 4 km/h, +400 e −1000 m/h (metodo Munter: 4 unità l'ora in salita, 10 in discesa con gli sci). Intensità della neve e rete del telefono non cambiano con lo sport.
   - Se l'app non ricorda mappa o filtri, con Scialpinismo acceso si riapre con quelli messi da parte. Il backup contiene gli sport; un file vecchio riporta a Explorer.
   - Il pianificatore ha un'andatura sua (lenta, normale, veloce): non segue il passo dello sport. Da decidere col gruppo del pianificatore.
   - **Dalla 1.9.17 i preset non sono più fissi** (richiesta del 28/12/2026). In Impostazioni › Il mio profilo si segnano gli sport praticati (trekking, corsa in montagna, scialpinismo, ciaspole, sci e snowboard) e solo quelli compaiono dall'omino. In più c'è sempre un preset personale (`custom`): nome a scelta, parte dalle scelte di Explorer.
   - Preset sport configura lo sport acceso, per intero: mappa, voci da mostrare, livelli, tutti i filtri (`components/FilterGroups.tsx`, gli stessi del menu Filtri), passo. Con Explorer acceso non c'è niente da configurare: valgono le scelte fatte nell'app.
   - Togliere uno sport dal profilo non cancella le sue scelte; se era acceso si torna a Explorer. Chi aveva usato Scialpinismo con la 1.9.16 lo ritrova già segnato.
   - Passi di partenza: trekking e sci in pista quello standard CAI; corsa il preset «Veloce / corsa»; ciaspole 3 km/h, +300 e −500 m/h. Le ciaspole vengono dal riassunto di una ricerca (Alpenverein: 300 m/h e 3 km/h): il documento originale non si è potuto aprire. Ferrate senza preset: nessuna fonte per il passo.
   - **Mappe offline solo nelle Impostazioni** (richiesta del 28/12/2026): via il pulsante dalla barra in alto. La pagina sta sopra le Impostazioni e Indietro torna lì. Restano gli avvisi sulla mappa quando la mappa è da aggiornare, danneggiata o serve al 3D.
3. **Mappe offline** con scelta del tipo (4), **legenda delle icone** (31), **«info»** per le funzioni complesse (8).
   - **Tipi scelti dal proprietario (28/12/2026):** Montagna, Neve, Satellite. «Neve satellite» resta solo online; non serve avere tutto offline.
   - Scelta con le spunte: `components/OfflineTypes.tsx`, dentro `components/OfflineManager.tsx`. **Fatto con la 1.9.18** (28/12/2026).
   - **Il satellite deve essere ad alta risoluzione** (proprietario, 28/12/2026: serve a capire il terreno). La foto Sentinel-2 a 10 m (`maps-build/satellite.py`) non basta da sola: va bene come sfondo da lontano. Confronto fatto su due punti: a 1,6 m (zoom 16) si vedono sentieri e singoli alberi, a 0,8 m (zoom 17) quasi nulla in più con un peso di circa quattro volte.
   - Fonti ad alta risoluzione, licenza letta: **Alto Adige 2023, 20 cm, CC BY 4.0** (WMS `geoservices.buergernetz.bz.it/mapproxy/service/ows`, livello `p_bz-Orthoimagery:Aerial-2023-RGB`) e **Trentino 2015, 20 cm, CC BY** (WMS `siat.provincia.tn.it/geoserver/stem/ecw-rgb-2015/wms`). I due servizi dichiarano «nessun costo, nessun vincolo di accesso». Stima da 50 tessere: circa 1,5 GB a zoom 16 con gli zoom minori, 4.800 richieste.
   - **Trentino più recente (chiesto il 28/12/2026):** nel servizio WMS della Provincia la foto più nuova è il 2015. AGEA 2023 copre anche Trento (20 cm, WMTS `Ortofoto_AgEA_2023`), con lo stesso dubbio di licenza del Veneto: aggiunta al messaggio per AGEA. Se dicono sì si rifà solo il pezzo del Trentino.
   - **Veneto: manca una fonte sicura.** Il WMS regionale non è riusabile. AGEA 2024 (20 cm) è CC BY 4.0 solo per i file scaricabili dal portale, pochi alla volta; per il servizio a tessere la licenza non è chiara: va chiesto ad AGEA (testo pronto in `docs/messaggio-agea.md`). La foto Esri che si vede online non si può salvare in blocco.
   - **Qualità a scelta** (proprietario, 28/12/2026): «Dettagliata» = file da 10 m più file da 1,6 m (`detail`, livello `SAVED_DETAIL`, zoom 13-16, trasparente fuori dalle due Province); «Leggera» = solo 10 m. Di partenza Dettagliata. Passando a Dettagliata si scarica solo la parte che manca; per alleggerire si elimina e si sceglie Leggera.
   - Il file da 1,6 m lo crea `maps-build/satellite-dettaglio.py` (5.847 blocchi, 1,69 GB, circa un'ora; i blocchi restano in `maps-build/out/satellite/blocchi`). Fuori provincia il servizio dà bianco: si toglie solo fuori dal confine vero (`maps-build/province.json`), altrimenti sparivano 14 km² di ghiacciai. Sul lato austriaco e in Veneto si vede la foto a 10 m.
   - Il file da 10 m (`maps-build/satellite.py`, 237 MB, un'ora) usa foto da luglio a settembre 2026. Restano giunte leggere in pianura e sul mare.
   - Se un giorno si volesse tutto offline: «Neve satellite» è facile (foto già pubblicata ogni giorno, circa 165 MB); radar, webcam e previsioni nuove avranno sempre bisogno della rete.
   - Difetti aperti trovati rileggendo: 147 e 148 in `docs/problemi-minori.md`. Se l'app viene chiusa durante lo scaricamento, il file riparte da zero.
   - **Legenda (31): fatta con la 1.9.19** (28/12/2026). Scelte del proprietario: si apre in fondo al menu Mappe e da Impostazioni › Guida dell'app; parte dalla mappa accesa, un pulsante passa a «Tutte le mappe».
     - Dati in `services/mapLegend.ts`, pagina in `components/LegendPage.tsx`. Colori, spessori e tratteggi si calcolano dallo stile vero (`buildOutdoorStyle`, `WINTER_PAINT`, `WINTER_LINES`): cambiando lo stile la legenda si aggiorna da sola. I nomi dei punti sono quelli di `MAP_POI_LABELS`.
     - I gradi T1–T6 sono la scala svizzera di OpenStreetMap, non quella del CAI: la pagina lo dice.
     - **Nomi e numeri dei sentieri non ci sono** (ricordato dal proprietario il 28/12/2026): sulla mappa mancano ancora. Aggiungere la riga nella sezione `sentieri` quando si fa il gruppo 4 del piano.
     - Il menu Mappe sta in `document.body`: una pagina che si apre da lì deve starci anche lei (`createPortal`), altrimenti il menu la copre; oppure il menu va chiuso, come per Mappe offline (151).
     - Prove: `tests/legenda.test.tsx` (fallisce se un simbolo o una linea della mappa resta senza voce) e scenario `legenda`.
   - **«Info» (8): fatto con la 1.9.22.** Com'è fatto e testi: `docs/info-funzioni.md`.
4. **Senza rete** in grigio (24): **fatto con la 1.9.24**. **Prossimo lavoro: meteo con posizioni preferite** (13), niente ancora progettato né scritto.
   - **24, deciso dal proprietario (29/12/2026):** in grigio con il motivo scritto («Serve la rete»), non nascoste. Vale anche per i pulsanti che aprono siti esterni.
   - **24, com'è fatto:** `useOnline()` in `hooks/useOnline.ts` (conta anche «Forza modalità offline»), usato anche per `isOffline` di `App.tsx`; `off` di `Tile`; `components/SiteLink.tsx` per ogni link a un sito. Grigi: radar, webcam, «Neve satellite», bollettino mai scaricato, neve e foto dal satellite se sul telefono non ce n'è nessun pezzo (`isOnPhone` in `services/snowData.ts`). Il pulsante del meteo resta sulla mappa («solo salvato»); il meteo sul percorso resta nella scheda della traccia.
   - **24, lasciato com'è di proposito:** in Impostazioni › Preset sport le stesse voci restano premibili, perché lì si scelgono preferenze che valgono anche dopo; la mappa Satellite senza foto salvata mostra sotto la mappa Montagna; «Cerca aggiornamenti» dice già che serve la rete.
   - **13:** pannello in `components/WeatherPanel.tsx`, meteo al centro della mappa in `updateCenterWeather` (`App.tsx`) salvato in `mountpro_center_weather_v1` (un posto solo). I preferiti esistono già (`mountpro_favorites`, la stella della scheda) e la casa in `mountpro_home_v1`: capire con il proprietario se le posizioni del meteo sono i preferiti di sempre o un elenco a parte (consigliato: gli stessi, per non avere due significati). Per ogni posto vale l'avviso di età di `SavedWeatherNote`.
   - **Prove per la 13:** scenari `senza-rete`, `offline-forzato` (rete vera), `rete-assente`, `meteo-scaduto`, `info`, più uno nuovo.
5. **Vibrazione** al tocco di un punto (36): interruttore nelle Impostazioni, una scelta sola per tutta l'app.  Oggi: due `navigator.vibrate(40)` in `App.tsx`.
6. Schermate deboli: `docs/analisi-grafica.md`, punto 5.

## Dove si lavora

| Parte | Dove |
|---|---|
| Pulsanti in alto | `App.tsx`: `data-tour="list"`, `data-tour="profile"` (mappa, menu dello sport), `data-tour="settings"` (Lista), pallino `UpdateDot` in `components/UpdateChecker.tsx` |
| Impostazioni e sotto-pagine | `components/SettingsPage.tsx`, stato `settingsPage` (profile, tracks, sport, sos, map, data, guide, info); Indietro in `closeTopOverlayRef` (`App.tsx`) |
| Dati salvati di profilo, mappa e filtri | `services/settingsService.ts` (`UserAppSettings`, `SavedStartupMapState`, `SavedStartupFiltersState`): un preset sport può riusare questi due stati |
| Cosa mostra la mappa | `services/mapContent.ts`, `components/MapsSheet.tsx` |
| Mappe offline | `components/OfflineManager.tsx`, `services/appShared.ts` |
| Simboli per la legenda | `poiGlyph` e `GLYPH_KINDS` in `services/mapImages.ts`, `components/KindIcon.tsx` |
| Solo online o anche offline | elenco in `docs/offline-online.md` |

## Deciso dal proprietario (28/12/2026)

- **Uno sport cambia tutto, anche il passo:** mappa, livelli, filtri dei punti e velocità in piano, salita e discesa. Quindi i tempi stimati della stessa traccia cambiano da uno sport all'altro. «Explorer» lascia tutto com'è; tornando a Explorer si ritrovano le scelte di prima.
- **Impostazioni:** pulsante nella pagina lista, a sinistra dei filtri; la riga «Impostazioni» nel menu dell'omino è stata tolta con la 1.9.18 (richiesta del 28/12/2026: niente doppioni).
- **Due versioni separate:** prima Impostazioni divise, «I miei percorsi» e pulsante nella lista, con l'omino della mappa che per ora apre ancora le Impostazioni; nella versione dopo l'omino diventa la scelta dello sport.

## Attenzione

- Chi aggiorna ha già impostazioni e filtri salvati: il preset «Explorer» deve lasciare tutto com'è.
- SOS resta raggiungibile dalla mappa con un tocco.
- Guida: i passi `profile` e `settings.*` puntano a pulsanti che si spostano; `tests/guida.test.ts` lo controlla.
- Negli scenari le Impostazioni si aprono con `openSettings(p)`, che passa dalla Lista (chiuse le Impostazioni si resta nella Lista), le mappe offline con `openOffline(p)`.
- La guida delle Impostazioni parte solo sull'elenco: aprendola da una sotto-pagina prima va chiamato `setSettingsPage(null)`.
- Nelle prove a mano in «Pro Explorer Test» ci sono tracce del proprietario: leggerle e rimetterle, come fa `scenari.mjs`, mai toglierle dall'elenco.
- Prove: `npm run verifica`, poi `sport sport-profilo sport-backup impostazioni peso aggiornamento guida novita filtri invernale centro-mappe pulsanti tocchi-veloci avvio mappa-offline indietro`.

   - **13:** pannello in `components/WeatherPanel.tsx`, meteo al centro della mappa in `updateCenterWeather` (`App.tsx`) salvato in `mountpro_center_weather_v1` (un posto solo). I preferiti esistono già (`mountpro_favorites`, la stella della scheda) e la casa in `mountpro_home_v1`: capire con il proprietario se le posizioni del meteo sono i preferiti di sempre o un elenco a parte (consigliato: gli stessi, per non avere due significati). Per ogni posto vale l'avviso di età di `SavedWeatherNote`.
   - **Prove per la 13:** scenari `senza-rete`, `offline-forzato` (rete vera), `rete-assente`, `meteo-scaduto`, `info`, più uno nuovo.
5. **Vibrazione** al tocco di un punto (36): interruttore nelle Impostazioni, una scelta sola per tutta l'app.  Oggi: due `navigator.vibrate(40)` in `App.tsx`.
6. Schermate deboli: `docs/analisi-grafica.md`, punto 5.

## Dove si lavora

| Parte | Dove |
|---|---|
| Pulsanti in alto | `App.tsx`: `data-tour="list"`, `data-tour="profile"` (mappa, menu dello sport), `data-tour="settings"` (Lista), pallino `UpdateDot` in `components/UpdateChecker.tsx` |
| Impostazioni e sotto-pagine | `components/SettingsPage.tsx`, stato `settingsPage` (profile, tracks, sport, sos, map, data, guide, info); Indietro in `closeTopOverlayRef` (`App.tsx`) |
| Dati salvati di profilo, mappa e filtri | `services/settingsService.ts` (`UserAppSettings`, `SavedStartupMapState`, `SavedStartupFiltersState`): un preset sport può riusare questi due stati |
| Cosa mostra la mappa | `services/mapContent.ts`, `components/MapsSheet.tsx` |
| Mappe offline | `components/OfflineManager.tsx`, `services/appShared.ts` |
| Simboli per la legenda | `poiGlyph` e `GLYPH_KINDS` in `services/mapImages.ts`, `components/KindIcon.tsx` |
| Solo online o anche offline | elenco in `docs/offline-online.md` |

## Deciso dal proprietario (28/12/2026)

- **Uno sport cambia tutto, anche il passo:** mappa, livelli, filtri dei punti e velocità in piano, salita e discesa. Quindi i tempi stimati della stessa traccia cambiano da uno sport all'altro. «Explorer» lascia tutto com'è; tornando a Explorer si ritrovano le scelte di prima.
- **Impostazioni:** pulsante nella pagina lista, a sinistra dei filtri; la riga «Impostazioni» nel menu dell'omino è stata tolta con la 1.9.18 (richiesta del 28/12/2026: niente doppioni).
- **Due versioni separate:** prima Impostazioni divise, «I miei percorsi» e pulsante nella lista, con l'omino della mappa che per ora apre ancora le Impostazioni; nella versione dopo l'omino diventa la scelta dello sport.

## Attenzione

- Chi aggiorna ha già impostazioni e filtri salvati: il preset «Explorer» deve lasciare tutto com'è.
- SOS resta raggiungibile dalla mappa con un tocco.
- Guida: i passi `profile` e `settings.*` puntano a pulsanti che si spostano; `tests/guida.test.ts` lo controlla.
- Negli scenari le Impostazioni si aprono con `openSettings(p)`, che passa dalla Lista (chiuse le Impostazioni si resta nella Lista), le mappe offline con `openOffline(p)`.
- La guida delle Impostazioni parte solo sull'elenco: aprendola da una sotto-pagina prima va chiamato `setSettingsPage(null)`.
- Nelle prove a mano in «Pro Explorer Test» ci sono tracce del proprietario: leggerle e rimetterle, come fa `scenari.mjs`, mai toglierle dall'elenco.
- Prove: `npm run verifica`, poi `sport sport-profilo sport-backup impostazioni peso aggiornamento guida novita filtri invernale centro-mappe pulsanti tocchi-veloci avvio mappa-offline indietro`.

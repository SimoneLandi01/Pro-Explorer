# Gruppo 3: menu e profilo

Richieste 1, 2, 4, 5, 7, 8, 13, 14, 24, 31 e 36 di `docs/richieste-27-12-2026.md`. Preparata il 27/12/2026. **Punti 1 e 2 fatti (1.9.15, 1.9.16 e 1.9.17); prossimo: il punto 3, mappe offline.** Una versione per punto, nell'ordine sotto. Leggere prima `docs/regole-interazione.md` e `docs/mappa-menu.md`.

## Ordine

1. **Impostazioni divise e pulsante nella Lista** (parte di 1 e 2, 5): **fatto con la 1.9.15**.
   - Nella Lista, al posto dell'omino, c'è l'ingranaggio `data-tour="settings"`, a sinistra dei Filtri. Sulla mappa l'omino apre ancora le Impostazioni.
   - Pallino degli aggiornamenti (`UpdateDot`) anche sul pulsante della Lista.
   - Elenco delle Impostazioni in tre gruppi: Tu, Sicurezza, App (`GROUPS` e `SUB_PAGES` in `SettingsPage.tsx`).
   - «I miei percorsi» (sotto-pagina `tracks`): stesso elenco del menu Percorsi, `components/TrackList.tsx`, con `roomy` per la pagina.
   - Meteo, Preset sport e Notifiche: nessuna voce vuota, ognuna arriva con la sua funzione (punti 2 e 4, gruppo 5).
2. **Preset sport** (14, resto di 1 e 2, parte di 7): **fatto con la 1.9.16 e la 1.9.17**.
   - Omino (`data-tour="profile"`): menu con Explorer, Scialpinismo e «Impostazioni» in fondo. Bordo arancione se è acceso uno sport diverso da Explorer. Stessa scelta (`components/SportChoice.tsx`) in Impostazioni › Preset sport (`components/SportPage.tsx`).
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
   - Da dove partire: la pagina è `components/OfflineManager.tsx`, si apre solo da Impostazioni › Mappe offline (prove `centro-mappe annulla-download`). Oggi propone solo la mappa Montagna.
   - Da fare per prima cosa: elencare quali tipi si possono davvero scaricare (dati già pubblicati in `services/appShared.ts`, neve, satellite: controllare licenza e dimensioni), poi chiedere al proprietario quali vuole. Non ancora verificato né deciso.
4. **Senza rete** funzioni solo online in grigio (24), **meteo con posizioni preferite** (13).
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
- **Impostazioni:** pulsante nella pagina lista, a sinistra dei filtri; dalla mappa anche con una riga «Impostazioni» in fondo al menu che si apre dall'omino.
- **Due versioni separate:** prima Impostazioni divise, «I miei percorsi» e pulsante nella lista, con l'omino della mappa che per ora apre ancora le Impostazioni; nella versione dopo l'omino diventa la scelta dello sport.

## Attenzione

- Chi aggiorna ha già impostazioni e filtri salvati: il preset «Explorer» deve lasciare tutto com'è.
- SOS resta raggiungibile dalla mappa con un tocco.
- Guida: i passi `profile` e `settings.*` puntano a pulsanti che si spostano; `tests/guida.test.ts` lo controlla.
- Negli scenari le Impostazioni si aprono dalla mappa con `openSettings(p)`, le mappe offline con `openOffline(p)`.
- La guida delle Impostazioni parte solo sull'elenco: aprendola da una sotto-pagina prima va chiamato `setSettingsPage(null)`.
- Nelle prove a mano in «Pro Explorer Test» ci sono tracce del proprietario: leggerle e rimetterle, come fa `scenari.mjs`, mai toglierle dall'elenco.
- Prove: `npm run verifica`, poi `sport sport-profilo sport-backup impostazioni peso aggiornamento guida novita filtri invernale centro-mappe pulsanti tocchi-veloci avvio mappa-offline indietro`.

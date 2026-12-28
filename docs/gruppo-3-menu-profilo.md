# Gruppo 3: menu e profilo

Richieste 1, 2, 4, 5, 7, 8, 13, 14, 24, 31 e 36 di `docs/richieste-27-12-2026.md`. Preparata il 27/12/2026. **Il punto 1 è fatto con la 1.9.15; prossimo: il punto 2, i preset sport.** Una versione per punto, nell'ordine sotto. Leggere prima `docs/regole-interazione.md` e `docs/mappa-menu.md`.

## Ordine

1. **Impostazioni divise e pulsante nella Lista** (parte di 1 e 2, 5): **fatto con la 1.9.15**.
   - Nella Lista, al posto dell'omino, c'è l'ingranaggio `data-tour="settings"`, a sinistra dei Filtri. Sulla mappa l'omino apre ancora le Impostazioni.
   - Pallino degli aggiornamenti (`UpdateDot`) anche sul pulsante della Lista.
   - Elenco delle Impostazioni in tre gruppi: Tu, Sicurezza, App (`GROUPS` e `SUB_PAGES` in `SettingsPage.tsx`).
   - «I miei percorsi» (sotto-pagina `tracks`): stesso elenco del menu Percorsi, `components/TrackList.tsx`, con `roomy` per la pagina.
   - Meteo, Preset sport e Notifiche: nessuna voce vuota, ognuna arriva con la sua funzione (punti 2 e 4, gruppo 5).
2. **Preset sport** (14, resto di 1 e 2, parte di 7): sulla mappa l'omino diventa la scelta dello sport, con «Impostazioni» in fondo al suo menu. Di partenza «Explorer», poi «Modalità Scialpinismo»; configurabili da una voce «Preset sport» nelle Impostazioni. Sport praticati nel profilo.
3. **Mappe offline** con scelta del tipo (4), **legenda delle icone** (31), **«info»** per le funzioni complesse (8).
4. **Senza rete** funzioni solo online in grigio (24), **meteo con posizioni preferite** (13).
5. **Vibrazione** al tocco di un punto (36): interruttore nelle Impostazioni, una scelta sola per tutta l'app.  Oggi: due `navigator.vibrate(40)` in `App.tsx`.
6. Schermate deboli: `docs/analisi-grafica.md`, punto 5.

## Dove si lavora

| Parte | Dove |
|---|---|
| Pulsanti in alto | `App.tsx`: `data-tour="list"`, `data-tour="profile"` (mappa), `data-tour="settings"` (Lista), pallino `UpdateDot` in `components/UpdateChecker.tsx` |
| Impostazioni e sotto-pagine | `components/SettingsPage.tsx`, stato `settingsPage` (profile, tracks, sos, map, data, guide, info); Indietro in `closeTopOverlayRef` (`App.tsx`) |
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
- Scenari che aprono le Impostazioni da `[data-tour="profile"]`: `peso`, `scheda-traccia`, `indietro`, da aggiornare col punto 2.
- La guida delle Impostazioni parte solo sull'elenco: aprendola da una sotto-pagina prima va chiamato `setSettingsPage(null)`.
- Nelle prove a mano in «Pro Explorer Test» ci sono tracce del proprietario: leggerle e rimetterle, come fa `scenari.mjs`, mai toglierle dall'elenco.
- Prove: `npm run verifica`, poi `impostazioni peso aggiornamento guida novita filtri invernale centro-mappe pulsanti tocchi-veloci avvio mappa-offline indietro`.

# Gruppo 3: menu e profilo (scheda di partenza)

Richieste 1, 2, 4, 5, 7, 8, 13, 14, 24, 31 e 36 di `docs/richieste-27-12-2026.md`. Preparata il 27/12/2026, **codice non ancora iniziato**. È grande: conviene dividerlo in più versioni, nell'ordine sotto. Leggere prima `docs/regole-interazione.md` e `docs/mappa-menu.md`.

## Ordine proposto

1. **Spostare i pulsanti e dividere le Impostazioni** (1, 2, 5): sulla mappa l'omino diventa la scelta dello sport; Impostazioni va nella pagina lista, a sinistra dei filtri; il pallino degli aggiornamenti va anche sul pulsante della lista. «I miei percorsi» si apre anche dal menu percorsi.
2. **Preset sport** (14, parte di 7): di partenza «Explorer», poi «Modalità Scialpinismo»; configurabili.
3. **Mappe offline** con scelta del tipo (4), **legenda delle icone** (31), **«info»** per le funzioni complesse (8).
4. **Senza rete** funzioni solo online in grigio (24), **meteo con posizioni preferite** (13).
5. **Vibrazione** al tocco di un punto (36): interruttore nelle Impostazioni, una scelta sola per tutta l'app.  Oggi: due `navigator.vibrate(40)` in `App.tsx`.
6. Schermate deboli: `docs/analisi-grafica.md`, punto 5.

## Dove si lavora

| Parte | Dove |
|---|---|
| Pulsanti in alto | `App.tsx`: `data-tour="list"`, `data-tour="profile"`, pallino `data-update-dot` |
| Impostazioni e sotto-pagine | `components/SettingsPage.tsx`, stato `settingsPage` (guide, sos, profile, data, map, info); Indietro in `closeTopOverlayRef` (`App.tsx`) |
| Dati salvati di profilo, mappa e filtri | `services/settingsService.ts` (`UserAppSettings`, `SavedStartupMapState`, `SavedStartupFiltersState`): un preset sport può riusare questi due stati |
| Cosa mostra la mappa | `services/mapContent.ts`, `components/MapsSheet.tsx` |
| Mappe offline | `components/OfflineManager.tsx`, `services/appShared.ts` |
| Simboli per la legenda | `poiGlyph` e `GLYPH_KINDS` in `services/mapImages.ts`, `components/KindIcon.tsx` |
| Solo online o anche offline | elenco in `docs/offline-online.md` |

## Da chiedere al proprietario

- Che cosa cambia scegliendo uno sport: solo mappa e livelli, o anche filtri, andatura e pulsanti?
- Dove mettere le Impostazioni quando si è sulla mappa: basta passare dalla lista?

## Attenzione

- Chi aggiorna ha già impostazioni e filtri salvati: il preset «Explorer» deve lasciare tutto com'è.
- SOS resta raggiungibile dalla mappa con un tocco.
- Guida: i passi `profile` e `settings.*` puntano a pulsanti che si spostano; `tests/guida.test.ts` lo controlla.
- Scenari che aprono le Impostazioni da `[data-tour="profile"]`: `peso`, `aggiornamento` e altri, da aggiornare.
- Prove: `npm run verifica`, poi `peso aggiornamento guida novita filtri invernale centro-mappe pulsanti tocchi-veloci avvio mappa-offline indietro`.

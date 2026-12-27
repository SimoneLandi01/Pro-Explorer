# Gruppo 2: scheda GPX (scheda di partenza)

Richieste 3, 9 e 10 di `docs/richieste-27-12-2026.md`. Preparata il 27/12/2026, **codice non ancora iniziato**. Leggere prima `docs/regole-interazione.md`.

## Cosa vuole il proprietario

1. **Scheda ridotta, circa 1/3 di schermo.** Solo: nome del GPX, distanza, salita, tempo, quota massima **e minima**, e il riquadro del profilo (niente titolo «Profilo altimetrico», legenda dei colori, analisi). Oggi a metà la scheda è più alta e mostra anche l'inizio dell'analisi del fondo.
2. **Doppio cursore** nel profilo, con la differenza tra i due punti.
3. **Punti di interesse principali sul profilo**, attivabili (come in PeakVisor: cime, rifugi, ristori con l'icona sopra la linea).

## Dove si lavora

| Parte | Dove |
|---|---|
| Scheda, stati ridotta/intera, gesti | `components/TrackPanel.tsx`: altezza alla riga 51, trascinamento dalla 54, dati dalla 121, profilo dalla 208. Stato `isTrackPanelExpanded` in `App.tsx` |
| Profilo e cursore | `components/RouteProfile.tsx` (`pick`, `index`, `onIndex`, `onHover`). **Lo usano anche** `DrawRouteBar` e `TourPlannerPanel`: le novità vanno spente di partenza, per non cambiarli |
| Calcoli del profilo | `services/elevationProfile.ts` (`profileData`: pendenze su 100 m, secondi dalla partenza) |
| Salita tra due punti | `climbAlong` in `utils/climb.ts`: usare solo questa |
| Punto scelto sulla mappa | `hoveredTrackIndex` in `App.tsx`; lo usa anche «Taglia», quindi il secondo cursore va in uno stato a parte |
| Icone dei punti | `poiGlyph` in `services/mapImages.ts`, tipo da `utils/placeKind.ts`. Cime sul percorso: già trovate dall'analisi (`gpxTrailAnalysis`, `services/summitCalibration.ts`) |

## Proposta (da confermare col proprietario solo dove è scritto «chiedere»)

- Differenza tra i cursori: distanza, dislivello (salita e discesa), tempo, pendenza media.
- Secondo cursore: un pulsante accanto al profilo lo accende; poi si trascina quello più vicino al dito. **Chiedere** se preferisce questo o due dita.
- Punti principali: cime, passi, rifugi, bivacchi, acqua entro circa 100 m dalla traccia; se si sovrappongono resta il più importante. Solo dati già nell'app, così funziona senza rete. Pulsante per accenderli, scelta ricordata.
- L'etichetta «OSM» accanto a «Quota max» manda a capo il titolo: toglierla dalla versione ridotta.

## Regole e prove

- Scheda a metà senza pulsanti di modifica (difetto 116): lo controlla lo scenario `gpx-valido`, non deve rompersi.
- Col dito sul profilo i pulsanti a destra spariscono e tornano; il punto resta scelto per «Taglia».
- Ogni funzione visibile nuova: passo nella guida (`components/AppTour.tsx`, sezione `card` o tracce, con `since` della versione) e voce nelle novità (frasi di 10-160 caratteri).
- Prove nuove: altezza della scheda ridotta (circa 1/3 dello schermo), dati presenti, differenza dei due cursori su una traccia finta con valori noti, punti sul profilo al chilometro giusto, il tutto anche senza rete.
- Scenari: `dislivello gpx-valido gpx-rotto gpx-enorme chiusura-forzata copia-personale disegno pulsanti guida novita avvio mappa-offline indietro`.

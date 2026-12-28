# Gruppo 2: scheda GPX (fatto con la 1.9.7, 27/12/2026)

Richieste 3, 9 e 10 di `docs/richieste-27-12-2026.md`. Qui resta com'è fatta, per chi la tocca di nuovo.

## Scelte del proprietario

- Scheda ridotta: solo nome, distanza, salita, tempo, quota massima e minima e il profilo, **ben visibile**: nessun pulsante accanto. Con più tracce caricate restano le etichette per scegliere quale.
- Due punti a confronto: nella ridotta **due dita e basta**; a scheda intera un pulsante **sotto** il profilo.
- Icone dei punti: **gocce come col filtro acceso**, sulla mappa e sul profilo, e il tocco sulla mappa apre la scheda del punto (27/12/2026; scartati il cerchio bianco e il simbolo senza goccia).
- Punti principali: si accendono a scheda intera con «Punti sul percorso», la scelta è ricordata e vale anche per la ridotta. Da accesi si vedono **anche sulla mappa lungo la traccia**, pure a scheda chiusa (richiesta del 27/12/2026).

## Com'è fatta

| Parte | Dove |
|---|---|
| Altezza della ridotta | `--scheda-traccia` in `index.css`: un terzo di schermo, 264 px almeno, mai oltre il 40% (in orizzontale SOS finiva fuori schermo). La usano anche i pulsanti della mappa; `centerOnTrack` in `App.tsx` ripete la stessa misura |
| Solo sulla mappa | `isTrackSheetVisible` in `App.tsx` (1.9.10): nella Lista la scheda non si vede e torna con la mappa; aprire una traccia porta sulla mappa |
| Dita sul profilo | `press`, `drag`, `release` in `components/RouteProfile.tsx`: ogni dito tiene il suo punto. `onPair` accende il confronto, `compact` è la ridotta. Disegno e pianificatore non li passano: restano com'erano |
| Secondo punto | `pairTrackIndex` in `App.tsx`; `endCompare` toglie tutti e due i punti, altrimenti «Taglia» prenderebbe quello messo dal confronto |
| Salita tra due punti | `climbBetween` in `utils/climb.ts`, sulla traccia intera: dall'inizio alla fine dà il valore della scheda |
| Punti sul percorso | `services/profilePlaces.ts`: entro 100 m; cime e passi solo se entro 60 m di quota; all'andata e ritorno compaiono due volte; se si coprono resta il più importante (cima, passo, rifugio, bivacco, acqua) |
| Punti sulla mappa | `createCustomIcon(poi, …, asDrop)`, disegnate in `TrackPanel.tsx`; nascoste mentre si modifica la traccia; `routePinIds` in `App.tsx` li toglie dai segnaposto del filtro (niente doppioni); `thinOnMap` toglie quelli che si coprono a ogni spostamento |
| Dati dei punti | cime e passi da `public/data/nomi-nordest.json` (`namesInBox`), il resto dai punti dell'app: sempre senza rete. L'analisi del sentiero invece trova le cime quasi solo online |
| Punti dentro il GPX, percorso in breve | `docs/gruppo-2bis-gpx-punti-e-dati.md` (1.9.11) |
| Quote mancanti | `elesUnknown` in `services/trackEdit.ts`: «–», mai 0 |

I percorsi in linea retta del pianificatore hanno i km allungati del 18% (stima delle curve): la traccia intera va riportata ai km del profilo, come fa `TrackPanel.tsx`.

## Prove

- `tests/profiloTraccia.test.tsx`: calcoli e regole.
- Scenario `scheda-traccia`: traccia di prova, rete bloccata dentro l'app, due dita mandate alla pagina.
- `scripts/test-telefono/tracce-vere.mjs`: tracce vere di `Download/GPX`, modalità aereo vera, app riaperta senza rete, due dita che passano da Android (`uinput`; scrivere direttamente sul touchscreen è vietato). 27/12/2026: 21 tracce su 21, chilometri uguali al file, apertura più lenta 398 ms.
- Non provato: orizzontale sul telefono, sole, guanti, camminata.

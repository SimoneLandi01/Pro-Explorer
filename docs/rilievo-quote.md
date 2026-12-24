# Quote e isoipse sbagliate (24 dicembre 2026)

Partenza: su Sfornioi di Mezzo (2425 m) la scheda diceva 2256 m e le isoipse passavano a circa 2100 m.

## Causa

- **Scheda:** quota stimata da Open-Meteo al posto di quella della mappa. Corretta con la 1.7.1 (difetto 92).
- **Isoipse, ombre, 3D, pendenze:** vengono da `rilievo-nordest.pmtiles` (AWS Terrain Tiles). In quel punto il rilievo dice 2102 m; EU-DEM a 25 m, interrogato a parte, dice 2112 m. Non è un difetto del disegno: è il dato di partenza.

## Quanto è diffuso

Confronto tra le 7985 cime con quota in `public/data/nomi-nordest.json` e il punto più alto del rilievo di oggi (zoom 12) entro circa 100 m:

- 304 cime stanno oltre 100 m sopra il rilievo, 21 oltre 200 m. Quasi tutte torri e pareti (Roda di Vaèl, Cima Grande, Piz Ciavazes, Croda da Lago).
- 117 cime stanno oltre 100 m sotto: possono essere quote o posizioni sbagliate in OpenStreetMap, non controllate.

## Rilievo sostitutivo provato: Mapterhorn

Tessere aperte (`https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`, 512 px, stessa codifica Terrarium). Tra le fonti elencate ci sono `ittrentino` e TINITALY a 10 m. Al dettaglio di oggi (zoom 11 da 512 px = zoom 12 da 256 px):

| Cima | Quota mappa | Rilievo di oggi | Mapterhorn |
|---|---|---|---|
| Sfornioi di Mezzo | 2425 | 2102 | 2394 |
| Sfornioi Nord | 2410 | 2277 | 2394 |
| Sfornioi Sud | 2407 | 2240 | 2386 |

| Gruppo | Scarto mediano di oggi | Scarto mediano Mapterhorn |
|---|---|---|
| 60 cime peggiori | 185 m | 22 m |
| 60 cime a caso | 27 m | 8 m |

9 delle 60 peggiori restano oltre 100 m anche con Mapterhorn (non controllate una per una).

## Da fare (serve il sì del proprietario: release nuova delle mappe)

1. Leggere le licenze delle fonti (`https://download.mapterhorn.com/attribution.json`) e aggiornare i crediti nell'app.
2. `maps-build/build-terrain.mjs`: tessere da Mapterhorn, convertite nel formato di oggi (PNG 256 px, zoom 8–12). Cambiare anche il ripiego in rete (`services/contourLayer.ts`).
3. Prova in «Pro Explorer Test»: isoipse su Sfornioi, 3D, pendenze, profilo di una traccia, dimensione del file (oggi 220 MB).
4. Per i punti senza quota nella mappa, usare lo stesso rilievo (`elevationsFromDem`) prima di Open-Meteo, così scheda e isoipse coincidono.
5. Pubblicare e avvisare: chi ha il rilievo vecchio deve riscaricarlo.

# Passaggio a MapLibre GL

## Prova (dicembre 2026, versione 1.1.6)

Pagina separata, si apre solo con `?maplibre=1` (la voce nelle Impostazioni è stata tolta il 21/12/2026; `outdoorVectorLayer.ts`, citato sotto, non esiste più):
mappa OSM Montagna dai file offline, rilievo ombreggiato e 3D, tutto senza rete.

Misure sul Galaxy S20 (`gest.mjs`, fotogrammi oltre 50 ms, a tessere già caricate):

| Gesto | Leaflet (1.1.4) | MapLibre 2D | MapLibre 3D |
|---|---|---|---|
| Spostamento | 0–9 | 0 | 1 |
| Zoom con due dita | 2–4 | 1 | 0 |
| Rotazione | 0 | 0 | 0 |
| Blocchi del processore (longtask) | 1–4 per prova | 0 | 0 |

## File

- `services/maplibreStyle.ts`: stile (stessi colori di `outdoorVectorLayer.ts`).
- `services/maplibreProtocols.ts`: protocolli `pmtiles-local://` e `dem-local://` che leggono i
  file PMTiles salvati nel telefono; imposta il worker di MapLibre.
- `public/fonts/`: caratteri Noto Sans per le etichette offline (Latino, Latino esteso,
  punteggiatura).
- `components/MapLibreSpike.tsx`: pagina di prova.

## Passi

1. Prova fluidità e 3D. **Fatto.**
2. Stile. **Fatto in 1.1.7:** curve di livello offline, satellite 3D (con rete), cielo, rilievo più
   leggero, cime ordinate per quota. Restano: nomi bilingui troppo lunghi, rilievo sfocato oltre
   lo zoom 13 (il file del rilievo arriva al 12), rifugi e punti dell'app.
3. Mappa nuova dentro l'app al posto di Leaflet: posizione, bussola, marker e raggruppamenti dei
   punti, scheda del punto, pressione prolungata, zoom con un dito.
4. Livelli: tracce GPX, tour, pericolo valanghe, pendenze, esposizione, piste.
5. Togliere Leaflet e protomaps-leaflet.
6. Poi il nuovo planner dei tour (vedi `scheda-prodotto.md`).

Passi 3, 4 e 5: **fatti il 17/12/2026**, pubblicati nella versione 1.2.0.
- Provati sul telefono: punti e gruppi, scheda, pressione prolungata, rotazione, «Punta», scialpinismo, valanghe, planner, GPX, satellite e radar.
- Il codice è in `services/mainMap.ts`.
- Rilievo 3D nella mappa principale: **fatto con la 1.2.15** (interruttore «Rilievo 3D» in Mappa e Livelli). Da fare: un pulsante più comodo sulla mappa, vedi `docs/stili-mappe.md`.

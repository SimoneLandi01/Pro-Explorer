# Quote e isoipse: controlli e scelte (24 dicembre 2026)

Partenza: su Sfornioi di Mezzo (2425 m) la scheda diceva 2256 m e le isoipse circa 2100 m. Il proprietario ha poi visto cime fuori posto (Piz Pisciadù) e quote diverse tra punti vicini (rifugio Pisciadù). Richiesta: l'app deve essere affidabile, controllare tutto.

**Stato:** pubblicati il 24/12/2026 col sì del proprietario: release `mappe-2026-12-24` e app 1.8.0. Restano i punti di «Dopo la pubblicazione delle mappe».

## Cosa c'era di sbagliato

1. **Rilievo di prima (AWS Terrain Tiles):** su torri e pareti sbaglia di 100-300 m, sposta le cime (tipico 44 m) e vicino al confine con l'Austria contiene quote impossibili, da -20.775 a +11.298 m. I punti di OSM erano al posto giusto.
2. **Pendenze sottostimate:** nel riquadro centrale le zone oltre 30° erano il 18,0%, col rilievo nuovo sono il 23,3%. La mappa delle pendenze era troppo ottimista: conta per le valanghe.
3. **Tre fonti di quote nella stessa app:** mappa, Open-Meteo (quadretti di 90 m: 2598 e 2587 m a 20 m di distanza) e rilievo.
4. **Quote inventate:** senza rete la quota era la media dei punti noti entro 3,5 km; in mancanza, 1200 o 1400 m fissi (percorsi, tempo di «Punta»).
5. **File dell'app con le quote del rilievo vecchio:** 176 punti e 1015 nomi sbagliati di oltre 50 m (fino a 413 m). Nella rete sentieri un tratto aveva 20.460 m di salita.
6. **Errori dentro OpenStreetMap:** 81 quote sospette su 12.928 controllate (elenco sotto).

## Confronto dei rilievi

Quote scritte a mano in OSM (non riempite da un rilievo), scarto tipico e parte oltre 100 m:

| Fonte | Cime | Passi |
|---|---|---|
| AWS (prima) | 42 m, 13,6% | 13 m, 1,8% |
| Copernicus GLO-30 | 22 m, 11,9% | 8 m, 1,4% |
| **Mapterhorn (scelto)** | **11 m, 1,6%** | **4 m, 0,9%** |

Nei 602 punti dove Mapterhorn è da solo contro gli altri due, le quote OSM gli danno ragione 584 volte: AWS e Copernicus sbagliano insieme, quindi due fonti d'accordo non bastano come prova.

Mapterhorn unisce i rilievi ufficiali: Provincia di Trento (CC BY 2.5), Bolzano (CC0), Lombardia, Austria, Slovenia (CC BY 4.0), TINITALY/INGV a 10 m nel resto d'Italia (CC BY 4.0), Copernicus dove manca altro. Usabile citando le fonti: crediti in `services/maplibreStyle.ts` e nel file.

Difetti trovati in Mapterhorn e riparati: buchi profondi 200-750 m (il più grande a 46.067, 11.014, vicino a Vezzano). `controlla-rilievo.py --ripara` li riempie (`maps-build/rilievo-correzioni.json`); si ripete, insieme a `build-terrain.mjs`, finché non ne trova più. Forre, laghi e cave sembrano buchi ma sono veri: si distinguono al dettaglio di 7 m.

## Limiti che restano

- Il primo controllo saltava il 18,7% della zona (a est del 13° meridiano e a sud del 45° parallelo) perché mancavano i dati Copernicus. Completati e rifatto: nessun buco, tutti i limiti rispettati. Ora il controllo fallisce se il confronto non copre tutta la zona.
- Dettaglio di 26 m: una cima stretta può risultare più bassa (tipico 7 m sopra i 1800 m) e spostata di circa 18 m. Circa l'1,5% delle cime resta oltre 100 m sotto la quota scritta: torri sottili o errori di OSM.
- Senza il file salvato, l'app legge Mapterhorn dalla rete: lì i pochi buchi riparati ci sono ancora.
- Sotto i 25 m di profondità un buco finto non si riconosce.

## Regole da ora

- Una sola fonte: `fetchAltitudes` (`services/osmService.ts`) legge il rilievo; Open-Meteo solo dove manca. Se non si sa, si scrive che non si sa.
- La quota scritta nella mappa vince sulla stima (difetto 92).
- `python maps-build/controlla-rilievo.py` dopo ogni rilievo nuovo. `publish-map.mjs` rifiuta un rilievo che non ha superato il controllo su quel file.
- Dopo un rilievo nuovo rifare, nell'ordine: `build-terrain.mjs`, controllo, `build-trails.mjs`, `build-names.mjs`, `build-poi-data.mjs --quote`.

## Servizi esterni, prova del 24/12/2026

| Servizio | Uso | Esito | Scelta |
|---|---|---|---|
| Mapterhorn | rilievo | risponde | fonte unica, copia nel telefono |
| AWS Terrain Tiles | rilievo prima | risponde, dati sbagliati | tolto |
| Open-Meteo | meteo, aria | risponde | resta; per le quote solo ripiego |
| Bollettini valanghe EAWS | pericolo valanghe | IT-34, IT-36, IT-32-BZ, IT-32-TN rispondono | resta |
| RainViewer | radar | risponde | resta |
| Esri | foto satellitari | risponde | resta |
| BRouter, OSRM (osm.de) | percorsi | rispondono | restano, prima la rete salvata |
| Photon, Nominatim | ricerca | rispondono | restano, prima i dati dell'app |
| Overpass | punti fuori zona | 3 server su 3 in errore (406, 504, 504) | inaffidabile: solo fuori zona e fondo delle tracce |
| Neve, webcam, pioggia (GitHub) | nostri calcoli | file presenti | pioggia: avvii saltati, vedi `stato-lavori.md` |

Provata la risposta, non la correttezza di meteo, radar e bollettini.

## Il rilievo a 26 m non basta (24/12/2026, segnalato dal proprietario)

Le vette sono ancora spostate rispetto alle isolinee e le quote non combaciano. Il controllo di prima era troppo largo: accettava una differenza tipica di 12 m.
Misurato su 300 cime a caso sopra i 1000 m con quota OSM, contro Mapterhorn al massimo dettaglio (da 1,6 a 6,6 m):

| Caso | Differenza tipica tra isolinea sotto il punto e quota scritta | 90% entro | Cime entro 10 m |
|---|---|---|---|
| Oggi: 26 m | 14 m | 39 m | 33% |
| 13 m, punti fermi | 9 m | 34 m | 54% |
| A: 13 m, punti corretti | 6 m | 16 m | 75% |
| 6,6 m, punti fermi | 7 m | 33 m | 63% |
| B: 6,6 m, punti corretti | 4 m | 13 m | 86% |

- Due cause insieme: rilievo grossolano (spiana e sposta le cime di circa 11 m) e punti OSM imprecisi (uno su tre oltre 20 m dalla cima vera, uno su dieci oltre 50 m). Nessuno spostamento uguale per tutte.
- Regola provata per i punti: cima vera entro 100 m con quota entro 15 m; se no il terreno con quella quota entro 60 m; se no resta. Mai la cima più vicina e basta: accanto a Sas da Pecol (2412) ce n'è un'altra di 2510 m.
- Su 23 cime delle 300 la regola non trova nulla (torri strette, quote o posizioni OSM sbagliate): da guardare a parte.
- Peso stimato del file, tessere WebP senza perdita: A circa 240 MB; B circa 580 MB (6,6 m solo sui monti, 13 m altrove). Oggi 122 MB.

## Dopo la pubblicazione delle mappe

- **Fatto (24/12/2026):** neve e copertura del telefono passate al rilievo nuovo (difetto 100).
  - Copertura: circa il 10% delle celle cambia per ogni rete; «assente» da circa 19% a 21%. Contro i telefoni veri è alla pari (`docs/stima-segnale.md`).
  - Neve, contro 300 foto Sentinel-2 di inverni passati in 4 zone: celle giuste 92,7% prima e 92,6% dopo, riuscita equilibrata 74,9% e 77,1%. Tra 40 e 50 gradi perde circa mezzo punto, oltre i 50 gradi 4 punti (83,1% e 79,1%): lì la stima mette meno neve del vero. Sul satellite quelle pareti sono disegnate come roccia, sulle mappe chiare si vedono scoperte.
  - `parametri.json` non cambia: scegliendo `ripido` solo sugli inverni 2022, 2024 e 2025 vince ancora il valore attuale. Con 40 le pareti migliorano, ma la riuscita equilibrata scende di circa 2 punti.
- Usano ancora il rilievo vecchio: quote e dislivelli degli itinerari di scialpinismo (`components/dati/scialp.json`, fatto da `maps-build/neve/scialp.py`) e quote delle webcam (`scripts/webcam/elenco.py`).
- Alla prossima mappa correggere le quote OSM qui sotto (o in OpenStreetMap): la scheda le legge dalla mappa.

## Quote sospette in OpenStreetMap (le più grandi tra cime, passi, laghi, grotte, stazioni)

| Nome | Tipo | Posizione | OSM | Terreno entro 100 m |
|---|---|---|---|---|
| Spiz Piccolo Belvedere | peak | 46.32533, 12.18623 | 1093 | 1872-2050 |
| Buso degli Ambrosi | cave | 45.60864, 11.21556 | 1015 | 456-592 |
| Col delle Mandre | peak | 45.98606, 11.68355 | 1074 | 415-687 |
| La Crusc 2 | station | 46.61286, 11.92426 | 1460 | 1810-1857 |
| Cuel Preses | peak | 46.24133, 12.77066 | 610 | 891-991 |
| Rote Nase - Naso Rosso | peak | 46.86905, 12.04394 | 2624 | 2226-2375 |
| Punta del Vècio | peak | 45.79327, 11.21671 | 1688 | 1197-1441 |
| Torre Gabrisa | peak | 45.79415, 11.21734 | 1650 | 1127-1406 |
| Crodaccia Alta - Hohe Schlecht Gaisl | peak | 46.64419, 12.13409 | 3015 | 2628-2780 |
| Grotta Tif-Tal | cave | 45.65537, 11.14741 | 1170 | 1399-1472 |
| Torrione dei GIR | peak | 46.34554, 12.05034 | 2400 | 1766-2187 |
| Buso dela Vaca | cave | 45.60364, 11.19122 | 635 | 839-914 |
| Buso dela Berta | cave | 45.61158, 11.19275 | 500 | 703-806 |
| Grontonel | peak | 46.36072, 11.72727 | 2195 | 1919-2018 |
| Forcella della Finestra | saddle | 46.40666, 12.48003 | 2407 | 2070-2234 |
| Terzo Salino del Corno | peak | 46.28683, 10.98249 | 1761 | 1183-1600 |
| Torre Jandi | peak | 46.1467, 10.87022 | 2829 | 2539-2673 |
| Col de la Casera | peak | 46.21409, 12.34286 | 1153 | 905-1006 |
| Cima de Toni | peak | 46.37127, 12.04651 | 3169 | 2712-3031 |
| I Noni | peak | 46.32718, 12.27328 | 2034 | 1778-1911 |
| Zwölferscharte - Forcella Dodici | saddle | 46.69063, 12.26765 | 2377 | 2496-2671 |
| Fratòn di Sorapache | peak | 45.79229, 11.21457 | 1645 | 1230-1530 |
| Monte Castelliero | peak | 45.75386, 11.19875 | 1220 | 988-1108 |
| Cima Punta Ellie | peak | 46.58171, 12.28041 | 2650 | 2292-2540 |
| Croda dei Zestelis | peak | 46.57001, 12.15071 | 2432 | 1956-2324 |

Le torri sottili possono comparire qui pur avendo la quota giusta. Nei punti dell'app (fontane, sorgenti, un rifugio) 12 quote sbagliate sono già sostituite da `build-poi-data.mjs`, e 32 nell'elenco dei nomi da `build-names.mjs`. La mappa però contiene ancora le quote OSM originali e la scheda di un punto toccato mostra quelle: si correggono alla prossima mappa.

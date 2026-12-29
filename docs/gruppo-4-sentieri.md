# Gruppo 4 – Nomi e numeri dei sentieri

Richiesta 27 di `docs/richieste-27-12-2026.md`. Scheda preparata il 29/12/2026, lavoro da iniziare.

## Cosa vuole il proprietario

- Sulla mappa nome e numero del sentiero con la difficoltà, come PeakVisor («512», T3).
- Toccando un sentiero si evidenzia **tutto il sentiero**, non solo il tratto toccato.

## Cosa si sa già (letto nel codice il 29/12/2026)

- La mappa Montagna (`maps-build/montagna.yml`) ha solo il `ref` del singolo tratto. `services/maplibreStyle.ts` lo scrive già dove c'è, ma sui sentieri manca quasi sempre.
- Il numero sta di solito sulla **relazione** OSM del percorso. `maps-build/build-trails.mjs` lo legge già dalle relazioni `route=hiking` e `route=foot` per la rete del pianificatore: il ragionamento si può riusare.
- Quel codice tiene un solo numero per tratto, il primo trovato. Un tratto può appartenere a più sentieri: da decidere come mostrarli.
- `maps-build/build-piste.mjs` unisce già vie e relazioni in `data/piste.geojson`: è il modello per i sentieri.

## Passi

1. Misurare nei dati OSM quanti tratti hanno il numero sulla via, sulla relazione, su più relazioni.
2. Chiedere al proprietario cosa mostrare quando i numeri sono più d'uno.
3. Preparare i dati e la mappa nuova. Nella stessa mappa separare acqua potabile e fontane (150 in `docs/problemi-minori.md`).
4. Etichette sulla mappa, sentiero intero evidenziato al tocco, riga nella legenda (`services/mapLegend.ts`, sezione `sentieri`).
5. Prove, anche senza rete e con una mappa scaricata vecchia.

**Attenzione:** pubblicare una mappa nuova richiede il via libera del proprietario.

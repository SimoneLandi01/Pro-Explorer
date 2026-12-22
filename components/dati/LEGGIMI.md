# Dati inclusi nell'app

`scialp.json`: 308 itinerari di scialpinismo (461 tratti), usati da `components/MapsSheet.tsx`.

- Fonti: [Camptocamp](https://www.camptocamp.org) (CC BY-SA) e OpenStreetMap (© OpenStreetMap contributors, ODbL). Vanno sempre citate: lo fa il testo in fondo al menu Mappe.
- Verso, dislivello e quote sono calcolati da noi sul rilievo.
- Il file nasce da `maps-build/neve/scialp_scarica.cjs` e `maps-build/neve/scialp.py` (fuori da git), che scrivono `maps-build/neve/app/scialp.json`: dopo averlo rifatto, copiarlo qui.
- Controllo: `tests/scialpinismo.test.ts`.

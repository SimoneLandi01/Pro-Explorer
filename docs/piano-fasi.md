# Piano in 5 fasi (primo piano del progetto)

Il primo piano generale di Pro Explorer, tenuto come storia: per lo stato attuale leggere `docs/stato-lavori.md` e `docs/piano-qualita.md`. Stato al 22/12/2026: Fase 1 decisa; Fase 2 quasi finita (mancano il controllo automatico della compilazione su GitHub e la raccolta degli errori); Fase 3 in gran parte fatta; Fase 4 da fare; Fase 5 decisa: niente store per ora, solo APK Android privato. Il piano operativo per passi è in `docs/scheda-prodotto.md`.

## Fase 1 – Definire il prodotto (1 settimana, decide il proprietario)

- Per chi è l'app: escursionista occasionale, alpinista, scialpinista?
- Quali sono le 3 funzioni principali in cui battere Komoot, Outdooractive, AllTrails e OsmAnd.
  - Esempio: "bivacchi, rifugi e acqua delle Alpi italiane, affidabili e consultabili offline".
- Cosa togliere o rimandare: meno funzioni, ma che funzionano sempre.

## Fase 2 – Mettere in sicurezza la base (2–4 settimane)

- Dividere `App.tsx` in moduli: mappa, POI, meteo, offline, tracce.
- Aggiungere test automatici sulle parti delicate (calcoli, dati, offline).
- Far controllare automaticamente da GitHub che l'app compili a ogni modifica.
- Registrare gli errori che capitano agli utenti.

## Fase 3 – Dati e mappe affidabili (il vero vantaggio competitivo)

- Un archivio POI proprio, aggiornato ogni settimana da OpenStreetMap, invece di interrogare server pubblici a ogni spostamento: più veloce, funziona offline, non dipende da altri.
- Dati controllati per la zona scelta, con la fonte indicata.
- Mappe con licenza corretta, scaricabili offline in modo legale.

## Fase 4 – Prova con persone vere

- 5–10 escursionisti usano l'app per alcune uscite.
- Raccogliere cosa non capiscono, cosa manca e cosa non usano.
- Correggere prima di aggiungere funzioni nuove.

## Fase 5 – Pubblicazione

- Scegliere tra web app, Play Store, o app per Android e iPhone (decisione legata al GPS a schermo spento).
- Pagina privacy, attribuzioni e decisione su gratis o premium.

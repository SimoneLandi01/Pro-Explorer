# Problemi minori da sistemare

Elenco di difetti piccoli: grafica, interazione, testi. Non bloccano l'uso dell'app,
ma vanno sistemati prima o poi.

## Come aggiungere un problema

Copia una riga nella tabella "Aperti" e compila le colonne. Bastano poche parole.

- **Dove**: la schermata o il pannello (es. "mappa", "dettaglio rifugio", "meteo", "offline").
- **Cosa succede**: cosa vedi o cosa non funziona.
- **Come riprodurlo**: i passi, se servono (facoltativo).
- **Priorità**: `alta` (fastidioso, capita spesso), `media`, `bassa` (cosmetico).
- **Data**: quando l'hai notato.

Una foto dello schermo aiuta: salvala in `docs/screenshot/` e scrivi il nome del file
nella colonna "Come riprodurlo".

Quando un problema è risolto, sposta la riga in "Risolti" e scrivi la data.

## Aperti

| # | Dove | Cosa succede | Come riprodurlo | Priorità | Data |
|---|------|--------------|-----------------|----------|------|
| 1 | Tracce | Esportare un GPX probabilmente non funziona nell'APK (il download dal browser non c'è) | Apri una traccia, tocca "Esporta GPX" | media | 2026-12-16 |
| 2 | Impostazioni | La guida all'installazione su iPhone non serve più (l'app è solo Android) | Apri le impostazioni | bassa | 2026-12-16 |
| 3 | Avvio | Manca l'icona del sito (`favicon.ico` dà errore 404); nell'APK non si vede | Solo nel browser | bassa | 2026-12-16 |
| 4 | Mappa OSM Montagna | Alcune etichette si sovrappongono (nomi dei paesi e quote delle curve di livello) | Zoom intorno a 13 vicino ai paesi | bassa | 2026-12-16 |
| 5 | Mappa OSM Montagna | Il mare (Adriatico) è colorato come la terraferma: c'è solo la linea di costa | Zoom sulla laguna di Venezia | bassa | 2026-12-16 |
| 6 | Mappa OSM Montagna | La mappa finisce al confine: Austria e Svizzera restano vuote (l'estratto OSM è solo del Nord-Est italiano) | Spostarsi a nord del Brennero | media | 2026-12-16 |
| 10 | Centro Mappe Offline | "Annulla" non ferma il download già partito: si ferma solo alla fine del file in corso | Tocca Annulla durante "Scarica" | bassa | 2026-12-16 |
| 8 | Centro Mappe Offline | Android non garantisce che la memoria dell'app sia "persistente": in casi rari (memoria piena) potrebbe cancellare la mappa. Valutare di salvarla con il plugin Filesystem | – | media | 2026-12-16 |
| 9 | Centro Mappe Offline | I vecchi pacchetti a tessere (OSM, OpenTopoMap, satellite) scaricano in blocco da server che lo vietano: da togliere o limitare ora che c'è OSM Montagna | Scheda "Regioni & Zone Alpine" | media | 2026-12-16 |
| 12 | Ricerca | La scheda del punto selezionato resta sopra l'elenco dei risultati di ricerca e ne copre una parte | Seleziona un punto, poi cerca qualcosa | bassa | 2026-12-16 |
| 13 | Mappa pericolo valanghe | Il grado 1 (verde chiaro) si distingue poco dal colore dei prati della mappa OSM Montagna | Attiva "Pericolo valanghe" con grado 1 | bassa | 2026-12-16 |
|   |      |              |                 |          |      |

## Risolti

| # | Dove | Cosa succedeva | Risolto il |
|---|------|----------------|------------|
| 7 | Centro Mappe Offline | Il pulsante "Scarica" non funzionava: mancava un indirizzo dove pubblicare i file | 2026-12-16 |
| 11 | Mappa (rotazione) | Da 350° il tasto bussola tornava a 0° girando quasi un giro intero: ora fa la strada più corta | 2026-12-16 |
| 14 | Mappa (gesti) | Scatti a fine gesto e dopo lo zoom: ora si caricano solo le tessere visibili (circa un terzo), il lavoro di fine movimento parte dopo il primo fotogramma e le tessere non hanno più la dissolvenza | 2026-12-16 |
| 15 | Mappa (gesti) | Mancava lo zoom con un dito: ora doppio tocco tenendo giù il dito, poi trascina in giù per ingrandire e in su per ridurre | 2026-12-16 |
| 16 | Lista / Mappa | Passare alla lista e tornare alla mappa era lentissimo: la mappa veniva distrutta e ricreata e la lista disegnava tutte le schede insieme (oltre 25.000). Ora la mappa resta caricata e la lista mostra 60 schede alla volta | 2026-12-16 |
| 17 | Avvio | Riaprendo l'app compariva la mappa OSM online e poi quella offline: ora si aspetta il controllo del file offline prima di scegliere | 2026-12-16 |

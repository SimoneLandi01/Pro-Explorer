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
| 4 | Mappa OSM Montagna | Alcune etichette si sovrappongono (nomi dei paesi e quote delle curve di livello) | Zoom intorno a 13 vicino ai paesi | bassa | 2026-12-16 |
| 5 | Mappa OSM Montagna | Il mare (Adriatico) è colorato come la terraferma: c'è solo la linea di costa | Zoom sulla laguna di Venezia | bassa | 2026-12-16 |
| 6 | Mappa OSM Montagna | La mappa finisce al confine: Austria e Svizzera restano vuote (l'estratto OSM è solo del Nord-Est italiano) | Spostarsi a nord del Brennero | media | 2026-12-16 |
| 10 | Centro Mappe Offline | "Annulla" non ferma il download già partito: si ferma solo alla fine del file in corso | Tocca Annulla durante "Scarica" | bassa | 2026-12-16 |
| 8 | Centro Mappe Offline | Android non garantisce che la memoria dell'app sia "persistente": in casi rari (memoria piena) potrebbe cancellare la mappa. Valutare di salvarla con il plugin Filesystem | – | media | 2026-12-16 |
| 9 | Centro Mappe Offline | I vecchi pacchetti a tessere (OSM, OpenTopoMap, satellite) scaricano in blocco da server che lo vietano: da togliere o limitare ora che c'è OSM Montagna | Scheda "Regioni & Zone Alpine" | media | 2026-12-16 |
| 18 | Radar | I fotogrammi tra −6 h e −2 h usano indirizzi che RainViewer non ha più: alcune tessere danno errore (le ultime 2 ore funzionano) | Accendere il radar e guardare la console | bassa | 2026-12-17 |
| 19 | Pianificatore | Il tasto Indietro di Android chiude l'app invece di chiudere il pianificatore (vedi anche nota prove con Indietro in `stato-lavori.md`) | Aprire il pianificatore con un tocco vero e premere Indietro | alta | 2026-12-21 — **corretto e provato il 21/12/2026** (modalità disegno ora conta come pannello aperto) |
| 20 | Menu in generale | Molte sezioni e menu hanno tutto insieme: confusione. Servono sottomenu per avere menu sempre puliti e ordinati (modello: menu Mappe) | Aprire filtri, livelli, tracce, impostazioni | alta | 2026-12-21 — **fatto e provato il 21/12/2026** (A4.3, gruppi che si aprono) |
| 21 | Mappa | In alcuni usi (disegno, navigazione, tenere premuto) i pulsanti dovrebbero sparire per lasciare più mappa | Disegnare un percorso e guardare quanto resta libero | media | 2026-12-21 — **fatto il 21/12/2026** (A4.4) |
| 22 | Impostazioni | Struttura da rifare: profilo utente e preferenze a posto; Impostazioni e altri pulsanti non devono stare nel menu Filtri, dove non c'entrano | Aprire il menu Filtri | alta | 2026-12-21 — **fatto e provato il 21/12/2026** (vedi A4.2 in `piano-qualita.md`) |
| 23 | Profilo (Impostazioni) | Scorrendo la pagina col dito sopra un cursore (es. «Velocità orizzontale») il cursore si sposta e cambia il valore senza volerlo | Il mio profilo: scorrere in su partendo dal cursore | alta | 2026-12-21 (A4.5) — **fatto e provato il 21/12/2026** (cursori `components/SafeRange.tsx`: scorrere in verticale non cambia il valore) |
| 24 | Sicurezza e SOS 112 | Le coordinate da dettare sono quelle del centro della mappa, non della posizione GPS: se la mappa è spostata si detta il punto sbagliato | Spostare la mappa, aprire Sicurezza e SOS 112 | alta | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (la pagina chiede subito il GPS; se manca lo scrive in rosso; provato solo senza GPS: posizione del telefono spenta) |
| 25 | Dati e backup / Centro Mappe | Contatori sbagliati: «Mappe offline 0», «Salvate: 0», «Spazio: 0.0 MB», «Mappe Scaricate (0)» anche con la mappa Montagna scaricata (552 MB) | Aprire Dati e backup e il Centro Mappe | media | 2026-12-21 (A4.5) — **fatto e provato il 21/12/2026** (contano anche la mappa OSM Montagna: 1 mappa, 552 MB) |
| 26 | Lista e scheda del punto | Lo stesso punto è «BIVACCO» nella lista e «RICOVERO» nella scheda; nella lista «Chiuso» e «Gestito» insieme, nella scheda lo stato non c'è | Filtro Bivacco, aprire la prima scheda | media | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (lista e scheda mostrano lo stesso tipo, es. «Ricovero»; «Chiuso» voleva dire «al coperto»: ora «Al coperto»; «Gestito» ora mostra il nome del gestore) |
| 27 | Lista e scheda del punto | Come descrizione compaiono note tecniche della fonte, in tedesco o con link OSM (es. «Koordinaten vom ÖAV…», «Position laut note: https://…») | Filtro Bivacco, guardare la lista | media | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (`utils/poiText.ts` `cleanDescription`: note con link, «Koordinaten…», «laut note» non si mostrano) |
| 28 | Tutta l'app | Numeri scritti in modi diversi: punto o virgola («5.5km», «0.91M», «21.8 km», ma «30,2 km» nella ricerca), spazio prima di km a volte sì a volte no, «M» maiuscola per metri | Scheda del punto, statistiche traccia, ricerca | bassa | 2026-12-21 (A4.5) — **fatto in parte il 21/12/2026** (virgola e spazio prima dell'unità in scheda del punto, fonti d'acqua, meteo, statistiche traccia, profilo; `fmtNum`). Il 21/12/2026 finito: spazio prima di m/km e virgola (`fmtNum`) anche in ricerca, pianificatore, taglio traccia, tipi di fondo, SOS, meteo, mappa (etichette quote), impostazioni; provato nel browser («2848 m», «1,1 km»). Le durate restano «2h 5m». Non ancora pubblicato |
| 29 | Tutta l'app | Parole in inglese o miste: «MAX ELE», «1-TAP», «Target Lock», «Fast Hiking / Trail», «ONLINE - TURBO DOWNLOAD», direzioni «SW / NW» (in italiano SO / NO) | Statistiche traccia, Mappa e Livelli, Centro Mappe, fonti d'acqua | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** («Quota max», «Spenta/Attiva», «Punta con la bussola», «Online», «Veloce / corsa», SO/NO) |
| 30 | Tutta l'app | Plurale sbagliato con 1: «1 caricate» (Percorsi), «1 risultati» (ricerca) | Percorsi con una traccia; ricerca con un risultato | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** |
| 31 | Impostazioni → Mappa | Nomi delle mappe diversi da quelli del pannello Mappa e Livelli («Montagna / OSM / Neve 3D / Ibrida» contro «OSM Montagna / OSM Standard / Invernale / Neve (3D) / Ibrida (Satellite + Sentieri)») | Confrontare le due schermate | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (Impostazioni usa i nomi del pannello Mappa e Livelli) |
| 32 | Mappa (bollino del filtro) | Il bollino arancione del filtro attivo resta in mezzo in alto e copre etichette della mappa, l'intestazione dei risultati di ricerca e, a gruppi aperti, finisce sotto il pannello Mappa e Livelli | Filtro Bivacco attivo, aprire statistiche traccia o la ricerca | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (bollini nascosti con ricerca, scheda traccia, Percorsi e Livelli aperti; il numero sul pulsante Filtri resta) |
| 33 | Centro Mappe | Con la guida aperta, Indietro chiude tutta la pagina e non solo la guida (regola: si chiude l'elemento più in alto) | Aprire il Centro Mappe con la guida, premere Indietro | bassa | 2026-12-21 (A4.5) — **fatto e provato il 21/12/2026** (Indietro chiude prima la guida, come «Salta») |
| 34 | Mappa e Livelli | «Modalità Scialpinismo» ha lo stesso aspetto della mappa scelta (bordo verde): sembra già attiva | Aprire Inverno e scialpinismo | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (spenta ha l'aspetto normale e scritta «Spenta») |
| 35 | Informazioni | C'è ancora «Prova la nuova mappa (più fluida, con 3D)»: da capire se serve ancora, la mappa principale è già quella nuova | Impostazioni → Informazioni | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** (il 3D è nella mappa principale con l'interruttore «Rilievo 3D»; il pulsante di prova è stato tolto) |
| 36 | Scheda del punto | Voci poco chiare: «Vario» accanto alla quota; «Segnale cellulare 4G» è una stima ma sembra un dato certo; «Fonti d'acqua vicine» a più di 5 km | Aprire la scheda di un bivacco | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026** («Vario» non si mostra, altrimenti «Esposizione Sud»; «Segnale cellulare (stima)»; «Fonti d'acqua più vicine») |
| 37 | Ricerca | I risultati online arrivano dopo 15–20 secondi; prima si vede un solo risultato e «ricerca in corso…» | Cercare «Pordoi» | bassa | 2026-12-21 (A4.5) — **fatto il 21/12/2026**: la ricerca aspettava il servizio più lento (Overpass fino a 4 server da 9,5 s, Nominatim senza limite). Ora ogni servizio mostra i risultati appena arriva (`onPartial` in `searchOsmPoisByName`, risposte vecchie scartate con `searchRunIdRef` in App.tsx), Overpass max 2 server da 7 s, Nominatim max 7 s. Provato nel browser: risultati dopo ~1 s, fine ricerca 7,5 s. Non ancora pubblicato |
| 38 | Profilo / Percorsi / SOS | Testi tagliati: nomi dei profili di passo («Passo Tranquillo / …»), nome traccia, nome del rifugio vicino, titolo «Centro Mappe O…», segnaposto «Cerca luogo, cim…» | Aprire le schermate | bassa | 2026-12-21 (A4.5) — **fatto in parte il 21/12/2026** (nomi del passo più corti, nome del rifugio va a capo nel SOS, titolo «Mappe offline», segnaposto «Cerca un luogo»; il nome della traccia resta tagliato con i puntini) |
| 39 | Lista | Fontane, punti panoramici e aree picnic mostravano «Posti n.d., Senza stufa, Non gestito, Acqua assente» (per una fontana è sbagliato) | Lista con tutti i tipi | media | 2026-12-21 — **fatto il 21/12/2026** (i riquadri solo per rifugi e bivacchi) |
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
| 1 | Tracce | Esportare un GPX (e il backup) non funzionava nell'APK: ora si apre il menu Condividi di Android | 2026-12-16 |
| 2 | Impostazioni | Tolta la guida all'installazione su iPhone | 2026-12-16 |
| 3 | Avvio | Icona del sito: ora è un file PNG (il .ico dava errore 404) | 2026-12-16 |
| 12 | Ricerca | La scheda del punto copriva i risultati della ricerca: ora si nasconde mentre la ricerca è aperta | 2026-12-16 |
| 13 | Mappa pericolo valanghe | Il grado 1 di pericolo valanghe si confondeva con i prati: riempimento più deciso e bordo verde scuro | 2026-12-16 |

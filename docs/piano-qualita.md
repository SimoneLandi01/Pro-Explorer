# Piano qualità: solidità prima delle novità (bozza del 21/12/2026)

Decisione del proprietario (21/12/2026): stop a nuove funzioni. Prima si chiude il piano attuale solo sistemando e rendendo solide le funzioni che ci sono. Poi un piano lungo e dettagliato di debug e test, con l'obiettivo di competere con Mapy, OsmAnd, Komoot e PeakVisor e poi superarle. Solo quando l'app è molto solida e affidabile si aggiungono funzioni.
Regola di lavoro: tutto resta scritto nei file dell'app (questo file e `stato-lavori.md`), così non serve rileggere le chat.

## Principi scelti dal proprietario (21/12/2026)

- Prima di tutto affidabile offline.
- App da professionista ma semplice da usare: non troppo complessa.
- Dati giusti, da fonti verificate (ogni dato deve avere una fonte nota; niente dati inventati o stimati senza dirlo).
- Menu puliti e ordinati: sottomenu invece di tutto insieme (modello: menu Mappe).
- Ordine dei lavori della Parte B approvato.

## Permessi di lavoro (21/12/2026)

Il proprietario dà pieno controllo per usare sul telefono Komoot, OsmAnd, PeakVisor e Mapy (e le altre app di montagna) per ogni dubbio di interfaccia o di comportamento: aprirle, provarle, prendere spunto e annotare il confronto nei file `docs/` (es. `studio-app.md`). Restano valide le regole di privacy di `stato-lavori.md`: non toccare i suoi dati nelle altre app, non descrivere la sua posizione, nessun «Condividi», nessun acquisto o accesso a conti.

## Parte A: chiudere il piano attuale (solo consolidamento)

Niente funzioni nuove. Il 3D nella mappa principale, congelato all'inizio, è stato poi fatto nella 1.2.15 su decisione del proprietario.

- [x] A1. (fatto il 22/12/2026) Allineare i documenti: `stato-lavori.md` (Prossimi lavori: punti 5 e 6 sono fatti, il punto 4 è chiuso, il punto 3 è congelato) e `piano-planner.md` (la riga «Manca» è superata).
- [ ] A2. Controllo di fine piano: `npm run build` senza errori, controllo dei tipi TypeScript, versione 1.2.8 sul telefono, giro rapido di tutte le schermate senza errori in console.
- [ ] A3. Tempi in salita: la formula DIN risulta più lunga dei cartelli. Confrontare con 5–10 tratti noti e decidere se tarare (serve il proprietario sul campo o i suoi dati).
- [x] A4. Difetti segnalati dal proprietario il 21/12/2026 (problemi 19–22 in `docs/problemi-minori.md`), in quest'ordine:
  - A4.1 Tasto Indietro nel pianificatore: chiude l'app. Va chiuso solo il pianificatore (difetto, priorità alta).
    - 21/12/2026: causa trovata. In modalità disegno (`isDrawingTour`) il pianificatore è chiuso (`startDrawingTour` mette `isTourPlannerOpen` a false), quindi nessun pannello risulta aperto e Indietro manda l'app in background. Correzione in `App.tsx`: `isDrawingTour` aggiunto a `anyOverlayOpen`; in `closeTopOverlayRef` Indietro chiama `finishDrawingTour()` (come «Fine»: con 2+ tappe riapre il pannello, un altro Indietro lo chiude). **Provato sul telefono il 21/12/2026 con tocchi veri:** senza tappe Indietro chiude il disegno e l'app resta aperta; con 2 tappe il primo Indietro apre il pannello, il secondo lo chiude e resta la barra riassuntiva del tour. Pubblicato come 1.2.9.
  - A4.2 Impostazioni: struttura nuova con profilo utente e preferenze; togliere Impostazioni e gli altri pulsanti estranei dal menu Filtri.
    - 21/12/2026: **fatto, provato sul telefono e pubblicato come 1.2.9.** Struttura approvata in `docs/mappa-menu.md`. Pulsante omino (`data-tour="profile"`) nella barra in alto, a sinistra di Filtri (scelta del proprietario). `SettingsPage.tsx`: elenco di 6 sotto-pagine (`SettingsSubPage`, stato `settingsPage` in `App.tsx`); il contatto di emergenza è passato dalla scheda SOS al profilo. Indietro in una sotto-pagina torna all'elenco (`closeTopOverlayRef`). Dal menu Filtri tolti Impostazioni, Esporta preferiti, Svuota database (ora in Dati e backup) e la versione (ora in Informazioni). Guida aggiornata in `AppTour.tsx` (passi nuovi con `V9 = '1.2.9'`).
  - A4.3 Menu con sottomenu: riordinare Filtri, Livelli, Tracce GPX e le altre sezioni sul modello del menu Mappe. Prima disegnare l'albero dei menu su carta (`docs/mappa-menu.md`), farlo approvare, poi costruire.
    - 21/12/2026: **fatto, provato sul telefono e pubblicato come 1.2.9.** Albero approvato in `docs/mappa-menu.md`. Nuovo `components/MenuGroup.tsx` (gruppo che si apre con un tocco, chiuso di base, ricorda lo stato finché l'app è aperta, numero/valore dei filtri accesi nel titolo). Mappa e Livelli: tipo di mappa in vista, gruppi «Strati sulla mappa» e «Inverno e scialpinismo», tolto il blocco Mappe Offline. Tracce GPX rinominato «Percorsi»: Pianifica in cima, «Le mie tracce», gruppo «Cerca vicino al percorso» solo con tracce, tolto Esporta Preferiti. Filtri: Tipologia e Solo preferiti in vista, gruppi Quota, Dotazioni e posti letto, Esposizione. Guida aggiornata (`AppTour.tsx`).
    - Difetto vecchio trovato e corretto: toccare «Avanti» nella guida di un menu chiudeva il menu (il tocco sulla guida contava come tocco fuori). `hooks/useOnClickOutside.ts` ora ignora i tocchi dentro `[data-app-tour]`.
  - A4.4 Pulsanti che spariscono quando serve spazio (disegno, tenere premuto sul profilo, altre situazioni da elencare insieme al proprietario). Scelta del proprietario (21/12/2026): si nascondono e tornano con il tocco sulla mappa o con l'interazione con la mappa (spostarla, toccarla), non con un pulsante fisso né a tempo. Da verificare come fanno Mapy, Komoot, OsmAnd e PeakVisor (un tocco sulla mappa nasconde/mostra i comandi) e prendere spunto.
    - 21/12/2026: **fatto e pubblicato come 1.2.9.** Scelte in `docs/mappa-menu.md` (sezione A4.4). In `App.tsx`: `chromeHidden` (tocco su un punto vuoto, `toggleChromeOnEmptyTapRef` nel `map.on('click')`; non scatta se era aperto qualcosa o se un menu si è appena chiuso, 600 ms), `hideTop` (barra in alto e chip dei filtri: tocco vuoto, disegno, taglia/unisci traccia; mai con la ricerca aperta), `hideSide` (colonna a destra: in più dito sul profilo e scheda di un punto). `TrackEditBar` avvisa con `onModeChange`. Provati sul telefono: tocco vuoto nasconde/mostra, menu aperto + tocco fuori chiude solo il menu, disegno, scheda di un punto (tenere premuto). **Non provati sul telefono:** dito sul profilo del pianificatore/traccia e taglia/unisci (servono un percorso calcolato e una traccia caricata).
    - 21/12/2026, dopo la 1.2.9: richiesta del proprietario di coerenza. Regole scritte in `docs/regole-interazione.md` (menu / schede / pagine intere, pulsanti, tocco e pressione lunga, Indietro). Codice: il tocco sulla mappa non chiude più le schede (solo X e Indietro), nasconde/mostra tutti i pulsanti; la colonna a destra nascosta da una scheda torna col tocco (`cardSideHidden`); solo i menu bloccano il tocco; Indietro chiude anche la scheda del punto. Provati sul telefono: scheda + tocchi, La mia posizione e zoom con scheda, menu Livelli con scheda, Impostazioni con scheda, Indietro, X, seconda pressione lunga. Pubblicato come 1.2.10.
    - 21/12/2026, prove finali sul telefono: dito sul profilo della traccia (la colonna restava nascosta dopo aver staccato il dito: corretto con `setProfileTouching` nel grafico di TrackPanel); taglia traccia (Indietro chiudeva il pannello lasciando il taglio attivo e i pulsanti nascosti: ora Indietro esce dal taglio, e chiudere il pannello esce sempre dal taglio, `exitKey` in TrackEditBar). Unisci provato solo come pulsante spento (serve una seconda traccia). Nessuna traccia modificata.
  - A4.5 Ripassare l'app per altri difetti piccoli e annotarli in `problemi-minori.md`. **Fatto il 21/12/2026:** giro sul telefono (lista, scheda punto, Percorsi, statistiche, Mappa e Livelli, Impostazioni, Filtri, Centro Mappe, ricerca, pressione lunga); annotati i problemi 23–38. Da far scegliere al proprietario l'ordine; i più importanti sono 23 (cursori che si spostano scorrendo), 24 (SOS usa il centro mappa) e 25 (contatori mappe a zero).
  - Nota: è una riorganizzazione dell'esistente, non una funzione nuova. Ogni voce di menu esistente resta; cambia dove sta.
- [x] A5. A carico del proprietario: chiavi di firma su Drive (**fatto**, controllato il 22/12/2026); vecchia chiave Gemini: nessuna chiave trovata in Google Cloud il 22/12/2026 (vedi «Cose che deve fare il proprietario» in `docs/stato-lavori.md`).

Fine Parte A: tutto pubblicato o scartato, nessun lavoro a metà.

## Parte B: piano debug e test (da dettagliare con il proprietario)

Obiettivo: app che non si rompe, non perde dati e non si blocca, misurata con numeri e non a occhio.

1. **Rete di sicurezza automatica.**
   - Test automatici (Vitest) per la logica che non tocca lo schermo: `trackEdit`, calcolo percorsi e tempi, lettura GPX, `demSample`, conversioni di zoom, filtri dei punti.
   - Comando unico `npm run verifica` (tipi + test + build). Si lancia prima di ogni pubblicazione.
2. **Prove sul telefono ripetibili.**
   - Script che guidano l'app via CDP e controllano un elenco di scenari (apertura, ricerca, filtro, disegno, GPX, mappa offline, meteo).
   - Checklist per le prove a mano (guanti, sole, gesti) che nessuno script copre.
3. **Casi difficili e robustezza.**
   - Senza rete, GPS negato o spento, memoria quasi piena, file mappa corrotto o a metà, GPX enorme o rotto, app chiusa a metà di un salvataggio, rotazione, tasto Indietro, riavvio forzato.
   - Ogni errore deve dare un messaggio chiaro, mai schermo nero o silenzio. Controllo che nessun dato si perda (lezione del bug del salvataggio a lista vuota).
4. **Prestazioni e batteria.**
   - Misure fisse: tempo di avvio, memoria dopo 10 minuti d'uso, fluidità della mappa (frame persi), consumo con GPS.
   - Soglie scritte (es. memoria sotto 400 MB) e controllo a ogni versione.
5. **Qualità dei dati.**
   - Registro delle fonti (`docs/fonti-dati.md`): per ogni dato (sentieri, rifugi, fonti, rilievo, meteo, valanghe, tempi) fonte, licenza, data dell'ultimo aggiornamento e controllo fatto. Dove il dato è una stima, l'app lo deve dire.
   - Sentieri: percorsi di prova con distanza e dislivello noti. Tempi contro cartelli. Quote contro punti noti.
   - Punti di interesse: controllo a campione di rifugi, bivacchi, fonti.
6. **Dati dell'utente e aggiornamenti.**
   - Esportazione e importazione di tracce e impostazioni, migrazione sicura tra versioni, ritorno alla versione precedente se un aggiornamento non parte.
7. **Confronto con le altre app.**
   - Tabella con gli stessi scenari su Pro Explorer, Mapy, OsmAnd, Komoot, PeakVisor: tempo per fare il compito, passi, risultato. Dove perdiamo, correggere; dove siamo pari, notarlo.
8. **Prova sul campo.**
   - Uscite reali del proprietario, poi i primi amici, con modulo semplice per segnalare i difetti.

Uscita dalla Parte B («solida»): `npm run verifica` verde, tutti gli scenari passati sul telefono, nessun difetto aperto grave, misure dentro le soglie, almeno due uscite sul campo senza problemi. Solo allora si riaprono le nuove funzioni (3D, altre proposte di `studio-app.md`).

## Overpass: analisi e piano (21/12/2026)

**Prova dal PC** (4 server × 2 richieste, User-Agent impostato): overpass-api.de: ricerca per nome 504 dopo 20 s, richiesta leggera 502 «at capacity»; kumi: 20 s senza risposta o pagina XML d'errore (database rotto); private.coffee: pagine d'errore con HTTP 200; mail.ru: ricerca riuscita ma in 19,8 s, richiesta leggera 504. **1 successo su 8.** Anche dal telefono, lo stesso giorno, tutti i server erano in errore (difetto 42).

**Cause:** i server pubblici sono sovraccarichi (non dipende dall'app); la ricerca per nome con regex in un raggio di 85–140 km è una richiesta pesantissima; alcuni server restituiscono gli errori con HTTP 200 (pagina XML/HTML), quindi sembrano risposte buone.

**Dove l'app usa Overpass:** punti per area (`fetchOsmPois`), ricerca (`searchOsmPoisByName`), analisi del fondo delle tracce.

**Piano, in ordine:**
1. **File dei punti dentro l'app: fatto** (`public/data/poi-nordest.json`). Idea iniziale: come `sentieri-nordest`: rifugi, bivacchi, fontane, picnic, panchine, cime, passi del Nord-Est, generato da OSM (Planetiler o estratto) e aggiornato ogni tanto. Senza rete, istantaneo, niente server.
2. **Ricerca senza Overpass:** file dei punti + Photon + Nominatim. **Fatto con la 1.2.33 (21/12/2026): Overpass tolto dalla ricerca.** Dettagli in `docs/offline-online.md` (elenco dei nomi ricavato dalla mappa Montagna).
3. **Overpass solo come aggiunta** — **fatto il 21/12/2026 (1.2.32):** una sola funzione `overpassRequest` in `services/osmService.ts` per punti per area, ricerca e analisi delle tracce. Prima il server che ha risposto bene l ultima volta (`localStorage` `proexplorer_overpass_good_v1`), un server fallito va in fondo per 5 minuti, pagine d errore anche con HTTP 200 e JSON con solo un errore contano come fallimento, tempo massimo per tentativo. Provato: sera del 21/12 tutti e 4 i server in errore (overpass-api.de 502, kumi e private.coffee pagina d errore con HTTP 200 in 0,2 s, mail.ru nessuna risposta in 12 s); la ricerca «Fedaia» sul telefono dà comunque 16 risultati da Photon e Nominatim. Testo originale: ricordare l'ultimo server che ha funzionato e provarlo per primo, riconoscere subito le pagine d'errore (anche con HTTP 200), tempi d'attesa corti.
4. **Server Overpass nostro:** scartato per ora (costi).

## Richieste del proprietario del 21/12/2026 (sera)

- **Barra dello zoom in stile Mapy**, poi allineata in basso con i pulsanti a destra.
- **Più avanti: rivedere gli stili delle mappe**: oggi sono diversi tra loro, poco coerenti e allo stesso tempo troppo simili.
- **Difetto 57:** righe dei risultati di ricerca compatte come in Mapy (`docs/problemi-minori.md`).
- **Fatto (21/12/2026):** nomi delle stazioni degli impianti sulla mappa, icona dei laghetti (mappa dei laghi pubblicata, 1.2.30). **Percorsi MTB: per ora no** (decisione del proprietario).

## Da decidere con il proprietario

- Ordine dei punti 1–8: già approvato (1, 2, 3, 4, poi 5–6, poi 7, poi 8).
- Quante uscite sul campo e quando.
- Cosa vuol dire «superare le altre» per lui: cosa conta di più (affidabilità offline? sentieri? velocità?).

## Esiti delle prove difficili (22/12/2026, Galaxy S20, «Pro Explorer Test»)

Si ripetono con `node scripts/test-telefono/scenari.mjs` (istruzioni nel README della cartella).

| Scenario | Esito |
|---|---|
| Apertura | passato: mappa pronta in 4,1 s (mediana di 3 avvii) |
| Ricerca | passato: primo risultato in 0,1–0,9 s |
| Filtri | passato: scelta ricordata dopo il riavvio |
| Disegno | passato: percorso in 2,4 s, tappe salvate |
| GPX valido | passato |
| GPX rotto | corretto con la 1.2.38, col permesso del proprietario |
| GPX enorme (150.000 punti) | passato: 2,6 s; la mappa resta ferma 2,2 s |
| Mappa offline | passato |
| File della mappa incompleto o rovinato | corretto: avviso chiaro e «Riscarica» |
| Rete assente (simulata) | passato |
| Meteo scaduto | passato: temperatura vecchia nascosta |
| GPS non disponibile | passato |
| Chiusura forzata durante il salvataggio | passato: le tracce già salvate restano intatte |
| Tasto Indietro | passato |
| Tocchi veloci ripetuti | passato: 90 tocchi, nessun errore |
| «Annulla» durante il download | corretto: fermo in 78 ms |
| Centro Mappe senza vecchi pacchetti | corretto |
| Radar | corretto: solo immagini esistenti |

Misure: fluidità 58–60 immagini al secondo, nessuna pausa sopra 50 ms. Memoria 323 MB all'avvio, 500–570 MB durante 10 minuti d'uso, 518 MB alla fine: non cresce, ma supera l'obiettivo di 400 MB.

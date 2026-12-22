# Pro Explorer – Scheda prodotto

_Versione 1 · 16 dicembre 2026_

## Per chi è

App Android privata per me e un piccolo gruppo di amici. Non va pubblicata sugli store: si
installa da un file APK.

Attività: escursionismo estivo, alpinismo e ferrate, scialpinismo e ciaspole.

Zona curata: **Trentino, Alto Adige e Veneto**. Altrove l'app funziona con i dati generici di
OpenStreetMap, senza garanzie.

## Le 3 funzioni principali (quelle da rendere solide)

1. **Rifugi, bivacchi e acqua affidabili**
   - Tutti i rifugi, bivacchi, ricoveri, fontane e sorgenti della zona sono già dentro l'app,
     consultabili anche senza segnale.
   - Ogni punto mostra la fonte (OpenStreetMap) e la data dell'ultimo aggiornamento.
   - Note e correzioni personali per segnalare un dato sbagliato.
2. **Mappe offline**
   - La mappa della zona si scarica una volta e funziona senza rete: sentieri, curve di livello e
     punti.
   - Il fornitore delle mappe deve permettere il download offline.
   - Si vede sempre chiaramente cosa è già scaricato e quanto spazio occupa.
3. **Meteo e sicurezza**
   - Meteo in quota sul punto scelto.
   - Neve, pendenze ed esposizione per lo scialpinismo.
   - Link diretto al bollettino valanghe ufficiale della zona (Euregio per Trentino-Alto Adige,
     ARPAV per il Veneto).
   - SOS 112 e contatti di emergenza.

## Funzioni secondarie: si tengono, ma senza nuovo lavoro

Ricerca luoghi, preferiti, import e visualizzazione di tracce GPX, tour planner, bussola/punta,
vista lista.

## Rimandate

- Registrazione della traccia con schermo spento: utile ma non essenziale. Si fa quando l'APK è
  costruito con Capacitor (vedi sotto).
- ~~Calcolo percorsi~~: non più rimandato. Fatto il 20/12/2026, anche senza rete, con il passo 7 del piano qui sotto (1.2.6-1.2.8, vedi `docs/piano-planner.md`). Fatto anche il passo 6: MapLibre nella 1.2.0, 3D nella 1.2.15.

## Idea a lungo termine (nota del proprietario, 22/12/2026)

**Solo una nota: non è un lavoro da iniziare.** Si vedrà in futuro se è fattibile.

- **Obiettivo:** un'app sola al posto di tutte quelle che usa di solito: meteo, bollettino valanghe, mappe per trekking, ferrate, snowboard e scialpinismo, bivacchi, webcam, 3D, pianificatore, lettura dei GPX e altro.
- **Anche l'arrampicata**, che pratica: gestione di falesie e boulder, e di guide in PDF e online.
- **Come tenerla ordinata:** l'app diventerà grande, quindi profili o modalità. Una modalità «mappe e montagna», com'è ora, e a parte una per l'arrampicata.

Da studiare quando si deciderà:
- cosa caricare solo nella modalità attiva, perché l'app resti veloce;
- da dove prendere i dati di falesie e boulder, e con quale licenza;
- le guide: aprire i PDF che il proprietario ha già è diverso dal distribuirli agli amici (diritti d'autore).

## Tolte

- Guida di installazione per iPhone: l'app è solo per Android.
- Catalogo regionale scritto a mano e non verificato: sostituito dai dati OpenStreetMap
  (funzione 1).

## Scelte tecniche

- **APK con Capacitor**: impacchetta l'app nel telefono, quindi funziona offline senza server da
  tenere acceso. In futuro permette il GPS a schermo spento.
- **Dati POI preparati in anticipo**: un archivio della zona creato da OpenStreetMap e aggiornato
  quando serve, invece di interrogare a ogni spostamento i server Overpass pubblici (lenti o
  sovraccarichi).
- **Attribuzione OpenStreetMap visibile**: è obbligatoria anche per uso privato.

## Quando è "fatta bene" (criteri di riuscita)

- Si apre in meno di 2 secondi anche in modalità aereo.
- Tutti i rifugi, bivacchi e punti d'acqua della zona sono disponibili offline, senza attese di
  rete.
- La mappa della zona scaricata funziona con il telefono in modalità aereo.
- Nessun blocco o errore durante una giornata di uso reale. Lo verificano almeno 3 amici su
  uscite vere.

## Piano di lavoro

1. **APK installabile** (Capacitor): tu e gli amici iniziate a usarla subito e a segnalare
   problemi.
2. **Dati POI della zona dentro l'app** (funzione 1), con fonte e data.
3. **Mappe offline** con un fornitore adatto e la gestione dei download (funzione 2).
   *Fatto (16 dic 2026):* mappa "OSM Montagna" generata da noi dai dati OpenStreetMap
   (Planetiler) più il rilievo, in due file PMTiles (~500 MB) salvati nella memoria dell'app.
   Provata sul telefono in modalità aereo. Si scaricano dall'app (release GitHub
   `mappe-2026-12-16`, circa 6 minuti in 4G) oppure con "Importa file". Istruzioni in
   `maps-build/README.md`.
4. **Meteo e sicurezza**: bollettino valanghe, controllo dei pannelli neve, pendenze e SOS
   (funzione 3).
   *Fatto (16 dic 2026):* bollettino valanghe ufficiale in italiano dentro l'app (EAWS: Euregio,
   AINEVA Veneto, Lombardia, Friuli), salvato per l'uso senza rete; mappa del pericolo per
   microzona; controllo del pendio (pendenza ed esposizione dal rilievo, anche offline) rispetto
   ai problemi del bollettino, compresa la neve ventata; pulsante SOS sulla mappa con GPS fresco,
   quota, rifugio più vicino, chiamata al 112 e SMS con la posizione.
5. **Prova sul campo** con gli amici, poi correzioni.
6. **Mappa con MapLibre GL e 3D**: più fluida, rotazione e inclinazione native, rilievo in
   prospettiva. Viene prima del planner, che disegna molto sulla mappa.
7. **Creazione tour e modifica GPX** prendendo Komoot come riferimento (al posto della traccia a
   schermo spento, rimandata). Decisioni (16/12/2026):
   - deve funzionare **anche offline**, per modificare un giro o crearne di semplici; online può
     avere più funzioni;
   - tocco sulla mappa per aggiungere tappe, tappe trascinabili;
   - profilo altimetrico, tipo di fondo e sentiero, grado SAC, tempo stimato;
   - modifica di un GPX: spostare o eliminare punti, tagliare, invertire, unire, ricalcolare
     sui sentieri.

**Base del codice.** Oggi tutto è in un unico file molto grande. Non si riscrive tutto in una
volta, che sarebbe rischioso. A ogni passo si separa in moduli propri, con test, la parte su cui
si lavora. Così la base diventa solida proprio dove conta.

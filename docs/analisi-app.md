# Analisi dell'app (dicembre 2026)

**Storia: fotografia della versione 1.1.5.** Dove c'è scritto «Oggi» si intende allora. Da allora sono stati fatti MapLibre, il 3D, i test automatici, i percorsi senza rete e il planner, sono stati tolti i vecchi pacchetti a tessere e `App.tsx` è stato in parte diviso. Lo stato vero è in `docs/stato-lavori.md`. Per ogni punto: cosa c'era, cosa farei di diverso e quanto costa.

## Le tre scelte che cambierei

### 1. Motore della mappa: da Leaflet a MapLibre GL

**Oggi.** Leaflet con molti adattamenti fatti a mano: la rotazione con due dita, la correzione
dei tocchi sulla mappa ruotata, un quadrato più grande dello schermo per coprire gli angoli.
Le tessere vettoriali (protomaps-leaflet) si disegnano sul processore, nel thread principale:
è la causa degli scatti residui dopo lo zoom.

**Perché cambiare.** MapLibre GL disegna con la scheda grafica e ha già rotazione, inclinazione
e zoom fluidi. Legge gli stessi file che abbiamo già (PMTiles della mappa e rilievo Terrarium).
Soprattutto offre le **mappe 3D** (rilievo in prospettiva, inclinabile) che vuoi tra le
migliorie future: con Leaflet il 3D non è possibile.

**Costo.** Alto: vanno rifatti mappa, marker e raggruppamenti, tracce, livelli (valanghe,
pendenze, esposizione, curve). Si fa per gradi, con le due mappe affiancate finché la nuova non
fa tutto. È il lavoro che più migliora l'app, e conviene farlo **prima** del nuovo planner,
perché il planner disegna molto sulla mappa.

### 2. Dividere `App.tsx`

**Oggi.** Un file da 10.600 righe con 119 stati, 64 effetti e 78 riferimenti. Ogni cambiamento
di stato ridisegna tutta l'app: per questo la lista era lenta e la mappa a volte scatta.
Ogni modifica rischia di romperne un'altra.

**Cosa farei.** Moduli per funzione: mappa, ricerca, punti, tracce, tour, mappe offline,
sicurezza, impostazioni. Lo stato condiviso in un piccolo store (ad esempio Zustand), così ogni
parte si ridisegna solo quando cambia ciò che usa. Si fa un modulo alla volta, partendo da
quello su cui si lavora (il prossimo: il tour).

### 3. Test automatici

**Oggi.** Nessun test. Le verifiche le faccio a mano sul telefono.

**Cosa farei.** Vitest per le parti senza interfaccia: lettura GPX, statistiche delle tracce,
calcolo percorsi, bollettino valanghe, pendenza ed esposizione. Sono le parti dove un errore è
pericoloso in montagna e dove un test costa poco.

## Altre cose da sistemare

| Cosa | Oggi | Proposta | Costo |
|---|---|---|---|
| Foto dei punti | Ogni rifugio, bivacco o fontana mostra una foto di repertorio (Unsplash), uguale per tipo: sembra la foto vera del posto | Togliere le foto o usare quella di OSM/Wikimedia quando c'è | basso |
| Calcolo percorsi | Solo online (server pubblici BRouter e OSRM): senza rete il tour è una linea dritta | Vedi le domande sul planner: offline richiede un grafo dei sentieri della zona dentro l'app | alto |
| Vecchi pacchetti a tessere | Scaricano in blocco da server che lo vietano (problema 9) | Toglierli: OSM Montagna li sostituisce | basso |
| Punti fuori zona | Fuori dal Nord-Est l'app chiede i punti ai server Overpass pubblici, spesso lenti o in errore (502) | Va bene come ripiego; mostrare un avviso chiaro quando falliscono | basso |
| Dimensione del codice | Un unico file JavaScript da circa 1 MB | Caricare a parte le parti usate di rado (tour, impostazioni, centro offline) | medio |
| Registrazione traccia | Non esiste | Rimandata (passo 6 sostituito dal planner) | alto |
| Persistenza mappe | Android può cancellare la memoria del WebView se il telefono è pieno (problema 8) | Spostare i file nella memoria dell'app con il plugin Filesystem | medio |

## Sicurezza

- La vecchia chiave Gemini è ancora nella cronologia git (al 22/12/2026 non risulta più tra le chiavi di Google Cloud): andava **revocata** dalla console Google
  (solo tu puoi farlo).
- La chiave di firma dell'APK e quella degli aggiornamenti (`android/pro-explorer.keystore`,
  `keys/live-update-private.pem`) esistono solo su questo PC: vanno copiate in un posto sicuro.
  Se si perdono, non si possono più pubblicare aggiornamenti per chi ha già l'app.

## Ordine che suggerisco

1. Piccole correzioni a basso costo (foto di repertorio, pacchetti a tessere).
2. Passaggio a MapLibre GL, con il 3D.
3. Nuovo planner dei tour e modifica GPX, come modulo separato con i suoi test.
4. Prova sul campo con gli amici.

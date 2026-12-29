# Mappa dei menu (approvata e pubblicata nella 1.2.9 il 21/12/2026)

Le parti «Com'è oggi», «da approvare» e «non pubblicato» qui sotto sono storia. Il menu delle mappe nuovo, a quattro mappe, è in `docs/stili-mappe.md` ed è solo in «Pro Explorer Test».

Albero dei menu dell'app. Serve per A4.2 (Impostazioni) e A4.3 (sottomenu) di `docs/piano-qualita.md`. Prima si approva qui, poi si costruisce.

## Impostazioni e sport dalla 1.9.17 (28/12/2026)

- **Barra in alto:** sulla mappa Lista, ricerca, omino (sport), Filtri; nella Lista Mappa, ricerca, Impostazioni, Filtri. Il pulsante delle mappe offline non c'è più.
- **Omino:** Explorer, gli sport segnati nel profilo, il preset personale. Senza sport segnati c'è il pulsante «Scegli gli sport che pratichi».
- **Ingressi delle Impostazioni:** solo l'ingranaggio nella Lista, a sinistra dei Filtri. Dalla 1.9.18 il menu dell'omino contiene solo gli sport (richiesta del 28/12/2026: niente doppioni).
- **Tu:** Il mio profilo, I miei percorsi (si apre anche dal menu Percorsi), Preset sport. **Sicurezza:** Sicurezza e SOS 112. **App:** Mappa, Mappe offline (pagina a parte), Dati e backup, Guida dell'app, Informazioni.
- Indietro da una sotto-pagina torna all'elenco, poi dove si era (mappa o Lista).

## Com'è oggi (21/12/2026)

- **Barra in alto:** Lista · ricerca · Mappe Offline · Filtri.
- **Menu Filtri** (`components/SideMenu.tsx`): Tipologia, Altitudine, Dotazioni, Posti letto, Esposizione, poi cose estranee: Esportazione GPX (preferiti, punti filtrati), Reimposta filtri, Svuota database locale, pulsante «Impostazioni Utente, SOS 112 & Backup», versione dell'app.
- **Impostazioni** (`components/SettingsPage.tsx`), raggiungibili **solo** dal menu Filtri. Una pagina lunga con tutto insieme:
  1. Guida dell'app
  2. SOS 112: coordinate, quota, punto d'appoggio vicino, contatto di emergenza, copia scheda, chiama 112
  3. Passo CAI: velocità in piano, salita, discesa, peso corporeo e zaino, dispendio stimato
  4. Offline forzato, riepilogo dati salvati, esporta / importa backup
  5. Preferenze: ricorda ultima posizione, ricorda filtri, prova nuova mappa, stile mappa predefinito, formato coordinate

## Proposta per le Impostazioni (A4.2)

Ingresso di allora (oggi l'ingranaggio nella Lista): pulsante **profilo** (omino) nella barra in alto. Apre una pagina con un elenco corto; ogni voce apre una sotto-pagina (come il menu Mappe).

- **Il mio profilo**: nome, contatto di emergenza, passo CAI, peso e zaino
- **Sicurezza e SOS 112**: scheda coordinate, punto d'appoggio, copia scheda, chiama 112
- **Mappa**: stile predefinito, formato coordinate, ricorda ultima posizione, ricorda filtri
- **Dati e backup**: offline forzato, dati salvati, esporta / importa backup, esporta GPX preferiti, svuota database locale
- **Guida dell'app**
- **Informazioni**: versione, prova nuova mappa

Menu Filtri dopo la modifica: solo filtri + «Esporta punti filtrati» + «Reimposta filtri» + «Applica».

**Approvato dal proprietario il 21/12/2026:** omino nella barra in alto; le sei sotto-pagine come sopra; «Esporta punti filtrati» resta nei Filtri. Il campo «nome» nel profilo non esiste oggi: non si aggiunge (niente funzioni nuove), il profilo contiene contatto di emergenza, passo e peso. Il tasto Indietro in una sotto-pagina torna all'elenco.

## A4.3 — Albero completo dei menu (bozza del 21/12/2026, da approvare)

### Com'è oggi
- **Barra in alto:** Lista · Cerca · Mappe Offline · Profilo · Filtri.
- **Colonna a destra:** Tracce GPX · Mappa e Livelli · SOS · La mia posizione · + / −.
- **Mappe** (`components/MapsSheet.tsx`, dalla 1.3.0; il vecchio `LayersMenu` è stato tolto nella 1.3.2): quattro mappe con miniatura (Montagna, Satellite, Neve, Neve satellite), «Cosa mostrare» della mappa scelta e strati per tutte le mappe. Il 3D è un pulsante sulla mappa. In fondo «Legenda» (dalla 1.9.19, `components/LegendPage.tsx`), pagina intera che si apre anche da Impostazioni › Guida dell'app. Dettagli in `docs/stili-mappe.md`.
- **Tracce GPX** (in `App.tsx`): elenco tracce (statistiche, rimuovi), filtra vicino al percorso con raggio, Aggiungi/Carica GPX, Pianifica sulla mappa, Esporta Preferiti & Note (.GPX) — doppione di Impostazioni › Dati e backup.
- **Filtri** (`components/SideMenu.tsx`): Tipologia, Solo preferiti, Distanza da casa, Altitudine, Dotazioni, Posti letto, Esposizione, Esporta punti filtrati, Reimposta, Applica.
- **Centro Mappe** (`components/OfflineManager.tsx`): pagina intera.

### Proposta
Regola comune: in cima a ogni menu solo le cose usate più spesso; il resto in gruppi con titolo che si aprono con un tocco (chiusi di base). Niente doppioni: ogni comando sta in un posto solo.

- **Mappa e Livelli**
  - Tipo di mappa (sempre visibile): Montagna, Standard, Invernale, Satellite + curve di livello
  - ▸ Strati sulla mappa: pendenze >30°, esposizione, radar pioggia
  - ▸ Inverno e scialpinismo: modalità scialpinismo, skitour/ciaspole/piste, bollettino valanghe, bollettino al centro
  - via: «Mappe Offline» (resta il pulsante in alto e il Centro Mappe)
- **Tracce GPX → «Percorsi»**
  - Pianifica sulla mappa (in cima)
  - Le mie tracce: elenco + Carica GPX
  - ▸ Cerca vicino al percorso (solo se c'è una traccia)
  - via: «Esporta Preferiti» (sta in Impostazioni › Dati e backup)
- **Filtri**
  - Tipi di punto (sempre visibili), Solo preferiti
  - ▸ Quota
  - ▸ Dotazioni e posti letto
  - ▸ Esposizione del versante
  - Azzera in alto; in fondo Scarica GPX e Mostra N punti (dalla 1.9.31)

**Approvato dal proprietario il 21/12/2026:** gruppi che si aprono con un tocco (chiusi di base, restano nello stesso menu, come Mapy); togliere i due doppioni («Mappe Offline» da Mappa e Livelli, «Esporta Preferiti» da Tracce GPX); il menu «Tracce GPX» si chiama «Percorsi».

**Costruito e provato sul telefono il 21/12/2026** (non pubblicato), come approvato.

## A4.4 — Pulsanti che spariscono (approvato il 21/12/2026)

**Superato il 23/12/2026 (1.5.0):** il proprietario ha scelto i pulsanti sempre visibili. Vale `docs/regole-interazione.md`; quello che segue è storia.

Confronto sul telefono: Mapy nasconde/mostra tutti i pulsanti con un tocco su un punto vuoto; OsmAnd no; Komoot aperto su pagina di abbonamento, non toccato; PeakVisor non visto.

- **Mappa normale, come Mapy:** tocco su un punto vuoto → spariscono barra in alto e colonna a destra; altro tocco → tornano. Spostare o zoomare non cambia niente. Se è aperto qualcosa (scheda, menu), il tocco chiude quello come prima.
- **Spariscono da soli:** disegno del percorso (barra in alto e colonna; restano barra del disegno e mirino), modifica traccia GPX (restano i comandi della modifica), dito sul profilo altimetrico (colonna a destra, torna quando si alza il dito), scheda di un punto aperta (colonna a destra).

**Cambio del proprietario (21/12/2026):** il tocco singolo non apre più sentieri, cime, cartelli, rifugi, tracce: serve **tenere premuto** (500 ms). Così il tocco resta solo per nascondere/mostrare i pulsanti e chiudere menu e schede. In `App.tsx` la funzione `inspectAt` (pressione lunga e `contextmenu`) prova nell'ordine punti con nome, tracce/percorso, linee; se non trova niente apre la scheda del punto. Restano col tocco singolo: i segnaposto grandi dei tipi scelti nei filtri (marker HTML), il disegno del percorso, la scelta della destinazione di «Punta». Provato sul telefono: tocco su un sentiero nasconde i pulsanti; pressione lunga apre la scheda del sentiero. Nota: un pezzo di sentiero senza dati apre la scheda del punto (come prima col tocco).

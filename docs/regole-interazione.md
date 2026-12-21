# Regole di interazione (coerenza dell'app)

Richiesta del proprietario (21/12/2026): «molta coerenza». Queste regole valgono per tutta l'app; ogni modifica nuova le deve rispettare. Se una regola cambia, si cambia qui prima del codice.

## Tre tipi di elementi

| Tipo | Quali sono | Si chiude con | Il tocco sulla mappa |
|---|---|---|---|
| **Menu** (a comparsa, temporanei) | Mappa e Livelli, Percorsi, Filtri, lista di scelta quando il dito prende più cose | tocco fuori, X, Indietro | chiude il menu e basta |
| **Schede** (informazioni che si consultano) | scheda del punto tenuto premuto (anche sentieri, cime, rifugi in basso), scheda completa del punto, scheda della traccia (statistiche), pianificatore, meteo, destinazione «Punta» | **solo X** (o la freccia) e Indietro | **non le chiude**: nasconde o mostra i pulsanti |
| **Pagine intere** | Impostazioni, Centro Mappe, SOS | freccia in alto e Indietro | — |

## Pulsanti della mappa

I «pulsanti» sono: barra in alto, filtri attivi (chip), colonna a destra, meteo in basso a sinistra.

1. **Tocco sulla mappa** (con nessun menu aperto): se qualche pulsante è nascosto, tornano **tutti**; se sono tutti visibili, spariscono **tutti**. Le schede aperte restano.
2. **Si apre una scheda** (pressione lunga): la colonna a destra si nasconde da sola per lasciare mappa; un tocco sulla mappa la fa tornare (regola 1).
3. **Spostare, zoomare, ruotare la mappa** non cambia i pulsanti.
4. **Situazioni di lavoro** (disegno del percorso, taglia/unisci traccia, dito sul profilo): i pulsanti spariscono da soli e tornano a lavoro finito (dito sul profilo: tornano appena il dito si stacca); il tocco non li richiama perché serve al lavoro (es. mettere tappe).
5. **Ricerca aperta**: la barra in alto è sempre visibile.

## Tocco e pressione lunga

- **Tocco singolo** sulla mappa: solo regola 1 (oppure chiude un menu). Non apre informazioni.
- **Pressione lunga**: apre la scheda di quello che c'è sotto il dito (punti, tracce, sentieri, ferrate, impianti; sul vuoto quota, coordinate e meteo). Una nuova pressione lunga sostituisce la scheda aperta.
- Eccezioni dove il tocco agisce: disegno del percorso (mette tappe), scelta della destinazione di «Punta», segnaposto grandi dei tipi scelti nei Filtri.

## Altri pulsanti con una scheda aperta

- Aprire un menu (Livelli, Percorsi, Filtri): il menu si apre sopra, la scheda resta; chiuso il menu, la scheda è ancora lì.
- Aprire una pagina intera (Impostazioni, Centro Mappe, SOS): copre tutto; tornando, la scheda è ancora lì.
- La mia posizione e la barra dello zoom (▲ ▼, si tocca o si trascina come in Mapy, dal 21/12/2026 al posto di + e −): agiscono sulla mappa, la scheda resta.

## Tasto Indietro

Chiude l'elemento più in alto, uno alla volta: pagina intera → menu → scheda → lista. In una sotto-pagina delle Impostazioni torna all'elenco. Nel disegno termina il disegno. In taglia/unisci traccia esce dal lavoro (il pannello resta); chiudere il pannello della traccia esce sempre dal lavoro. Senza niente aperto chiede «Uscire da Pro Explorer?» (Resta / Esci); Indietro di nuovo o un tocco fuori chiude la domanda, «Esci» manda l'app in background (21/12/2026, per evitare uscite con tocchi involontari). L'unico gestore di Indietro è in `App.tsx` (ascoltatore `backButton` di `@capacitor/app`); in `index.tsx` non ce n'è più.

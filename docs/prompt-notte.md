# Prompt per il lavoro notturno (21–22/12/2026)

Scelte del proprietario del 21/12/2026: test automatici, prove difficili sul telefono, difetti minori, mappa Invernale. Di notte si pubblicano **solo le correzioni provate**. Il telefono resta collegato e sbloccato.

**Concluso il 22/12/2026: è storia, non eseguirlo di nuovo.** Esito in `docs/rapporto-notte.md`.

---

Lavora in autonomia tutta la notte su Pro Explorer (`C:\Claude\Pro-Explorer`). Io dormo: non farmi domande. Se serve una mia decisione, scrivila in `docs/rapporto-notte.md` e passa al lavoro seguente.

## Prima di iniziare

1. Leggi `CLAUDE.md`, `docs/stato-lavori.md`, `docs/piano-qualita.md` (Parte B) e `docs/problemi-minori.md`.
2. Guarda `git status`. `android/app/capacitor.build.gradle`, `android/capacitor.settings.gradle` e `.claude/` risultano già modificati o nuovi: non metterli nei commit.
3. Telefono: leggi e annota `stay_on_while_plugged_in`, poi `svc power stayon usb`. Controlla che «Pro Explorer Test» si apra.
4. Crea `docs/rapporto-notte.md` e aggiornalo dopo ogni passo.

## Lavori, in quest'ordine

L'Invernale è ultima e su un ramo separato: così le correzioni si pubblicano senza portarsi dietro la grafica nuova.

### 1. Test automatici (su `main`)
- Installa Vitest come dipendenza di sviluppo.
- Scrivi test per: `trackEdit`, percorsi e tempi, lettura GPX, `demSample`, conversioni di zoom, filtri dei punti, ricerca per nome offline.
- I valori attesi vengono da calcoli indipendenti o da regole scritte nei documenti, non copiati da ciò che il codice restituisce oggi.
- Crea `npm run verifica`: tipi, test, build.
- **Finito quando:** `npm run verifica` passa e ogni area dell'elenco ha test.

### 2. Prove difficili sul telefono (su `main`)
- Solo su «Pro Explorer Test», con script ripetibili in `scripts/test-telefono/` e istruzioni nel README.
- Scenari: apertura, ricerca, filtri, disegno, GPX valido, GPX rotto, GPX enorme, mappa offline, file mappa incompleto, rete assente simulata nell'app, meteo scaduto, GPS non disponibile, chiusura forzata durante un salvataggio, tasto Indietro, tocchi veloci ripetuti.
- Misura tempo di avvio, memoria dopo 10 minuti d'uso e fluidità della mappa. Scrivi i numeri nei documenti.
- Per il file mappa incompleto usa una copia o rimetti a posto con `mappe.sh`.
- Annota ogni difetto in `docs/problemi-minori.md`. Correggi quelli con causa chiara e aggiungi un test quando è possibile.
- **Finito quando:** ogni scenario ha un esito scritto: passato, corretto, oppure aperto con il motivo.

### 3. Difetti minori (su `main`)
- 10: «Annulla» deve fermare subito il download in corso.
- 9: togli dal Centro Mappe la possibilità di scaricare i vecchi pacchetti a tessere, compresi quelli «Ibrida». Non cancellare i pacchetti già scaricati dagli utenti.
- 18: il radar non deve chiedere immagini che RainViewer non ha più.
- 4: riduci le etichette sovrapposte, solo se basta lo stile e senza rigenerare la mappa.
- A1 di `docs/piano-qualita.md`: allinea i documenti.
- Esclusi: 5 e 6 (serve una mappa nuova), 8 (serve un APK nuovo).
- **Finito quando:** ogni difetto è provato sul telefono e segnato in `docs/problemi-minori.md`.

### 4. Pubblicazione delle correzioni
- Pubblica una sola volta, dopo i lavori 1–3, con la procedura di `docs/stato-lavori.md`.
- Condizioni: `npm run verifica` passa, le correzioni sono provate sul telefono, nessun cambio grafico importante incluso. Se una correzione è dubbia, toglila dalla versione e scrivilo nel rapporto.
- Dopo, controlla che l'app vera si apra con la versione nuova. Se non si apre, scrivilo in cima al rapporto e pubblica la correzione, oppure il codice precedente con un numero di versione più alto.
- Se le condizioni non ci sono, non pubblicare e spiega perché.

### 5. Mappa Invernale (sul ramo `invernale`, creato da `main` dopo la pubblicazione)
- Segui il passo 2 e gli appunti in fondo a `docs/stili-mappe.md`.
- Usa i nostri dati vettoriali, anche senza rete. OSM online solo se la mappa Montagna non è scaricata.
- Piste, fondo e scialpinismo ben visibili e distinti tra loro.
- Elenco «Cosa mostrare» con scelte ricordate per mappa. Accesi all'inizio: piste, impianti, scialpinismo, curve. Spenti: sentieri estivi.
- Il Satellite e Montagna devono restare come prima.
- Tieni il livello OpenSnowMap esistente: se sostituirlo lo decido io.
- Confronta con Mapy a Canazei e al Pordoi. Salva alcune schermate dell'app di prova in `docs/screenshot/`, senza la mia posizione.
- **Non pubblicare e non unire a `main`.** Fai commit sul ramo e lascia questa versione su «Pro Explorer Test».
- **Finito quando:** funziona con e senza rete simulata, cambiare mappa più volte non lascia colori sbagliati, `npm run verifica` passa.

## Limiti

- Niente funzioni nuove fuori da questo elenco.
- Niente nuove release di mappe, APK nuovi o `git push --force`. Il push su `main` si fa solo con la pubblicazione del lavoro 4.
- Non toccare i dati dell'app vera né delle altre app. Non cambiare impostazioni di sistema, tranne lo schermo acceso. Niente modalità aereo: simula la rete assente nell'app di prova.
- Mai PIN, password, chiavi, «Chiama 112» o «Condividi». Nessuna coordinata o luogo mio nei file.
- Telefono bloccato o scollegato: continua sul PC e metti le prove mancanti nel rapporto.
- Dopo tre tentativi diversi falliti sullo stesso problema, annotalo e passa oltre.
- Un commit in italiano per ogni lavoro concluso. Non indebolire un test per farlo passare.
- Niente subagenti. Schermate a 300 px, `App.tsx` a intervalli.

## Alla fine

1. Rimetti `stay_on_while_plugged_in` al valore letto all'inizio e il filtro dei punti com'era.
2. Aggiorna `docs/stato-lavori.md`.
3. Chiudi `docs/rapporto-notte.md`, breve e in parole semplici: cosa è pubblicato, cosa è pronto ma aspetta me, cosa non è riuscito o non è stato provato, decisioni che devo prendere, cosa provare per prima cosa al mattino.

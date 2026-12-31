# Gruppo 9: app configurabile (richieste 62 e 66)

Aggiornato: 31 dicembre 2026, sera. **Misura Completa scritta e provata sul telefono, non ancora pubblicata:** si aspetta il sì del proprietario sulle immagini, mandate in chat il 31/12/2026 (non nel repository: si vede il gestore telefonico). Al sì: versione 1.18.0, novità, scenario `novita`, pubblicazione.

## Che cosa c'è adesso

**Si sistema sul posto, come la home del telefono** (proprietario, 31/12/2026). La prima versione era un elenco con interruttori e maniglie; risposta: «come faccio a capire dove sposto i pulsanti, non ho la pagina sotto occhio, così è difficile», poi «una modalità tipo home del telefono in cui si spostano le app», «in Aspetto un tasto per schermata, vai nella schermata e la personalizzi», «direttamente di lì si sceglie se non vederli, spostarli».

Impostazioni › Aspetto (`components/LookSettings.tsx`) ha un tasto per schermata: **Mappa**, **Scheda della traccia**, **Uscita registrata**. Il tasto apre la schermata e lì:

- si trascina per spostare: i posti buoni sono tratteggiati, quello sotto il dito è arancione, lasciare altrove non cambia niente;
- si tocca per togliere (il «−» lo ricorda); i tolti stanno nel riquadro al centro e un tocco li rimette, oppure si trascinano nel posto che si vuole;
- SOS o Mappe portati dall'altra parte scambiano le due colonne in basso;
- la scala ha tre posti: nell'angolo sotto SOS e Meteo (di partenza), accanto al Meteo, sotto la colonna di Mappe. «Non mi convince proprio lì al centro, o la rimettiamo in basso a sinistra, o anche quella la si può spostare»: fatte tutte e due;
- «Rimetti come prima» compare solo se c'è una scelta; «Fatto» o Indietro tornano in Aspetto. Ogni gesto si salva subito.

Il gesto è uno solo, `components/Arranger.tsx`: lavora sugli elementi veri della schermata. Che cosa si muove e dove sta in `components/ArrangeScreens.tsx`. La traccia e l'uscita non ci sono sempre, quindi si sistema un esempio fatto con gli stessi pezzi delle schede vere.

In Aspetto resta anche la schermata con cui l'app si apre: mappa o Lista. Il widget e un GPX aperto da fuori portano comunque alla mappa (scenari `widget` e `gpx-da-fuori` con la partenza dalla Lista).

**Tasto del bollettino valanghe** (richiesta 71, `components/AvalancheButton.tsx`): sopra SOS, un rombo nel colore del grado con montagna e numero, sotto cinque trattini accesi fino al grado. Idea di PeakVisor, guardato sul telefono il 31/12/2026: lì il tasto apre un menu con bollettino valanghe e bollettino neve, qui apre subito la pagina del bollettino. Senza riquadro nero, per scelta del proprietario. Vale per la zona al centro della mappa; fuori zona, d'estate o con un bollettino della stagione passata non c'è; scaduto da poco è grigio, senza numero.

Regole in `services/layoutChoices.ts`:

- **Posti in alto:** i primi due dell'ordine stanno accanto e sotto la Lista, gli altri tre a destra: più interno, nell'angolo, sotto l'angolo. Togliendone uno gli altri restano fermi; si riempie solo l'angolo rimasto vuoto.
- **Un pulsante tolto torna da solo finché serve:** Filtri con un filtro acceso, 3D col 3D acceso, Cerca mentre si pianifica o si sceglie la casa. Sport e Percorsi si aprono dalla Lista e spariscono chiudendo il menu.
- **Non si tolgono** Lista, SOS, Mappe e Posizione, nemmeno con un backup rovinato: `cleanLayout` ripulisce le scelte lette dal telefono e dal backup.
- La guida non salta i pulsanti tolti: li spiega al centro dello schermo, senza evidenziarli.

Prove: `tests/disposizione.test.ts`, `tests/scalaValanghe.test.tsx`; scenari `sistema` (mappa sistemata col dito, dritta e girata), `sistema-numeri`, `configurabile` (menu aperti dalla Lista, partenza dalla Lista con e senza rete, numeri), `valanghe`, `disposizioni` (otto disposizioni in nove situazioni, circa 40 secondi l'una; `QUALI=0,2` ne fa solo alcune), `animazioni` e `animazioni-schede`. Con il telefono girato e la scheda del punto allargata, la scheda copre la barra in alto: è così da prima; lì si controllano solo SOS, Mappe e Posizione.

## Cosa vuole il proprietario

- 62: «Aggiungi da rivedere: possibilità di personalizzare posizione e pulsanti della mappa».
- 66: «Ho messo testi piccoli, ma non sarebbe male poterlo configurare. È la via che dobbiamo prendere prossimamente, rendere configurabile e personalizzata l'app».

## Che cosa si regola già

- Impostazioni › Aspetto (1.16.0): grandezza dei testi (tre misure), contrasto alto. È la pagina giusta per le scelte nuove (`components/LookSettings.tsx`).
- Mappa predefinita, coordinate, vibrazione, cosa ricordare al riavvio; livelli e punti per ogni mappa; preset sport (mappa, livelli, punti, passo); quali avvisi meteo; dati del widget; precisione della registrazione.

## Che cosa è fisso (guardato nel codice il 31/12/2026)

**Pulsanti della mappa**, disposizione scelta dal proprietario il 30/12/2026: resta quella di partenza. Misure in `docs/richieste-27-12-2026.md`, «Disposizione dei pulsanti sulla mappa».

| Dove | Pulsanti | Si può togliere? |
|---|---|---|
| in alto a sinistra | Lista | no: il pulsante Impostazioni sta solo nella Lista |
| in alto a sinistra | Cerca | sì, è già nella Lista; ma va mostrata lo stesso mentre si pianifica o si sceglie la casa, dove la Lista non c'è |
| in alto a sinistra | Sport | sì: si cambia anche in Impostazioni › Sport, ma è più lontano |
| in alto a destra | 3D | solo se si aggiunge al menu Mappe: oggi la vista 3D si accende soltanto da qui |
| in alto a destra | Filtri | sì, è già nella Lista; con un filtro acceso il pulsante col numero deve ricomparire, se no mancano punti e non si capisce perché |
| in alto a destra | Percorsi | solo se Registra e Pianifica si aprono da un'altra parte |
| in basso a destra | Mappe, Posizione | no: nessuna altra strada completa (in Mappe ci sono anche i crediti dei dati) |
| in basso a destra | + e − | sì, c'è lo zoom con due dita; è il primo candidato |
| in basso a destra | Bussola | no: appare già solo a mappa girata ed è l'unico comando che rimette il nord |
| in basso a sinistra | SOS | **mai** |
| in basso a sinistra | Meteo | solo se si apre da un'altra parte: oggi, tolto il riquadro, il meteo si apre dalla scheda di un punto o dal widget |
| in basso a sinistra | Scala | sì, non apre niente |
| in basso a sinistra | Valanghe (dal 31/12/2026) | sì: il bollettino si apre anche da Meteo, da Mappe e dalla scheda di un punto |

**Numeri delle schede**, oggi uguali per tutti:

- traccia (`components/TrackPanel.tsx`): ridotta distanza, salita, tempo, quota massima e minima; aperta distanza, salita, tempo, quota massima, pendenza massima, VAM, discesa e velocità (9 numeri diversi in tutto; la «i» che li spiega sta nella casella VAM);
- «Il percorso in breve» (`components/TrackFacts.tsx`): attività, forma, più ripido, salita più lunga, senza acqua, senza rifugi, segnale, arrivo, km per quota;
- uscita registrata (`components/RecordCard.tsx`): tempo e km sempre; aperta salita, discesa, quota, in movimento, sali a, pendenza, velocità massima, passi, pressione, tramonto e, con un percorso seguito, mancano, salita che manca, arrivo stimato, distanza dalla traccia;
- pianificatore (`components/PlannerBar.tsx`): km, tempo, salita, discesa. Da lasciare com'è: la riga è piena e la barra deve stare ferma per il mirino;
- punto (`components/InspectedPointCard.tsx`): pulsanti, misure del sentiero, dati che cambiano col tipo, quota, meteo, segnale, pendio, sole. L'ordine dei dati è difficile da far scegliere; al massimo i riquadri della scheda allargata.

**Schermata di partenza:** sempre la mappa (`viewMode` in `App.tsx`).

## Le tre misure proposte

| Misura | Che cosa si può scegliere |
|---|---|
| Essenziale | quali pulsanti si vedono sulla mappa; lato destro o sinistro, per chi usa l'altra mano |
| **Completa (consigliata)** | in più: ordine dei pulsanti; quali numeri nella scheda della traccia e dell'uscita registrata, e in che ordine; schermata con cui l'app si apre |
| Tutto | in più: pulsanti trascinati dove si vuole; colore principale; più aspetti salvati, uno per sport |

Consiglio in più, dopo la richiesta 70: scegliere che cosa si vede è lo stesso principio di «Meno pulsanti», quindi la pagina delle scelte deve restare corta: un interruttore per pulsante, il resto chiuso in un gruppo.

Perché non partire da «Tutto»: i pulsanti liberi possono finire sotto le schede o sopra la fotocamera, e ogni schermata andrebbe provata in molte più combinazioni.

## Un pulsante tolto non deve chiudere un menu

Domanda del proprietario del 31/12/2026: «hai considerato che poi se tolti, alcuni menù non si avrà accesso?». Ricontrollato nel codice: togliendo solo il pulsante si perderebbe il 3D; «Registra l'uscita» senza un percorso da seguire resterebbe solo nel widget; il Meteo solo nella scheda di un punto o nel widget. Cerca e Filtri sono già anche nella Lista; lo Sport si cambia anche in Impostazioni › Sport, i percorsi salvati in Impostazioni › I miei percorsi.

**Scelto dal proprietario:** un posto solo per tutti. Quello che si toglie dalla mappa compare da solo in cima alla Lista, che non si può togliere, come Mappe, Posizione e SOS. Niente eccezioni da ricordare pulsante per pulsante. Una prova automatica toglie ogni pulsante, uno alla volta e tutti insieme, e controlla che il suo menu si apra ancora.

## Scelte del proprietario (31/12/2026)

1. **Misura Completa**, «poi vediamo se ha senso fare "tutto"». Le scelte valgono per tutta l'app, non cambiano con lo sport.
2. **I pulsanti tolti si ritrovano in cima alla Lista.**
3. **Lato sinistro: le due colonne in basso si scambiano**, SOS compreso (va a destra). Chi non cambia lato vede tutto come oggi.
4. «Sì, proviamo così per ora, poi da considerare le sovrapposizioni»: nessun pulsante, scheda o avviso ne copre un altro, con ogni combinazione di lato, pulsanti e telefono dritto o girato. Serve una prova automatica che lo misuri.

## Come fanno le altre app

Letto il 31/12/2026 su manuali, note e codice pubblico, **non provato sul telefono** (era bloccato). Prendere le idee, non l'aspetto.

- **OsmAnd:** un interruttore per ogni pulsante, «Reset to default», scelte per profilo. Dei pulsanti di serie si trascina solo il 3D. Nel suo sondaggio del 2026 (2.488 risposte) tra i problemi più comuni ci sono schermate complesse e impostazioni troppe o difficili da trovare; la flessibilità però piace.
- **Locus Map:** un solo interruttore per mancini, che scambia il lato di tutti i comandi; pressione lunga su un numero per cambiarlo; massimo sei pulsanti nella barra bassa.
- **Mapy:** pochissime scelte. **Organic Maps:** solo + e −. **Komoot:** numeri a scelta nella registrazione, confermati solo su iPhone. **Gaia GPS:** numeri a scelta con pressione lunga.

Da qui il consiglio della Completa: interruttori, un lato solo per tutto, numeri a scelta, ripristino, tutto in una pagina. Trascinare i pulsanti ovunque non lo fa quasi nessuno.

## Come era fatto prima, appunti per chi scrive il codice

- Le scelte stanno in `UserAppSettings` (`services/settingsService.ts`): il backup completo le porta con sé. `loadUserSettings` ricontrolla solo alcuni campi e il ripristino del backup (`handleImportFullBackupJson`) non ci passa: per gli elenchi nuovi serve una pulizia sola, usata in tutti e due i casi (via nomi sconosciuti e doppi, in fondo quelli nuovi).
- I pulsanti sono scritti uno per uno in `App.tsx`: due file in alto, `data-map-left` in basso a sinistra, `data-map-side` in basso a destra. Per spostarli o nasconderli conviene prima un elenco unico (nome, posto, visibile), senza cambiare l'aspetto di partenza.
- Misure scritte a mano da rivedere insieme: `SIDE_BUTTONS` = 246 in `InspectedPointCard.tsx` (altezza della colonna destra, bussola compresa), + e − nascosti sotto i 600 punti con la traccia aperta (`index.css`), 215 nella scelta dell'area da scaricare. `data-map-side` e `data-map-left` servono solo a `index.css` e alle prove.
- Un lato diverso va provato con la scheda del punto, la traccia, il pianificatore e il telefono girato: da 640 punti in su la scheda sta a sinistra e oggi si scosta solo `data-map-left`.
- Il filtro «vicino al percorso» si accende da solo caricando un GPX, ma la distanza si regola solo in Percorsi.
- Partire dalla Lista: la mappa si prepara dietro, invisibile ma con la sua misura. Widget e GPX aperti da fuori devono vincere sulla scelta.
- La guida (`components/AppTour.tsx`) cerca i pulsanti con `data-tour`: se uno non c'è spiega lo stesso, senza evidenziarlo. Basta così: chi installa l'app da nuovo ha tutti i pulsanti.

## Regole da rispettare

- SOS non si può togliere e segue le regole già approvate (`docs/regole-interazione.md`: nel pianificatore non c'è). Avvisi come «Senza rete» e le righe in sospeso non entrano nelle scelte. Qualunque scelta, anche da un backup rovinato, lascia aperta la strada verso la pagina che rimette i pulsanti. Un pulsante tolto dalla mappa resta raggiungibile da un'altra parte.
- «Rimetti come prima» in ogni pagina di scelte. Le scelte entrano nel backup (`settingsService`) e un valore sconosciuto torna a quello di partenza, come `textSize`.
- Stile e testata: `docs/regole-interazione.md`, «Stile scelto»; `tests/stile.test.ts` ferma le varianti.
- Prove: scenari `sistema`, `sistema-numeri`, `disposizioni`, `configurabile`, `disposizione`, `aspetto`, `bussola`, `guida`.
- Schermate nuove: immagine al proprietario prima di pubblicare.

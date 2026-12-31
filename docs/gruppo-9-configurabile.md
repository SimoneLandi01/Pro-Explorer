# Gruppo 9: app configurabile (richieste 62 e 66)

Aggiornato: 31 dicembre 2026, sera. **È il prossimo lavoro e si fa in una chat nuova** (scelta del proprietario, 31/12/2026).

## Da dove partire nella chat nuova

1. Leggere questa scheda e «Stile scelto» in `docs/regole-interazione.md` (compresa «Meno pulsanti», richiesta 70).
2. Mostrare al proprietario le tre misure qui sotto con quella consigliata e le domande aperte, meglio con un'immagine. Sulla misura ha detto: «vorrei tutto, ma in caso ne riparliamo e decidiamo».
3. **Niente codice prima della sua scelta.** Poi scriverla qui, fare il lavoro, mandargli le immagini delle schermate nuove e aspettare il suo sì prima di pubblicare.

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
| in alto a sinistra | Cerca | sì, se resta nella Lista (c'è già) |
| in alto a sinistra | Sport | sì; gli sport si segnano in Impostazioni › Profilo, ma per cambiarli serve un'altra strada |
| in alto a destra | 3D | solo se si aggiunge al menu Mappe: oggi la vista 3D si accende soltanto da qui |
| in alto a destra | Filtri | sì, se resta nella Lista (c'è già) |
| in alto a destra | Percorsi | solo se Registra e Pianifica si aprono da un'altra parte |
| in basso a destra | Mappe, Posizione | sconsigliato: servono sempre |
| in basso a destra | + e − | sì, c'è lo zoom con due dita; è il primo candidato |
| in basso a destra | Bussola | appare già solo a mappa girata |
| in basso a sinistra | SOS | **mai** |
| in basso a sinistra | Meteo, Scala | sì |

**Numeri delle schede**, oggi uguali per tutti:

- traccia (`components/TrackPanel.tsx`): ridotta distanza, salita, tempo, quota massima e minima; aperta distanza, salita, tempo, quota massima, discesa e velocità;
- «Il percorso in breve» (`components/TrackFacts.tsx`): attività, forma, più ripido, salita più lunga, senza acqua, senza rifugi, segnale, arrivo, km per quota;
- uscita registrata (`components/RecordCard.tsx`): tempo e km sempre; aperta salita, discesa, quota, in movimento, sali a, pendenza, velocità massima, passi, pressione, tramonto e, con un percorso seguito, mancano, salita che manca, arrivo stimato, distanza dalla traccia;
- pianificatore (`components/PlannerBar.tsx`): km, tempo, salita, discesa;
- punto (`components/InspectedPointCard.tsx`): i pulsanti sotto la scheda.

**Schermata di partenza:** sempre la mappa (`viewMode` in `App.tsx`).

## Tre misure da proporre

| Misura | Che cosa si può scegliere |
|---|---|
| Essenziale | quali pulsanti si vedono sulla mappa; lato destro o sinistro, per chi usa l'altra mano |
| **Completa (consigliata)** | in più: ordine dei pulsanti; quali numeri nella scheda della traccia e del punto, e in che ordine; schermata con cui l'app si apre |
| Tutto | in più: pulsanti trascinati dove si vuole; colore principale; più aspetti salvati, uno per sport |

Consiglio in più, dopo la richiesta 70: scegliere che cosa si vede è lo stesso principio di «Meno pulsanti», quindi la pagina delle scelte deve restare corta: un interruttore per pulsante, il resto chiuso in un gruppo.

Perché non partire da «Tutto»: i pulsanti liberi possono finire sotto le schede o sopra la fotocamera, e ogni schermata andrebbe provata in molte più combinazioni.

## Domande per il proprietario

1. Quale misura: Essenziale, Completa o Tutto? Se «Tutto», si può fare a passi, partendo da Completa.
2. Le scelte valgono per tutta l'app o cambiano con lo sport? Gli sport ricordano già mappa, livelli, filtri e passo (`SportState` in `services/sportPresets.ts`).
3. Un pulsante tolto dalla mappa dove si ritrova?
4. Colore principale: oggi l'arancione è «scelto» e controllato da `tests/stile.test.ts`. Cambiarlo tocca tutta l'app: serve davvero?

Non ancora guardato: come lo fanno Mapy, OsmAnd e Komoot sul telefono (si possono aprire senza toccarne i dati). Prendere le idee, non l'aspetto.

## Come è fatto oggi, per chi scrive il codice

- Le scelte stanno in `UserAppSettings` (`services/settingsService.ts`): `loadUserSettings` ricontrolla ogni valore, e il backup completo le porta con sé.
- I pulsanti sono scritti uno per uno in `App.tsx`: due file in alto, `data-map-left` in basso a sinistra, `data-map-side` in basso a destra. Per spostarli o nasconderli conviene prima un elenco unico (nome, posto, visibile), senza cambiare l'aspetto di partenza.
- Le schede salgono sotto le due colonne in basso, misurate da `data-map-side` e `data-map-left`: un lato diverso va provato con la scheda del punto, la traccia, il pianificatore e il telefono girato.
- La guida (`components/AppTour.tsx`) cerca i pulsanti con `data-tour`: se uno non c'è spiega lo stesso, senza evidenziarlo. Quel passo va saltato.

## Regole da rispettare

- SOS sempre visibile e sempre nello stesso posto. Un pulsante tolto dalla mappa resta raggiungibile da un'altra parte.
- «Rimetti come prima» in ogni pagina di scelte. Le scelte entrano nel backup (`settingsService`) e un valore sconosciuto torna a quello di partenza, come `textSize`.
- Stile e testata: `docs/regole-interazione.md`, «Stile scelto»; `tests/stile.test.ts` ferma le varianti.
- Prove: scenari `disposizione`, `aspetto`, `bussola`, `guida` (la guida indica i pulsanti: se uno è nascosto, quel passo va saltato).
- Schermate nuove: immagine al proprietario prima di pubblicare.

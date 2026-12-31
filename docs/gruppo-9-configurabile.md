# Gruppo 9: app configurabile (richieste 62 e 66)

Aggiornato: 31 dicembre 2026. Viene dopo il resto della richiesta 32 (scelta del proprietario, 31/12/2026). Sulla misura: «vorrei tutto, ma in caso ne riparliamo e decidiamo»: richiederglielo prima di scrivere codice.

## Cosa vuole il proprietario

- 62: «Aggiungi da rivedere: possibilità di personalizzare posizione e pulsanti della mappa».
- 66: «Ho messo testi piccoli, ma non sarebbe male poterlo configurare. È la via che dobbiamo prendere prossimamente, rendere configurabile e personalizzata l'app».

## Che cosa si regola già

- Impostazioni › Aspetto (1.16.0): grandezza dei testi (tre misure), contrasto alto. È la pagina giusta per le scelte nuove (`components/LookSettings.tsx`).
- Mappa predefinita, coordinate, vibrazione, cosa ricordare al riavvio; livelli e punti per ogni mappa; preset sport (mappa, livelli, punti, passo); quali avvisi meteo; dati del widget; precisione della registrazione.

## Che cosa è fisso

- Pulsanti della mappa: Lista, Cerca, Profilo a sinistra; 3D, Filtri, Percorsi in alto a destra; Mappe, Posizione, + e − in basso a destra; SOS e Meteo in basso a sinistra. La disposizione è quella scelta dal proprietario il 30/12/2026 (`docs/richieste-27-12-2026.md`) e resta quella di partenza.
- Quali numeri mostrano la scheda della traccia, quella del punto e la barra del pianificatore, e in che ordine.

## Tre misure da proporre

| Misura | Che cosa si può scegliere |
|---|---|
| Essenziale | quali pulsanti si vedono sulla mappa; lato destro o sinistro, per chi usa l'altra mano |
| **Completa (consigliata)** | in più: ordine dei pulsanti; quali numeri nella scheda della traccia e del punto, e in che ordine; schermata con cui l'app si apre |
| Tutto | in più: pulsanti trascinati dove si vuole; colore principale; più aspetti salvati, uno per sport |

Perché non partire da «Tutto»: i pulsanti liberi possono finire sotto le schede o sopra la fotocamera, e ogni schermata andrebbe provata in molte più combinazioni.

## Regole da rispettare

- SOS sempre visibile e sempre nello stesso posto. Un pulsante tolto dalla mappa resta raggiungibile da un'altra parte.
- «Rimetti come prima» in ogni pagina di scelte. Le scelte entrano nel backup (`settingsService`) e un valore sconosciuto torna a quello di partenza, come `textSize`.
- Stile e testata: `docs/regole-interazione.md`, «Stile scelto»; `tests/stile.test.ts` ferma le varianti.
- Prove: scenari `disposizione`, `aspetto`, `bussola`, `guida` (la guida indica i pulsanti: se uno è nascosto, quel passo va saltato).
- Schermate nuove: immagine al proprietario prima di pubblicare.

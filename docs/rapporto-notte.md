# Rapporto della notte (21–22/12/2026)

**Chiuso.** Tutti e cinque i lavori sono finiti.

## Pubblicato: versione 1.2.36

L'app vera si apre con la versione nuova; mappa e ricerca funzionano.

- «Annulla» ferma subito il download della mappa.
- Se la mappa sul telefono è incompleta o rovinata, l'app lo dice e propone «Riscarica».
- Radar: solo immagini vere, cioè le ultime 2 ore. Prima quelle fino a 6 ore fa avevano l'orario sbagliato.
- Quote e nomi dei paesi più distanziati.
- Centro Mappe: tolti i vecchi pacchetti da scaricare, «Ibrida» compresa. Quelli già scaricati restano.

## Pronto, aspetta te: Mappa Invernale

È sul ramo `invernale`, non pubblicata, installata su «Pro Explorer Test».

- Funziona anche senza rete, con la mappa Montagna scaricata.
- Piste blu, rosse, nere e gialle (fuoripista); fondo verde tratteggiato; scialpinismo viola tratteggiato.
- Elenco «Cosa mostrare» con scelte sue. All'inizio i sentieri estivi sono spenti.
- Montagna e Satellite sono rimasti uguali, anche dopo 14 cambi di mappa.
- Schermate in `docs/screenshot/` sul ramo `invernale`.

## Prova per prima cosa

Apri «Pro Explorer Test» (icona arancione), poi Mappa e Livelli → «Invernale / Neve», e guarda Canazei e il Pordoi. Avvicinati: le piste compaiono da zoom 13.

## Non riuscito o aperto

- **GPX rotto:** un file tagliato a metà viene caricato in parte senza avviso; una quota sbagliata rovina i dislivelli; un punto senza coordinate finisce in mezzo al mare. Il codice è marcato come bloccato, quindi non l'ho toccato.
- **Memoria:** 500–570 MB durante l'uso, più dell'obiettivo di 400 MB. Non cresce col tempo.
- **GPX da 150.000 punti:** si apre, ma la mappa resta ferma circa 2 secondi.
- **Scialpinismo:** nei nostri dati ci sono pochi itinerari (137 tratti in tutto il Nordest) e nessuno vicino a Canazei e Pordoi.
- **Etichette:** le sovrapposizioni segnalate non sono ricomparse nei punti provati nemmeno con i valori vecchi. Se ne vedi ancora, serve il posto preciso.

## Non provato

- Modalità aereo vera: la rete assente è stata simulata dentro l'app.
- Posizione attiva: era spenta e l'ho lasciata così.
- Mapy sul telefono: il confronto è stato fatto con la versione web.

## Decisioni da prendere

1. L'Invernale ti piace? Se sì, si unisce e si pubblica.
2. Posso modificare il lettore GPX bloccato per correggere i tre difetti?
3. OpenSnowMap (piste online): tenerlo o toglierlo? Con l'Invernale nuova le piste risultano doppie, ma può avere più itinerari di scialpinismo (non verificato).

## Dettagli

- Prove: `npm run verifica` passa. 18 scenari sul telefono, 17 passati; esiti e tempi in `docs/piano-qualita.md`. Apertura in circa 4 secondi, mappa a 58–60 immagini al secondo.
- Difetti in `docs/problemi-minori.md`.
- Azioni bloccate: nessuna.
- Rimessi a posto: schermo acceso col cavo (`0`), filtri e impostazioni dell'app di prova.
- Questo rapporto è salvato in git sul PC, ma non inviato a GitHub, come il ramo `invernale`.

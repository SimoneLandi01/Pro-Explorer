# Rapporto della notte (21–22/12/2026)

**In corso.** Aggiornato dopo ogni passo.

## Partenza

- `stay_on_while_plugged_in` letto all'inizio: `0` (da rimettere alla fine).
- Telefono collegato e sbloccato, «Pro Explorer Test» installata.

## Lavori

| # | Lavoro | Esito |
|---|---|---|
| 1 | Test automatici | **fatto**: 42 test su tutte le aree chieste, `npm run verifica` (tipi, test, build) passa in 15 s |
| 2 | Prove difficili sul telefono | **fatto**: 18 scenari ripetibili, 17 passati (4 dopo una correzione); aperto solo «GPX rotto» |
| 3 | Difetti minori | **fatto**: 4, 9, 10, 18 corretti e provati sul telefono; documenti allineati |
| 4 | Pubblicazione delle correzioni | **fatto**: 1.2.36 pubblicata; l'app vera si apre con la versione nuova, mappa e ricerca a posto |
| 5 | Mappa Invernale (ramo `invernale`) | da fare |

## Azioni bloccate

Nessuna finora.

## Decisioni da prendere

1. **Lettore GPX:** in `App.tsx` è marcato «LOCKED FEATURE – DO NOT MODIFY WITHOUT PERMISSION», quindi non l'ho toccato. I test lo eseguono così com'è. Posso modificarlo per correggere i difetti trovati (vedi sotto)?

# Gruppo 6: pianificatore (richiesta 32)

Scheda preparata il 30/12/2026, prima di iniziare. Com'è fatto oggi: `docs/piano-planner.md`.

## Cosa vuole il proprietario

- **Richiesta 32:** da una partenza generare un giro con dislivello, distanza, tempo e difficoltà voluti, che passi per certi punti.
- **Difetti che ha visto:** riordinare le tappe è poco pratico; invertendo la direzione le tappe si mescolano; dopo la seconda tappa la barra cresce e il mirino si sposta.

## Ordine

1. Riprodurre i tre difetti sul telefono, trovarne la causa e correggerli, ognuno con la sua prova.
2. Completare lo studio di Komoot cominciato in `docs/piano-planner.md` (idee, non l'aspetto).
3. Prima di scrivere il generatore proporre al proprietario quali e quante scelte mostrare (Essenziale, Completa, Tutto), misurate sui dati veri: `docs/info-disponibili.md`.
4. Generatore di giri, anche senza rete: usa la rete dei sentieri già sul telefono e il rilievo per il dislivello.

## Cose utili già pronte

- Rete dei sentieri a 0,5 m (`mappe-2026-12-28`) e quote dal rilievo (`fetchAltitudes`, unica fonte).
- Un giro generato può diventare una traccia da seguire con la registrazione (`docs/gruppo-5-apk-nuovo.md`).

## Fatto significa

Ogni funzione provata sul telefono anche senza rete, ogni difetto corretto con la sua prova automatica, `npm run verifica` e `npm run documenti` passano, documenti aggiornati.

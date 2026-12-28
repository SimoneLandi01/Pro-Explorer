# Come si calcola il dislivello

Codice: `utils/climb.ts`, usato da GPX caricati, tracce modificate e pianificatore. Dalla 1.9.6 (27/12/2026).

1. Media delle quote su 100 m di percorso (50 prima e 50 dopo ogni punto). Partenza e arrivo restano esatti, i punti radi non si toccano.
2. Un cambio tra salita e discesa conta solo da 5 m in su.

Prima, per i GPX, si sommava ogni differenza positiva: il rumore di 1-3 m a punto gonfiava la salita.

## Verifica del 27/12/2026

21 tracce vere (cartella delle prove). Per ognuna, salita dalle quote del file e salita dalle quote del nostro rilievo a 26 m, che sono fonti diverse.

| | Prima | Ora |
|---|---|---|
| Scarto medio tra file e rilievo | 11,7% | 2,6% |
| Differenza invertendo il giro | non misurata | 0 m |

La salita mostrata scende di molto sulle tracce rumorose (per esempio 1509 → 996 m) e quasi nulla su quelle già pulite (882 → 874 m). Le due tracce con scarto maggiore (11% e 16%) sono quelle con le quote del file più pulite: lì è il rilievo a sommare salite in più, quindi vale il file.

## Limiti e cose da fare

- L'accordo tra due fonti non è una misura vera. **Da fare un altro giorno (idea del proprietario):** confronto con le attività registrate dal suo Garmin, riferimento affidabile se l'orologio ha il barometro. Se serve, ritoccare i 100 m e i 5 m.
- Nel pianificatore, i tratti sulla rete dei sentieri usano ancora salita e discesa già scritte nel file della rete (soglia 8 m, `maps-build/build-trails.mjs`). Da allineare con il lavoro sul pianificatore.
- «Pendenza max» dalla 1.9.11 si misura su almeno 200 m (`steepestStretch` in `services/trackFacts.ts`); i colori del profilo usano 100 m.
- Il file della segnalazione (1158 m contro 700 di PeakVisor) non era tra quelli di prova: da ricontrollare sul telefono.

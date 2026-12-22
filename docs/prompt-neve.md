# Prova: mappa della neve stimata (Canazei e Pordoi)

Leggi prima `CLAUDE.md`, `docs/stato-lavori.md` e `docs/stili-mappe.md` (righe sulla neve e passo 4).

## Obiettivo

Capire se possiamo stimare bene dove c'è neve, metro per metro quanto lo permettono i dati, per farne poi uno strato semitrasparente da accendere sopra Satellite, Invernale e Montagna.
Esempio del proprietario: a marzo la neve resta quasi solo sulle vecchie piste da sci. Contano zona, bosco, versante, sole e ombra.
Modello di riferimento per l'aspetto: l'app **Relief Maps**, già sul telefono (`fr.reliefmaps.app`).

**Compito già eseguito il 22/12/2026: questo file è solo storia, non va rifatto.** Risultati e stato attuale in `docs/prova-neve.md`. I divieti che seguivano valevano solo per quella prova: non modificare l'app, non pubblicare nulla, non creare servizi automatici.

## 1. Guardare Relief Maps

- Aprirla sul telefono e guardare lo strato della neve a Canazei e al Pordoi: colori, trasparenza, dettaglio, data mostrata, legenda, scelta del giorno.
- Cercare sul suo sito come calcola la neve e da quali dati. Distinguere ciò che dichiara da ciò che si deduce.
- Solo guardare: niente acquisti, prove gratuite, accessi o impostazioni cambiate. Se lo strato è a pagamento, scriverlo e andare avanti.
- Non copiare immagini, dati o codice: serve solo come idea.

## 2. Verificare i dati

Per ognuno: indirizzo che funziona davvero, dettaglio, frequenza, licenza (l'app è privata, ma usata anche da amici), costo, peso, registrazione necessaria.

- Neve dal satellite: Copernicus, 20 m, da Sentinel-2 (partire dagli appunti in `docs/stili-mappe.md`).
- Meteo passato: nevicate, temperature, sole (per esempio Open-Meteo).
- Rilievo: il nostro (`rilievo-nordest.pmtiles`, `maps-build/data/terrarium`).
- Bosco e piste: i nostri dati della mappa Montagna. Se il bosco non basta, cercare una mappa della densità degli alberi.

Se serve creare un account, fermarsi su quel dato e chiederlo al proprietario. Mai inserire password o chiavi.

## 3. Stima di prova

- Zona: un riquadro intorno a Canazei e Pordoi.
- Date passate: una di metà marzo con poca neve in basso, una di pieno inverno, una di fine aprile. Sceglierle tra i giorni con immagine satellitare quasi senza nuvole.
- Calcolo semplice, a celle di circa 20–30 m: neve caduta e sciolta secondo quota e temperatura; scioglimento corretto con sole diretto (pendenza, versante, ombra delle montagne); bosco; piste con neve battuta che dura di più.
- **La stima non deve usare l'immagine satellitare del giorno di controllo**, altrimenti il confronto non vale.
- Regolare i valori su alcune date e controllare su altre mai usate per regolare.

## 4. Confronto

- Percentuale di celle giuste (neve / non neve), escluse nuvole e bosco fitto, dove il satellite non vede bene.
- Risultati separati per quota, versante nord e sud, piste, prati. Riportare anche gli errori peggiori.
- Paragone con una regola banale: «neve sopra una certa quota». Se la stima non la batte chiaramente, dirlo.
- Obiettivo indicativo: almeno 85% di celle giuste e piste riconoscibili a marzo.
- Immagini affiancate: stima, satellite, differenze.

## Regole

- Script e dati di prova fuori dall'app, in `maps-build/neve/`. Controllare prima che la cartella sia ignorata da git; non salvare in git file pesanti.
- Un'altra chat può lavorare nella stessa cartella: non toccare file modificati da altri, non fare `stash`, `reset` o cambi di ramo.
- Solo Canazei e Pordoi nei file, mai luoghi del proprietario.
- Lo strato non dice nulla sulle valanghe: scriverlo sempre accanto alla legenda.
- Niente subagenti.

## Alla fine

Scrivere `docs/prova-neve.md`, breve e in italiano semplice:
1. la stima funziona? Numeri e immagini;
2. quali dati usare, con licenza, costo e peso;
3. proposta per l'app: aspetto, aggiornamento quotidiano (dove gira e quanto pesa sul telefono), uso senza rete;
4. cosa non è stato verificato.

Aggiornare `docs/stato-lavori.md` e chiudere con una sola domanda al proprietario: andare avanti oppure no.

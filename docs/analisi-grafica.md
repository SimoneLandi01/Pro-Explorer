# Analisi della grafica e dell'interfaccia

Fatta il 23/12/2026 su «Pro Explorer Test» 1.3.2, sul telefono (360 × 800 punti), zona Canazei e Pordoi. Confronto con Mapy sullo stesso punto. I problemi descritti sono quelli trovati quel giorno.

**Fatti il 23/12/2026 (difetti 73–78 in `docs/problemi-minori.md`):** punto 1 (dati che ingannano), punto 2 (profilo unico, soglie 10/20/30%), punto 7 (barra di scorrimento).

**Fatti il 23/12/2026 con la 1.6.0 (difetti 86–89):** punto 3 (elementi uguali, regole in `docs/regole-interazione.md`, «Aspetto uguale») e il contrasto del punto 4, con in più la scelta «Contrasto alto» nelle impostazioni. **Restano:** testi e pulsanti ancora piccoli (punto 4), schermate deboli (punto 5), colori e misure (punto 6).

## In breve

La mappa è buona e il menu Mappe nuovo è la parte più moderna. L'impressione di disordine viene dal resto: la stessa cosa è disegnata in modi diversi da schermata a schermata, i testi sono piccoli e i colori accesi sono troppi. Non serve rifare tutto: serve uniformare, prendendo il menu Mappe come modello.

## Decisioni del proprietario

- **23/12/2026: tra i due profili altimetrici preferisce quello del visualizzatore GPX.** È il modello per tutta l'app. Soglie dei colori 10/20/30%, approvate lo stesso giorno.
- **23/12/2026: vuole una stima affidabile del segnale, per operatore.** Progetto in `docs/stima-segnale.md`.
- **23/12/2026: tutti i punti si aprono con la scheda in basso**, uguale per rifugi, bivacchi, cime e sentieri. Il fumetto sopra la mappa si toglie. Nella scheda: pulsanti grandi, meteo e segnale dell'operatore scelto nel profilo.
- **23/12/2026: salita arancione e discesa azzurra** in tutta l'app.

## Problemi in ordine di importanza

### 1. Informazioni che possono ingannare (sicurezza)

| Dove | Cosa si vede | Perché è un problema | Proposta |
|---|---|---|---|
| Scheda completa di rifugi e bivacchi | «Acqua: Assente», «Stufa: Assente» | Quasi sempre il dato manca, non l'acqua: solo 87 rifugi e bivacchi su 1.853 hanno l'informazione in OpenStreetMap (`PoiDetailPanel.tsx:149` e `:156`, `App.tsx:710`) | Tre valori: «Presente», «Assente», «Non indicato» |
| Scheda sulla mappa | «4G» in verde, senza dire che è una stima | È calcolato solo dalla forma del terreno, senza dati sui ripetitori (`analysisService.ts`, `physicsFromElevations`) | Toglierlo, oppure scrivere «Segnale probabile (stima)» senza verde e senza «4G» |
| Meteo e scheda completa | Sole giallo a mezzanotte | `weatherIcons.tsx` non distingue giorno e notte | Luna nelle ore di buio |
| Meteo e scheda completa | Stessa zona, alba 07:54 e 07:42, tramonto 16:29 e 16:41 | Due calcoli diversi, entrambi chiamati «Alba» | Un solo calcolo in tutta l'app |

### 2. Profilo altimetrico: due disegni diversi

![Stessa traccia: a sinistra visualizzatore GPX, a destra pianificatore](screenshot/profili-gpx-pianificatore.png)

La traccia è la stessa. Le quote sono diverse perché quelle del GPX di prova erano inventate, mentre il pianificatore usa il rilievo: qui conta solo lo stile.

| | Visualizzatore GPX (`TrackPanel.tsx`) | Pianificatore (`RouteProfile.tsx`) |
|---|---|---|
| Colori di pendenza | verde < 6%, giallo 6–12, arancione 12–20, rosso > 20 | verde < 10%, giallo 10–20, arancione 20–30, rosso > 30 |
| Riempimento | sfumato verso il basso | pieno |
| Linea | del colore della pendenza | bianca |
| Dito sul profilo | riquadro nel grafico, linea tratteggiata, pallino | riga di testo sopra, linea continua, niente pallino |
| Dati sotto il dito | quota, km, pendenza con un decimale | km, quota, pendenza intera, tempo, tipo di sentiero e fondo |
| Riquadro e legenda | sì | no |
| Pulsante per spegnere i colori | sì | no |

**Il punto più grave sono le soglie:** una salita al 15% è arancione nel visualizzatore e gialla nel pianificatore. Lo stesso colore ha due significati.

**Proposta:** un solo componente per tutti e tre i posti (visualizzatore, barra di disegno, pannello del pianificatore), con l'aspetto del visualizzatore GPX, più tempo e tipo di sentiero sotto il dito, che oggi ha solo il pianificatore.

**Da decidere: le soglie.** Consiglio 10/20/30: sui sentieri di montagna il 12–20% è normale, e con 6/12/20 quasi tutto diventa arancione o rosso.

### 3. Altri elementi uguali disegnati in modo diverso — fatto, 1.6.0

| Elemento | Differenze trovate | Proposta |
|---|---|---|
| Scheda di un punto | Un rifugio apre un fumetto sopra la mappa, che copre la zona; un punto panoramico o una cima apre una scheda in basso con altri pulsanti | Sempre la scheda in basso, come Mapy |
| Salita | verde nel visualizzatore e nella barra di disegno, arancione nel pianificatore | Un colore solo |
| Discesa | rossa nel visualizzatore, azzurra nel pianificatore | Un colore solo; non rosso, che vuol dire pericolo |
| Tempo | «3h 14m», «3 h 41», «~3h 41m», «27 min» | Un formato: «3 h 14 min» |
| Numeri | «10.2 km/h» nel meteo, «10,2» nella scheda | Sempre la virgola |
| Pulsante di chiusura | X tonda, quadrata o senza sfondo, da 20 a 42 punti | Una X sola, da 44 |
| Maniglia dei pannelli | tre misure (`InspectedPointCard`, `MapsSheet`, `TrackPanel`) | Una sola |
| Titoli | «Mappe» normale, «PERCORSI» maiuscolo spaziato, «Filtri & Ricerca» con icona | Come «Mappe» |
| Scelte acceso/spento | Caselle grandi nel menu Mappe, pulsanti bassi nei Filtri | Come il menu Mappe |
| Parole | «Tour Planner», «+Tour», «Svuota Tour», «Inverti Giro», «Percorso», «Itinerario» | Solo «percorso» |
| Riepilogo del percorso | Mentre si disegna, km, salita, discesa e tempo compaiono sia in alto sia in basso | Solo in basso |

### 4. Leggibilità al sole e con i guanti

- **Testi piccoli:** circa 4 su 10 sono sotto i 12 punti; molti a 9 e 10, qualcuno a 8. Proposta: minimo 12, e 14 per i dati importanti.
- **Contrasto basso (fatto, 1.6.0):** le etichette grigie (Vento, Atmosfera, Acqua, Alba…) sono a 3,7–4,1; il minimo consigliato è 4,5. Il testo bianco sui pulsanti arancioni è a 3,6. Proposta: grigio più chiaro (`zinc-400` al posto di `zinc-500`) e arancione un po' più scuro.
- **Pulsanti piccoli** (minimo consigliato 44, con i guanti meglio 48):
  - scheda del rifugio: X da 20, pulsanti alti 28–32;
  - tappe del pianificatore: frecce e X da 20, una attaccata all'altra;
  - elenco delle tracce: occhio, grafico e cestino da 27–28;
  - barra in alto: 40.

### 5. Schermate deboli

- **Scheda completa del punto: la più confusa (fatta, 1.9.27).** Riquadri dentro riquadri dentro riquadri, una decina di colori, testi che escono dal riquadro («Stufa/Riscaldamento», «Fine crepuscolo»), frase vuota «Punto di interesse.», previsioni orarie con metà riquadro vuoto. Proposta: nome, quota e azioni in alto; poi meteo, acqua vicina, note. Un solo livello di riquadri.
- **Meteo (fatto, 1.9.28):** ordinato, ma non dice per quale posto vale («Meteo Area»), e ha sigle e inglese: «Dew Point», «AQI», «UV Index», «0% Cop.», «Prob.».
- **Lista:** all'inizio è vuota, perché mostra solo i tipi scelti nei Filtri. Proposta: mostrare subito i punti più vicini. **Fatto con la 1.9.29.**
- **Ricerca «rifugio»:** propone posti chiamati solo «Rifugio» a oltre 50 km, non i rifugi vicini. Proposta: una parola generica vale come categoria. **Fatto con la 1.9.30.**
- **Filtri:** due pulsanti a tutta larghezza, tre voci chiuse e l'esportazione GPX, che non è un filtro. **Fatto con la 1.9.31.**

### 6. Troppi colori e misure

Nel codice ci sono circa 20 misure di testo, 8 tipi di angolo tondo e una decina di colori accesi (arancione, verde, azzurro, blu, giallo, rosso, viola…). Proposta, una regola per colore:

- **arancione:** scelto, o azione principale;
- **verde:** percorso;
- **rosso:** solo pericolo e SOS;
- **blu:** acqua, neve, meteo;
- tutto il resto grigio e bianco.

E poi 5 misure di testo (12, 14, 16, 20, 28), 3 angoli (pulsanti, riquadri, pannelli), carattere da macchina da scrivere solo per le coordinate.

### 7. Barra di scorrimento che esce dai bordi (segnalato dal proprietario, 23/12/2026)

Scheda con il bollettino valanghe: la barra a destra resta dritta e spunta fuori dagli angoli tondi, sopra e sotto. Riprodotto: menu Mappe → «Bollettino e pendio al centro mappa».
**Causa:** scorre lo stesso riquadro che ha gli angoli tondi (`InspectedPointCard.tsx`, `rounded-2xl` insieme a `overflow-y-auto`). Stesso schema in `SosSheet.tsx` e nel menu Percorsi (`App.tsx:5172`), da controllare.
**Proposta:** riquadro esterno tondo e fermo, contenuto che scorre dentro. Difetto 73.

## Confronto con Mapy

| | Mapy | Pro Explorer |
|---|---|---|
| Pulsanti sulla mappa | 6, chiari, tondi | 13, scuri, quadrati |
| Scheda di un rifugio | in basso, nome e 4 azioni, la mappa resta libera | fumetto sulla mappa |
| Colore acceso | uno (verde) | molti |
| Menu delle mappe | miniature e due voci | miniature e tutte le scelte: più completo e chiaro |

Da non copiare: Mapy nasconde molte funzioni nei sottomenu. In montagna SOS, meteo e livelli a un tocco sono un vantaggio.

## Cosa funziona già

- Mappa leggibile, con icone discrete e nomi chiari.
- Menu Mappe: miniature vere, caselle grandi, titoli semplici, contrasto sempre sufficiente.
- Pagina Profilo e impostazioni: ordinata, voci spiegate.
- Bollettino valanghe: grado e quota si capiscono subito.
- SOS sempre visibile e riconoscibile.

## Ordine di lavoro proposto

1. Informazioni che ingannano (acqua, segnale, icone di notte, alba) e barra di scorrimento: poco lavoro, molto valore.
2. Profilo altimetrico unico, con l'aspetto del visualizzatore GPX.
3. Regole comuni: colori, misure, X, maniglia, titoli, formati di tempo e numeri.
4. Scheda del punto sempre in basso, poi scheda completa ridisegnata.
5. Pianificatore: un solo riepilogo, tappe con pulsanti più grandi.
6. Meteo, Lista, Filtri.

## Cosa non è stato controllato

- **SOS:** non fotografato, per non vedere la posizione del proprietario.
- Sottopagine delle impostazioni, scheda delle webcam, Lista con dei punti dentro, analisi completa della traccia.
- Leggibilità vera al sole e con i guanti: i numeri sopra sono misure, serve una prova fuori.

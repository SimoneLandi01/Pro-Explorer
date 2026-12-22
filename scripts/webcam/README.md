# Webcam

`elenco.py` legge gli elenchi pubblici, prova ogni webcam e scrive `uscita/webcam.json`. Ogni giorno, in tarda mattina (di notte molte foto sono nere), lo fa GitHub (`.github/workflows/webcam.yml`) e pubblica il file nella release `webcam`; subito, a mano: `node scripts/neve/avvia.mjs webcam`. Sul computer: `python scripts/webcam/elenco.py` (librerie di `scripts/neve/requirements.txt`, circa un minuto e mezzo).

| Fonte | Cosa dà | Foto nell'app |
|---|---|---|
| Meteotrentino | stazioni in quota, CC BY 4.0 | sì (ora scritta nella foto) |
| ARPAV, webcam proprie | fondovalle veneto, CC BY 4.0 | sì |
| ARPAV, elenco di webcam di altri | montagna veneta | sì se c'è l'immagine diretta e il sito non lo vieta |
| foto-webcam.eu | Alto Adige, Austria | sì: permesso se il tocco sulla foto apre la loro pagina |
| Open Data Hub Alto Adige (CC0) | Dolomiti Superski, IDM | sì, tranne feratel e Panomax |
| Provincia di Trento, strade (Trilogis) | passi trentini | sì (diritti riservati, nessun divieto esplicito trovato) |
| ARPA FVG – OSMER | confine con il Friuli | sì (ora scritta nella foto) |
| Panomax, feratel, SkylineWebcams | piste e panorami | no: vietano il riuso, si apre il loro sito |

Escluse: Windy (serve un account), OpenStreetMap (link spesso morti), autostrade, pianura.

ARPAV e Meteotrentino non rispondono ai computer di GitHub: lì si usa `riserva.json`, l'elenco provato da casa. Ogni tanto (inizio stagione, o se molte non rispondono) va rifatto con `python scripts/webcam/elenco.py --riserva` e messo in git. Le webcam di riserva che GitHub non riesce a provare restano in elenco: l'app mostra comunque l'ora della foto o dice che non risponde.

Certificati: `vit.trilogis.it` usa la radice Sectigo R46, che Android 13 e precedenti non hanno. L'app di prova la porta con sé (`android/app/src/main/res/raw/sectigo_r46.pem`, impronta SHA-256 uguale a quella di Android 14) e la usa solo per quel sito. **L'APK pubblicato (1.1.6) non ce l'ha: prima di dare le webcam all'app vera serve un APK nuovo.** Senza, la foto falliva finché un altro sito non forniva quel certificato. Il 22/12/2026 gli altri siti erano a posto, tranne fassaweb.net (in `SOLO_PAGINA`).

Regole: solo `https` (Android blocca `http`); fuori chi non risponde, dà un'immagine vuota o più vecchia di 48 ore; fuori chi dà la stessa identica immagine da oltre 20 ore (`uscita/stato.json` conserva le impronte). `SOLO_PAGINA` elenca i siti che vietano di mostrare le immagini, `DATA_DELLA_COPIA` quelli dove la data del file non è quella dello scatto. Se una fonte non risponde o dà un elenco vuoto si riprovano le sue webcam già note (riserva o elenco di ieri). Sotto 150 webcam, o sotto il 60% di ieri, non si pubblica e il flusso va in errore: resta l'elenco vecchio.

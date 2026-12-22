# Webcam

`elenco.py` legge gli elenchi pubblici, prova ogni webcam e scrive `uscita/webcam.json`. Ogni notte lo fa GitHub (`.github/workflows/webcam.yml`) e pubblica il file nella release `webcam`; subito, a mano: `node scripts/neve/avvia.mjs webcam`. Sul computer: `python scripts/webcam/elenco.py` (librerie di `scripts/neve/requirements.txt`, circa un minuto e mezzo).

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

Regole: solo `https` (Android blocca `http`); fuori chi non risponde, dà un'immagine vuota o più vecchia di 48 ore; fuori chi dà la stessa identica immagine da oltre 20 ore (`uscita/stato.json` conserva le impronte). `SOLO_PAGINA` elenca i siti che vietano di mostrare le immagini, `DATA_DELLA_COPIA` quelli dove la data del file non è quella dello scatto. Se una fonte non risponde si va avanti con le altre; sotto 150 webcam o 4 fonti non si pubblica.

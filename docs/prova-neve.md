# Prova: neve stimata a Canazei e Pordoi

Fatta il 22 dicembre 2026. Le sezioni 1-5 sono la prima prova (storia). **Stato attuale: sezione 8.** La neve è calcolata ogni notte da GitHub (da ottobre a maggio) e pubblicata nella release `neve`, ma si vede solo in «Pro Explorer Test»: l'app vera non ce l'ha ancora.
Gli script della neve in uso sono in `scripts/neve/` (in git). In `maps-build/neve/` (ignorata da git) restano script, dati e immagini della prima prova e, ancora in uso, gli itinerari di scialpinismo: `scialp_scarica.cjs` e `scialp.py`. Il risultato va copiato in `components/dati/scialp.json` (vedi il `LEGGIMI.md` lì accanto).

## 1. La stima funziona?

**Sì, ma solo unendo tre cose:** il calcolo dal meteo, la «memoria» di ogni punto (quanto spesso lì c'era neve negli inverni passati) e l'ultima foto satellitare dei giorni precedenti. Il calcolo dal meteo da solo batte di poco la regola banale.

Zona di 128 km², celle di 20 m, da 1375 a 3280 m. Valori regolati sugli inverni 2022, 2024 e 2025. Controllo su 21 date degli inverni 2021, 2023 e 2026, mai usate per regolare. La foto del giorno controllato non entra mai nella stima. Bosco e nuvole sono esclusi.

| Metodo | Celle giuste | Riuscita equilibrata* | Data peggiore | Date sotto 85% |
|---|---|---|---|---|
| Neve sopra la quota tipica del periodo | 78% | 54% | 39% | 15 su 21 |
| Neve sopra la quota migliore, scelta conoscendo la risposta | 81% | 54% | 65% | 12 su 21 |
| Solo calcolo da meteo, sole e versante | 82% | 64% | 71% | 14 su 21 |
| Ultima foto satellitare, senza calcolo | 89% | 79% | 69% | 5 su 21 |
| Calcolo + memoria, senza foto dell'inverno in corso | 90% | 79% | 84% | 3 su 21 |
| **Tutto insieme** | **92%** | **83%** | 80% | **1 su 21** |

*Media fra le celle con neve e quelle senza. Serve perché in inverno c'è neve quasi ovunque: dire «sempre neve» sembra già giusto, ma qui vale 50%.

Le tre date richieste (stima completa): 22/01/2026 **97%**, 20/03/2026 **90%**, 23/04/2021 **92%**.
Immagini: `maps-build/neve/immagini/confronto.jpg`.

### Per tipo di terreno (stima completa: giuste / equilibrata)

| Zona | Risultato | Zona | Risultato |
|---|---|---|---|
| sotto 1700 m | 91 / 81 | versante nord | 94 / 81 |
| 1700–2100 m | 93 / 85 | versante sud | 88 / 82 |
| 2100–2500 m | 93 / 81 | prati | 94 / 80 |
| sopra 2500 m | 92 / 83 | piste | 98 / 80 |

### Piste a marzo

Si riconoscono quando intorno la neve manca. Sotto 1900 m, percentuale con neve:

| Data | Piste: satellite / stima | Terreno vicino: satellite / stima |
|---|---|---|
| 08/03/2026 | 95 / 99 | 64 / 52 |
| 20/03/2026 | 94 / 94 | 69 / 41 |
| 28/03/2026 | 95 / 94 | 65 / 69 |

### Errori peggiori

- **Subito dopo una nevicata:** il 27/01/2026 solo 80%. C'era neve quasi ovunque e la stima ne lasciava scoperta troppa.
- **Fine stagione sulle piste:** la neve dura troppo. Il 27/04/2026 il satellite la vede sul 66% delle piste basse, la stima sul 92% (giornata con molte nuvole, fuori dalle 21).
- **Neve mancata vicino alle piste** il 20/03/2026: 41% invece di 69%.
- **Versanti sud:** la zona più debole, 88%.

## 2. Quali dati usare

| Dato | Dettaglio e frequenza | Licenza e costo | Account | Peso |
|---|---|---|---|---|
| **Sentinel-2** (copia pubblica su AWS, `earth-search.aws.element84.com/v1`) | 10–20 m; qui 63 date utili in 6 inverni | libera e gratuita, citare «Copernicus Sentinel data» | no | circa 2 MB per data in questa zona |
| **Open-Meteo** (`archive-api.open-meteo.com`) | un solo punto della sua griglia copre tutta la zona; ogni ora | gratis per uso non commerciale, CC BY 4.0, 10.000 richieste al giorno | no | 1,2 MB per inverno |
| **Bosco ESA WorldCover 2021** (AWS) | 10 m, fisso | CC BY 4.0, da ricontrollare prima dell'uso | no | pochi KB |
| **Rilievo e piste** | nostri | già in uso | no | già presenti |
| Copernicus neve già pronta (FSC, 20 m) | giornaliera quando non ci sono nuvole | regole Copernicus Land | **sì** | non provato |

- **Sentinel-2 si può usare?** Sì, ed è la base di questa prova. Il sito Copernicus Data Space offre le stesse immagini, ma per scaricarle chiede un account. La copia su AWS no.
- Il vecchio indirizzo della neve pronta (`cryo.land.copernicus.eu/wms/FSC`) risponde ancora 403. Non serve: la neve si ricava dalle immagini.
- Il satellite non vede sotto le nuvole: nelle prove l'ultima foto utile aveva da 2 a 50 giorni. Per questo serve il calcolo.
- Sotto il bosco fitto il satellite non vede bene: lì la stima non è controllata.

## 3. Relief Maps

- **SnowAI (visto a Canazei):** neve bianca, quasi coprente, sopra la foto estiva. Bordi sfumati, macchie grandi, bosco scoperto. In basso c'è la data: il 22/12/2026 diceva «Last snowAI update: 05/12/2026», cioè 17 giorni prima. Non ho visto legenda né scelta del giorno.
- **Depth (altezza):** colori semitrasparenti, legenda da 1 a 500 cm, cursore di 7 giorni. A Canazei si vedono grossi riquadri: il dato di partenza sembra poco dettagliato.
- **Sentinel 2 «Live»** e l'analisi dei pendii sono a pagamento (PRO): non aperti.
- **Dichiarato** sul sito: «la nostra IA analizza i dati satellitari». **Dedotto:** probabilmente Sentinel-2, che l'app offre come mappa, senza calcolo per i giorni dopo la foto.

## 4. Proposta per l'app

- **Aspetto:** un interruttore «Neve stimata» su Satellite, Invernale e Montagna. Bianco-azzurro semitrasparente, più leggero dove la stima è incerta, bosco tratteggiato o vuoto.
- **Sempre visibili:** data della stima, data dell'ultima foto usata e la scritta «Stima. Non dice nulla sulle valanghe».
- **Aggiornamento:** una volta al giorno, fuori dal telefono (per esempio GitHub Actions). Legge il meteo, aggiunge la foto nuova se c'è e pubblica un file. Il calcolo di un inverno qui dura pochi secondi.
- **Peso:** 25 KB al giorno per 128 km². In proporzione, circa 6 MB al giorno per Trentino, Alto Adige e Veneto; meno togliendo la pianura. È una stima da misurare.
- **Senza rete:** resta sul telefono l'ultimo file, con la sua data. Dopo alcuni giorni avviso «dato vecchio».
- **Primo passo consigliato:** ripetere il controllo in 2 o 3 altre zone prima di toccare l'app.

## 5. Non verificato

- Altre zone: controllate Asiago e Campiglio (sezione 6). Il resto della zona no.
- Il bosco e i giorni nuvolosi: il controllo usa solo giornate quasi serene.
- Osservazioni a terra: il metro è il satellite, che sbaglia in ombra e sulle rocce.
- L'altezza della neve: la stima dice solo neve sì o no.
- L'idea di aggiungere memoria e foto precedenti è nata dopo aver visto i primi risultati del solo calcolo. I valori non sono stati ritoccati sulle date di controllo, ma serve una conferma su dati nuovi.
- L'uso in tempo reale: ritardo del meteo recente e delle foto nuove, servizio quotidiano, peso reale e fluidità sul telefono.

## 6. Versione su tutta la zona, nell'app di prova (22/12/2026)

**Decisione del proprietario:** niente storico degli inverni. Serve solo la neve più recente, da guardare il giorno prima o il giorno stesso dell'uscita, come mappa vera con zoom e 3D.

- **Area:** montagne di Trentino, Alto Adige e Veneto, tasselli zoom 7–13 (circa 28 MB). Foto Sentinel-2 a colori: allora zoom 7–12 (circa 9 MB), ora fino a zoom 14 (sezione 8, circa 172 MB, si legge a pezzi dalla rete).
- **Dati usati:** meteo dal 15/09/2026 a oggi e 14 foto Sentinel-2. La stima è del 22/12, le foto entrate nel calcolo vanno dal 05/12 al 16/12.
- **Precisione del metodo senza storico**, misurata su inverni passati: Canazei 91%, Asiago 91%, Campiglio 95%. Regola della quota tipica: 78%, 83%, 90%. La mappa di oggi su tutta la zona non è stata controllata a parte.
- **Aggiornamento:** automatico ogni notte su GitHub, da ottobre a maggio (sezione 8). Per farlo partire subito: `node scripts/neve/avvia.mjs`. Il vecchio `maps-build/neve/aggiorna.sh` non serve più.
- **Script** (non in git): `reg_foto.py`, `reg_meteo.py`, `reg_calcola.py`, `reg_tasselli.py`, `reg_mosaico.py`.

## 7. Itinerari di scialpinismo (22/12/2026)

- **Skida, solo guardata:** itinerari colorati per difficoltà, scheda con nome, ore, salita e lunghezza. I dettagli sono a pagamento: non aperti. Tracciati suoi, non copiati.
- **I nostri:** 308 itinerari (461 tratti). Fonti: Camptocamp (licenza CC BY-SA e ODbL, va sempre citato) e OpenStreetMap. Script `scialp_scarica.cjs` e `scialp.py`.
- **Salita o discesa** si ricava dal nostro rilievo: linea piena = salita, di solito anche discesa; tratteggiata = solo discesa; frecce = verso.
- **Limiti:** 117 itinerari senza difficoltà indicata; Camptocamp ha 927 itinerari in zona ma solo 144 con la traccia. Verso e dislivello sono calcolati, non controllati uno per uno.

## 8. Aspetto come Relief Maps e aggiornamento automatico (22/12/2026)

**Confronto fatto dal proprietario** sulla stessa zona nelle due app: la stima era giusta quasi quanto quella di Relief, ma sembrava peggiore perché era un velo bianco uniforme. Copriva anche il bosco e nascondeva le forme.

**Come si disegna ora** (`services/snowPaint.ts`, sul telefono, in un worker):
- I dati della neve non hanno più un colore: ogni tassello contiene neve (rosso, 8 livelli) e bosco (verde, 4 livelli).
- La foto satellitare estiva dà i dettagli del terreno, il rilievo dà sole e ombra (sole basso da sud-sud-ovest).
- Dove la mappa ESA segna bosco restano gli alberi, tranne le radure chiare. Il bosco **non** si ricava dalla foto: un versante nero d'ombra le somiglia troppo e venivano macchie.
- Oltre circa 45 gradi di pendenza resta la roccia. È una scelta di disegno: la neve sulle pareti non è misurata.
- Nei versanti che nella foto sono neri d'ombra si vedono solo le forme del rilievo (25 m), quindi lì la neve è più liscia che su Relief.
- Sulla mappa chiara «Neve» resta il velo azzurro.

**Foto Sentinel-2:** prima era ridotta a 40 m, ora è a 10 m (zoom 14), che è il massimo del satellite. Da vicino resta meno nitida del satellite normale. In ogni punto vince la foto serena più nuova. Foto e neve disegnata non si accendono insieme: la neve coprirebbe la foto vera.

**Aggiornamento automatico:** `.github/workflows/neve.yml` esegue `scripts/neve/oggi.py` ogni notte da ottobre a maggio e pubblica nella release `neve` (mai «latest»). L'app legge solo i pezzi che servono e li tiene in memoria; con un bottone salva tutta la neve per l'uso senza rete. Dopo due giorni senza stima nuova compare un avviso. Dettagli in `scripts/neve/README.md`.

**Errore trovato:** il primo riordino degli script usava `regolato-3.json` (errore 0,203) invece dei valori migliori, `regolato-1.json` (0,195), che erano quelli della prova. Il confronto cella per cella ha mostrato fino al 54% di celle diverse; con i valori giusti lo 0%.

## 9. Avviso se GitHub sospende il calcolo (richiesta del proprietario, fatto il 22/12/2026, dalla 1.3.1)

- **Quando può succedere:** GitHub sospende i lavori programmati dopo 60 giorni senza attività nel repository (vale anche per il flusso «Webcam», che l'avviso non controlla). Il caso più probabile è l'estate: a ottobre il calcolo potrebbe non ripartire.
- **Come funziona** (`services/snowStatus.ts`): da ottobre a maggio, se l'indice appena letto dalla rete ha una stima più vecchia di due giorni, l'app chiede a GitHub lo stato del flusso, al massimo una volta al giorno e senza chiave.
  - `disabled_inactivity`: «GitHub ha sospeso il calcolo della neve.»
  - Altro stato: «Il calcolo della neve non si aggiorna da N giorni.» Dal 1 al 3 ottobre si aspetta che riparta.
  - Senza rete o senza risposta: resta solo «Stima di N giorni fa».
- **Dove si vede:** nel menu Mappe sotto «Neve stimata», con un pulsante che apre la pagina Actions; sulla mappa una volta al giorno con la neve accesa, una volta per stagione con la neve spenta.
- **Per riattivarlo:** pagina Actions, flusso «Neve di oggi», «Enable workflow». Serve l'accesso a GitHub del proprietario.
- **Prove:** `tests/avvisoNeve.test.ts` e scenario `avviso-neve`, con le risposte di GitHub simulate.

# Informazioni disponibili per ogni cosa

Richiesta del proprietario (30/12/2026): «vorrei che mi proponessi più spesso quali e quante info recuperare, per ogni cosa. Così posso decidere quante info avere per ogni cosa nell'app».

E poi: «intendo anche per meteo o qualsiasi cosa. Se per una funzione, impostazione, dato, possiamo avere tante info, vorrei decidere quante usarne, per rendere l'app completa dove più necessario».

## Come proporle

Vale per tutto: punti, meteo, tracce, funzioni, impostazioni, dati. Quando un lavoro ne tocca uno, prima di scrivere codice:

1. guardare nei dati veri quali informazioni esistono e in quanti casi, non andare a memoria;
2. dividerle in tre misure: **Essenziale**, **Completa**, **Tutto**, con una consigliata;
3. dire da dove arrivano e che cosa costano;
4. decide il proprietario; la scelta si scrive qui.

Sulla mappa restano simboli piccoli e pochi: le informazioni in più vanno nella scheda. Una riga si mostra solo se il dato c'è.

## Misura del 30/12/2026

Percentuali: quanti elementi hanno quel dato in OpenStreetMap. Rifugi, bivacchi e acqua: archivio dell'app (`public/data/poi-nordest.json`), tranne le voci con *, contate come tutto il resto nel file del Nord-Est (`maps-build/data/nord-est-latest.osm.pbf`). Se i singoli dati siano giusti non è stato controllato.

**Costo:** A = solo aggiornamento dell'app · M = mappa Montagna nuova (circa 345 MB, serve il via libera) · C = calcolo nostro, da provare.

| Cosa | Già mostrato, se il dato c'è | Si può aggiungere | Costo |
|---|---|---|---|
| Rifugi e bivacchi (1.902) | **misura «Completa» dalla 1.9.35**: quota, posti letto, telefono, orari, email, acqua, stufa, locale invernale, prenotazione, costo, accesso, materassi, doccia, gestione, sito, materiale | internet, sedia a rotelle, cucina, posti all'aperto, codice (misura «Tutto») | A |
| Rubinetti (14.812), vasche (1.764) e sorgenti (2.306) | **misura «Completa» dalla 1.9.36**: tipo, potabile / non potabile / non si sa | borraccia 14%*, fontana stagionale 7%*, sorgente che va in secca 7%* | A |
| Cime (11.758) | nome, quota | croce 6%, libro di vetta 3%, Wikipedia 6% (M); quanto si alza sulle vicine e cime che si vedono (C) | M, C |
| Sentieri numerati (11.584 percorsi) | segnavia, numero, difficoltà, km, salita, discesa, tempo, profilo | chi lo cura 55%, da dove a dove 50%, sito 32%, giro ad anello 16% | M |
| Ferrate (988 tratti) | grado, numero | difficoltà a piedi 66%, fune di sicurezza 16% | M |
| Impianti (1.095) | tipo, posti, durata, portata, bici, orari | cupola 24%, sedili riscaldati 23% | M |
| Piste (4.411) | difficoltà | numero 36%, battuta 30%, illuminata 21% | M |
| Parcheggi (91.774) | nome, orari | accesso 39%, a pagamento o gratis 30%, fondo 20%, posti 11% | M |
| Falesie (1.626) | nome, sito | gradi 22%, tipo di roccia 7%, tiri 6%, lunghezza 5% | M |
| Ristoro (35.540) | orari, telefono, sito | tipo di cucina 32%, posti all'aperto 21%, sedia a rotelle 12% | M |
| Campeggi (562) | orari, telefono, sito | tende 81%, a pagamento 52%, cani 48%, doccia 40% | M |
| Bagni (3.002) | nome, orari | a pagamento 48%, sedia a rotelle 41% | M |
| Fermate del bus (39.630) | nome | gestore 61%, pensilina 54%, linee 18%; gli orari dei bus non sono in questi dati | M |

**Non tra i tipi di punto della mappa:** defibrillatori (2.700), piazzole per elicottero (756), basi del soccorso alpino (54), trincee e fortificazioni (4.081). Costo M.

## Prima proposta: rifugi e bivacchi

| Misura | Informazioni |
|---|---|
| Essenziale | com'è oggi + telefono da toccare per chiamare + orari o stagione |
| **Completa (consigliata)** | + locale invernale, prenotazione, email, a pagamento, materassi, doccia |
| Tutto | + internet, sedia a rotelle, cucina, posti all'aperto, codice del rifugio |

Consigliata la «Completa»: sono le cose che servono per decidere se dormirci. «Tutto» allunga la scheda con dati presenti in pochi casi. Per la «Completa» va riscaricato l'archivio dei punti, ma basta un aggiornamento dell'app. Gli orari di OpenStreetMap possono essere vecchi: accanto va la data dei dati, e il telefono serve proprio a verificare.

## Scelte del proprietario

- 30/12/2026, rifugi e bivacchi: **Completa**. Fatta con la 1.9.35. Nell'archivio del 30/12/2026, su 1.902: telefono 540, posti letto 382, email 341, orari 161, costo 156, doccia 127, prenotazione 115, materassi 90, locale invernale 74, accesso limitato 38. Prezzo (5 casi) e orari invernali (nessuno) lasciati fuori. Codice: `utils/contacts.ts`, `HUT_FACTS` in `utils/mapPoint.ts`. Prove: `tests/schedaCompleta.test.tsx`, scenario `rifugio-info`.
- 30/12/2026, dati durante la registrazione: **Tutto**; notifica a schermo bloccato: **Completa** (`docs/gruppo-5-apk-nuovo.md`).

## Acqua: com'è fatta (1.9.36)

Scelta del proprietario (30/12/2026): misura **Completa**, con il vincolo «le mappe cambiano, ma i dati sono gli stessi, non ci devono essere differenze».

- Un solo posto decide il tipo: `utils/water.ts` (`waterKindOf`), con le regole di `maps-build/montagna.yml`: `drinking` rubinetto, `fountain` vasca, `spring` sorgente. Simboli piccoli, segnaposto, Lista, ricerca, scheda, profilo e GPX usano quello.
- Toccare l'acqua sulla mappa apre il punto dell'archivio (`poiIdOf`), quindi la stessa scheda dei Filtri.
- Scheda: «Potabile», «Non potabile», «Non si sa se è potabile». Filtro «Fontane e sorgenti: solo potabili» (`filterDrinkable`).
- Archivio del 30/12/2026: 27.478 punti, con 1.764 vasche (309 potabili, 155 no, 1.300 non si sa).

Da fare con la prossima mappa Montagna (serve il via libera del proprietario):
- 36 rubinetti con scritto «non potabile» hanno ancora il simbolo del rubinetto sulla mappa; la scheda che si apre dice «Non potabile»;
- 745 vasche disegnate in OpenStreetMap come area mancano sia dalla mappa sia dall'archivio: aggiungerle a tutti e due insieme;
- la mappa esclude i punti con accesso privato o vietato, l'archivio no.

Misura «Tutto», non scelta: fontana stagionale, borraccia, acqua da bollire.

## Pianificatore e giri ad anello (misurato il 30/12/2026)

Tre misure e dati in `docs/studio-pianificatore.md`. **Scelta del proprietario (30/12/2026): Tutto.**

## Da misurare e proporre

Meteo (scheda), tracce GPX, neve e valanghe, segnale del telefono, impostazioni: non ancora guardati con questo metodo.

## Avvisi meteo: quante volte suonerebbero (misurato il 30/12/2026)

Un anno di previsioni vere di Open-Meteo, dal 1/12/2025 al 30/11/2026. «Volte» conta una sola volta i giorni di fila.

| Pericolo | Passo Pordoi (2257 m) | Canazei (1463 m) |
|---|---|---|
| Temporale | 27 volte (44 giorni) | 29 volte (44 giorni) |
| Pioggia forte, 10 mm in 3 ore | 13 | 15 |
| Pioggia molto forte, 20 mm in 3 ore | 2 | 7 |
| Neve, 10 cm in un giorno | 3 | 0 |
| Neve, 20 cm in un giorno | 0 | 0 |
| Raffiche da 60 km/h | 7 | 0 |
| Raffiche da 70 km/h | 2 | 0 |
| Sotto zero, ogni volta | 187 giorni | 157 giorni |
| Primo gelo dopo tre notti senza | 5 | 8 |
| Pioggia che gela | 3 | 1 |
| Freddo percepito sotto −15° | 10 | 6 |
| Nebbia, almeno 3 ore sotto 200 m | 14 | 1 |

**Scelta del proprietario (30/12/2026): Tutto, configurabile.** Ogni pericolo ha il suo interruttore.

Il gelo va avvisato solo quando arriva dopo giorni senza: in quota si va sotto zero metà dell'anno.

## Bagni e altri servizi nella ricerca (richiesta 49, misura del 30/12/2026)

Oggi i bagni sono solo disegnati sulla mappa Montagna: non hanno nome e la ricerca non li conosce. Contati in OpenStreetMap nel riquadro dell'archivio dei punti; costo A (solo aggiornamento dell'app). Dei 3.068 bagni, 2.558 sono aperti a tutti: 54% dice se si paga, 43% se è accessibile in sedia a rotelle, 28% l'accesso, 6% gli orari, 2% ha un nome.

| Misura | Cosa si potrebbe cercare |
|---|---|
| Essenziale | bagni, con distanza e «gratis» o «a pagamento» se si sa |
| **Completa (consigliata)** | anche farmacie (2.423), bancomat e banche (4.415), alimentari (5.114), stazioni dei treni (376), funivie (3.406 stazioni), uffici turistici (581), defibrillatori (2.064) |
| Tutto | anche fermate dell'autobus (32.446), benzinai (3.626), ricarica auto (2.781), ospedali (368), negozi di sport (898) |

Ogni categoria con la sua icona, la stessa sulla mappa, nella ricerca e nella scheda. **Scelta del proprietario (31/12/2026): Tutto.**

Fatto con la 1.14.0. Elenco dentro l'app: `public/data/servizi-nordest.json` (3,3 MB, si carica solo cercando un servizio), rifatto con `node scripts/build-servizi.mjs` (18 secondi) dall'estratto di OpenStreetMap. Restano fuori i posti chiusi al pubblico e i doppioni, quindi i numeri sono quasi tutti più bassi di quelli della tabella (gli alimentari di più: ci sono anche panifici, macellerie e vendita in fattoria). L'estratto copre il Nord-est italiano: oltre il confine con l'Austria e in Lombardia non c'è niente. Contati: bagni 2.106, farmacie 2.125, banche 3.625, alimentari 8.120, treni 419, fermate 18.192, defibrillatori 1.705, benzinai 3.019, ricariche 1.722, ospedali 307, negozi di sport 582. Funivie e uffici turistici si cercavano già per nome: ora anche per categoria. «Gratis» si scrive solo se i dati lo dicono.

**Dal 31/12/2026 (1.17.0) cercare una categoria è come cercare la sua icona** (parole del proprietario). La mappa disegna molti posti senza nome che la ricerca non conosceva: dei parcheggi il 95%. Ora ogni icona della mappa Montagna ha la sua parola (prova: `tests/cercaIcona.test.ts`). Tre elenchi, caricati solo quando servono e rifatti con lo stesso script:

- `servizi-nordest.json` (3,8 MB): i servizi di prima, più i posti senza nome delle categorie che si cercavano già per nome (tavoli da picnic 5.272, ricoveri 2.151, chiese 3.304, grotte 753, impianti 637, ristoranti 514, bar 934, alberghi 534, campeggi 36);
- `parcheggi-nordest.json` (3,0 MB): 57.494 parcheggi, con gratis o a pagamento, posti e durata massima quando i dati li dicono;
- `icone-nordest.json` (3,7 MB): panchine 31.863, cartelli dei sentieri 23.130, croci e capitelli 10.121, bacheche 7.114, caffè 5.018, antenne 3.609, falesie 1.069, telefoni di emergenza 392, decolli 21.

Confronto con la mappa sulle Dolomiti: dei 10.467 parcheggi disegnati ne mancano 21 nell'elenco; tavoli, ricoveri, chiese e grotte quasi tutti; di 1.029 stazioni di impianti ne mancano 76, causa non cercata.

**Mappa visibile** (`services/kindPlaces.ts`, scelta del proprietario): le parole generiche mostrano i posti della mappa che si guarda, non i più vicini a sé. Spostando la mappa si aggiornano. Se sono più di 336 ne resta uno per casella dello schermo, e avvicinando compaiono gli altri. Se in vista non c'è niente si va dal più vicino. Le distanze partono da sé se si è nella mappa visibile, altrimenti dal suo centro.

## Più giorni di meteo (richiesta 51, misura del 30/12/2026)

La scheda Meteo scarica 3 giorni e mostra le prossime 24 ore. Open-Meteo ne dà fino a 16, gratis; per quattro dati all'ora la risposta passa da 3 KB (3 giorni) a 6 (7 giorni) e 14 (16 giorni).

| Misura | Cosa si vedrebbe |
|---|---|
| Essenziale | 7 giorni in una riga ciascuno: tempo, minima e massima, pioggia |
| **Completa (consigliata)** | 7 giorni; toccandone uno si apre ora per ora con vento, zero termico e neve. Dal quinto giorno la scritta «meno sicuro» |
| Tutto | 16 giorni, con gli ultimi solo come tendenza |

**Scelta del proprietario (31/12/2026): 7 giorni**, cioè la misura Completa.

## Bollettino valanghe (richiesta 63, misura del 31/12/2026)

Oggi il bollettino si vede in due posti: il livello colorato nel menu Mappe e un riquadro lungo dentro la scheda allargata di un punto sulla mappa. Manca nel Meteo e nella scheda completa.

Dati ufficiali delle cinque regioni (`static.avalanche.report`, in italiano, 59 KB in tutto), guardati nei bollettini del 31/12/2026: grado per quota, problemi con quote ed esposizioni, frase principale, testo sulle valanghe (500–1.100 caratteri) e tendenza ci sono in tutte e cinque; il testo sul manto nevoso in 11 bollettini su 12. L'andamento dei sette giorni prima c'è solo per Trentino e Alto Adige; per le altre si può ricostruire dai file dei giorni passati, che restano in rete (provato fino a febbraio 2026). I consigli di comportamento non ci sono in nessuna.

PeakVisor: regioni colorate con l'icona del grado, riassunto corto quando si apre un punto, pagina del bollettino con validità, grado per quota, rosa delle esposizioni e problemi.

Dove metterlo, proposta: **una pagina sola**, aperta da tre posti: una riga nel Meteo, una riga con il grado nella scheda di ogni punto (al posto del riquadro lungo), il tocco sulla zona colorata della mappa. Le righe compaiono solo dove c'è un bollettino in vigore, quindi in estate niente.

| Misura | Cosa si vedrebbe |
|---|---|
| Essenziale | grado per quota, validità, frase principale, problemi con rosa delle esposizioni |
| **Completa (consigliata)** | anche oggi e domani, tendenza, testi completi, altre zone da scegliere, e per un punto se la sua quota ed esposizione sono tra quelle critiche. Senza rete resta l'ultimo salvato, con la data |
| Tutto | anche andamento degli ultimi sette giorni, bollettino lungo un percorso (tratti nelle quote ed esposizioni critiche) nel pianificatore, notifica al mattino se il grado cambia |

**Scelta: Tutto (31/12/2026). Fatto con la 1.15.0 e l'APK 1.1.12.**

- Pagina: `components/AvalanchePage.tsx`. Si apre dalla riga nel Meteo, nella scheda di un punto e nella scheda completa (`components/AvalancheRow.tsx`), dal pulsante in Mappe e toccando una zona colorata, solo da lontano (zoom sotto 12): da vicino il colore riempie lo schermo e ogni tocco la aprirebbe.
- La riga non c'è fuori dalle zone, d'estate e se il bollettino è scaduto da più di dieci giorni. Scaduto da poco: lo dice, senza grado.
- Sette giorni: `services/avalancheHistory.ts`, dai file dei giorni passati di tutte e cinque le regioni; un giorno passato si scarica una volta sola e resta sul telefono.
- Percorso: `services/avalancheRoute.ts`, un controllo ogni 30 m; critico è un pendio da 30° in su con quota e versante di un problema del bollettino che vale all'ora del passaggio. Non guarda i pendii sopra la linea, e l'app lo scrive.
- Notifica: `AvalancheWatch.java`, svegliato dal controllo degli avvisi meteo. Dalle 6 confronta il grado di oggi con quello di ieri nei posti scelti per gli avvisi; se il bollettino viene corretto in giornata avvisa di nuovo.

## Pulsanti della mappa (richiesta 62)

**Scelta del proprietario (31/12/2026): Completa.** Pulsanti da togliere e riordinare, lato, numeri delle schede, schermata di partenza; SOS, Lista, Mappe e Posizione restano sempre. Dettagli in `docs/gruppo-9-configurabile.md`.

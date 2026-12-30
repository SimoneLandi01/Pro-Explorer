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
| Fontane (14.795) e sorgenti (2.305) | potabile o no | borraccia 14%*, fontana stagionale 7%*, sorgente che va in secca 7%* | A |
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

## Proposta aperta: acqua potabile o no

Vincolo del proprietario (30/12/2026): «le mappe cambiano, ma i dati sono gli stessi, non ci devono essere differenze».

Com'è oggi (letto nel codice): i simboli piccoli distinguono rubinetto (potabile), vasca (fontana non garantita) e sorgente, uguali su Montagna, Satellite e Neve perché vengono tutti dalla mappa Montagna scaricata. I segnaposto grandi dei Filtri, la Lista e la mappa OSM usano invece l'archivio dell'app, con un simbolo solo per fontane e sorgenti. Altre differenze tra le due fonti:
- le vasche (`amenity=fountain`) sono nella mappa ma non nell'archivio: non si trovano né nei Filtri né nella Lista;
- 36 punti «acqua potabile» hanno anche scritto «non potabile»: la mappa li mostra potabili, la scheda dell'archivio no;
- delle 2.306 sorgenti 340 sono potabili, 138 non potabili, il resto non si sa: la mappa non lo dice.

| Misura | Cosa cambia | Costo |
|---|---|---|
| Essenziale | nella scheda «Non potabile» diverso da «Non si sa» | A |
| **Completa (consigliata)** | + stessi simboli e nomi ovunque (mappa, Filtri, Lista, scheda), vasche anche nell'archivio, filtro «solo potabile» | A; le 36 scritte sbagliate e le sorgenti sulla mappa: M |
| Tutto | + stagionale, borraccia, da bollire, e lo stesso per le sorgenti della mappa Montagna | A e M |

## Da misurare e proporre

Meteo, tracce GPX, neve e valanghe, segnale del telefono, impostazioni: non ancora guardati con questo metodo.

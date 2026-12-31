// Guida dell'app (tour).
// - Guida principale: alla prima apertura, una funzione alla volta con il pulsante evidenziato.
// - Guide di sezione: la prima volta che si apre un menu (filtri, livelli, Centro Mappe...) parte
//   la guida di quel menu.
// - Novità: ogni passo ha un id; chi ha già visto una guida, dopo un aggiornamento, vede solo i passi nuovi.
//
// QUANDO AGGIUNGI UNA FUNZIONE VISIBILE: aggiungi un passo (id nuovo, `since` = versione che la
// pubblica) nella guida della sezione giusta. Il bersaglio è `data-tour="..."` sull'elemento, oppure
// `text:Etichetta` = il più piccolo pulsante/titolo visibile il cui testo comincia così.
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TourStep {
  id: string;
  /** Versione dell'app che ha introdotto il passo */
  since: string;
  /** `data-tour` dell'elemento, oppure `text:Inizio del testo`; senza, la scheda sta al centro */
  target?: string;
  title: string;
  text: string;
}

export type TourSection =
  | 'main' | 'filters' | 'list' | 'layers' | 'trails' | 'offline' | 'planner'
  | 'card' | 'detail' | 'weather' | 'settings' | 'draw' | 'track';

const V = '1.2.5';
const V6 = '1.2.6';
const V9 = '1.2.9';
const V13 = '1.3.0';
const V14 = '1.4.0';
const V15 = '1.5.0';
const V19 = '1.9.15';
const V20 = '1.9.16';
const V21 = '1.9.17';
const V22 = '1.9.18';
const V23 = '1.9.19';
const V24 = '1.9.22';
const V25 = '1.9.25';
const V29 = '1.9.29';
const V33 = '1.9.33';
const V37 = '1.9.37';
const V38 = '1.9.38';
const V39 = '1.9.39';
const V40 = '1.9.40';
const V41 = '1.10.0';
const V42 = '1.11.0';
const V43 = '1.12.0';
const V44 = '1.13.0';
const V45 = '1.14.0';
const V47 = '1.17.0';
const V48 = '1.18.0';

const MAPS_MAIN: TourStep[] = [
  { id: 'maps', since: V13, target: 'layers', title: 'Mappe',
    text: 'Quattro mappe: Montagna, Satellite, Neve e Neve satellite. Per ognuna scegli cosa mostrare, e l\'app se lo ricorda. Montagna, Neve e Satellite si possono scaricare per l\'uso senza rete: Impostazioni › Mappe offline.' },
  { id: 'view3d', since: V13, target: 'view3d', title: 'Vista 3D',
    text: 'Un tocco alza le montagne e inclina la mappa, un altro la rimette piatta. Con due dita, su o giù insieme, cambi l\'inclinazione. Serve la mappa Montagna scaricata, oppure la rete.' },
  { id: 'online-map', since: V39, target: 'layers', title: 'Montagna anche senza scaricarla',
    text: 'Con la rete la mappa Montagna è uguale a quella scaricata: stessi sentieri, simboli e curve. Consuma circa 2 MB per zona, anche sui dati mobili; le parti già viste non si riscaricano.' },
];
const MAPS_LAYERS: TourStep[] = [
  { id: 'maps.four', since: V13, target: 'maps-four', title: 'Quattro mappe',
    text: 'Tocca una miniatura per cambiare mappa: vedi subito il risultato nel pezzo di mappa qui sopra. Montagna si vede con la rete anche senza scaricarla; senza rete serve sul telefono.' },
  { id: 'maps.show', since: V13, target: 'maps-show', title: 'Cosa mostrare',
    text: 'Tocca una voce per accenderla o spegnerla: con la spunta è accesa. Ogni mappa ha le sue voci e ricorda le tue scelte.' },
  { id: 'maps.snow', since: V13, target: 'maps-four', title: 'Neve stimata',
    text: 'Su Neve e Neve satellite vedi dove c\'è neve, con la data della stima. Si aggiorna ogni giorno e puoi salvarla per l\'uso senza rete. È una stima: può sbagliare e non dice nulla sulle valanghe.' },
  { id: 'maps.skitour', since: V13, target: 'maps-four', title: 'Scialpinismo',
    text: 'Sulle due mappe con la neve trovi salite e discese, colorate per difficoltà. Linea piena: salita. Tratteggiata: solo discesa. Tieni premuto su una linea per dislivello, quote e lunghezza.' },
  { id: 'maps.all', since: V13, target: 'maps-all', title: 'Per tutte le mappe',
    text: 'Pendenze oltre 30°, esposizione dei versanti, radar della pioggia e bollettino valanghe restano accesi anche se cambi mappa.' },
  { id: 'maps.info', since: V24, target: 'maps-all', title: 'Pulsante «i»',
    text: 'Accanto alle funzioni meno comuni, qui e nel resto dell\'app: dice a cosa servono, da dove vengono i dati e cosa non dicono. Toccarlo non accende né spegne nulla.' },
  { id: 'maps.webcam', since: V13, target: 'text:Webcam', title: 'Webcam',
    text: 'Accendile e tocca una macchina fotografica sulla mappa. Verde piena: la foto si apre qui. Bianca: si apre il sito della webcam. Serve la rete.' },
  { id: 'maps.coverage', since: V14, target: 'text:Copertura del telefono', title: 'Copertura del telefono',
    text: 'Colora la mappa dove la tua rete dovrebbe prendere: verde buono, grigio assente. È una stima fatta con le antenne vere, le montagne e i boschi. Funziona anche senza rete.' },
  { id: 'maps.legend', since: V23, target: 'maps-legend', title: 'Legenda',
    text: 'Spiega simboli, linee e colori della mappa accesa. «Tutte le mappe» li mostra tutti. La trovi anche in Impostazioni › Guida dell\'app.' },
  { id: 'maps.drag', since: V13, target: 'maps-drag', title: 'Più grande o chiuso',
    text: 'Trascina questa barra in su per il menu a tutto schermo, in giù per chiuderlo. Lo chiudono anche la X, Indietro e un tocco sulla mappa.' },
];

export const TOURS: Record<TourSection, TourStep[]> = {
  main: [
    { id: 'welcome', since: V, title: 'Benvenuto in Pro Explorer',
      text: 'Ti mostro le cose principali. Ogni menu ha poi la sua guida, che parte la prima volta che lo apri. Puoi saltare quando vuoi e rivedere tutto dalle Impostazioni.' },
    { id: 'layout-v42', since: V42, title: 'Pulsanti della mappa',
      text: 'Più mappa libera ai lati. In alto: Lista, Cerca, 3D e Filtri, con Sport e Percorsi subito sotto. In basso a destra: Mappe, posizione, + e −. In basso a sinistra: SOS, sopra il meteo. In Impostazioni › Aspetto li togli, li cambi di posto o li sposti sull\'altro lato.' },
    { id: 'search.services', since: V45, target: 'search', title: 'Bagni e servizi',
      text: 'Scrivi «parcheggio», «bagno», «farmacia», «benzina», «fontana» o «rifugio»: la riga arancione li mostra sulla mappa che stai guardando, e spostandola arrivano gli altri. Tocca un simbolo per la scheda, la X in alto li toglie. Funziona anche senza rete.' },
    { id: 'search.button', since: V41, target: 'search', title: 'Cerca',
      text: 'La ricerca ora è un pulsante, uguale su Mappa e Lista: luoghi, cime, rifugi e bivacchi. Puoi anche incollare coordinate GPS (gradi decimali o gradi-minuti-secondi). Senza rete compare qui accanto una targhetta: toccala per sapere che cosa funziona.' },
    { id: 'list', since: V, target: 'list', title: 'Mappa o lista',
      text: 'La lista mostra i punti dell\'area con stato (aperto, gestito), acqua e quota. Tocca di nuovo per tornare alla mappa.' },
    { id: 'filters', since: V, target: 'filters', title: 'Filtri',
      text: 'Scegli che punti mettere in evidenza (rifugi, bivacchi, fontane...), la fascia di quota e i servizi: acqua, stufa, accesso libero, posti letto.' },
    { id: 'map-tap-v9', since: V9, title: 'Tocca la mappa',
      text: 'Se è aperto un menu, il tocco sulla mappa lo chiude. I pulsanti restano sempre al loro posto. Le schede si chiudono con la X o con Indietro.' },
    { id: 'long-press-v9', since: V9, title: 'Tieni premuto',
      text: 'Tieni premuto su un\'icona, una cima, un cartello, un sentiero, una ferrata o un impianto: si evidenzia e si apre la scheda. Se prende più cose vicine, scegli dalla lista. Su un punto vuoto: quota, coordinate, meteo e, d\'inverno, pericolo valanghe e pendenza.' },
    { id: 'trail-numbers', since: V33, title: 'Segnavia dei sentieri',
      text: 'Con la mappa Montagna aggiornata i sentieri segnati hanno il loro segnavia, come lo trovi dipinto sul posto; da vicino c\'è anche il numero. Tieni premuto su un sentiero: si colora tutto intero e leggi difficoltà, salita, tempo e profilo. Se ne passano più d\'uno, scegli dalla lista.' },
    { id: 'weather-chip', since: V, target: 'weather-chip', title: 'Meteo dell\'area',
      text: 'Temperatura e umidità al centro della mappa. Tocca per la previsione ora per ora, vento, zero termico e alba/tramonto.' },
    { id: 'avalanche', since: V48, target: 'avalanche', title: 'Bollettino valanghe',
      text: 'Il segnale mostra il grado di pericolo nella zona al centro della mappa. Toccalo per leggere il bollettino. Compare solo dove il bollettino c\'è.' },
    { id: 'trails', since: V, target: 'trails', title: 'Percorsi',
      text: 'Carica le tue tracce (da Garmin, Komoot, altri), guardane il profilo e trova i punti d\'appoggio vicino al percorso.' },
    ...MAPS_MAIN,
    { id: 'sport', since: V21, target: 'profile', title: 'Sport',
      text: 'Questo pulsante sceglie lo sport e ne mostra il simbolo: Explorer sono le tue scelte di sempre, poi ci sono gli sport che pratichi e un preset tuo. Ognuno ha mappa, livelli, filtri e passo; tornando a Explorer ritrovi tutto com\'era.' },
    { id: 'settings-in-list', since: V22, target: 'list', title: 'Impostazioni',
      text: 'Si aprono dalla Lista: tocca qui, poi l\'ingranaggio accanto ai Filtri. Un pallino arancione vuol dire che c\'è un aggiornamento pronto.' },
    { id: 'sos', since: V, target: 'sos', title: 'SOS',
      text: 'In emergenza: chiamata al 112 e messaggio con posizione, quota e coordinate già pronte da dettare.' },
    { id: 'locate', since: V, target: 'locate', title: 'La tua posizione',
      text: 'Centra la mappa su di te. Se ruoti la mappa con due dita, sopra Mappe e posizione compare la bussola: toccala per rimettere il nord in alto.' },
    { id: 'end', since: V, title: 'Pronto!',
      text: 'Quando arrivano funzioni nuove te le mostro qui, con l\'etichetta «Novità». Le guide si rivedono dalle Impostazioni.' },
  ],
  filters: [
    { id: 'filters.types', since: V, target: 'text:Tipi di punto', title: 'Tipi di punto',
      text: 'Scegli una o più categorie da mettere in evidenza sulla mappa. Senza scelta, i punti restano visibili ma discreti.' },
    { id: 'filters.alt', since: V, target: 'text:Quota', title: 'Quota',
      text: 'Tieni solo i punti in una fascia di quota, per esempio i bivacchi sopra i 2500 m.' },
    { id: 'filters.equip', since: V, target: 'text:Dotazioni', title: 'Dotazioni',
      text: 'Acqua potabile vicina, tetto, stufa, posti letto minimi, senza quelli privati o a pagamento, esposizione del versante. Utile per scegliere dove dormire.' },
    { id: 'filters.export', since: V, target: 'text:Scarica GPX', title: 'Esporta sull\'orologio',
      text: 'Salva i punti che passano i filtri in un file GPX da caricare su Garmin o Suunto. I preferiti si esportano da Impostazioni › Dati e backup.' },
  ],
  list: [
    { id: 'list.items', since: V, title: 'Lista dei punti',
      text: 'I punti che passano i filtri, con la distanza da te o, senza posizione, dal centro della mappa. Tocca una riga per la scheda completa, il cuore per i preferiti.' },
    { id: 'list.order', since: V29, target: 'list-order', title: 'Ordine della lista',
      text: 'Tocca qui per scegliere. «Prima in mappa» mette in alto i punti che stavi guardando sulla mappa e sotto gli altri. «Dal più vicino» li ordina tutti insieme per distanza.' },
    { id: 'list.settings', since: V19, target: 'settings', title: 'Impostazioni',
      text: 'Le Impostazioni sono qui, accanto ai Filtri. Il pallino arancione vuol dire che c\'è un aggiornamento pronto.' },
  ],
  layers: MAPS_LAYERS,
  trails: [
    { id: 'trails.record', since: V37, target: 'record-start', title: 'Registra l\'uscita',
      text: 'Segna la strada fatta anche a schermo spento e senza rete. In alto compare una barra con tempo e distanza: toccala per tutti i dati, Pausa e Ferma.' },
    { id: 'trails.mine', since: V19, target: 'text:I miei percorsi', title: 'I miei percorsi',
      text: 'Apre la pagina con tutte le tue tracce: distanza, salita e tempo di ognuna, da mostrare, nascondere o togliere.' },
    { id: 'trails.load', since: V, target: 'text:Carica GPX', title: 'Carica una traccia',
      text: 'Apri un file GPX: vedi percorso, distanza, dislivello, tempo stimato e quota massima.' },
    { id: 'trails.near', since: V, target: 'text:Filtra vicino', title: 'Punti lungo il percorso',
      text: 'Mostra solo rifugi, bivacchi e fontane entro il raggio che scegli dalla traccia.' },
  ],
  offline: [
    { id: 'offline.main', since: V, target: 'offline-types', title: 'Mappa Montagna',
      text: 'È la base: mappa, rilievo e rete sentieri. Si scarica una volta (meglio in Wi-Fi). Quando esce una versione nuova te lo dice qui.' },
    { id: 'offline.types', since: V22, target: 'offline-types', title: 'Scegli cosa scaricare',
      text: 'Tocca Montagna, Neve o Satellite per metterci la spunta, poi «Scarica»: vedi subito quanto pesa. Per il Satellite scegli anche la qualità. Il cestino toglie dal telefono solo quella mappa.' },
    { id: 'offline.zones', since: V40, target: 'offline-types', title: 'Montagna a zone',
      text: 'Per risparmiare spazio, sotto Montagna tocca «Solo alcune zone» e scegli quali tenere: il resto si vede con la rete. Non c\'è? O hai già la mappa intera, o serve la versione nuova dell\'app.' },
    { id: 'offline.import', since: V, target: 'text:Importa file', title: 'Importa un file',
      text: 'Se hai già il file .pmtiles (per esempio copiato dal computer) lo carichi da qui senza scaricarlo.' },
  ],
  planner: [
    { id: 'planner.reorder', since: V41, title: 'Tappe e profilo',
      text: 'Trascina i puntini a sinistra di una tappa per cambiare l\'ordine, la X la toglie. Tra due tappe scegli se seguire i sentieri o andare in linea retta. Un tocco sul nome la mostra sulla mappa.' },
    { id: 'planner.profile-tab', since: V43, target: 'text:Profilo', title: 'Profilo',
      text: 'Profilo con rifugi, cime e acqua lungo il percorso. Il pulsantino in alto a destra cambia i colori: «Pendenza» o «Terreno» (asfalto, carrareccia, sentiero, roccia, ferrata). Tieni premuto e scorri: un pallino rosso ti mostra il punto sulla mappa.' },
    { id: 'planner.details', since: V43, target: 'text:Dettagli', title: 'Dettagli',
      text: 'Scegli quando parti: leggi l\'arrivo rispetto al tramonto, il meteo quando passi, acqua e rifugi con l\'ora, e il terreno. «Dormi qui» accanto a un rifugio divide il percorso in giorni.' },
    { id: 'planner.nights', since: V47, target: 'text:Dettagli', title: 'Fino a cinque giorni',
      text: 'Con «Dormi qui» su più rifugi, o con la luna accanto a una tappa, il percorso arriva a cinque giorni. Ogni giorno ha la sua ora di partenza, i suoi km e il suo meteo.' },
  ],
  card: [
    { id: 'card.drag', since: V, title: 'Scheda del punto',
      text: 'Trascina la scheda in su per vedere tutti i dati, in giù per ridurla. La X la chiude.' },
    { id: 'card.maps', since: V, target: 'text:Maps', title: 'Maps',
      text: 'Apre il punto in Google Maps, per arrivarci in auto.' },
    { id: 'card.tour', since: V, target: 'text:Percorso', title: 'Percorso',
      text: 'Aggiunge il punto come tappa del percorso.' },
    { id: 'card.aim', since: V, target: 'text:Punta', title: 'Punta',
      text: 'Poi tocca un altro punto: vedi direzione, distanza, dislivello e tempo CAI da qui a lì. Utile per riconoscere cime e valli.' },
    { id: 'card.save', since: V, target: 'text:Salva', title: 'Salva',
      text: 'Lo aggiunge ai tuoi punti. Resta salvato offline.' },
    { id: 'card.gpx', since: '1.9.11', target: 'card-gpx', title: 'Aggiungi al GPX',
      text: 'Con una traccia aperta mette il punto dentro il suo GPX. La linea non cambia. Un altro tocco lo toglie.' },
  ],
  detail: [
    { id: 'detail.info', since: V, title: 'Scheda completa',
      text: 'Posti letto, gestione, acqua, stufa, fonti d\'acqua vicine, alba e tramonto alla quota del punto, meteo delle prossime 24 ore e segnale del telefono.' },
    { id: 'detail.notes', since: V, target: 'text:Le tue note', title: 'Le tue note',
      text: 'Scrivi cosa hai trovato (acqua, stato, chiavi). Restano sul telefono e finiscono nel backup e nel GPX.' },
  ],
  weather: [
    { id: 'weather.hourly', since: V, target: 'text:Ora per ora', title: 'Ora per ora',
      text: 'Cielo, temperatura e probabilità di pioggia delle prossime 24 ore: si scorre di lato. Vento, raffiche, zero termico e visibilità di adesso sono nel riquadro sopra.' },
    { id: 'weather.days', since: V44, target: 'text:Prossimi giorni', title: 'Sette giorni',
      text: 'Una riga per giorno: tempo, pioggia, neve, minima e massima. Toccane una per vederla ora per ora con vento, raffiche e zero termico. Dal quinto giorno la previsione è meno sicura.' },
    { id: 'weather.alerts', since: V37, target: 'weather-alerts', title: 'Avvisi di pericolo',
      text: 'Accendili per questo posto: ricevi una notifica se nelle prossime 24 ore arrivano temporali, vento forte, neve o altri pericoli, anche ad app chiusa.' },
    { id: 'weather.places', since: V25, target: 'weather-places', title: 'I tuoi posti',
      text: 'Il tuo elenco di posti del meteo, separato dai preferiti: con «Cerca posto» o «Aggiungi» ne metti uno, un tocco apre la sua previsione. Resta salvata anche per quando non c\'è rete.' },
    { id: 'weather.more', since: V, target: 'text:Secondo parere', title: 'Secondo parere',
      text: 'Apre la previsione di Meteoblue per lo stesso punto: se le due non vanno d\'accordo, il tempo è incerto.' },
  ],
  track: [
    { id: 'track.sizes', since: V45, title: 'Scheda a più altezze',
      text: 'Trascina la maniglia: solo il nome, un terzo, due terzi o tutto schermo. Abbassandola non si chiude più: per chiuderla c\'è la X.' },
    { id: 'track.compare', since: '1.9.7', target: 'track-compare', title: 'Confronta due punti',
      text: 'Il pulsantino con la freccia doppia accende due punti sul profilo, da trascinare; oppure appoggia due dita. Vale per tracce, percorsi e giri proposti. Sopra il profilo leggi distanza, salita, discesa, tempo e pendenza media tra i due.' },
    { id: 'track.colors', since: V43, target: 'profile-colors', title: 'Colori del profilo',
      text: 'Un tocco cambia i colori: «Pendenza» per quanto è ripido, «Terreno» per asfalto, carrareccia, sentiero, roccia o ferrata. Il terreno viene dai sentieri della mappa Montagna scaricata: fuori sentiero resta grigio.' },
    { id: 'track.places', since: '1.9.7', target: 'track-places', title: 'Punti sul percorso',
      text: 'Il pulsantino con la montagna mostra o nasconde cime, passi, rifugi, bivacchi e acqua entro 100 metri dalla traccia, sul profilo e sulla mappa. Funziona anche senza rete. Passa il dito sul profilo vicino a un simbolo per leggerne il nome.' },
    { id: 'track.follow', since: V37, target: 'track-follow', title: 'Segui un percorso',
      text: 'Registra l\'uscita e ti dice quanto manca. Se ti allontani dalla traccia il telefono suona e vibra. La distanza si sceglie in Impostazioni → Registrazione.' },
    { id: 'track.export', since: '1.9.11', target: 'track-export', title: 'Esporta GPX',
      text: 'Crea una copia della traccia com\'è adesso, con i punti che hai aggiunto. Il file di partenza non cambia.' },
    { id: 'track.facts', since: '1.9.11', target: 'track-facts', title: 'Il percorso in breve',
      text: 'Tratto più ripido, salita più lunga, tratti senza acqua o rifugi, segnale e arrivo rispetto al tramonto. Se il file li ha, anche descrizione e pagina del percorso.' },
    { id: 'track.departure', since: '1.9.12', target: 'track-departure', title: 'Quando parti',
      text: 'Tocca la data per il calendario e l\'ora per l\'orologio. Il meteo sul percorso e l\'arrivo rispetto al tramonto seguono la partenza scelta.' },
    { id: 'track.repair', since: '1.9.8', target: 'track-repair', title: 'Ripara',
      text: 'Riporta sui sentieri una traccia registrata male dal GPS. Prima la vedi in verde sulla mappa, poi decidi. Dove non c\'è un sentiero la linea resta com\'è. Con due punti a confronto ripara solo quel tratto. Funziona anche senza rete.' },
    { id: 'track.edit', since: '1.2.8', target: 'track-edit', title: 'Modifica la traccia',
      text: 'Inverti cambia il senso. Taglia: tocca il profilo nel punto giusto e scegli se tenere l\'inizio o la fine. Unisci mette in coda un\'altra traccia caricata. Annulla torna indietro di una modifica.' },
    { id: 'track.points', since: '1.2.8', target: 'track-edit', title: 'Modifica i punti',
      text: '«Punti» trasforma la traccia in tappe: tra una tappa e l\'altra la linea segue la traccia originale. Le trascini, le togli, e puoi rifare un tratto sui sentieri. Poi la salvi di nuovo come traccia con «Salva».' },
  ],
  draw: [
    { id: 'draw.new', since: V41, title: 'Pianifica il percorso',
      text: 'Tocca la mappa: il primo tocco è la partenza, gli altri le tappe. Il percorso segue i sentieri da solo, anche senza rete, se hai scaricato la mappa Montagna. Se tocchi il simbolo di un rifugio o di una cima, la tappa prende il suo nome.' },
    { id: 'draw.line', since: V41, title: 'Tappa in mezzo',
      text: 'Tocca la linea verde per aggiungere una tappa in mezzo a quel tratto. Tieni il dito su un numero e trascinalo: vedi subito il percorso nuovo, con quello di prima in grigio. Un tocco sul numero permette di toglierla.' },
    { id: 'draw.sheet', since: V41, target: 'draw-bar', title: 'Tappe e profilo',
      text: 'Qui leggi distanza, tempo, salita e discesa. Tocca questa riga o tirala su per l\'elenco delle tappe e il profilo.' },
    { id: 'draw.sizes', since: V44, target: 'draw-bar', title: 'Pannello a più altezze',
      text: 'Trascina la riga in alto del pannello: si ferma a due terzi o a tutto schermo, e giù si riduce. Anche i giri proposti si riducono a una riga: la mappa resta libera e un tocco su un giro grigio lo sceglie.' },
    { id: 'draw.hold', since: V44, title: 'Informazioni su un punto',
      text: 'Un tocco sulla mappa aggiunge una tappa. Tenendo premuto si apre invece la scheda del punto, con quota e meteo: «Tappa» lo aggiunge al percorso.' },
    { id: 'draw.loop', since: V42, target: 'draw-menu', title: 'Proponi un giro',
      text: 'Nei tre puntini: scegli quanto lungo, quanta salita o quante ore, e l\'app cerca tre giri ad anello dalla prima tappa o dal mirino, anche senza rete. Li vedi sulla mappa prima di sceglierne uno.' },
    { id: 'draw.trip', since: V47, target: 'draw-menu', title: 'Giri di più giorni',
      text: 'In «Proponi un giro» scegli da uno a cinque giorni: l\'app cerca giri ad anello che passano ogni notte in un posto diverso, rifugi, bivacchi o entrambi. Puoi anche mettere una quota massima. Chiama sempre i rifugi prima di partire: l\'app non sa se c\'è posto.' },
    { id: 'draw.menu', since: V41, target: 'draw-menu', title: 'Altri comandi',
      text: 'Inverti, andata e ritorno, anello, partenza dalla tua posizione, escursionismo o alpinismo, sentieri o linea retta, GPX.' },
    { id: 'draw.undo', since: V6, target: 'draw-undo', title: 'Annulla',
      text: 'Torna indietro di un passo: tocco, spostamento, inverti, anello...' },
    { id: 'draw.center', since: V6, target: 'draw-center', title: 'Mirino',
      text: 'Con i guanti o per essere precisi: sposta la mappa finché il mirino al centro è sul punto giusto, poi premi qui.' },
    { id: 'draw.save', since: V41, target: 'draw-done', title: 'Salva',
      text: 'Mette il percorso in «I miei percorsi», con profilo, meteo e fondo. Con la X invece resta in sospeso: lo riprendi dalla riga verde in alto.' },
  ],
  settings: [
    { id: 'settings.profile', since: V9, target: 'text:Il mio profilo', title: 'Il tuo profilo',
      text: 'Contatto di emergenza, passo in piano, in salita e in discesa, peso e zaino: i tempi di percorrenza diventano i tuoi.' },
    { id: 'settings.tracks', since: V19, target: 'text:I miei percorsi', title: 'I miei percorsi',
      text: 'Tutte le tracce che hai caricato, in una pagina sola. Si apre anche dal menu Percorsi sulla mappa.' },
    { id: 'settings.practiced', since: V21, target: 'text:Il mio profilo', title: 'Sport che pratichi',
      text: 'Nel profilo segni i tuoi sport: solo quelli compaiono nel menu Sport.' },
    { id: 'settings.record', since: V37, target: 'text:Registrazione', title: 'Registrazione',
      text: 'Scegli tra precisione e batteria, a quanti metri avvisarti fuori percorso e se mostrare i dati a telefono bloccato.' },
    { id: 'settings.sport', since: V21, target: 'text:Preset sport', title: 'Preset sport',
      text: 'Accendi uno sport e decidi cosa cambia: mappa, livelli, filtri e passo. Al preset personale puoi dare il nome che vuoi.' },
    { id: 'settings.offline', since: V20, target: 'text:Mappe offline', title: 'Mappe offline',
      text: 'Adesso si aprono da qui. Scarica una volta la mappa Montagna: sentieri, ferrate, rilievo e calcolo dei percorsi funzionano anche in modalità aereo.' },
    { id: 'settings.home-map', since: V15, target: 'text:Il mio profilo', title: 'Casa',
      text: 'Metti la casa nel punto preciso sulla mappa: appare un\'icona, e nei Filtri puoi vedere solo i punti entro una certa distanza. Resta solo su questo telefono.' },
    { id: 'settings.operator', since: V14, target: 'text:Il mio profilo', title: 'Il tuo operatore',
      text: 'Scegli TIM, Vodafone, WindTre o Iliad: nella scheda di un punto vedi se la tua rete dovrebbe prendere, quanto è lontana l\'antenna e se c\'è una montagna o un bosco in mezzo.' },
    { id: 'settings.look', since: V48, target: 'text:Aspetto', title: 'Sistemala come vuoi',
      text: 'In Aspetto apri una schermata e la sistemi come la home del telefono: trascini un pulsante per spostarlo, lo tocchi per toglierlo. I pulsanti tolti li ritrovi in cima alla Lista.' },
    { id: 'settings.permissions', since: V38, target: 'text:Permessi', title: 'Permessi',
      text: 'Qui vedi quali permessi hai dato e puoi dare gli altri, anche quello per scaricare e avvisarti a schermo spento.' },
    { id: 'settings.widget', since: V37, target: 'text:Widget', title: 'Widget',
      text: 'Metti sulla schermata del telefono il meteo di un posto, con i pulsanti per aprire la mappa e registrare.' },
    { id: 'settings.power', since: V37, target: 'text:Bassi consumi', title: 'Bassi consumi',
      text: 'Se la batteria sta finendo, tieni accesa solo la posizione: con un tocco si spegne tutto il resto.' },
    { id: 'settings.alerts', since: V37, target: 'text:Avvisi meteo', title: 'Avvisi meteo',
      text: 'Scegli di quali pericoli avvisarti, e se farlo anche vicino a te.' },
    { id: 'settings.sos', since: V, target: 'text:Sicurezza e SOS', title: 'Scheda SOS',
      text: 'Coordinate in due formati (quello in gradi-minuti-secondi è per l\'elicottero), quota e rifugio più vicino. Copia tutto o chiama il 112.' },
    { id: 'settings.backup', since: V, target: 'text:Dati e backup', title: 'Dati e backup',
      text: 'Forza l\'uso dei soli dati scaricati, salva o ripristina tutti i tuoi dati in un file, esporta i preferiti in GPX.' },
  ],
};

/** Nomi dei menu per i pulsanti delle Impostazioni */
export const TOUR_SECTION_LABELS: Partial<Record<TourSection, string>> = {
  filters: 'Filtri', layers: 'Mappe', trails: 'Percorsi', offline: 'Mappe offline',
  list: 'Lista', weather: 'Meteo', card: 'Scheda del punto', detail: 'Scheda completa',
  planner: 'Dettagli del percorso', draw: 'Disegna percorso', track: 'Traccia GPX', settings: 'Impostazioni',
};

/** La guida principale */
export const TOUR_STEPS = TOURS.main;

const SEEN_KEY = 'proexplorer_tour_seen_v1';

export const loadSeenTourSteps = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export const saveSeen = (ids: string[]) => {
  const all = new Set([...loadSeenTourSteps(), ...ids]);
  localStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
};

/** Passi da mostrare: tutti la prima volta, poi solo quelli nuovi (senza benvenuto e saluto). */
export const pendingTourSteps = (section: TourSection = 'main'): { steps: TourStep[]; isNews: boolean } => {
  const seen = new Set(loadSeenTourSteps());
  const all = TOURS[section];
  const fresh = all.filter(s => !seen.has(s.id));
  if (fresh.length === all.length) return { steps: all, isNews: false };
  return { steps: fresh.filter(s => s.id !== 'welcome' && s.id !== 'end'), isNews: true };
};

/** Passi che spiegano le novità di queste versioni, menu per menu (richiesta del 28/12/2026). */
export const newsTourSteps = (versions: string[]): { section: TourSection; steps: TourStep[] }[] =>
  (Object.keys(TOURS) as TourSection[])
    .map(section => ({ section, steps: TOURS[section].filter(s => versions.includes(s.since) && s.id !== 'welcome' && s.id !== 'end') }))
    .filter(x => x.steps.length);

/** Dimentica i passi visti di un menu: la sua guida riparte alla prossima apertura. */
export const forgetTourSection = (section: TourSection) => {
  const ids = new Set(TOURS[section].map(s => s.id));
  localStorage.setItem(SEEN_KEY, JSON.stringify(loadSeenTourSteps().filter(id => !ids.has(id))));
};

/** «Apri la guida» nelle Impostazioni: le guide dei menu ripartono alla prossima apertura di ciascuno. */
export const resetSectionTours = () => {
  const mainIds = new Set(TOURS.main.map(s => s.id));
  localStorage.setItem(SEEN_KEY, JSON.stringify(loadSeenTourSteps().filter(id => mainIds.has(id))));
};

interface Props {
  steps: TourStep[];
  /** true se sono solo le novità di un aggiornamento */
  isNews: boolean;
  /** Dopo questi passi ne arrivano altri, in un altro menu */
  more?: boolean;
  /** completed: false se si è premuto «Salta» */
  onClose: (completed: boolean) => void;
}

const visibleRect = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
  return r;
};

/** Elemento da evidenziare, se c'è. */
const findElement = (target?: string): HTMLElement | null => {
  if (!target) return null;
  if (target.startsWith('text:')) {
    const want = target.slice(5).toLowerCase();
    const els = Array.from(document.querySelectorAll<HTMLElement>('button, a, h2, h3, h4, label, summary'));
    // Il più piccolo che corrisponde: evita di prendere un contenitore intero
    let best: HTMLElement | null = null;
    let bestArea = Infinity;
    for (const el of els) {
      if (el.closest('[data-app-tour]')) continue;
      const t = (el.innerText || '').trim().toLowerCase();
      if (!t.startsWith(want)) continue;
      const r = el.getBoundingClientRect();
      // Di lato fuori dallo schermo: è la scheda completa chiusa, che ha gli stessi pulsanti di quella in basso
      if (r.width <= 0 || r.height <= 0 || r.left >= window.innerWidth) continue;
      const area = r.width * r.height;
      if (area < bestArea) { best = el; bestArea = area; }
    }
    return best;
  }
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
};

export default function AppTour({ steps, isNews, more = false, onClose }: Props) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];

  const measure = useCallback(() => {
    const el = findElement(step?.target);
    setRect(el ? visibleRect(el) : null);
  }, [step?.target]);

  // A ogni passo: porta l'elemento in vista (dentro i menu che scorrono), poi misura
  useLayoutEffect(() => {
    const el = findElement(step?.target);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 60 || r.bottom > window.innerHeight - 220) el.scrollIntoView({ block: 'center' });
    }
    measure();
  }, [measure, step?.target]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    const t = window.setInterval(measure, 400); // i pulsanti possono spostarsi (pannelli che si aprono, scorrimento)
    return () => { window.removeEventListener('resize', measure); window.clearInterval(t); };
  }, [measure]);

  const finish = (completed: boolean) => {
    saveSeen(steps.map(s => s.id));
    onClose(completed);
  };
  if (!step) return null;

  const lastHere = i === steps.length - 1, last = lastHere && !more;
  const pad = 6;
  const vh = window.innerHeight;
  // Scheda sul lato opposto dello schermo: lascia vedere l'elemento e quello che gli sta sotto o sopra
  const targetHigh = rect ? rect.top + rect.height / 2 < vh / 2 : false;
  const cardStyle: React.CSSProperties = rect
    ? targetHigh
      ? { bottom: 24 }
      : { top: 56 }
    : { top: '50%', transform: 'translateY(-50%)' };

  // Direttamente nel body: dentro l'app un contenitore spostato (margini di sicurezza) sfaserebbe il riquadro
  return createPortal(
    <div data-app-tour className="fixed inset-0 z-[9000]" role="dialog" aria-label="Guida dell'app">
      {/* Velo scuro con il buco sull'elemento (ombra enorme attorno al riquadro) */}
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-orange-400 transition-all duration-300"
          style={{
            left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/60" />
      )}
      {/* Il velo intercetta i tocchi: la guida non fa premere i pulsanti per sbaglio */}
      <div className="absolute inset-0" />
      <div className="absolute left-4 right-4 mx-auto max-w-sm rounded-2xl border border-orange-500/50 bg-zinc-900 p-4 shadow-2xl" style={cardStyle}>
        <div className="text-2xs font-bold uppercase tracking-wider text-orange-400">
          {isNews ? 'Novità' : 'Guida'} · {i + 1} di {steps.length}
        </div>
        <div className="mt-1 text-base font-bold text-zinc-100">{step.title}</div>
        <p className="mt-1 text-sm leading-snug text-zinc-300">{step.text}</p>
        <div className="mt-3 flex items-center gap-2">
          {!last && (
            <button type="button" onClick={() => finish(false)} className="mr-auto px-2 py-1.5 text-xs font-semibold text-zinc-400 active:text-zinc-200">
              Salta
            </button>
          )}
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className={`${last ? 'mr-auto ' : ''}rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 active:bg-zinc-700`}>
              Indietro
            </button>
          )}
          <button
            type="button"
            onClick={() => (lastHere ? finish(true) : setI(i + 1))}
            className="rounded-xl bg-orange-600 px-4 py-1.5 text-xs font-bold text-white active:bg-orange-500"
          >
            {last ? 'Fine' : 'Avanti'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Testi dei pulsanti «i» (docs/info-funzioni.md): un elenco solo per tutta l'app. Tre parti uguali per ogni voce, una o
// due frasi ciascuna. Se cambia il funzionamento di una di queste funzioni va riletto anche il suo testo.
// Gli avvisi di sicurezza restano sempre sulla schermata: qui si spiega, non si nasconde.

export interface InfoText {
  title: string;
  /** «A cosa serve» */
  use: string;
  /** «Da dove viene» */
  source: string;
  /** «Cosa non dice» */
  limits: string;
}

export const INFO_TEXTS = {
  widget: {
    title: 'Widget',
    use: 'Sulla schermata del telefono vedi il meteo del posto scelto e due pulsanti: mappa e registra. Durante un\'uscita mostra tempo, distanza e salita.',
    source: 'Dalla previsione di Open-Meteo, la stessa della scheda meteo, aggiornata circa ogni ora quando c\'è rete.',
    limits: 'Senza rete usa l\'ultima previsione scaricata, che vale circa due giorni: guarda sempre l\'ora scritta accanto al posto. Android può ritardare gli aggiornamenti per risparmiare batteria.',
  },
  lowPower: {
    title: 'Bassi consumi',
    use: 'Con un tocco l\'app tiene accesa solo la posizione: niente rete, bussola, 3D e avvisi meteo, e la registrazione segna meno punti. Le mappe scaricate continuano a funzionare.',
    source: 'Agisce solo su Pro Explorer. Schermo, Bluetooth e altre app si regolano dal risparmio energetico del telefono.',
    limits: 'Meteo e segnalazioni restano quelli salvati. L\'avviso di fuori percorso arriva più tardi.',
  },
  weatherAlerts: {
    title: 'Avvisi di pericolo',
    use: 'Ogni 3 ore circa controlla le prossime 24 ore nei posti che scegli e manda una notifica se trova un pericolo nuovo, anche ad app chiusa. Quali pericoli si sceglie in Impostazioni › Avvisi meteo.',
    source: 'Dalla previsione di Open-Meteo, la stessa della scheda meteo. Per «Vicino a te» usa l\'ultima posizione vista dall\'app, arrotondata a un chilometro.',
    limits: 'Senza rete non arriva niente, e per risparmiare batteria Android può ritardare il controllo. Non sostituisce i bollettini ufficiali: nessun avviso non vuol dire nessun pericolo.',
  },
  record: {
    title: 'Registrazione dell\'uscita',
    use: 'Segna la strada fatta anche a schermo spento e senza rete, con tempo, distanza e salita. Se segui un percorso ti avvisa quando te ne allontani e quando ci torni.',
    source: 'Dal GPS e, se c\'è, dal barometro del telefono. A fine uscita le quote si allineano al rilievo delle mappe.',
    limits: 'Tra le rocce e nel bosco fitto il GPS può sbagliare di decine di metri. L\'avviso dice solo che sei lontano dalla linea, non se il terreno è sicuro, e quanto manca vale nel verso del percorso.',
  },
  slopes: {
    title: 'Pendenze oltre 30°',
    use: 'Colora i pendii ripidi a fasce: da 30°, da 35°, da 40° e da 45° in su. Sotto i 30° non c\'è colore.',
    source: 'Calcolate nel telefono dal rilievo delle quote, al massimo un punto ogni 13 metri circa. Con la mappa lontana sono più grossolane.',
    limits: 'Salti e canalini stretti possono mancare, e un punto senza colore può stare sotto un pendio ripido. Senza rete e senza rilievo scaricato il colore manca ovunque: non vuol dire che è facile.',
  },
  aspect: {
    title: 'Esposizione dei versanti',
    use: 'Mostra verso dove guarda ogni pendio: a nord neve e ghiaccio restano di più, a est il sole arriva presto, a sud scalda di più. Accenderla spegne le pendenze, perché i colori si confonderebbero.',
    source: 'Dal rilievo delle quote, come le pendenze. Dove il terreno è quasi piano (sotto i 12°) non c\'è colore.',
    limits: 'Non conta le ombre delle montagne vicine, il bosco e il vento. Da sola non dice se c\'è neve o ghiaccio.',
  },
  snow: {
    title: 'Neve stimata',
    use: 'Mostra dove probabilmente c\'è neve a terra. La data della stima è scritta sotto il nome.',
    source: 'Calcola la neve caduta e sciolta dal meteo, da metà settembre in poi, e corregge il risultato con le ultime foto serene dal satellite.',
    limits: 'Dice solo se c\'è neve, non quanta, e nulla sulle valanghe. È meno sicura nel bosco e dopo una nevicata; su «Neve satellite» bosco e pareti ripide restano scuri anche con la neve.',
  },
  signal: {
    title: 'Segnale del telefono',
    use: 'Dice dove il telefono dovrebbe prendere, rete per rete.',
    source: 'Calcolato dalle antenne vere di Trentino, Alto Adige e Veneto, con le montagne e i boschi che stanno in mezzo.',
    limits: 'È una stima, non una misura: non sa di antenne guaste, né se la rete è 4G o 5G. Può sbagliare: non contarci per chiedere aiuto.',
  },
  avalanche: {
    title: 'Valanghe',
    use: 'Mostra il bollettino della zona e lo confronta con pendenza, quota e versante del punto scelto. Nel cerchietto i versanti critici sono arancioni.',
    source: 'Pericolo e problemi vengono dal bollettino ufficiale della zona, il pendio dal rilievo delle quote.',
    limits: 'Verde non vuol dire sicuro: il confronto guarda solo il punto o la linea del percorso, non i pendii sopra di te né la neve vera. Il bollettino vale per tutta la zona, non per il singolo pendio.',
  },
  grade: {
    title: 'Fondo e difficoltà',
    use: 'Scala CAI: T turistico, E escursionistico, EE per esperti, EEA con attrezzatura da ferrata. Scala svizzera SAC: da T1, facile, a T4 e oltre, alpinistico.',
    source: 'Dal grado scritto sulla mappa dei sentieri e da pendenza, quota e tipo di sentiero: in ogni tratto vale il più severo. Il grado in alto riassume tutto il percorso.',
    limits: 'Un tratto difficile ma corto può non cambiare il grado in alto: guarda le percentuali T3 e T4+. Può sbagliare in più o in meno, e non sa di neve, ghiaccio, frane o sentieri chiusi.',
  },
  trackNumbers: {
    title: 'VAM, pendenza e velocità',
    use: 'La VAM è quanti metri sali in un\'ora. La pendenza massima è quella dei 200 metri più ripidi, la velocità è la media di tutto il percorso.',
    source: 'Con le ore registrate nel file VAM e velocità sono misurate; la VAM è «–» senza ore o se la salita è molto breve. Senza ore la velocità è stimata, come il tempo.',
    limits: 'La velocità conta anche le soste, la VAM solo il tempo in salita senza le soste lunghe. Un salto breve non si nota nella pendenza massima.',
  },
  repair: {
    title: 'Ripara',
    use: 'Riporta sui sentieri una traccia imprecisa. Con due punti a confronto sul profilo lavora solo su quel tratto.',
    source: 'Dai sentieri della mappa Montagna scaricata. La linea nuova si vede prima in verde, poi decidi tu se usarla.',
    limits: 'Dove non c\'è un sentiero vicino la linea resta com\'era. Tra due sentieri vicini può scegliere quello sbagliato: guarda la linea verde prima di usarla.',
  },
  editPoints: {
    title: 'Modifica i punti',
    use: 'Trasforma la traccia in tappe da spostare, togliere o aggiungere, come quando disegni un percorso.',
    source: 'Le tappe sono al massimo 12, messe dove la traccia cambia direzione, e finché non le tocchi resta la linea originale. Se ne sposti o togli una, lì il percorso va in linea retta, non sui sentieri.',
    limits: 'Quote e tempi sono rifatti: le ore registrate non passano al percorso nuovo.',
  },
  trackWeather: {
    title: 'Meteo sul percorso',
    use: 'Dice il tempo in tre punti: partenza, quota massima e arrivo, ognuno all\'ora in cui dovresti passarci.',
    source: 'Dalle previsioni di Open-Meteo per la partenza che scegli, rifatte riaprendo la traccia dopo due ore. Le ore di passaggio vengono dal tempo stimato, senza soste.',
    limits: 'Il resto del percorso non è controllato. Un temporale può arrivare prima del previsto o colpire solo una valle.',
  },
  drawModes: {
    title: 'Come si uniscono le tappe',
    use: 'Le tappe si uniscono seguendo i sentieri, o con una riga dritta se accendi «Prossimi tratti in linea retta». Con la mappa Montagna scaricata «Escursionismo» cerca di evitare ferrate e tratti T5–T6, «Alpinismo» no.',
    source: 'Sentieri e difficoltà vengono da OpenStreetMap.',
    limits: 'La linea retta può passare su rocce, torrenti e salti. «Escursionismo» può prendere lo stesso tratti difficili o una ferrata, se il giro è troppo lungo o se la mappa non ne dice la difficoltà: controlla il percorso.',
  },
  target: {
    title: 'Punta',
    use: 'Mostra in che direzione è un punto, quanto dista in linea d\'aria e quanto è più in alto o più in basso.',
    source: 'Dalla tua posizione, dal punto che hai scelto o, se mancano, dal centro della mappa. Il tempo usa il tuo passo e aggiunge un quarto alla distanza, perché un sentiero non va dritto.',
    limits: 'Non segue un sentiero vero e non vede burroni, pareti o torrenti: il tempo reale può essere molto più lungo. Se il dislivello non si vede manca una quota, e il tempo è come in piano.',
  },
  pace: {
    title: 'Passo',
    use: 'Con queste velocità l\'app stima quanto ci metti, mettendo insieme strada e dislivello.',
    source: 'Le scegli tu. Valgono per le tracce caricate, per il meteo sul percorso e per «Punta»; la velocità in discesa solo per «Punta».',
    limits: 'I tempi sono senza soste e non contano neve, terreno difficile o stanchezza. I percorsi che disegni non usano queste velocità: lì scegli tra andatura lenta, normale e veloce.',
  },
  equipment: {
    title: 'Dotazioni e posti letto',
    use: 'Lascia sulla mappa solo i punti con quello che ti serve.',
    source: 'Da OpenStreetMap, dove questi dati spesso mancano. L\'acqua potabile è cercata entro 300 metri in linea d\'aria; «solo potabili» toglie l\'acqua senza conferma.',
    limits: 'Con tetto, stufa e posti letto un punto senza il dato sparisce, anche se li ha. Con «Nascondi privati» e «Nascondi a pagamento» invece resta: può essere chiuso o a pagamento lo stesso.',
  },
  forceOffline: {
    title: 'Forza modalità offline',
    use: 'Blocca tutta la rete dell\'app. Conviene dove il segnale va e viene: niente attese e meno batteria.',
    source: 'L\'app usa solo quello che è già sul telefono: mappe scaricate, quote, punti e percorsi. Le voci che hanno bisogno della rete diventano grigie.',
    limits: 'Bollettino, neve e aggiornamenti restano fermi agli ultimi scaricati e le webcam non si vedono. Il meteo salvato vale solo vicino a dove l\'hai aperto, e dopo due o tre giorni sparisce.',
  },
  clearData: {
    title: 'Svuota database locale',
    use: 'Cancella l\'archivio di tracce e punti, se i dati salvati danno problemi.',
    source: 'Spariscono tracce caricate, punti creati da te, luoghi cercati e percorso in corso, poi l\'app si riavvia. Restano mappe scaricate, impostazioni e note sui punti dell\'app.',
    limits: 'Non si può annullare. Prima esporta un backup, qui sopra.',
  },
} satisfies Record<string, InfoText>;

export type InfoId = keyof typeof INFO_TEXTS;

// Una scheda sola per volta. Sta fuori da App.tsx perché i pulsanti sono in menu, schede e pagine diverse.
let open: InfoId | null = null;
const listeners = new Set<() => void>();
const set = (id: InfoId | null) => { open = id; listeners.forEach(l => l()); };
export const openInfo = (id: InfoId) => set(id);
export const closeInfo = () => set(null);
export const currentInfo = () => open;
export const subscribeInfo = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

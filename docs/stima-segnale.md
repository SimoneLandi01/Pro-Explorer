# Stima del segnale del telefono

Richiesta del proprietario (23/12/2026): stima **affidabile** della connessione, in base al proprio operatore, scelto nel profilo. Deve sempre tenere conto di bosco e montagne tra il punto e il ripetitore, e di ogni altra variabile utile: «deve essere più affidabile possibile».

**Stato: fatto, dalla 1.4.0 (23/12/2026).** Nel profilo si sceglie «Il mio operatore». La scheda di un punto dà il segnale stimato di ogni rete, con distanza dell'antenna e motivo. Il menu Mappe ha «Copertura del telefono», che colora la mappa per una rete. Tutto funziona senza rete.

## Come è fatto

- `scripts/antenne/scarica.mjs`: legge i tre catasti e scrive `public/data/antenne.json` (10.232 siti). **Da rilanciare ogni tanto per aggiornare le antenne**, poi rilanciare anche `copertura.mjs`.
- `scripts/antenne/bosco.mjs`: scrive `public/data/bosco.dat` (celle di circa 60 m). Non chiamarlo `.gz`: Android scompatta i `.gz` e ne cambia il nome.
- `scripts/antenne/copertura.mjs <rilievo-nordest.pmtiles>`: calcola tutta la zona (circa 106 m per cella, una decina di minuti) e scrive `public/data/copertura.dat`. Fuori da Trentino, Alto Adige e Veneto (`confini.json`, da OpenStreetMap) non colora nulla: lì le antenne non sono note.
- `services/signalModel.ts`: il calcolo, uguale per scheda e mappa. Conta distanza (fino a 20 km), rilievo in mezzo e curvatura della terra (ITU-R P.526), bosco, direzione delle antenne dove è nota, inclinazione.

## Quanto è affidabile

- Confronto con 18.971 celle di OpenCelliD misurate da telefoni veri (24/12/2026, rilievo nuovo): la stima dice «assente», sbagliando, nel 2,0% dei casi; in montagna 6,8% (4,4% contando solo il 4G), sopra i 1000 m 14%. Accettando un errore di posizione di 300 m: 0,3%, in montagna 0,9%. Col rilievo vecchio 1,9% e 6,2%, a 300 m uguale. Sostituisce il primo confronto (395 celle, 5%).
- **Non misurato:** quante volte dice «buono» dove invece non prende. Non esistono dati pubblici su dove il segnale manca. Serve una camminata con misure vere.
- Non conta: frequenza e tipo di rete (4G o 5G), antenne in Austria, Lombardia e Friuli (vicino al confine la scheda lo dice), siti autorizzati ma forse spenti, edifici, traffico sulla rete.
- Il 112 passa da qualunque rete disponibile: la scheda lo ricorda sempre.

## Cosa abbiamo già

- Rilievo di tutto il Nord-Est (serve per sapere se c'è una montagna in mezzo).
- Mappa dei boschi, usata per il calcolo della neve (`scripts/neve/`, ESA WorldCover).
- Il profilo dell'utente, dove aggiungere «Il mio operatore».

## Da dove prendere i ripetitori

**Scoperta del 23/12/2026: i catasti ufficiali ci sono, con gestore e posizione esatta. Non serve nessun account.** La prima ricerca li aveva mancati.

| Zona | Servizio | Cosa dà | Licenza |
|---|---|---|---|
| Alto Adige | WFS `geoservices1.civis.bz.it/geoserver/p_bz-Infrastructures`, strato `Telecommunications-Transmitters` | 1.809 impianti, 1.066 di telefonia: gestore, posizione, quota | CC0 |
| Trentino | ArcGIS `services5.arcgis.com/9T5RxYdubL4b1BrS/.../Stazioni_Radiobase/FeatureServer`, strato 1 e tabella 6 (APPA) | 706 sostegni, 1.194 righe: gestore e **direzioni delle antenne** in gradi | Pubblico, licenza non scritta |
| Veneto | WFS `gaia.arpa.veneto.it/geoserver/ows`, strato `geonode:v_impianti_www` (ARPAV) | 9.960 impianti, anche radio e TV: gestore, posizione, quota, tipo di sostegno | CC BY 4.0 (pagina ARPAV dell'indicatore) — da ricontrollare (l'indicatore ARPAV cita CC BY 3.0) |

Nomi dei gestori: Fastweb S.p.A. è l'ex Vodafone; Zefiro Net è la rete comune di WindTre e Iliad. Nei catasti restano voci vecchie (Blu, Omnitel) e forse impianti autorizzati ma non accesi. Nessun catasto dice la frequenza o se c'è il 4G.

**OpenCelliD, scartato come fonte delle antenne:** copia pubblica leggibile senza account (`data.source.coop/smartmaps/opencellid/cellid.pmtiles`, giugno 2024). In 10 zone provate ha troppi buchi: a Campiglio solo TIM, a Solda 6 celle solo di Vodafone (nel catasto gli impianti sono 16 di tre reti), ad Agordo nessuna cella 4G. È però utile per **controllare** la stima: ogni cella dice dove un telefono ha preso davvero quella rete.

## Variabili da considerare

**Decisive**
1. **Operatore**, e la rete su cui si appoggia: gli operatori virtuali usano le antenne di un altro.
2. **Montagne in mezzo:** linea tra ripetitore e punto sul rilievo. Se è coperta, conta di quanto: dietro una cresta bassa qualcosa passa, dietro una montagna no.
3. **Distanza** dal ripetitore.
4. **Bosco:** quanti metri di bosco attraversa il segnale vicino al punto. Le conifere tolgono segnale tutto l'anno, i larici e le latifoglie meno d'inverno.
5. **Frequenza:** le basse (700–900 MHz) arrivano lontano e passano meglio nel bosco; le alte (1800 MHz e oltre) no.

**Utili**
6. Quanti ripetitori si vedono: uno solo può essere guasto o girato dall'altra parte.
7. Forma del posto: cresta, versante, conca, gola.
8. Vicinanza al confine: il telefono può agganciare una rete austriaca.
9. Età ed esattezza del dato: una cella vista da pochi telefoni vale meno.

**Che non si possono sapere:** direzione delle antenne, guasti, rete piena, modello del telefono, telefono nello zaino. Per questo resterà sempre una stima.

## Come renderla affidabile: misurarla

Senza misure vere non si sa quanto sbaglia. Proposta: mentre si cammina, l'app registra sul telefono il segnale reale (operatore, tecnologia, potenza, posizione). Serve a:
- confrontare stima e realtà e dire quanto spesso ha ragione;
- correggere i pesi delle variabili;
- mostrare «misurato qui» dove si è già passati: vale più di ogni stima.

Le posizioni sono dati personali: restano sul telefono. Serve un APK nuovo, e il permesso va dato dall'utente.

## Come si vedrebbe

- Popup del punto sulla mappa (richiesta del 23/12/2026): segnale del solo operatore impostato nel profilo.
- Profilo: «Il mio operatore». Senza scelta, resta la stima generica.
- Scheda del punto: «Segnale TIM: probabile» e il motivo in parole semplici («ripetitore a 3 km, in vista» oppure «montagna in mezzo»), più quanto è sicura la stima.
- Funziona senza rete: calcolo fatto prima, file scaricato con le mappe.
- **Regola di sicurezza:** nel dubbio la stima deve essere prudente. Ricordare sempre che il 112 passa da qualsiasi rete disponibile, anche senza campo del proprio operatore.

## Prossimo passo possibile

Misure vere durante una camminata: serve un APK nuovo che legga la potenza del segnale dal telefono. L'account OpenCelliD non serve più.

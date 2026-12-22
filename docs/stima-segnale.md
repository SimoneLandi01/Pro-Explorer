# Stima del segnale del telefono

Richiesta del proprietario (23/12/2026): stima **affidabile** della connessione, in base al proprio operatore, scelto nel profilo. Deve sempre tenere conto di bosco e montagne tra il punto e il ripetitore, e di ogni altra variabile utile: «deve essere più affidabile possibile».

**Stato: progetto, non iniziato.** Dal 23/12/2026 l'app non scrive più «4G» o «5G» accanto a un punto: dice «Segnale (stima): probabile / possibile / incerto / improbabile», perché oggi guarda solo la forma del terreno entro 100 metri e non sa dove sono i ripetitori.

## Cosa abbiamo già

- Rilievo di tutto il Nord-Est (serve per sapere se c'è una montagna in mezzo).
- Mappa dei boschi, usata per il calcolo della neve (`scripts/neve/`, ESA WorldCover).
- Il profilo dell'utente, dove aggiungere «Il mio operatore».

## Da dove prendere i ripetitori

| Fonte | Cosa dà | Limiti |
|---|---|---|
| [OpenCelliD](https://opencellid.org/downloads.php) | Celle divise per operatore e tecnologia, file per nazione, aggiornato ogni giorno. Licenza CC BY-SA 4.0, con citazione obbligatoria nell'app | Raccolto da volontari: in montagna mancano celle e la posizione è stimata. Niente livello del segnale. **Serve un account con chiave: lo crea il proprietario** |
| [Infratel, mappatura 4G/5G 2024](https://www.infratelitalia.it/archivio-news/notizie/mappatura-reti-mobili-2024-pubblicati-gli-esiti) | Dati forniti dagli operatori | Trovata solo una mappa da guardare, non divisa per operatore, senza file da scaricare né licenza. Da ricontrollare la pagina degli esiti |
| Catasti pubblici degli impianti (ARPAV per il Veneto, Province di Trento e Bolzano) | Posizioni ufficiali, forse con operatore | Da verificare: non ho ancora trovato un file scaricabile |
| OpenStreetMap | Alcune antenne | Quasi mai con l'operatore |

Non ho trovato nessuna fonte libera con il livello del segnale per operatore: va calcolato.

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

- Profilo: «Il mio operatore». Senza scelta, resta la stima generica.
- Scheda del punto: «Segnale TIM: probabile» e il motivo in parole semplici («ripetitore a 3 km, in vista» oppure «montagna in mezzo»), più quanto è sicura la stima.
- Funziona senza rete: calcolo fatto prima, file scaricato con le mappe.
- **Regola di sicurezza:** nel dubbio la stima deve essere prudente. Ricordare sempre che il 112 passa da qualsiasi rete disponibile, anche senza campo del proprio operatore.

## Passi

1. Il proprietario crea l'account OpenCelliD (gratuità della chiave da controllare in quel momento).
2. Controllare quante celle ci sono davvero in 10 zone note, per operatore. Se sono troppo poche, fermarsi e cercare i catasti pubblici.
3. Calcolo di prova su una zona piccola (Canazei–Pordoi), confronto con misure vere fatte dal proprietario.
4. Solo se ha ragione abbastanza spesso (proposta: 8 volte su 10): tutto il Nord-Est, operatore nel profilo, scheda del punto.

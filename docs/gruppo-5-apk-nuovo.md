# Gruppo 5 – Un solo APK nuovo

Richieste 6, 17, 18, 20, 21, 25, 26, 28, 30 e 33 di `docs/richieste-27-12-2026.md`. Non iniziato. Serve un APK nuovo perché cambia la cartella `android/`: farne **uno solo** per tutto il gruppo.

## Cosa vuole il proprietario

| N. | Richiesta | Parte nativa |
|---|---|---|
| 6 | Bassi consumi: spegnere tutto tranne la posizione (solo ciò che fa l'app; per il resto si apre il risparmio energetico di Android) | schermata di Android |
| 17 | Navigazione dei GPX e registrazione dell'attività | posizione in secondo piano |
| 18 | Avvisi meteo per la posizione attuale o i posti salvati (elenco del meteo, richiesta 13) | notifiche e lavoro in secondo piano |
| 20 | Notifiche sugli orologi: di solito ripetono quelle del telefono | da provare |
| 21 | Aggiornamenti solo con il Wi-Fi | tipo di rete |
| 25 | Navigazione visibile a schermo bloccato, configurabile | notifica fissa |
| 26 | Avviso fuori sentiero, con sensibilità configurabile | come 17 |
| 28 | Notifica quando il telefono è online o offline, configurabile | notifiche |
| 30 | Widget dell'app | widget Android |
| 33 | Aprire i GPX da Esplora file | `intent-filter` nel manifest |

## Punto di partenza (letto il 30/12/2026)

- Permessi in `android/app/src/main/AndroidManifest.xml`: rete, installazione, posizione ad app aperta, vibrazione. Mancano notifiche, posizione in secondo piano e servizio in primo piano.
- Codice nativo nostro: `MainActivity.java` e `LocationEnablerPlugin.java`.
- Posti del meteo: in `docs/gruppo-3-menu-profilo.md`, punto 13, c'è cosa aggiungere per le notifiche.

## Da decidere con il proprietario prima di iniziare

1. Icona dell'app: proposte pronte in `docs/icona/` (solo sul PC), vedi l'ultima sezione di `docs/stato-lavori.md`. Manca la scelta.
2. Cosa mostra il widget.
3. Quali avvisi meteo, e quanto spesso controllare (pesa sulla batteria).
4. Quanto deve durare la batteria durante la registrazione a schermo spento.

## Ordine proposto

Prima 33 e 21, piccole; poi 17, 25 e 26, che usano lo stesso servizio di posizione; poi 18, 28 e 20; infine 6 e 30.

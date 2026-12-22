# Le chiavi di Pro Explorer: a cosa servono

Nella cartella di Google Drive "Pro Explorer - chiavi di firma (NON CONDIVIDERE)" ci sono tre file.
Sono la "firma" dell'app: dimostrano ai telefoni che un APK o un aggiornamento viene da te e non da
qualcun altro.

## In breve

| File | A cosa serve | Chi lo usa |
|---|---|---|
| `pro-explorer.keystore` | Firma gli APK (il file che installi) | Solo tu, sul PC, quando si crea un nuovo APK |
| `keystore.properties` | Contiene le password per aprire il file qui sopra | Solo tu, insieme al keystore |
| `live-update-private.pem` | Firma gli aggiornamenti automatici (quelli che arrivano senza reinstallare) | Solo tu, quando si pubblica un aggiornamento |

**Servono solo a te.** I tuoi amici non ne hanno bisogno: installano l'APK dal link e basta.

## Perché sono importanti

### La chiave di firma dell'APK (`pro-explorer.keystore` + `keystore.properties`)

Android accetta un aggiornamento dell'APK solo se è firmato **con la stessa chiave** della versione
già installata.

- **Se la perdi:** non puoi più fare un APK che si installi sopra quello vecchio. Tu e i tuoi amici
  dovreste disinstallare l'app e reinstallarla da capo, **perdendo i dati salvati** (tour, preferiti,
  impostazioni, mappe scaricate), a meno di aver fatto prima un backup dalle Impostazioni.
- **Se qualcuno la ruba:** potrebbe creare un APK falso, con il nome Pro Explorer, che Android
  installerebbe sopra il tuo come se fosse un aggiornamento vero.

### La chiave degli aggiornamenti (`live-update-private.pem`)

L'app controlla da sola su GitHub se c'è una nuova versione e la installa. Accetta solo i
pacchetti firmati con questa chiave: dentro l'app c'è la "metà pubblica", che serve solo a
controllare la firma.

- **Se la perdi:** gli aggiornamenti automatici smettono di funzionare. Si rimedia con un nuovo APK
  (che contiene una nuova metà pubblica), da installare a mano una volta.
- **Se qualcuno la ruba** e riesce anche a pubblicare sul tuo GitHub: potrebbe mandare a tutti un
  aggiornamento modificato.

## Dove tenerle

- Una copia è sul PC, nelle cartelle `android/` e `keys/` del progetto. Non vanno su GitHub: sono
  escluse apposta.
- Una copia va tenuta su Google Drive, nella cartella privata: tutti e tre i file. **Da controllare che ci siano** (vedi «Cose che deve fare il proprietario» in `docs/stato-lavori.md`): finché non ci sono, se il PC si rompe le chiavi sono perse.
- Ancora meglio: una terza copia su una chiavetta USB tenuta a casa.

## Regole

1. Non condividere mai la cartella di Drive e non mandare questi file in chat.
2. Tieni attiva la verifica in due passaggi sull'account Google e su GitHub: sono quelli che
   proteggono le chiavi.
3. Se pensi che qualcuno le abbia viste, dimmelo: si creano chiavi nuove e si fa un APK nuovo da
   reinstallare.

## Se cambi PC

Copia i tre file da Drive nel progetto:

- `pro-explorer.keystore` e `keystore.properties` nella cartella `android/`
- `live-update-private.pem` nella cartella `keys/`

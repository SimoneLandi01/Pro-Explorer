# Strumenti di prova sul telefono

Servono a provare Pro Explorer sul telefono vero come farebbe un utente: leggere la pagina dell'app, misurare i tempi, toccare gli elementi per testo. Usati per la prima volta il 21/12/2026 (test della ricerca, versioni 1.2.16–1.2.19).

## App di prova (metodo normale)

`bash prova.sh` compila e installa «Pro Explorer Test» (`it.mountpro.explorer.test`) senza pubblicare e apre la porta 9333. `bash mappe.sh` ci copia le mappe via cavo (solo la prima volta o quando cambiano). L'app vera e i suoi dati non vengono toccati.

## Prove ripetibili (scenari)

Con «Pro Explorer Test» installata da `prova.sh` e il telefono sbloccato:

```bash
node scenari.mjs                    # tutti, circa 6 minuti
node scenari.mjs gpx-rotto radar    # solo quelli indicati
node misure.mjs                     # fluidità della mappa
node misure.mjs 10                  # fluidità e memoria dopo 10 minuti d'uso
```

Scenari: `avvio`, `quota`, `rilievo`, `ricerca`, `ricerca-tipo` (rete vera), `lista` (posizione spenta), `filtri`, `preferiti`, `giornata` (rete vera), `disegno`, `gpx-valido`, `gpx-rotto`, `gpx-enorme`, `mappa-offline`, `mappa-incompleta`, `rete-assente`, `senza-rete`, `offline-forzato`, `meteo` e `posti-meteo` (serve la rete vera), `vibrazione`, `vibrazione-segnaposto`, `meteo-scaduto`, `scheda`, `scheda-completa`, `meteo-in-ritardo` (meteo finto, niente rete vera), `gps`, `chiusura-forzata`, `indietro`, `tocchi-veloci`, `annulla-download`, `centro-mappe`, `radar`, `invernale`. Ogni riga dice PASSATO o FALLITO col motivo; ogni scenario ha un tempo massimo. **Non fermare un giro a metà:** tracce e scelte dell'app di prova si rimettono com'erano solo alla fine.

- Lavorano solo sull'app di prova. Alla fine rimettono impostazioni e tracce com'erano; se si interrompono a metà, questo non succede.
- La rete assente è simulata nella pagina: nessuna modalità aereo.
- Uno alla volta: il telefono è uno solo. Non installare una build nuova mentre girano.
- `telefono.mjs` contiene le funzioni comuni (collegamento alla pagina, tocchi, avvio dell'app).

## Collegarsi alla pagina dell'app

Si può ispezionare solo «Pro Explorer Test»: l'APK pubblicato dell'app vera non lo permette. `prova.sh` apre già la porta 9333. Per rifare il collegamento, con l'app di prova aperta (cavo USB):

```bash
a(){ "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d "$@"; }
pid=$(a shell pidof it.mountpro.explorer.test | tr -d '\r')
a forward tcp:9333 localabstract:webview_devtools_remote_$pid
```

Dopo «Riavvia ora» o un riavvio dell'app il `pid` cambia: rifare il `forward`. A fine lavoro: `a forward --remove tcp:9333`.

## File

| File | A cosa serve |
|---|---|
| `cdp.mjs` | `node cdp.mjs <file.js oppure codice>`: esegue JavaScript nella pagina dell'app (Chrome DevTools Protocol, porta 9333) e stampa il risultato. Il codice è il corpo di una funzione async: usare `return`. |
| `t.sh` | `source t.sh`, poi: `js "codice"`, `tapt "testo"` (tocca l'elemento visibile con quel testo; `tapt "testo" c` = che lo contiene), `typ "parola"` (scrive con la tastiera), `key KEYCODE_BACK`, `a ...` (adb). |
| `state.js` | stato della ricerca: parola, rotellina, numero di risultati, filtri salvati, scheda aperta. |
| `rows.js` | elenco dei risultati della ricerca come testo. |
| `mon3.js` | misura i tempi della ricerca mentre si scrive (lanciarlo in background, poi `typ`). |
| `mon.js` + `run.sh` + `clear.sh` | `bash run.sh "parola"`: svuota la casella, scrive la parola e misura i tempi. |
| `svc.js` | prova dal telefono i servizi online della ricerca (Overpass, Photon, Nominatim) e i loro tempi. |
| `shot.ps1` | schermata del telefono ridotta a 300 px (`s3.png` in questa cartella, da non salvare in git). |

## Regole

- Niente PIN, password o chiavi negli script.
- Prima di cambiare filtri o impostazioni dell'app, salvare quelli del proprietario e rimetterli alla fine (`localStorage` `mountpro_startup_filters_v1`).
- Non descrivere la posizione del proprietario vista sulla mappa (Canazei e Pordoi sì).
- Le altre app (Mapy, OsmAnd…) si usano solo per confronti, senza cambiarne i dati.

## Attenzione: percorsi del telefono in Git Bash

Git Bash trasforma i percorsi che iniziano con `/` (es. `/sdcard/...`) in percorsi di Windows anche dentro `adb push` e `adb shell`: il file finisce altrove senza errore. Mettere `MSYS_NO_PATHCONV=1` davanti al comando adb (non davanti a `node`/`js`).

## Provare una mappa nuova senza scaricarla

Solo su «Pro Explorer Test», aperta con `prova.sh`:

```bash
bash mappe.sh ../../maps-build/out/<cartella>/montagna-nordest.pmtiles
```

Il file deve chiamarsi `montagna-nordest.pmtiles`. Poi riavviare l'app di prova. Se compare l'avviso «Mappa aggiornata disponibile», toccare «Più tardi». I vecchi metodi (`setfile.mjs` e `run-as` sull'app vera) non funzionano più.

**Telefono lento (29/12/2026):** in risparmio energetico (`adb shell settings get global low_power` = 1, scelta del proprietario: non toccarla) o sopra i 38 °C (`dumpsys battery`) l'avvio passa da 3 a 5 secondi e `ricerca`, `pulsanti` e `novita` possono fallire per tempo. Prima di cercare un difetto: lasciarlo raffreddare e ripetere, oppure provare la versione precedente nelle stesse condizioni.

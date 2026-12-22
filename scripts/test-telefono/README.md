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

Scenari: `avvio`, `ricerca`, `filtri`, `disegno`, `gpx-valido`, `gpx-rotto`, `gpx-enorme`, `mappa-offline`, `mappa-incompleta`, `rete-assente`, `meteo-scaduto`, `gps`, `chiusura-forzata`, `indietro`, `tocchi-veloci`, `annulla-download`, `centro-mappe`, `radar`, `invernale`. Ogni riga dice PASSATO o FALLITO col motivo; ogni scenario ha un tempo massimo.

- Lavorano solo sull'app di prova. Alla fine rimettono impostazioni e tracce com'erano; se si interrompono a metà, questo non succede.
- La rete assente è simulata nella pagina: nessuna modalità aereo.
- Uno alla volta: il telefono è uno solo. Non installare una build nuova mentre girano.
- `telefono.mjs` contiene le funzioni comuni (collegamento alla pagina, tocchi, avvio dell'app).
- `gpx-rotto` fallisce finché il lettore GPX bloccato non viene corretto (vedi `docs/problemi-minori.md`).

## Collegarsi all'app vera

La WebView dell'app si può ispezionare. Con l'app aperta sul telefono (cavo USB):

```bash
a(){ "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -s RFCN504YLCN "$@"; }
pid=$(a shell pidof it.mountpro.explorer)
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

```bash
MSYS_NO_PATHCONV=1 adb push maps-build/out/montagna-nordest.pmtiles /sdcard/Android/data/it.mountpro.explorer/files/montagna-nordest.pmtiles
# Centro Mappe aperto nell'app, poi:
node setfile.mjs 'input[accept^=".pmtiles"]' /sdcard/Android/data/it.mountpro.explorer/files/montagna-nordest.pmtiles
# a importazione finita cancellare la copia e riavviare l'app (am force-stop + avvio) per vedere la mappa nuova
```

## Metodo che funziona per provare una mappa (21/12/2026)

Il campo file con `setfile.mjs` ora riceve un file vuoto (dimensione 0): l'importazione non parte. Copiare la mappa nella cartella privata dell'app e da lì nella memoria della pagina:

```bash
MSYS_NO_PATHCONV=1 adb push maps-build/out/<mappa>.pmtiles /data/local/tmp/m.pmtiles
MSYS_NO_PATHCONV=1 adb shell "run-as it.mountpro.explorer cp /data/local/tmp/m.pmtiles files/m.pmtiles; rm /data/local/tmp/m.pmtiles"
node cdp.mjs "const r=await fetch(Capacitor.convertFileSrc('/data/user/0/it.mountpro.explorer/files/m.pmtiles')); const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('offline-maps'); const h=await d.getFileHandle('montagna-nordest.pmtiles'); const w=await h.createWritable(); await r.body.pipeTo(w); return (await h.getFile()).size"
MSYS_NO_PATHCONV=1 adb shell "run-as it.mountpro.explorer rm files/m.pmtiles"
```

Poi riavviare l'app. Compare l'avviso «Mappa aggiornata disponibile»: toccare «Più tardi».

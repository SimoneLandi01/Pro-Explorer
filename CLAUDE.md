# Pro Explorer

App Android privata (React 19, Vite, Capacitor, MapLibre) per montagna in Trentino, Alto Adige, Veneto.
Rispondere in italiano, semplice e breve. Commit in italiano.

## Prima di tutto
- Leggere `docs/stato-lavori.md` (stato, regole, comandi del telefono). Piano generale: `docs/piano-fasi.md`.
- Salvare ogni scoperta o decisione nei file `docs/` subito, non a fine lavoro.
- Una chat per compito: a fine compito aggiornare `docs/stato-lavori.md`.

## Risparmiare token
- `App.tsx` è enorme: cercare con Grep e leggere solo intervalli (`offset`/`limit`), mai tutto.
- Telefono: per leggere lo schermo usare `Snapshot` di Android-MCP (testo). Schermata solo se serve la grafica, ridotta a 300 px.
- Niente subagenti se non richiesti.

## Comandi
- adb: `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d`
- Node: `export PATH="/c/Program Files/nodejs:$PATH"`; build `npm run build`.
- Provare sul telefono **senza pubblicare**: `bash scripts/test-telefono/prova.sh` compila e installa «Pro Explorer Test» (`it.mountpro.explorer.test`) accanto all'app vera. Si pubblica solo a lavoro finito e provato lì.
- APK nuovo (solo se cambia `android/`): `bash scripts/apk.sh --prova` per gli scenari, `bash scripts/apk.sh` per `release/ProExplorer.apk`.
- Quali prove fare (decisione del 22/12/2026): non sempre tutti gli scenari di `scripts/test-telefono/scenari.mjs`, ma `npm run verifica` + `avvio mappa-offline indietro` + quelli della parte toccata:
  - Aggiornamenti: `aggiornamento`; profilo personale: `peso`
  - GPX e tracce: `dislivello gpx-valido gpx-rotto gpx-enorme chiusura-forzata copia-personale`
  - Mappe e livelli: `rilievo invernale avviso-neve 3d bussola webcam copertura filtri mappa-incompleta centro-mappe annulla-download`
  - Scheda di un punto, segnale: `scheda quota goccia ricovero gruppi segnale`; casa e distanza: `casa`
  - Ricerca: `ricerca rete-assente`
  - Meteo: `radar meteo-scaduto`
  - Disegno percorso: `disegno pulsanti`; posizione: `gps`; pannelli e tocchi: `tocchi-veloci pulsanti`; guida e novità: `guida novita`
  - Tutti: modifiche grandi o su più parti, librerie aggiornate, APK nuovo, o se non è chiaro cosa è coinvolto.
- Pubblicare aggiornamenti dell'app è approvato una volta per tutte (decisione del 21/12/2026): dopo modifiche e test, subito versione in `package.json`, voce in cima a `services/changelog.json` (frasi semplici, per chi usa l'app: le legge dopo l'aggiornamento), build, `node scripts/publish-update.mjs`, commit e `git push` su `main`, senza chiedere.

## Regole
- Peso: l'app deve essere affidabile e fluida, non leggera (proprietario, 24/12/2026). Tra due dati scegliere il più preciso; contano solo la fluidità misurata e lo spazio libero sul telefono.
- Quote: una sola fonte, il rilievo (`fetchAltitudes`); mai valori inventati. Rilievo nuovo solo se `maps-build/controlla-rilievo.py` lo promuove (`docs/rilievo-quote.md`).
- Ogni difetto corretto riceve subito una prova automatica (test in `tests/` o scenario in `scenari.mjs`) che fallisce con il difetto e passa con la correzione, e una riga in `docs/problemi-minori.md` con il nome della prova (richiesta del proprietario, 22/12/2026).
- Mai PIN, password, chiavi di firma, token. Mai luoghi o coordinate del proprietario (Canazei e Pordoi sì, per le prove).
- A ogni messaggio del proprietario, come prima cosa (sua richiesta, 27/12/2026): telefono sempre acceso col cavo (`adb shell svc power stayon usb`, prima leggere `settings get global stay_on_while_plugged_in`). Fine lavori: rimettere il valore letto (di solito `0`). Dettagli in `docs/stato-lavori.md`.
- Non toccare dati delle altre app né altre impostazioni del telefono. La posizione si può attivare senza chiedere quando serve a una prova (decisione del 24/12/2026): leggere prima `settings get secure location_mode` e rimetterla com'era. Filtro punti salvato: rimetterlo com'era dopo le prove.

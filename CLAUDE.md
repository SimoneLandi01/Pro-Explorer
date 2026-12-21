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
- adb: `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -s RFCN504YLCN`
- Node: `export PATH="/c/Program Files/nodejs:$PATH"`; build `npm run build`.
- Pubblicare solo con il via libera del proprietario (`node scripts/publish-update.mjs "..."`).
- Quando il proprietario dice «pubblica»: versione in `package.json`, build, `publish-update.mjs`, commit e `git push` su `main`, tutto senza chiedere altro.

## Regole
- Mai PIN, password, chiavi di firma, token. Mai luoghi o coordinate del proprietario (Canazei e Pordoi sì, per le prove).
- Inizio lavori: telefono sempre acceso col cavo (`adb shell svc power stayon usb`, prima leggere `settings get global stay_on_while_plugged_in`). Fine lavori: rimettere il valore letto (di solito `0`). Dettagli in `docs/stato-lavori.md`.
- Non toccare dati delle altre app né altre impostazioni del telefono. Filtro punti salvato: rimetterlo com'era dopo le prove.

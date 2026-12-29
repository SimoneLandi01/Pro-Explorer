# Pro Explorer

PWA per escursionisti e alpinisti: bivacchi, rifugi, fontane, tracce GPX, meteo e mappe offline.
Dati da OpenStreetMap (Overpass, Photon, Nominatim), Open-Meteo, BRouter e RainViewer.

## Avvio in locale

**Prerequisiti:** Node.js 24+ (lo richiede Capacitor 9; su questo PC c'è la 26)

1. Installa le dipendenze: `npm install`
2. Avvia il server di sviluppo: `npm run dev`

Nessuna chiave API è necessaria: tutti i servizi usati sono pubblici.

## App Android (APK privato)

L'app Android è costruita con [Capacitor](https://capacitorjs.com): la cartella `android/` contiene il
progetto nativo che impacchetta la build web (`dist/`).

Requisiti sul PC: Android SDK (es. da Android Studio) e un JDK 21.

```powershell
npm run build
npx cap sync android
cd android
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-21.0.13.103-hotspot"
# Su Windows, se il percorso utente contiene spazi, Gradle ha bisogno di una cartella temporanea senza spazi
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=$PWD\.tmp -Djava.io.tmpdir=$PWD\.tmp"
.\gradlew assembleDebug
```

Così si ottiene l'app di prova «Pro Explorer Test» (`it.mountpro.explorer.test`), non l'app vera: per compilarla e installarla basta `bash scripts/test-telefono/prova.sh`. L'APK dell'app vera si fa con `assembleRelease` (vedi «Pubblicare un aggiornamento»). L'APK di prova si trova in `android/app/build/outputs/apk/debug/app-debug.apk`: si installa sul telefono
(abilitando "Installa app sconosciute") oppure via USB con `adb install -r app-debug.apk`.

## Dati di rifugi, bivacchi e acqua

L'app include l'archivio `public/data/poi-nordest.json` con rifugi, bivacchi, ricoveri, fontane,
sorgenti, aree picnic e punti panoramici di Trentino, Alto Adige e Veneto (© OpenStreetMap
contributors, licenza ODbL). Dentro questa zona i punti sono disponibili subito e senza rete;
fuori zona l'app li chiede ai server Overpass. Ogni punto ha anche il versante (`esp`), calcolato dal
rilievo: `node scripts/build-poi-data.mjs --versante` lo rifà senza riscaricare i punti.

Per aggiornare i dati (ad esempio a inizio stagione), poi ricompilare l'APK:

```powershell
npm run data:poi
```

## Pubblicare un aggiornamento

L'app si aggiorna da sola (`services/appUpdater.ts`). All'avvio e quando torna in primo piano, al
massimo una volta al minuto, legge `update.json` dalla release GitHub più recente:

- **Parte web** (interfaccia, funzioni, dati): si scarica in background e si attiva alla prossima
  apertura. Il plugin `@capgo/capacitor-updater` installa solo pacchetti firmati con
  `keys/live-update-private.pem`; se la nuova versione non parte, torna da solo alla precedente.
  Nessun server Capgo: statistiche e controlli del plugin sono spenti in `capacitor.config.ts`.
- **Nuovo APK** (cambi alla parte Android, nuovi plugin): l'app mostra "Nuova versione", lo
  scarica e apre l'installatore di Android, che chiede conferma.

Passi:

1. Aumenta `version` in `package.json` (sempre, a ogni pubblicazione) e scrivi la voce della versione
   in cima a `services/changelog.json`: è ciò che l'app mostra dopo l'aggiornamento.
2. Solo se cambia la parte Android: aumenta `versionCode` e `versionName` in
   `android/app/build.gradle`. Se il codice web usa un plugin Android nuovo, metti lo stesso
   `versionCode` in `proExplorer.minApkVersionCode` di `package.json`: chi ha un APK più vecchio
   riceve prima l'avviso APK.
3. Compila: `npm run build`, `npx cap sync android`, poi in `android/` `./gradlew assembleRelease`, e
   copia `android/app/build/outputs/apk/release/app-release.apk` in `release/ProExplorer.apk`.
4. Fai commit e push del ramo.
5. `node scripts/publish-update.mjs`: le note vengono da `services/changelog.json` (con `--dry-run` prepara i file senza
   pubblicare). Crea la release `v<versione>` segnata "latest" con il pacchetto web cifrato,
   `update.json` e `ProExplorer.apk`. Il link fisso
   <https://github.com/SimoneLandi01/Pro-Explorer/releases/latest/download/ProExplorer.apk>
   scarica sempre l'ultima versione. Le release delle mappe (`mappe-...`) non vanno segnate come
   "latest".

**Tieni una copia di sicurezza di `keys/live-update-private.pem`** (fuori dal repo): senza, le
app già installate non accettano più aggiornamenti della parte web finché non si installa un nuovo
APK con una nuova chiave.

La firma usa `android/pro-explorer.keystore` e `android/keystore.properties`, che restano fuori dal
repo. L'app di prova ha un altro nome di pacchetto (`it.mountpro.explorer.test`): si installa accanto all'app vera, non sopra.
**Tieni una copia di sicurezza del file `pro-explorer.keystore`**: senza, i nuovi APK non si
installano sopra quelli già sul telefono degli amici, che dovrebbero disinstallare e perdere dati
e mappa.

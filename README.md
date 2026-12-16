# Pro Explorer

PWA per escursionisti e alpinisti: bivacchi, rifugi, fontane, tracce GPX, meteo e mappe offline.
Dati da OpenStreetMap (Overpass, Photon, Nominatim), Open-Meteo, BRouter e RainViewer.

## Avvio in locale

**Prerequisiti:** Node.js 20+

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

L'APK si trova in `android/app/build/outputs/apk/debug/app-debug.apk`: si installa sul telefono
(abilitando "Installa app sconosciute") oppure via USB con `adb install -r app-debug.apk`.

## Dati di rifugi, bivacchi e acqua

L'app include l'archivio `public/data/poi-nordest.json` con rifugi, bivacchi, ricoveri, fontane,
sorgenti, aree picnic e punti panoramici di Trentino, Alto Adige e Veneto (© OpenStreetMap
contributors, licenza ODbL). Dentro questa zona i punti sono disponibili subito e senza rete;
fuori zona l'app li chiede ai server Overpass.

Per aggiornare i dati (ad esempio a inizio stagione), poi ricompilare l'APK:

```powershell
npm run data:poi
```

## APK da condividere

1. Aumenta `versionCode` (e `versionName`) in `android/app/build.gradle`: Android aggiorna solo
   se il numero cresce.
2. Compila: `npm run build`, `npx cap sync android`, poi in `android/` `./gradlew assembleRelease`.
3. Copia `android/app/build/outputs/apk/release/app-release.apk` in
   `release/ProExplorer-<versione>.apk` (cartella fuori dal repo) e mandalo con la guida
   `docs/guida-amici.md`.
4. Pubblicalo come release GitHub con tag `app-v<versione>`, file chiamato sempre
   `ProExplorer.apk` e segnata come "latest". Così il link fisso
   <https://github.com/SimoneLandi01/Pro-Explorer/releases/latest/download/ProExplorer.apk>
   scarica sempre l'ultima versione. Le release delle mappe (`mappe-...`) non vanno segnate come
   "latest".

La firma usa `android/pro-explorer.keystore` e `android/keystore.properties`, che restano fuori dal
repo. È la stessa chiave del debug di questo PC, così gli APK si installano sopra quelli di prova.
**Tieni una copia di sicurezza del file `pro-explorer.keystore`**: senza, i nuovi APK non si
installano sopra quelli già sul telefono degli amici, che dovrebbero disinstallare e perdere dati
e mappa.

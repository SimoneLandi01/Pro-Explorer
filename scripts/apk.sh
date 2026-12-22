#!/usr/bin/env bash
# APK definitivo. Prima aumentare versionCode/versionName in android/app/build.gradle e version in package.json.
#   bash scripts/apk.sh           -> release/ProExplorer.apk, firmato (il precedente resta con la sua versione nel nome)
#   bash scripts/apk.sh --prova   -> stesso codice compresso, installato al posto di «Pro Explorer Test»
# Non pubblica niente: lo fa scripts/publish-update.mjs.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$ROOT"
export PATH="/c/Program Files/nodejs:$PATH"
SDK="$LOCALAPPDATA/Android/Sdk"; ADB="$SDK/platform-tools/adb.exe"; OUT=android/app/build/outputs/apk/release/app-release.apk
CONF=android/app/src/main/assets/capacitor.config.json
npm run build >/dev/null
npx cap copy android >/dev/null
mkdir -p android/.gtmp
export JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=$(cygpath -w "$ROOT/android/.gtmp")"
gradle() { (cd android && ./gradlew assembleRelease -q "$@" 2>&1 | { grep -v JAVA_TOOL_OPTIONS || true; }); }
if [ "${1:-}" = --prova ]; then
  trap 'npx cap copy android >/dev/null' EXIT # toglie il debug della pagina
  node -e "const fs=require('fs'),f='$CONF',c=JSON.parse(fs.readFileSync(f));c.android={...c.android,webContentsDebuggingEnabled:true};fs.writeFileSync(f,JSON.stringify(c))"
  gradle -PprovaRelease
  AAPT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)aapt2.exe"
  "$AAPT" dump badging "$(cygpath -w "$ROOT/$OUT")" | grep -q "application-label:'Pro Explorer Test'" || { echo "la variante di prova ha il nome dell'app vera: non installata"; exit 1; }
  "$ADB" -d install -r "$(cygpath -w "$ROOT/$OUT")"
  PKG=it.mountpro.explorer.test
  "$ADB" -d shell am force-stop $PKG
  "$ADB" -d shell am start -n $PKG/it.mountpro.explorer.MainActivity >/dev/null
  sleep 3
  "$ADB" -d forward tcp:9333 localabstract:webview_devtools_remote_"$("$ADB" -d shell pidof $PKG | tr -d '\r')" >/dev/null
  exit 0
fi
[ -f android/keystore.properties ] || { echo "manca android/keystore.properties: l'APK non sarebbe firmato"; exit 1; }
if grep -q webContentsDebuggingEnabled "$CONF"; then echo "debug della pagina acceso: APK non creato"; exit 1; fi
gradle
AAPT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)aapt2.exe"
old=$([ -f release/ProExplorer.apk ] && "$AAPT" dump badging "$(cygpath -w "$ROOT/release/ProExplorer.apk")" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p" | head -1 || true)
[ -n "$old" ] && cp -n release/ProExplorer.apk "release/ProExplorer-$old.apk"
cp "$OUT" release/ProExplorer.apk
"$AAPT" dump badging "$(cygpath -w "$ROOT/release/ProExplorer.apk")" | head -1

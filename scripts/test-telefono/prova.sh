#!/usr/bin/env bash
# Compila e installa «Pro Explorer Test» (it.mountpro.explorer.test) senza pubblicare niente.
# L'app vera non viene toccata. Uso: bash scripts/test-telefono/prova.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export PATH="/c/Program Files/nodejs:$PATH"
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"; PKG=it.mountpro.explorer.test
cd "$ROOT"
npx tsc --noEmit & TSC=$!
NEVE_PROVA=1 npm run build >/tmp/prova-build.log 2>&1 || { tail -20 /tmp/prova-build.log; exit 1; }
wait $TSC
# Neve stimata (solo prova): tasselli creati da maps-build/neve/reg_*.py, itinerari da scialp.py
if [ -d maps-build/neve/app ]; then mkdir -p dist/neve && cp -r maps-build/neve/app/scialp.json dist/neve/ 2>/dev/null || true; fi
# "copy" e non "sync": non riscrive i file gradle. "sync" serve solo se cambiano i plugin nativi.
npx cap copy android >/dev/null
mkdir -p android/.gtmp
export JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=$(cygpath -w "$ROOT/android/.gtmp")"
# Se la compilazione fallisce ci si ferma: altrimenti si installerebbe l'APK vecchio
(cd android && ./gradlew assembleDebug -q 2>&1 | { grep -v JAVA_TOOL_OPTIONS || true; })
"$ADB" -d install -r "$(cygpath -w "$ROOT/android/app/build/outputs/apk/debug/app-debug.apk")"
"$ADB" -d shell am force-stop $PKG
"$ADB" -d shell am start -n $PKG/it.mountpro.explorer.MainActivity >/dev/null
sleep 3
"$ADB" -d forward tcp:9333 localabstract:webview_devtools_remote_"$("$ADB" -d shell pidof $PKG | tr -d '\r')" >/dev/null
echo "Installata e aperta: $PKG (pagina sulla porta 9333, funzioni in t.sh)"

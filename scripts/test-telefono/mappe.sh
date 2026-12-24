#!/usr/bin/env bash
# Copia via cavo mappa, rilievo e rete sentieri dentro «Pro Explorer Test» (una volta sola, o quando
# cambiano). L'app di prova deve essere aperta con la porta 9333 inoltrata (la apre prova.sh).
# Uso: bash mappe.sh [file ...]   senza argomenti copia i tre file pubblicati
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export PATH="/c/Program Files/nodejs:$PATH" MSYS_NO_PATHCONV=1
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"; PKG=it.mountpro.explorer.test
OUT="$(cygpath -m ../../maps-build/out)"
a(){ "$ADB" -d "$@"; }
[ "$(node cdp.mjs "return (await Capacitor.Plugins.App.getInfo()).id")" = "$PKG" ] || { echo "La porta 9333 non è sull'app di prova"; exit 1; }
[ $# -gt 0 ] || set -- "$OUT/itinerari/montagna-nordest.pmtiles" "$OUT/rilievo/rilievo-nordest.pmtiles" "$OUT/rilievo/sentieri-nordest.bin.gz"
for f in "$@"; do
  n=$(basename "$f")
  a push "$f" "/data/local/tmp/$n" >/dev/null
  a shell "run-as $PKG cp /data/local/tmp/$n files/$n; rm /data/local/tmp/$n"
  got=$(node cdp.mjs "const r=await fetch(Capacitor.convertFileSrc('/data/user/0/$PKG/files/$n')); if(!r.ok) return 'HTTP '+r.status; const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('offline-maps',{create:true}); const h=await d.getFileHandle('$n',{create:true}); await r.body.pipeTo(await h.createWritable()); return (await h.getFile()).size")
  a shell "run-as $PKG rm files/$n"
  [ "$got" = "$(stat -c %s "$f")" ] && echo "ok $n $got" || { echo "ERRORE $n: $got"; exit 1; }
done
echo "Riavviare l'app di prova per usare le mappe."

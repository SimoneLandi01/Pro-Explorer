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
[ $# -gt 0 ] || set -- "$OUT/sentieri/montagna-nordest.pmtiles" "$OUT/rilievo/rilievo-nordest.pmtiles" "$OUT/rilievo/sentieri-nordest.bin.gz"
for f in "$@"; do
  n=$(basename "$f")
  # Sotto i 2 GB liberi la WebView cancella tutti i dati delle app web, mappe comprese (docs/rilievo-quote.md)
  free=$(a shell df -k /data | tail -1 | awk '{print $4}'); need=$(( $(stat -c %s "$f") * 2 / 1024 + 2300000 ))
  [ "$free" -gt "$need" ] || { echo "Poco spazio sul telefono per $n: liberi $((free/1000)) MB, servono $((need/1000)) MB"; exit 1; }
  # push e non exec-in: con file grandi exec-in si pianta (24/12/2026, fermo a 270 MB)
  a push "$f" "/data/local/tmp/$n" >/dev/null
  a shell "run-as $PKG cp /data/local/tmp/$n files/$n; rm /data/local/tmp/$n"
  got=$(node cdp.mjs "const r=await fetch(Capacitor.convertFileSrc('/data/user/0/$PKG/files/$n')); if(!r.ok) return 'HTTP '+r.status; const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('offline-maps',{create:true}); const h=await d.getFileHandle('$n',{create:true}); await r.body.pipeTo(await h.createWritable()); return (await h.getFile()).size")
  a shell "run-as $PKG rm files/$n"
  [ "$got" = "$(stat -c %s "$f")" ] && echo "ok $n $got" || { echo "ERRORE $n: $got"; exit 1; }
done
echo "Riavviare l'app di prova per usare le mappe."

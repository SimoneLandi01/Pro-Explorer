#!/usr/bin/env bash
# Scenari in «Pro Explorer Test» con la modalità aereo vera, poi la rimette com'era. Un minuto.
# Uso: bash scripts/test-telefono/aereo.sh [scenari]   senza argomenti: mappe e satellite salvati
# ATTENZIONE: spegne anche l'hotspot. Prima il computer va collegato a un'altra rete.
cd "$(dirname "$0")" || exit 1
A="${LOCALAPPDATA//\\//}/Android/Sdk/platform-tools/adb.exe"
prima=$("$A" -d shell cmd connectivity airplane-mode | tr -d '\r')
case "$prima" in enabled|disabled) ;; *) echo "Telefono non leggibile: $prima"; exit 1;; esac
rimetti() { [ "$prima" = disabled ] && "$A" -d shell cmd connectivity airplane-mode disable; echo "modalità aereo: $("$A" -d shell cmd connectivity airplane-mode | tr -d '\r')"; }
trap rimetti EXIT
"$A" -d shell cmd connectivity airplane-mode enable; sleep 3
node scenari.mjs ${@:-mappa-offline satellite-salvato centro-mappe}

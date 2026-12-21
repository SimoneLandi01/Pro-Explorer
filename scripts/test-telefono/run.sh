# uso: bash run.sh "parola"
cd "$(dirname "$0")"; export PATH="/c/Program Files/nodejs:$PATH"
bash clear.sh; sleep 1
node cdp.mjs mon.js > out.txt & sleep 0.2
"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -s RFCN504YLCN shell input text "$(echo "$1" | sed 's/ /%s/g')"
wait; cat out.txt

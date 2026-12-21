# Funzioni di prova. Uso: source scripts/test-telefono/t.sh ; js "codice" ; tapt "testo" ; typ "parola" ; key KEYCODE_BACK
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="/c/Program Files/nodejs:$PATH"
a(){ "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -s RFCN504YLCN "$@"; }
js(){ node "$D/cdp.mjs" "$1"; }
# tocca il primo elemento visibile il cui testo (foglia) è esattamente $1 (o contiene, se $2=c)
tapt(){ local xy; xy=$(js "const want=$(printf '%s' "$1" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))'); const mode='${2:-e}'; const els=[...document.querySelectorAll('body *')].filter(e=>{const t=(e.innerText||'').trim(); const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&(mode==='c'?t.includes(want):t===want);}); els.sort((x,y)=>x.innerText.length-y.innerText.length); const e=els[0]; if(!e) return 'NONE'; const r=e.getBoundingClientRect(); return Math.round((r.x+r.width/2)*devicePixelRatio)+' '+Math.round((r.y+r.height/2)*devicePixelRatio);"); if [ "$xy" = NONE ]; then echo "NON TROVATO: $1"; return 1; fi; a shell input tap $xy; echo "tap $1 @ $xy"; }
typ(){ a shell input text "$(echo "$1" | sed 's/ /%s/g')"; }
key(){ a shell input keyevent "$1"; }

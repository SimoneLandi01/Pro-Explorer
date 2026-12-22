a(){ "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d "$@"; }
a shell input keyevent KEYCODE_MOVE_END; a shell input keyevent $(printf 'KEYCODE_DEL %.0s' $(seq 1 25))

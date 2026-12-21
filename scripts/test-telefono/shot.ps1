$dir = $PSScriptRoot
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
$raw = Join-Path $dir 's.png'
$out = Join-Path $dir 's3.png'
& cmd /c "`"$adb`" -s RFCN504YLCN exec-out screencap -p > `"$raw`""
Add-Type -AssemblyName System.Drawing
$i = [Drawing.Image]::FromFile($raw)
$b = New-Object Drawing.Bitmap 300, 667
$g = [Drawing.Graphics]::FromImage($b)
$g.DrawImage($i, 0, 0, 300, 667)
$b.Save($out, [Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $b.Dispose(); $i.Dispose()

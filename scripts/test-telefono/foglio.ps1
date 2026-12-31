param($dir,$prefix,$names,$out)
Add-Type -AssemblyName System.Drawing
$n=$names -split ','; $w=300
$first=[Drawing.Image]::FromFile("$dir\$prefix$($n[0]).png"); $h=[int]($first.Height*$w/$first.Width); $first.Dispose()
$b=New-Object Drawing.Bitmap ($w*$n.Count),$h; $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'
for($i=0;$i -lt $n.Count;$i++){ $m=[Drawing.Image]::FromFile("$dir\$prefix$($n[$i]).png"); $g.DrawImage($m,$i*$w,0,$w,$h); $m.Dispose() }
$b.Save($out); $g.Dispose(); $b.Dispose()

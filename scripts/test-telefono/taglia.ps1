param($in,$out,[double]$from=0.3,[int]$w=420)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in); $y=[int]($i.Height*$from); $h=$i.Height-$y; $H2=[int]($w*$h/$i.Width)
$b=New-Object Drawing.Bitmap $w,$H2; $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'
$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,$w,$H2),(New-Object Drawing.Rectangle 0,$y,$i.Width,$h),'Pixel'); $b.Save($out)

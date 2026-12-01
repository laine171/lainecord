# Draws the Lainecord logo as a PNG and an ICO
param([Parameter(Mandatory)][string]$OutDir)
Add-Type -AssemblyName System.Drawing

function New-Logo([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $u = $size / 256.0

    function RoundRect([double]$x, [double]$y, [double]$w, [double]$h, [double]$r) {
        $p = New-Object System.Drawing.Drawing2D.GraphicsPath
        $d = $r * 2
        $p.AddArc($x, $y, $d, $d, 180, 90)
        $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
        $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
        $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
        $p.CloseFigure()
        return $p
    }

    # Rounded tile
    $tile = RoundRect (8 * $u) (8 * $u) (240 * $u) (240 * $u) (66 * $u)
    $rect = New-Object System.Drawing.RectangleF 0, 0, $size, $size
    $fill = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 124, 92, 255)), ([System.Drawing.Color]::FromArgb(255, 240, 78, 150)), 50
    $g.FillPath($fill, $tile)

    # Soft light from the top
    $sheen = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(80, 255, 255, 255)), ([System.Drawing.Color]::FromArgb(0, 255, 255, 255)), 90
    $g.FillPath($sheen, $tile)

    # An island pill above a rounded L
    $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
    $pill = RoundRect (92 * $u) (46 * $u) (72 * $u) (24 * $u) (12 * $u)
    $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(150, 255, 255, 255))), $pill)
    $pen = New-Object System.Drawing.Pen $white.Color, (30 * $u)
    $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
    $g.DrawLines($pen, [System.Drawing.PointF[]]@(
        (New-Object System.Drawing.PointF (98 * $u), (104 * $u)),
        (New-Object System.Drawing.PointF (98 * $u), (188 * $u)),
        (New-Object System.Drawing.PointF (164 * $u), (188 * $u))))
    $g.Dispose()
    return $bmp
}

$png = New-Logo 256
$png.Save((Join-Path $OutDir 'logo.png'), [System.Drawing.Imaging.ImageFormat]::Png)

# ICO with PNG images inside
$images = foreach ($s in 16, 24, 32, 48, 64, 128, 256) {
    $ms = New-Object System.IO.MemoryStream
    (New-Logo $s).Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    [pscustomobject]@{ Size = $s; Bytes = $ms.ToArray() }
}
$fs = [System.IO.File]::Create((Join-Path $OutDir 'logo.ico'))
$w = New-Object System.IO.BinaryWriter $fs
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$images.Count)
$offset = 6 + 16 * $images.Count
foreach ($i in $images) {
    $dim = if ($i.Size -eq 256) { 0 } else { $i.Size }
    $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$i.Bytes.Length); $w.Write([uint32]$offset)
    $offset += $i.Bytes.Length
}
foreach ($i in $images) { $w.Write($i.Bytes) }
$w.Dispose()

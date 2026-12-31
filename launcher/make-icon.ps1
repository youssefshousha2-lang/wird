# Generates multi-resolution Windows .ico AND PWA PNG icons (180, 192, 512) for WIRD (وِرد)
param(
    [string]$OutIcoPath = (Join-Path $PSScriptRoot "wird.ico"),
    [string]$OutIconsDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "public\icons")
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $OutIconsDir | Out-Null

function New-WirdBitmap([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    $pad = [float]($size * 0.05)
    $w = [float]($size - $pad * 2)
    $r = [float]($size * 0.22)
    $d = $r * 2

    # Rounded Deep Emerald background (#0F4C3A)
    $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bgPath.AddArc($pad, $pad, $d, $d, 180, 90)
    $bgPath.AddArc($pad + $w - $d, $pad, $d, $d, 270, 90)
    $bgPath.AddArc($pad + $w - $d, $pad + $w - $d, $d, $d, 0, 90)
    $bgPath.AddArc($pad, $pad + $w - $d, $d, $d, 90, 90)
    $bgPath.CloseFigure()

    $emeraldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 15, 76, 58))
    $g.FillPath($emeraldBrush, $bgPath)

    # Subtle Antique Gold inner hairline border (#C9A45C)
    $ringPad = [float]($size * 0.105)
    $ringW = [float]($size - $ringPad * 2)
    $ringR = [float]($size * 0.17)
    $rd = $ringR * 2
    $ringPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $ringPath.AddArc($ringPad, $ringPad, $rd, $rd, 180, 90)
    $ringPath.AddArc($ringPad + $ringW - $rd, $ringPad, $rd, $rd, 270, 90)
    $ringPath.AddArc($ringPad + $ringW - $rd, $ringPad + $ringW - $rd, $rd, $rd, 0, 90)
    $ringPath.AddArc($ringPad, $ringPad + $ringW - $rd, $rd, $rd, 90, 90)
    $ringPath.CloseFigure()

    $ringPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(125, 201, 164, 92), [Math]::Max(1.0, $size * 0.024))
    $g.DrawPath($ringPen, $ringPath)

    # Open Mushaf book emblem in Warm Alabaster (#FAF8F3)
    $stroke = [Math]::Max(1.4, $size * 0.048)
    $bookPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 250, 248, 243), $stroke)
    $bookPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $bookPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $bookPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

    $bookPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    # Left page top curve -> center spine -> right page top curve
    $xL = $size * 0.24
    $xC = $size * 0.50
    $xR = $size * 0.76
    $yTop = $size * 0.34
    $ySpineTop = $size * 0.42
    $yBot = $size * 0.70
    $ySpineBot = $size * 0.77

    $bookPath.AddBezier($xL, $yTop, $size * 0.35, $yTop, $size * 0.44, $size * 0.37, $xC, $ySpineTop)
    $bookPath.AddBezier($xC, $ySpineTop, $size * 0.56, $size * 0.37, $size * 0.65, $yTop, $xR, $yTop)
    $bookPath.AddLine($xR, $yTop, $xR, $yBot)
    $bookPath.AddBezier($xR, $yBot, $size * 0.65, $yBot, $size * 0.56, $size * 0.72, $xC, $ySpineBot)
    $bookPath.AddBezier($xC, $ySpineBot, $size * 0.44, $size * 0.72, $size * 0.35, $yBot, $xL, $yBot)
    $bookPath.CloseFigure()
    $g.DrawPath($bookPen, $bookPath)

    # Gold center spine & star dot
    $goldPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 212, 174, 94), [Math]::Max(1.3, $size * 0.044))
    $goldPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $goldPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($goldPen, $xC, $ySpineTop, $xC, $ySpineBot)

    $dotR = [float]($size * 0.042)
    $goldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 212, 174, 94))
    $g.FillEllipse($goldBrush, $xC - $dotR, $size * 0.23 - $dotR, $dotR * 2, $dotR * 2)

    $goldBrush.Dispose()
    $goldPen.Dispose()
    $bookPath.Dispose()
    $bookPen.Dispose()
    $ringPen.Dispose()
    $ringPath.Dispose()
    $emeraldBrush.Dispose()
    $bgPath.Dispose()
    $g.Dispose()
    return $bmp
}

# Save PWA PNG icons
foreach ($pngSpec in @(
    @{ Size = 180; Name = "apple-touch-icon.png" },
    @{ Size = 192; Name = "icon-192.png" },
    @{ Size = 512; Name = "icon-512.png" }
)) {
    $b = New-WirdBitmap $pngSpec.Size
    $b.Save((Join-Path $OutIconsDir $pngSpec.Name), [System.Drawing.Imaging.ImageFormat]::Png)
    $b.Dispose()
}

# Save multi-resolution Windows ICO
$sizes = @(16, 32, 48, 64, 128, 256)
$pngStreams = @()
foreach ($sz in $sizes) {
    $bmp = New-WirdBitmap $sz
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngStreams += ,@($sz, $ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
}

$outStream = New-Object System.IO.FileStream($OutIcoPath, [System.IO.FileMode]::Create)
$bw = New-Object System.IO.BinaryWriter($outStream)
$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]$pngStreams.Count)

$offset = 6 + (16 * $pngStreams.Count)
foreach ($entry in $pngStreams) {
    $sz = [int]$entry[0]
    $bytes = [byte[]]$entry[1]
    $dimByte = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
    $bw.Write($dimByte)
    $bw.Write($dimByte)
    $bw.Write([byte]0)
    $bw.Write([byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$bytes.Length)
    $bw.Write([UInt32]$offset)
    $offset += $bytes.Length
}
foreach ($entry in $pngStreams) {
    $bw.Write([byte[]]$entry[1])
}
$bw.Flush()
$bw.Close()
$outStream.Close()
Write-Host "Generated WIRD Windows ICO & PWA PNG icons successfully."

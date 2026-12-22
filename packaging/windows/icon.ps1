$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$sizes=@(16,24,32,48,64,128,256)
$images=foreach($s in $sizes){
    $bitmap=[Drawing.Bitmap]::new($s,$s)
    $g=[Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.ScaleTransform($s/48,$s/48)
    $tile=[Drawing.Drawing2D.GraphicsPath]::new()
    $tile.AddArc(0,0,18,18,180,90)
    $tile.AddArc(30,0,18,18,270,90)
    $tile.AddArc(30,30,18,18,0,90)
    $tile.AddArc(0,30,18,18,90,90)
    $tile.CloseFigure()
    $navy=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(26,30,38))
    $orange=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(255,106,43))
    $g.FillPath($navy,$tile)
    $g.FillRectangle($orange,8,10,32,7)
    $g.FillRectangle($orange,20,16,8,22)
    $g.FillPolygon($orange,[Drawing.Point[]]@([Drawing.Point]::new(10,20),[Drawing.Point]::new(17,20),[Drawing.Point]::new(17,26)))
    $g.FillPolygon($orange,[Drawing.Point[]]@([Drawing.Point]::new(38,20),[Drawing.Point]::new(31,20),[Drawing.Point]::new(31,26)))
    $stream=[IO.MemoryStream]::new()
    $bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    [pscustomobject]@{Size=$s; Data=$stream.ToArray()}
    foreach($item in $stream,$orange,$navy,$tile,$g,$bitmap){$item.Dispose()}
}
$writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'TALOS.ico')))
try{
    $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$sizes.Count)
    $offset=6+16*$sizes.Count
    foreach($i in $images){
        $writer.Write([byte]($i.Size%256));$writer.Write([byte]($i.Size%256))
        $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]32)
        $writer.Write([int]$i.Data.Length);$writer.Write([int]$offset)
        $offset+=$i.Data.Length
    }
    foreach($i in $images){$writer.Write([byte[]]$i.Data)}
} finally {$writer.Dispose()}

param(
    [Parameter(Mandatory=$true)][string]$Node,
    [string]$CreateIn
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Cli = Join-Path $Root 'src\cli.ts'
Set-Location -LiteralPath $Root
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Invoke-TalosControl([string[]]$Commands) {
    # Never copy Studio's private URL to the tray, clipboard or logs.
    $result = & $Node $Cli @Commands 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'TALOS command failed' }
    if ($Commands[0] -eq 'status') {
        if (($result | ConvertFrom-Json).running) { return 'Studio running' }
        return 'Studio stopped'
    }
    return 'Request sent'
}
function Show-TalosStatus([string[]]$Commands) {
    try { $message = Invoke-TalosControl $Commands }
    catch { $message = 'Check TALOS diagnostics in the terminal.' }
    $tray.ShowBalloonTip(2500, 'TALOS', $message, [System.Windows.Forms.ToolTipIcon]::Info)
}
$bitmap = New-Object System.Drawing.Bitmap(32,32)
$draw = [System.Drawing.Graphics]::FromImage($bitmap)
$draw.Clear([System.Drawing.Color]::FromArgb(24,33,43))
$draw.FillRectangle([System.Drawing.Brushes]::Turquoise,5,6,22,5)
$draw.FillRectangle([System.Drawing.Brushes]::Turquoise,13,10,6,17)
$draw.Dispose()
$icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$tray = New-Object System.Windows.Forms.NotifyIcon
$menu = New-Object System.Windows.Forms.ContextMenuStrip
try {
    $tray.Icon = $icon
    $tray.Text = 'TALOS Studio'
    $tray.ContextMenuStrip = $menu
    $open = { Show-TalosStatus @('start','--open','--background') }
    $tray.add_DoubleClick($open)
    $menu.Items.Add('Open Studio').add_Click($open)
    $menu.Items.Add('Status').add_Click({ Show-TalosStatus @('status') })
    $menu.Items.Add('Stop Studio').add_Click({ Show-TalosStatus @('stop') })
    $menu.Items.Add('Exit tray only').add_Click({ [System.Windows.Forms.Application]::ExitThread() })
    if ($CreateIn) {
        $iconPath = Join-Path $CreateIn 'TALOS.ico'
        $file = [System.IO.File]::Open($iconPath, [System.IO.FileMode]::CreateNew)
        try { $icon.Save($file) } finally { $file.Dispose() }
        $shell = New-Object -ComObject WScript.Shell
        function New-TalosShortcut($Name,$Program,$Arguments) {
            $path = Join-Path $CreateIn ($Name + '.lnk')
            if (Test-Path -LiteralPath $path) { throw 'Shortcut already exists' }
            $link = $shell.CreateShortcut($path)
            $link.TargetPath = $Program
            $link.Arguments = $Arguments
            $link.Description = $Name
            $link.WorkingDirectory = $Root
            $link.IconLocation = $iconPath + ',0'
            $link.Save()
            $check = $shell.CreateShortcut($path)
            if ($check.TargetPath -ne $Program -or $check.Arguments -ne $Arguments -or $check.WorkingDirectory -ne $Root) { throw 'Shortcut verification failed' }
        }
        New-TalosShortcut 'TALOS Studio' $Node ('"' + $Cli + '" desktop')
        New-TalosShortcut 'TALOS Tray' (Join-Path $PSHOME 'powershell.exe') ('-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $PSCommandPath + '" -Node "' + $Node + '"')
    } else {
        $tray.Visible = $true
        [System.Windows.Forms.Application]::Run()
    }
} finally {
    $tray.Visible = $false
    $tray.Dispose()
    $menu.Dispose()
    $icon.Dispose()
    $bitmap.Dispose()
}

#requires -Version 7.2
# Run in a fresh pwsh process on a disposable Windows account.
param([string]$Tag)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\version.ps1"
$info = Get-TalosVersion $Tag
$group = $info.NAME
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) $group
$reg = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{$($info.GUID)}_is1"
if ((Test-Path $reg) -or (Test-Path -LiteralPath $menu) -or (Test-Path -LiteralPath "$env:LOCALAPPDATA\Programs\$group")) {
    throw "Existing $group installation or shortcuts. Use a clean account."
}
$file = "TALOS-$($info.VERSION)-windows-x64-setup.exe"
$installer = (Resolve-Path -LiteralPath "$PSScriptRoot\..\..\dist\windows\$file").Path
$hash = (Get-FileHash -LiteralPath $installer).Hash.ToLowerInvariant()
if ((Get-Content -Raw -LiteralPath "$installer.sha256") -cne ($hash + '  ' + $file + [char]10)) {
    throw 'Installer checksum mismatch'
}
$temp = [IO.Path]::GetTempPath()
$qa = Join-Path $temp ("TALOS QA " + [guid]::NewGuid())
$target = Join-Path $qa 'Installed App'
$launch = Join-Path $target 'TALOS.exe'
$node = Join-Path $target 'runtime\node.exe'
$cli = Join-Path $target 'app\src\cli.ts'
$remove = Join-Path $target 'unins000.exe'
function Invoke-TalosLauncher([string]$Mode) {
    $child = Start-Process -FilePath $launch -ArgumentList $Mode -WindowStyle Hidden -PassThru
    if (!$child.WaitForExit(65000) -or $child.ExitCode -ne 0) { throw "Launcher failed in mode $Mode" }
}

$env:Path = "$env:WINDIR\System32;$env:WINDIR"
if (Get-Command node.exe,npm.cmd -ErrorAction SilentlyContinue) { throw 'Ambient runtime on PATH' }
New-Item -ItemType Directory -Path $qa | Out-Null
$options = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /CURRENTUSER /DIR="' + $target + '" /TASKS=""'
$setup = Start-Process -FilePath $installer -ArgumentList $options -WindowStyle Hidden -PassThru -Wait
if ($setup.ExitCode) { throw "Installation failed with $($setup.ExitCode)" }
$record = Get-ItemProperty -LiteralPath $reg
if ($record.InstallLocation.TrimEnd('\') -ne $target -or $record.UninstallString -ne ('"' + $remove + '"')) {
    throw 'Unexpected registration. Refusing to remove an unknown installation.'
}
$local = $env:LOCALAPPDATA
Push-Location
try {
    if ($record.DisplayVersion -ne $info.VERSION -or (Get-Item $launch).VersionInfo.ProductVersion -ne $info.VERSION) {
        throw 'Installed version mismatch'
    }
    $links = New-Object -ComObject WScript.Shell
    foreach ($name in $group, "Stop $group") {
        $link = $links.CreateShortcut("$menu\$name.lnk")
        if ($link.TargetPath -ne $launch -or ($name -ne $group -and $link.Arguments -ne '--stop')) {
            throw "Invalid shortcut $name"
        }
    }
    $env:LOCALAPPDATA = Join-Path $qa 'Test user'
    $profileRoot = Join-Path $env:LOCALAPPDATA "TALOS\$($info.PROFILE)"
    $env:TALOS_HOME = Join-Path $profileRoot 'State'
    $env:TALOS_PERMITS = $env:TALOS_VAULT = $env:TALOS_READERS = ''
    $control = Join-Path $env:TALOS_HOME 'studio-control.json'
    foreach ($round in 1, 2) {
        Invoke-TalosLauncher '--start'
        try {
            Set-Location -LiteralPath "$profileRoot\Workspace"
            $status = & $node $cli status | ConvertFrom-Json
            if (!$status.running -or (Get-Process -Id $status.pid).Path -ne $node) { throw 'Expected private runtime' }
            $port = (Get-Content $control -Raw | ConvertFrom-Json).port
            foreach ($component in '', 'app.js', 'app.css') {
                $asset = Invoke-WebRequest -Uri "http://127.0.0.1:$port/$component" -TimeoutSec 10
                if ($asset.StatusCode -ne 200 -or !$asset.RawContentLength) { throw 'Studio asset failure' }
            }
            if ($round -eq 1) {
                & $node $cli register "$target\app\examples\atlas.json" | Out-Null
            }
            $run = & $node $cli run Atlas 'Installer smoke check' | ConvertFrom-Json
            if ($run.task.state -ne 'succeeded') { throw 'Offline agent failed' }
            Write-Output "Studio assets and offline Atlas passed on launch $round with no system Node on PATH."
        } finally {
            Invoke-TalosLauncher '--stop'
        }
        for ($i = 0; $i -lt 50 -and (Test-Path $control); $i++) { Start-Sleep -Milliseconds 200 }
        if (Test-Path $control) { throw 'Controller failed to close' }
    }
    $state = Join-Path $env:TALOS_HOME 'core.sqlite'
    $before = (Get-FileHash $state).Hash
} finally {
    Pop-Location
    $env:LOCALAPPDATA = $local
    $result = Start-Process -FilePath $remove -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -WindowStyle Hidden -Wait -PassThru
    if ($result.ExitCode) { throw 'Uninstall failed' }
}
for ($i = 0; $i -lt 50 -and (Test-Path $remove); $i++) { Start-Sleep -Milliseconds 200 }
foreach ($item in $launch, $node, $remove, $reg, $menu) {
    if (Test-Path -LiteralPath $item) { throw "Uninstall left $item" }
}
if ((Get-FileHash $state).Hash -ne $before) { throw 'Uninstall changed user state' }
Write-Output 'Uninstall removed the program, runtime and shortcuts and preserved the test database.'
if ((Resolve-Path -LiteralPath $qa).Path -eq $qa -and (Split-Path $qa -Parent) -eq $temp.TrimEnd('\')) {
    Remove-Item -LiteralPath $qa -Recurse -Force
}

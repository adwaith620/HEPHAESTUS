#requires -Version 7.2
param([string]$Tag, [string]$ToolCache)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (!$IsWindows -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Build on Windows x64' }
. "$PSScriptRoot\version.ps1"
$values = Get-TalosVersion $Tag
if ($ToolCache) { $ToolCache = (Resolve-Path -LiteralPath $ToolCache).Path }
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
$out = Join-Path $repo 'dist\windows'
$temp = [IO.Path]::GetTempPath()
$stage = Join-Path $temp ("talos-build-" + [guid]::NewGuid())
$oldPath, $oldInclude, $oldLib = $env:Path, $env:INCLUDE, $env:LIB

function Get-TalosInput($File, $Url, $Hash) {
    $dest = Join-Path $stage $File
    if ($ToolCache) {
        Copy-Item -LiteralPath (Join-Path $ToolCache $File) -Destination $dest
    } else {
        Invoke-WebRequest -Uri $Url -OutFile $dest -MaximumRetryCount 2 -TimeoutSec 180
    }
    if ((Get-FileHash -LiteralPath $dest).Hash -ne $Hash) { throw "SHA-256 mismatch for $File" }
    if ($File.EndsWith('.exe') -and (Get-AuthenticodeSignature -LiteralPath $dest).Status -ne 'Valid') {
        throw "Invalid signature on $File"
    }
}

Push-Location -LiteralPath $repo
try {
    $commit = git rev-parse --verify HEAD
    if ($LASTEXITCODE -or $commit -cnotmatch '^[0-9a-f]{40}$') { throw 'Missing Git revision' }
    $changes = git status --porcelain
    if ($LASTEXITCODE -or $changes) { throw 'Build from a clean checkout' }
    $values.COMMIT = $commit
    Write-Output "Building $($values.NAME) $($values.VERSION) from $commit"
    New-Item -ItemType Directory -Path $stage | Out-Null
    git archive --format=tar "--output=$stage\source.tar" $commit
    if ($LASTEXITCODE) { throw 'Git archive failed' }
    Set-Location -LiteralPath $stage
    New-Item -ItemType Directory -Path app | Out-Null
    tar.exe -xf source.tar -C app
    if ($LASTEXITCODE) { throw 'Source extraction failed' }

    Get-TalosInput 'node.exe' 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe' '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
    Get-TalosInput 'NODE-LICENSE.txt' 'https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE' '0d3371e921ea91519c5fb046f169eb2fb3ac3a9cee53d06a7e87604425dc491b'
    Get-TalosInput 'inno.exe' 'https://github.com/jrsoftware/issrc/releases/download/is-6_7_4/innosetup-6.7.4.exe' 'a549929319f9120716677c685535ca4671e4b937b5fdc87e2585f32d8eb30e8c'
    $options = '/PORTABLE=1 /CURRENTUSER /NOICONS /SP- /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR="' + $stage + '\inno"'
    $inno = Start-Process -FilePath "$stage\inno.exe" -ArgumentList $options -PassThru -WindowStyle Hidden -Wait
    if ($inno.ExitCode -ne 0 -or (Get-FileHash 'inno\ISCC.exe').Hash -ne 'f02fa0e5f237b47d7ed1edae9b991866ec94fe02af61eb6a73e94f92fe8e0604') {
        throw 'Unexpected portable compiler'
    }

    Set-Location -LiteralPath "$stage\app"
    npm.cmd ci --omit=dev --ignore-scripts --no-fund --no-audit
    if ($LASTEXITCODE) { throw 'Locked production install failed' }
    & "$stage\node.exe" tools/release.mjs --check
    if ($LASTEXITCODE) { throw 'Release metadata check failed' }
    & "$stage\node.exe" --input-type=module -e "import {prepareStudio} from './src/studio/assets.ts'; await prepareStudio()"
    if ($LASTEXITCODE -or !(Test-Path 'node_modules\.talos-*.json')) { throw 'Studio build failed' }
    Set-Location -LiteralPath $stage
    foreach ($template in 'launcher.cpp', 'launcher.rc', 'setup.iss', 'getting-started.txt') {
        $source = Get-Content -Raw -LiteralPath "app\packaging\windows\$template"
        foreach ($key in $values.Keys) { $source = $source.Replace("@$key@", $values[$key]) }
        if ($source -cmatch '@[A-Z]+@') { throw "Unresolved template in $template" }
        $file = if ($template -eq 'getting-started.txt') { 'Getting started.txt' } else { $template }
        Set-Content -LiteralPath $file -Value $source -NoNewline -Encoding utf8NoBOM
    }
    Copy-Item -LiteralPath 'app\packaging\windows\icon.ps1' -Destination .
    & .\icon.ps1
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    $vs=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    $vc=Join-Path $vs 'VC\Tools\MSVC'
    $tools=(Get-ChildItem $vc -Directory | Sort-Object {[version]$_.Name} -Descending | Select-Object -First 1).FullName
    $kit=Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10'
    $sdk=(Get-ChildItem "$kit\Include" -Directory | Sort-Object {[version]$_.Name} -Descending | Select-Object -First 1).Name
    $env:INCLUDE="$tools\include;$kit\Include\$sdk\ucrt;$kit\Include\$sdk\shared;$kit\Include\$sdk\um"
    $env:LIB="$tools\lib\x64;$kit\Lib\$sdk\ucrt\x64;$kit\Lib\$sdk\um\x64"
    $env:PATH="$tools\bin\Hostx64\x64;$kit\bin\$sdk\x64;"+$env:PATH
    & "$kit\bin\$sdk\x64\rc.exe" /nologo launcher.rc
    if($LASTEXITCODE -ne 0){throw 'Resource build failed'}
    & "$tools\bin\Hostx64\x64\cl.exe" /nologo /std:c++17 /MT /O2 /EHsc /W4 /DUNICODE /D_UNICODE /guard:cf /Fe:TALOS.exe launcher.cpp launcher.res /link /SUBSYSTEM:WINDOWS /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /CETCOMPAT /GUARD:CF user32.lib shell32.lib
    if($LASTEXITCODE -ne 0){throw 'Launcher build failed'}
    & .\inno\ISCC.exe /Q setup.iss
    if ($LASTEXITCODE) { throw 'Installer compilation failed' }
    $exe = Get-Item -LiteralPath "output\TALOS-$($values.VERSION)-windows-x64-setup.exe"
    $sum = (Get-FileHash -LiteralPath $exe.FullName).Hash.ToLowerInvariant()
    New-Item -ItemType Directory -Path $out -Force | Out-Null
    Copy-Item -LiteralPath $exe.FullName -Destination $out
    $line = $sum + '  ' + $exe.Name
    [IO.File]::WriteAllText("$out\$($exe.Name).sha256", $line + [char]10, [Text.Encoding]::ASCII)
    Write-Output $line
} finally {
    Pop-Location
    $env:Path, $env:INCLUDE, $env:LIB = $oldPath, $oldInclude, $oldLib
    if ((Test-Path -LiteralPath $stage) -and (Resolve-Path -LiteralPath $stage).Path -eq $stage -and
        (Split-Path $stage -Parent) -eq $temp.TrimEnd('\')) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}

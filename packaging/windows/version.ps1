# Keep these IDs and profiles stable across upgrades within each channel.
function Get-TalosVersion([string]$Tag) {
    $package = (Get-Content -Raw -LiteralPath "$PSScriptRoot\..\..\package.json" | ConvertFrom-Json).version
    if (!$Tag) { $Tag = "v$package" }
    $part = '(?:0|[1-9][0-9]{0,4})'
    if ($Tag -cnotmatch "\Av($part\.$part\.$part)(?:-(beta|rc)\.([1-9][0-9]{0,4}))?\z") {
        throw 'Use vX.Y.Z, vX.Y.Z-beta.N or vX.Y.Z-rc.N'
    }
    $base = $Matches[1]
    $channel = $Matches[2]
    $version = $Tag.Substring(1)
    $numeric = "$base.$([int]$Matches[3])"
    if ($package -cnotin $base, $version) { throw 'Release tag does not match package.json' }
    foreach ($part in $numeric.Split('.')) {
        if ([int]$part -gt 65535) { throw 'Windows version component exceeds 65535' }
    }
    $name = 'TALOS Studio'
    $profile = 'Stable'
    $guid = '14BB137A-778E-4527-94AA-E9ABD66320A5'
    if ($channel -eq 'beta') {
        $name += ' Beta'
        $profile = 'Beta'
        $guid = '728AE71D-5D83-43FD-8B93-3C88052C7522'
    } elseif ($channel -eq 'rc') {
        $name += ' RC'
        $profile = 'RC'
        $guid = 'D0DAA564-D77D-4495-BE20-7D249674C903'
    }
    return @{
        VERSION = $version
        NUMERIC = $numeric
        RESOURCE = $numeric.Replace('.', ',')
        FLAGS = if ($channel) { 'VS_FF_PRERELEASE' } else { '0' }
        NAME = $name
        PROFILE = $profile
        GUID = $guid
    }
}

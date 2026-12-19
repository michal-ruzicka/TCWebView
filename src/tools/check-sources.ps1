# Checks run by build.cmd before it compiles anything: the version is the
# same everywhere, and every third-party file is the one its manifest pins.
# Windows PowerShell 5.1; reads only the repository.
[CmdletBinding()]
param()
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

# The version is X.Y.Z, with "-devel" while it is being developed (as in the
# author's other Total Commander plugins). pluginst.inf carries it (CMake
# writes it into the version resource), and a release tag must be
# "v" + version, never a -devel one.
$version = (Select-String -Path src\pluginst.inf -Pattern '^version=(.+)$').Matches[0].Groups[1].Value.Trim()
if ($version -notmatch '^\d+\.\d+\.\d+(-devel)?$') { throw "pluginst.inf version '$version' is not X.Y.Z or X.Y.Z-devel." }
# The release ZIP's entries carry release-date (src/tools/package-release.ps1),
# so that rebuilding the same sources - also after a rebase, which changes
# commit times - gives the same bytes.
$releaseDate = (Select-String -Path src\pluginst.inf -Pattern '^release-date=(.+)$').Matches | Select-Object -First 1
if (-not $releaseDate -or $releaseDate.Groups[1].Value.Trim() -notmatch '^\d{4}-\d{2}-\d{2}$') { throw "pluginst.inf has no release-date=yyyy-MM-dd." }
[void][datetime]::ParseExact($releaseDate.Groups[1].Value.Trim(), "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture)
if ($env:GITHUB_REF_TYPE -eq "tag" -and $env:GITHUB_REF_NAME -ne "v$version") { throw "Tag $env:GITHUB_REF_NAME does not match version $version." }
if ($env:GITHUB_REF_TYPE -eq "tag" -and $version.EndsWith("-devel")) { throw "Tag $env:GITHUB_REF_NAME is a development version; drop -devel to release." }

function Assert-Hash([string]$path, [string]$expected, [string]$manifest) {
    if (-not (Test-Path -LiteralPath $path)) { throw "$path is missing." }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant()
    if ($hash -ne $expected) { throw "$path does not match $manifest." }
}

# JavaScript, CSS and fonts, committed as src/tools/fetch_assets.py took them
# from npm.
$assets = Get-Content -Raw -Encoding UTF8 src\third-party-assets.json | ConvertFrom-Json
$count = 0
foreach ($e in @($assets.files) + @($assets.notice)) {
    Assert-Hash (Join-Path "src\assets" $e.dest) $e.sha256 "src/third-party-assets.json"
    $count++
}

# C++ libraries, committed as src/tools/fetch_native_deps.py took them from
# their release archives.
$native = Get-Content -Raw -Encoding UTF8 src\third_party\manifest.json | ConvertFrom-Json
foreach ($lib in $native.libraries) {
    foreach ($p in $lib.sha256.PSObject.Properties) {
        Assert-Hash (Join-Path "src\third_party" $p.Name) $p.Value "src/third_party/manifest.json"
        $count++
    }
}

"Version $version of $($releaseDate.Groups[1].Value.Trim()); $count third-party files match their manifests."

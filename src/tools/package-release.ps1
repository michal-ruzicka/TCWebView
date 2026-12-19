# Packs what build.cmd built into dist\wlx-edge-viewer.v<version>.zip and
# adds the hash of the C++ libraries' manifest to build\buildinfo.txt.
# Windows PowerShell 5.1 (its .NET Framework writes the ZIP, as for the
# other Total Commander plugins).
[CmdletBinding()]
param(
    [string]$Out = "dist",
    [string]$BuildInfo = "build\buildinfo.txt",
    [switch]$AllowDirty
)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

if ($PSVersionTable.PSEdition -ne "Desktop") {
    Write-Warning "Run this in Windows PowerShell 5.1 (powershell.exe): another .NET may compress differently."
}

New-Item -ItemType Directory -Force -Path $Out | Out-Null
$manifestHash = (Get-FileHash -Algorithm SHA256 src\third_party\manifest.json).Hash.ToLowerInvariant()
Add-Content -Encoding ascii $BuildInfo "src/third_party/manifest.json $manifestHash"

# Named by the version, as the other Total Commander plugins' ZIPs, so a
# local build and CI's give the same name (check-sources.ps1 has checked
# that a release tag matches it).
$version = (Select-String -Path src\pluginst.inf -Pattern '^version=(.+)$').Matches[0].Groups[1].Value.Trim()

$releaseDate = (Select-String -Path src\pluginst.inf -Pattern '^release-date=(.+)$').Matches[0].Groups[1].Value.Trim()

# The license texts of the libraries linked into the plugin (Catch2 is
# used by the tests only).
& "$PSScriptRoot\make-release-zip.ps1" -Out "$Out\wlx-edge-viewer.v$version.zip" -Date $releaseDate -AllowDirty:$AllowDirty `
    -Git "LICENSE=LICENSE", "CHANGELOG.md=CHANGELOG.md", "src/assets=assets",
         "src/pluginst.inf=pluginst.inf", "src/edgeviewer.sample.ini=edgeviewer.sample.ini",
         "examples=examples",
         "src/third_party/wil/LICENSE=licenses/wil.txt",
         "src/third_party/webview2/LICENSE.txt=licenses/webview2.txt",
         "src/third_party/webview2/NOTICE.txt=licenses/webview2-notice.txt",
         "src/third_party/mini/LICENSE=licenses/mini.txt" `
    -File "build/x86/EdgeViewer.wlx=EdgeViewer.wlx",
          "build/x64/EdgeViewer.wlx64=EdgeViewer.wlx64"
Get-Content $BuildInfo

# Build a release ZIP whose bytes depend only on its inputs.
#
#   src\tools\make-release-zip.ps1 -Out dist\x.zip `
#       -Git "src/assets=assets", "LICENSE=LICENSE" `
#       -File "build/x64/TCWebView.wlx64=TCWebView.wlx64"
#
# -Git takes files under version control (a file, or every tracked file below
# a folder, symbolic links excepted) as they are checked out; .gitattributes
# fixes their line endings, so core.autocrlf cannot change them, and the
# script refuses to run while any of them has uncommitted changes (with
# -AllowDirty, as for a local build, it only warns). Untracked files are
# never packed.
# -File takes a built file from disk.
#
# Every entry gets the time -Date names (a release date, yyyy-MM-dd, taken as
# midnight; else SOURCE_DATE_EPOCH, else the commit time of HEAD), a sorted
# position and the same compression; the archive carries sha256sums.txt for
# its own contents. Runs in Windows PowerShell 5.1 (.NET Framework), the same
# ZIP writer as the other Total Commander plugins; another .NET may compress
# differently, so compare sha256sums.txt when the ZIP hashes differ.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Out,
    [string[]]$Git = @(),
    [string[]]$File = @(),
    [string]$Date = "",
    [switch]$AllowDirty
)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Split-Map([string]$item) {
    $i = $item.IndexOf("=")
    if ($i -lt 1) { throw "expected SRC=DEST, got '$item'" }
    return @($item.Substring(0, $i).TrimEnd("/"), $item.Substring($i + 1).Trim("/"))
}

function Invoke-Git {
    $output = & git -C $Root @args
    if ($LASTEXITCODE -ne 0) { throw "git $args failed" }
    return $output
}

$entries = @{}
foreach ($item in $Git) {
    $src, $dest = Split-Map $item
    $dirty = Invoke-Git status --porcelain --untracked-files=no -- $src
    if ($dirty) {
        $msg = "uncommitted changes under ${src}:`n$($dirty -join "`n")"
        if ($AllowDirty) { Write-Warning $msg } else { throw $msg }
    }
    # "<mode> <object> <stage>`t<path>"; symbolic links (120000) are left
    # out: a ZIP cannot hold one, and a checkout without core.symlinks has
    # a text file naming the target in its place.
    $paths = (Invoke-Git ls-files -s -z -- $src) -join "`n" -split "`0" | Where-Object { $_ -and -not $_.StartsWith("120000 ") } |
        ForEach-Object { $_.Substring($_.IndexOf("`t") + 1) }
    if (-not $paths) { throw "nothing committed at $src" }
    foreach ($path in $paths) {
        $rel = $path.Substring($src.Length).TrimStart("/")
        $name = (@($dest, $rel) | Where-Object { $_ }) -join "/"
        $entries[$name] = [System.IO.File]::ReadAllBytes((Join-Path $Root $path))
    }
}
foreach ($item in $File) {
    $src, $dest = Split-Map $item
    $entries[$dest] = [System.IO.File]::ReadAllBytes((Resolve-Path $src).Path)
}

$names = [string[]]@($entries.Keys)
[Array]::Sort($names, [StringComparer]::Ordinal)
$sha = [System.Security.Cryptography.SHA256]::Create()
function Get-Hex([byte[]]$data) { ([System.BitConverter]::ToString($sha.ComputeHash($data))).Replace("-", "").ToLowerInvariant() }
$sums = ($names | ForEach-Object { "$(Get-Hex $entries[$_])  $_`n" }) -join ""
# UTF-8 without a byte-order mark, as sha256sum -c reads it: ASCII would
# turn a non-ASCII file name (the example with Czech and Japanese letters
# in its name) into "?".
$entries["sha256sums.txt"] = (New-Object System.Text.UTF8Encoding($false)).GetBytes($sums)
$names = [string[]]@($entries.Keys)
[Array]::Sort($names, [StringComparer]::Ordinal)

if ($Date) {
    # The clock time is what a ZIP stores (no zone): midnight, wherever
    # the build runs.
    $time = [DateTimeOffset]::new([datetime]::ParseExact($Date, "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture), [TimeSpan]::Zero)
} else {
    $epoch = if ($env:SOURCE_DATE_EPOCH) { $env:SOURCE_DATE_EPOCH } else { (Invoke-Git log -1 --format=%ct).Trim() }
    $time = [DateTimeOffset]::FromUnixTimeSeconds([long]$epoch)
}
# ZIP stores local time in two-second steps from 1980 on: keep it exact.
$time = $time.AddSeconds(-($time.Second % 2))
if ($time.Year -lt 1980) { $time = [DateTimeOffset]::new(1980, 1, 1, 0, 0, 0, [TimeSpan]::Zero) }

# Combine, unlike Join-Path, keeps an absolute -Out as it is.
$OutPath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine((Get-Location).Path, $Out))
if (Test-Path $OutPath) { Remove-Item $OutPath }
$stream = [System.IO.File]::Open($OutPath, [System.IO.FileMode]::CreateNew)
try {
    $zip = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($name in $names) {
            $entry = $zip.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = $time
            $w = $entry.Open()
            try { $w.Write($entries[$name], 0, $entries[$name].Length) } finally { $w.Dispose() }
        }
    } finally { $zip.Dispose() }
} finally { $stream.Dispose() }

"$(Get-Hex ([System.IO.File]::ReadAllBytes($OutPath)))  $(Split-Path $OutPath -Leaf)"

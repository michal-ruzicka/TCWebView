# Runs the loaders' JavaScript tests (src\tests\js\index.html) in
# headless Microsoft Edge, which every supported Windows has, and fails
# unless the page reports "PASS". Called by build.cmd; Windows PowerShell
# 5.1; downloads nothing. On Linux: src/tools/run_js_tests.py.
#
# The result is read from --dump-dom on stdout and, when that comes back
# empty (headless Edge on Windows has been seen to write nothing there),
# from the line harness.js logs to the console, which --log-file puts in a
# file.
[CmdletBinding()]
param([string]$Browser = $env:TCWV_JS_BROWSER)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$page = Join-Path $Root "src\tests\js\index.html"
# The debugger Windows starts instead of $exe, if Image File Execution
# Options name one: directly, or (UseFilter) in a subkey whose
# FilterFullPath is $exe. Redirectors such as MSEdgeRedirect hook
# msedge.exe this way, and theirs drops command lines that start with
# "--": the browser then exits at once with code 0 and writes nothing.
function Get-IfeoDebugger([string]$exe) {
    $key = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\" + (Split-Path -Leaf $exe)
    if (-not (Test-Path $key)) { return $null }
    $item = Get-ItemProperty $key
    if ($item.PSObject.Properties["Debugger"]) { return $item.Debugger }
    if (-not ($item.PSObject.Properties["UseFilter"] -and $item.UseFilter)) { return $null }
    foreach ($sub in Get-ChildItem $key) {
        $f = Get-ItemProperty $sub.PSPath
        if ($f.PSObject.Properties["FilterFullPath"] -and $f.PSObject.Properties["Debugger"] -and
            [string]::Equals($f.FilterFullPath, $exe, [StringComparison]::OrdinalIgnoreCase)) { return $f.Debugger }
    }
    return $null
}

# The browsers to try, in order. -Browser or TCWV_JS_BROWSER names one
# outright. Otherwise Edge first, as the engine the plugin runs on, then
# Chrome. A hooked Edge is replaced by msedge_IFEO.exe, the link to it
# MSEdgeRedirect keeps next to msedge.exe for its own use and does not
# hook.
$browsers = @()
$hooked = @()
if ($Browser) {
    $hook = Get-IfeoDebugger $Browser
    if ($hook) { Write-Warning "Windows starts $hook in place of $Browser (Image File Execution Options)." }
    $browsers += $Browser
} else {
    $candidates = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
                    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
                    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
                    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
                    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
    foreach ($c in $candidates) {
        if (-not $c -or -not (Test-Path $c) -or $browsers -contains $c) { continue }
        $hook = Get-IfeoDebugger $c
        if (-not $hook) { $browsers += $c; continue }
        $hooked += "$c (Windows starts $hook instead)"
        $alias = Join-Path (Split-Path -Parent $c) "msedge_IFEO.exe"
        if ((Test-Path $alias) -and -not (Get-IfeoDebugger $alias) -and $browsers -notcontains $alias) {
            Write-Host "$c is redirected by $hook; trying $alias."
            $browsers += $alias
        }
    }
    if (-not $browsers) {
        $why = if ($hooked) { " Redirected: " + ($hooked -join "; ") + "." } else { "" }
        throw ("No usable Edge or Chrome was found.$why Pass -Browser <path to msedge.exe or chrome.exe>, " +
               "or set TCWV_JS_BROWSER for build.cmd.")
    }
}

# Get-Content -Raw gives $null, not "", for an empty file.
function Read-Text([string]$path) {
    if (Test-Path $path) { $t = Get-Content -Raw -Encoding UTF8 $path; if ($t) { return $t } }
    return ""
}

# Chromium's exit codes that a failed start here has been seen to give.
$exitNames = @{ 13 = "unsupported command line; in headless mode most often more than one URL" }

# Runs the page in $exe with a profile of its own under $dir (with the
# user's, a running browser would take the page over and this one would
# return at once). Returns the result text, or $null with the reasons
# in $script:why.
function Invoke-TestPage([string]$exe, [string]$dir) {
    New-Item -ItemType Directory -Force $dir | Out-Null
    $out = Join-Path $dir "result.html"
    $log = Join-Path $dir "console.log"
    $err = Join-Path $dir "stderr.txt"
    $arguments = @("--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                   "--user-data-dir=""$(Join-Path $dir 'profile')""",
                   "--enable-logging", "--v=0", "--log-file=""$log""", "--dump-dom", ([Uri]$page).AbsoluteUri)
    # Start-Process joins the list with spaces; keep that line for the report.
    Set-Content -Encoding UTF8 (Join-Path $dir "command.txt") ("""$exe"" " + ($arguments -join " "))
    $p = Start-Process -FilePath $exe -ArgumentList $arguments -NoNewWindow -PassThru `
        -RedirectStandardOutput $out -RedirectStandardError $err
    $null = $p.Handle  # without it, ExitCode of a Start-Process process stays empty
    if (-not $p.WaitForExit(120000)) {
        $p.Kill(); $script:why = "did not finish within two minutes"; return $null
    }

    $result = $null
    $m = [regex]::Match((Read-Text $out), '<pre id="result">([\s\S]*?)</pre>')
    if ($m.Success) { $result = [Net.WebUtility]::HtmlDecode($m.Groups[1].Value).Trim() }
    if (-not $result -or $result -eq "NOT RUN") {
        $m = [regex]::Match((Read-Text $log), 'EV-JS-TESTS ([A-Za-z0-9%._~!*()''-]+)')
        if ($m.Success) { $result = [Uri]::UnescapeDataString($m.Groups[1].Value).Trim() }
    }
    if ($result) { return $result }

    $code = $p.ExitCode
    $lines = @("exit code $code" + $(if ($exitNames.ContainsKey([int]$code)) { " ($($exitNames[[int]$code]))" } else { "" }))
    $lines += ((Read-Text $log) + "`n" + (Read-Text $err)) -split "`r?`n" |
        Where-Object { $_ -match ':(ERROR|FATAL)[:\]]' } | Select-Object -Last 10
    $script:why = $lines -join "`n    "
    return $null
}

$work = Join-Path $Root "build\js-tests"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
$result = $null
$failures = @()
for ($i = 0; $i -lt $browsers.Count -and -not $result; $i++) {
    $script:why = ""
    $result = Invoke-TestPage $browsers[$i] (Join-Path $work "run$($i + 1)")
    if (-not $result) {
        $failures += "$($browsers[$i]): $script:why"
        if ($i + 1 -lt $browsers.Count) { Write-Host "No result from $($browsers[$i]); trying $($browsers[$i + 1])." }
    }
}
if (-not $result) {
    throw ("The test page gave no result (see $work, command.txt and console.log in each run).`n" +
           ($failures -join "`n"))
}
Write-Host $result
if ($result -notmatch '^PASS ') { exit 1 }

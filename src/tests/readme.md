# TCWebView Tests

Unit and feature tests for the TCWebView Lister plugin, using [Catch2 v3](https://github.com/catchorg/Catch2).

## Build

`src/CMakeLists.txt` builds the tests as `webviewtests` next to the plugin,
from the same core library (`webviewcore`: everything but the WebView2 host
and the exports). `build.cmd` builds and runs them for both bitnesses:

```
build\x86\webviewtests.exe
build\x64\webviewtests.exe
```

## JavaScript tests

`js/` tests the loaders' JavaScript that has no DOM of its own to test
by hand: the data viewer's formatting (`pretty.test.js`), diff and patch
classification (`diff.test.js`) and the CSV viewer's logic
(`csv.test.js`). `js/index.html` loads the shipped files from
`src/assets` and a small runner (`js/harness.js`); the first line
of its result is `PASS <n> of <n>` or `FAIL <n> of <n>`. `build.cmd` runs
it in headless Edge (`src\tools\run-js-tests.ps1`); on Linux run
`python3 src/tools/run_js_tests.py`. A new test file is added to
`index.html`.

## Run

```
build\x64\webviewtests.exe
```

For the smoke subset (fast signal):

```
build\x64\webviewtests.exe "[smoke]"
```

## Test tiers

| Tier | Scope | File | Notes |
|------|-------|------|-------|
| T1 | Pure helpers (no global state) | `tier1_helpers.cpp` | `to_utf8`, `to_utf16`, `to_int`, `replacePlaceholders`, `jsEscape`, `stripTwodots`, `extensionsToMaskRegex`, `detectedFromBom`, `detectedFromMeta`, `detectedCharset` |
| T2 | Ini-seeded helpers (GlobalSettings) | `tier2_config.cpp` | Uses a static initializer to write a test `TCWebView.ini` before main runs. Tests `[Extensions]`, per-type CSS sections, `[Directory]`, `isType`, `ForcedHtmlExt`, and the config-source resolution (`ResolveConfigSource` / `BootstrapUserIni`) against a `TempDir` fixture. |
| T3 | Win32-bound path helpers | `tier3_paths.cpp` | Uses `TempDir` RAII fixtures. Tests `GetPhysicalPath` prefix stripping, `IsNetworkPath` classification, ForcedHtmlExt in-place pass-through, GenTempFile + RemoveTempFiles lifecycle, GetPhysicalPathForLink fallback. UNC path and symlink tests are deferred (substantial fixture cost). |
| T4 | Pure extractions | `tier4_extractions.cpp` | Tests `BuildDetectString`, pure `ZoomHotkeyHandled`, `BuildFindScript`, `BuildPrintScript`. |
| T5 | Mock-IWebView processor body tests | `tier5_processors.cpp` | Processor `OpenIn` bodies via the `MockWebView` (`IWebView` implementation). |
| T6 | Mock-Windows-shell / offline policy | `tier6_offline.cpp` | Windows-shell-dependent behavior (directory thumbnails, the popup context menu) is not tested. |

## x86 and x64 test parity

Both test binaries (`x86` and `x64` builds) MUST produce the same pass/fail set. No test in Tiers 1-4 intentionally diverges between platforms. If a divergence is observed, it is a test failure or an unspecified platform-specific behavior — the divergence MUST NOT be suppressed by platform-conditional test code.

## What's not covered

- **T5 processor body tests** (e.g., asserting `MdProcessor::OpenIn` calls `RegisterVirtualHost` then `NavigateToString` with expected HTML) already exist in `tier5_processors.cpp` via the `MockWebView`/`IWebView` harness.
- **T6 thumb generation, popup context menu** — require COM shell mocking; too costly for direct test value.
- **Everything that needs a real web engine + file manager** — actual rendering, encoding auto-detect round-trips, keyboard/lifecycle, zoom wiring, printing, context menus. This is the human verification layer; see [`../docs/manual-testing-checklist.md`](../docs/manual-testing-checklist.md).

## Adding new helpers

When a new pure or nearly-pure helper is introduced into `src/plugin/` source, the change SHALL include a corresponding test at the appropriate tier. The harness is not a coverage gate enforced by tooling, but a convention: code review SHALL verify a test exists.
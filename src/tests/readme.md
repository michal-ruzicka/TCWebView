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

`js/` tests the loaders' JavaScript in a browser: the data viewer
(`pretty.test.js`), diffs and patches (`diff.test.js`), code page
detection (`charset.test.js`), the CSV viewer (`csv.test.js`),
notebooks (`notebook.test.js`), the contents sidebar (`toc.test.js`),
in-page history (`history.test.js`), Markdown and AsciiDoc rendering
(`markdown.test.js`, `asciidoc.test.js`), Copy (`richcopy.test.js`),
the MHT reader (`mht.test.js`) and reStructuredText maths (`rst.test.js`). `js/index.html` loads the shipped files
from `src/assets` and a small runner (`js/harness.js`); the first line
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
| T1 | Pure helpers (no global state) | `tier1_helpers.cpp` | UTF-8/UTF-16 conversion, `to_int`, `replacePlaceholders`, `jsEscape`, `stripTwodots`, `extensionsToMaskRegex`, attachment names and saving, `ExtendedLengthForm` |
| T1 | Code page conversion (Windows API) | `charset_override.cpp` | `TranscodeBytes` |
| T2 | Ini-seeded helpers (GlobalSettings) | `tier2_config.cpp` | A static initializer writes a test `TCWebView.ini` before main runs. `[Extensions]`, per-type CSS sections, `[Directory]`, `isType`, `ForcedHtmlExt`, and finding the ini (`ConfigCandidates`, `ResolveConfigSource`, `AddMissingSections`, never creating one) against `TempDir` fixtures |
| T3 | Win32-bound path helpers | `tier3_paths.cpp` | `TempDir` fixtures. `GetPhysicalPath`, `GetPhysicalPathForLink`, `IsNetworkPath`, `ForcedHtmlExt` in place, temporary files and folders |
| T4 | Pure extractions | `tier4_extractions.cpp` | The detect string (`BuildDetectString`, its bounded copies), `ZoomHotkeyHandled`, `BuildFindScript`, `BuildPrintScript` |
| T5 | Processor bodies | `tier5_processors.cpp` | Each processor's `OpenIn` against `MockWebView` (an `IWebView`) |
| T6 | Policies | `tier6_offline.cpp` | Offline mode and links, the JS->host bridge, path containment, escaping, shortcuts, history, theme switching, profile cleanup, image fit, data and CSV settings |

## x86 and x64 test parity

Both test binaries (`x86` and `x64` builds) MUST produce the same pass/fail set. No test in Tiers 1-4 intentionally diverges between platforms. If a divergence is observed, it is a test failure or an unspecified platform-specific behavior — the divergence MUST NOT be suppressed by platform-conditional test code.

## What's not covered

- Shell thumbnails and the shell context menu: they need COM shell mocking.
- **Everything that needs a real web engine + file manager** — actual rendering, encoding auto-detect round-trips, keyboard, zoom, printing, context menus. This is the human verification layer; see [`../examples/README.md`](../examples/README.md).

## Adding new helpers

When a new pure or nearly-pure helper is introduced into `src/plugin/` source, the change SHALL include a corresponding test at the appropriate tier. The harness is not a coverage gate enforced by tooling, but a convention: code review SHALL verify a test exists.
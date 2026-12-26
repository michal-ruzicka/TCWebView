# TCWebView — notes for Claude

Total Commander Lister plugin, Windows only. Based on rg-software's
EdgeViewer (MIT; Maxim Mozgovoy), from whose history the repository
continues, but developed independently since the TCWebView rename:
upstream's later changes do not apply as patches, and nothing here is
kept compatible with upstream's tree. Conventional commits.

## Branches

- `devel` is the development branch, maintained by the user;
  `agent-main` is rebased on it and taken over by fast-forward. Check
  whether `devel` moved at the start and end of each task.

## Line endings

The index holds LF, every checkout CRLF (`* text=auto eol=crlf`, as in
the other Total Commander plugins). Examples and third-party files are
`-text` and keep their bytes (`.gitattributes`; the fetch tools check).

## Verifying on Linux (no MSVC here)

- The C++ tests build and run here: configure `src/` with llvm-mingw
  (`-DCMAKE_SYSTEM_NAME=Windows`, its clang++ and windres,
  `-fms-extensions`, `-static` for the exe, `-I` the WRL/ATL shims
  below) and run `webviewtests.exe` under Wine. CMake then builds the tests
  only (the WebView2 static loader is MSVC's). All tests pass there.
  Wine does not show 8.3 names: GitHub's runners have
  `%TEMP%` = `C:\Users\RUNNER~1\...`, which the plugin expands, so test
  folders come from `TempDir` (canonical), never the raw temp path.
  A `\x` escape takes every hex digit
  that follows it (`L"\x01b"` is one character, U+001B), so end the
  literal after the escape: `L"a\x01" L"b"`.
- Processors register themselves through a static object in their own
  `.cpp` that nothing refers to: they must never go into a static
  library (the linker drops them, and the plugin then opens nothing),
  hence the core's OBJECT library in `src/CMakeLists.txt`.
- The Windows sources are syntax-checked with llvm-mingw
  (`x86_64-w64-mingw32-clang++ -fsyntax-only -fms-extensions`) plus small
  shims for WRL/ATL/WebView2 options that MinGW lacks. Two errors are
  expected in `WebViewFactory.cpp` (shim gaps); anything else is real.
- Loader JavaScript has committed tests (`src/tests/js`,
  `python3 src/tools/run_js_tests.py`; `build.cmd` runs them in Edge). Every
  change to `pretty.js`, the diff code or `csv/table.js` gets a test
  there. Rendering can still be checked by hand in headless Chromium
  (`chromium --headless --dump-dom file://...`). On Windows, headless
  Edge's `--dump-dom` has come back with an empty stdout, so both runners
  also read the `EV-JS-TESTS` line `harness.js` logs to the console
  (`--enable-logging --log-file`); keep the two channels in step.
  `run-js-tests.ps1` skips a browser that Image File Execution Options
  hand to a debugger (MSEdgeRedirect does that to `msedge.exe` and drops
  `--` command lines: exit 0, no output), tries the next browser when one
  gives no result, and reports each one's exit code, `ERROR` log lines
  and exact command (`build\js-tests\run<n>\command.txt`). Exit code 13
  is Chromium's "unsupported parameter", in headless mode usually more
  than one URL on the command line. Edge started as MSEdgeRedirect's
  `msedge_IFEO.exe` gives it with a single URL and an empty log (it
  exits in `ChromeMain` before logging starts); cause unknown, Chrome
  is the fallback there.

## Security rules worth keeping

- **The JS->host bridge is untrusted input.** Privileged commands
  (`CMD_READFILE`, `CMD_MENU`, `CMD_SAVE`, `CMD_FILEMENU`) need the view's grant
  (`ProcessorInterface::hostCommands`) and, on WebView2, a loader document
  as sender (`IsHostCommandAllowed`). New commands must be added to
  `RequiredHostGrant`, or they are refused.
- **OfflineMode hands clicked web links to the default browser**
  (`IsLinkForDefaultBrowser`: user-initiated, not redirected, plain
  http(s), no shell-significant characters), from `NavigationStarting`,
  `FrameNavigationStarting` and `NewWindowRequested`. Anything a page
  starts by itself stays cancelled; never widen it to other schemes.
- **A clicked link to a file below the served folder**, web pages too
  (only another #anchor of the page on display is left to the engine),
  is cancelled (`InstallLinkedFileMenu`, `WM_WEBVIEW_LINKED_FILE`) and
  opened by the plugin's own viewers (`Navigator::Open`), or, if none
  takes it, gets the file's shell menu.
  A PDF reached by a page link stayed blank in the engine. The path waits
  in the backend (`TakeLinkedFile`), never in the message. Same
  click-only rule; the menu runs nothing by itself.
  WebView2 reports navigations started through its API (`Navigate()`)
  as user initiated too: the backend marks its own
  (`TakeHostNavigation`), or the handler would cancel the plugin's own
  PDF view. Frame navigations are left alone: the PDF viewer reloads
  the PDF in a frame of its own (blank page when cancelled). TC's `/A` keeps
  "Show in Total Commander" from entering a .docx/.zip as an archive.
  The link's #fragment rides along (`LinkFragment`, `SetPendingFragment`):
  appended to a PDF's URL, or `window.__evInitialHash` spliced into a
  loader page, which `evToc.build` scrolls to after rendering.
- **Back/forward never uses the engine's history**: its other documents
  no longer match the backend's per-file state (mappings, encoding,
  processor). Alt+Left/Right (`AcceleratorKeyPressed`, the browser
  accelerators are off) and mouse buttons 3/4 (`AddHistoryScript`,
  `preventDefault` on mouseup) first ask the page (`window.__evStep`:
  `assets/history.js` in the loaders, else a same-document entry), then
  `ViewHistory` reopens the file through `Navigator::Open`, scrolled back
  (`__evPlace` reports it, `WithInitialScroll` / NavigationCompleted
  restore it). `Navigator::Open` calls `NoteOpened`; any open not
  wrapped in `SetHistoryMove` is Total Commander's and restarts it.
- **A page gets no permission, dialog, autofill, drop or DevTools**
  (`RestrictPage` in `WebViewFactory.cpp`, every view), and crash dumps
  stay local (`IsCustomCrashReportingEnabled`), as in TCCalCardView.
  **Every download asks "Save as"** (`InstallDownloadPrompt`, deferral
  held in the backend, dialog on `WM_WEBVIEW_DOWNLOAD`) or is cancelled.
- **Document-derived HTML goes through `evSanitize`** (`assets/sanitize.js`,
  DOMPurify) before `innerHTML`. Names from disk spliced into templates go
  through `HtmlEscape` / `JsStringLiteral`.
- **`local.example` serves the document's folder** (`[WebView]
  DocumentRoot`, default `folder`); host-side serving joins request paths
  with `ResolveBelowFolder`, never by string concatenation.
- **WebView2's browser starts from the system folder**
  (`EnterLaunchDirectory` in `WebViewFactory.cpp`); keep any new
  environment creation inside that bracket.
- **Never resolve a path against the current directory**: Total
  Commander keeps it on the active panel's folder. Folders from the ini
  go through `BrowserUserDataFolder` (empty or relative: the plugin's
  folder); anything that deletes refuses a relative path.
- **Names from documents never become device names**: saved files go
  through `SanitizeAttachmentName` (`IsReservedDeviceName`), which also
  drops bidi controls (U+202A-U+202E, U+2066-U+2069; `stripBidi` in
  `eml.js` for what the view shows).
- **Every file system call on a viewed path goes through `ForFileApi`**:
  Total Commander passes long paths without `\\?\`. Long and UNC documents
  are served host-side through `evh://` (`NeedsHostSideServing`).
- **Third-party assets are committed as npm publishes them.**
  `src/tools/fetch_assets.py` (a maintenance tool, Python, not run by builds)
  takes them from npm tarballs pinned in `src/third-party-assets.json`
  (SHA-512 integrity, SHA-256 per output), in their unminified form where
  the package ships one. marked and MathJax publish only minified
  builds: they are the user's accepted exceptions (an official release,
  pinned), and the only ones; highlight.js and postal-mime are assembled from
  their unchanged CommonJS files, the ES modules of Asciidoctor.js and
  marked-footnote become classic scripts (`esm-global`: only the final
  export list changes).
  Font Awesome stays at 4.7: Asciidoctor's html5 converter and stylesheet
  are written for it (`FONT_AWESOME_VERSION`, kept for parity with Ruby
  Asciidoctor). Only its `.woff2` is shipped; the CSS's other formats
  are for old browsers and never requested by WebView2.
  `asciidoctor-dark.css` is ours, derived from the default stylesheet:
  on an Asciidoctor update, `src/tools/derive_dark_css.py` carries it over. Every output must be `-text` in
  `.gitattributes` (the script checks). `check-sources.ps1` checks the
  committed files against the manifest; CI's `verify-third-party` job rebuilds them
  from npm. Code scanning (`codeql.yml`, advanced setup) leaves every
  library out (`.github/codeql/codeql-config.yml`, kept in step by
  `fetch_assets.py`) and drops the "unencrypted script" query: the
  `*.example` hosts are WebView2 folder mappings, never the network. New or bumped library: edit the manifest, run `--update`,
  review and commit the files, ship its license text. Never edit those
  files by hand. Builds with no published source (the re-indented
  `thumbnailViewer.js`) are listed under `committed`; never
  add one where the package's own release has a usable browser build
  (rst-compiler's UMD build takes KaTeX and Shiki from globals: both are
  stand-ins in `rst/compiler-globals.js`, its maths goes to MathJax).

## Configuration

`TCWebView.ini` lookup and its never-create rule match the author's other
plugins (TCCalCardView, TCResticBrowser): wincmd.ini's folder (from
`ListSetDefaultParams`), `%APPDATA%\GHISLER`, plugin folder; first usable
file in full, plus whole sections it lacks from `TCWebView.sample.ini`
(`Globals.cpp`). Keep the order identical to those plugins. mINI files
are opened by `fs::path`, never a narrow string (ANSI on Windows).

## File types

- A new `[Extensions]` type must be added to `BuildDetectString`'s list
  and read through `ExtensionList` (`WlxDetect.cpp`), which also gives a
  built-in default to a type that users' existing `TCWebView.ini` files
  lack (`Data`). Processors register in no fixed order, so an extension
  two types claim must be resolved in `InitPath` (HTML yields to Data).
  When the user picks the plugin by hand (`lcp_forceshow`) and their ini
  gives the file to no viewer, `isType` also accepts the sample ini's
  extensions (`ForceShowScope`, `FindForLoad`), so a type an older user
  ini lacks still opens. WebView2's first navigation runs in a callback
  after `ListLoadW` returns: it must restore that state.
- `PlainProcessor` (any file, as plain text or hex in the data viewer's
  loader, `evPretty.formatPlain`) is the registry's fallback
  (`SetFallback`), never in its list: asked last and only under
  `gs_ForceShow`, which `UrlProcessor` also sets for a shortcut's target.
  Linked files (`InstallLinkedFileMenu`) do not set it: without a viewer
  they keep their shell menu. A shortcut never follows another one
  (endless recursion). Its bar (`evPretty.fileBar`) asks for the file's
  menu without naming the file (`CMD_FILEMENU`; `GetShownFile` does), and
  is not selectable, so Ctrl+A copies the file alone.
  Total Commander's detect string is `MULTIMEDIA & (...)`
  (`CopyMultimediaDetectString`): without the keyword TC's own image
  viewer takes images first and never asks the plugin; with it the
  plugin comes first for everything listed, so only the images of
  `[Images] InsteadOfTC` are listed (the user keeps common images in
  TC's faster viewer). TC reads the
  string only when the plugin is added (`[ListerPlugins] <n>_detect`),
  so a change reaches users only after re-adding it.
- Dark mode switches of an open view (`ListSendCommand`, `lc_newparams`)
  exchange stylesheets (`themeStylesheets`, `BuildThemeSwapScript`); they
  never reopen the file, which may have changed or gone (the user's
  rule). A processor that links new theme-dependent CSS must list it.
- The data viewer (`assets/data/pretty.js`) must never change what a
  file says: JSON is re-indented token by token, not parsed and
  re-serialised. Output is cut into chunks laid out lazily; one big
  `<pre>` takes seconds in Chromium. The lazy layout is
  `content-visibility: auto`, which clips each chunk at its box: the
  loader sets `#content`'s min-width to the widest line, or lines past
  the window are cut off with no horizontal scrollbar. Anything drawn on top of the text
  (empty last line, indent guides, whitespace) is spans or empty boxes
  added around text nodes after `evSanitize`, never extra characters:
  the view's `textContent` and copied text must equal the file.
  Copy with nothing selected gives the view as plain text too (the
  user's call: re-indenting loses nothing and is the point), with the
  file's line breaks (`view.lineBreak`). CSV is different: its plain
  text is the rows as written (`raw(i)`), as a rebuilt TSV would lose
  the format itself. Markdown, AsciiDoc and RST pass their source to
  `evRichCopy` (`source`, `setSource` on in-viewer navigation): a
  whole-document copy's plain text is the markup, the HTML the rendering.
  Markdown selections too: `markdownSourceMap` (marked hooks) renders
  top-level tokens one by one behind hidden markers, `_mdMarkSource`
  turns them into `data-md-src="from,to"` on the blocks, `_mdSourceOf`
  is `evRichCopy`'s `sourceOf`. Offsets index the token raws (LF, no
  front matter), not the file.
  Diffs are coloured by `diffKinds`/`diffHtml`, not highlight.js: its
  diff grammar goes by each line's first character, so a format-patch
  commit message's `- item` would show as a removed line. A diff's
  chunks never mix files (`diffChunks`): a file collapses by hiding its
  body chunks. Nothing but text may sit inside `#content` (the collapse
  button is a `::after`): any element adds a line break to copied text.
  Data views fold by indentation (`foldRanges`): folded lines are left
  out of the chunk's text and the chunk is drawn again (`paint`); the
  gutter's generated text carries the markers. Unfolded, the view is
  the file again.
  Wrapping follows Lister's "Wrap text" (`lcp_wraptext` in ShowFlags,
  `lc_newparams` -> `window.__evSetWrap`; the page forwards W to Lister
  like 1-8 and Q, quick view switches `gs_WrapText` itself). It is done
  by `pretty.js wrap`, not
  CSS `pre-wrap`: the gutter is one generated text per chunk, so it must
  know each line's rows, and the mark goes where the row ends. Breaks
  are an empty span (`::after` is the mark plus `\A`) and an empty
  indent box, computed in font columns (tabs, wide characters as the
  loader's widest-line count); rewrapped when `#content`'s width changes.
- MHT is read by our own `assets/mhtml/mht.js` (`evMht`; mhtml2html was
  shipped only minified): it parses the MIME tree, inlines parts as
  `data:` URLs and returns markup for `evSanitize`. Text is decoded with
  the native `TextDecoder` everywhere (WebView2 knows every menu label).
- Every charset guess goes through `assets/charset/guess.js`
  (`evCharset`: HTML, e-mail, MHT, CSV; the text loaders and the data
  viewer through `textEncoding`, with the ANSI code page every loader
  gets as `__ANSI_CODEPAGE__`); never call jschardet directly.
  jschardet 4's confidence is not a gate (right answers score below
  0.05); the guess must decode without error, and the caller's current
  or ANSI encoding wins where it gives the same text.
- The CSV viewer (`assets/csv`) shows cells with `textContent` only and
  virtualises tables above 3,000 rows (100k rows take ~13 s to lay out
  in full). Values are never cut off (the user's rule): they wrap within
  the column, so virtual rows have measured, variable heights. `[CSV]` ini values reach its JavaScript only through
  `CsvLoaderSetting`. Headless Chromium throttles timers on its hidden
  page: test the scroll window through `resize`, not `scroll`.

- Markdown maths is a marked extension (`markdownMathExtension`): the TeX
  becomes escaped text between MathJax's default `\( \)` / `\[ \]`, so
  marked never touches it and prices (`$5 and $10`) stay text.

- The notebook viewer (`assets/notebook`) never runs anything: code is
  text, HTML outputs and Markdown go through `evSanitize`, images only
  become `data:` URLs from strict base64. Maths is lifted out before
  marked (`protectMath`, Private Use placeholders: marked turns NUL
  into U+FFFD).

- "Copy" (`assets/richcopy.js`, every loader): mail and Word read no
  stylesheet, so the copy is a styled clone (computed styles as style
  attributes, only where they differ from the parent; spans cached by
  class). It writes through a `copy` event from `execCommand('copy')` in
  the click (no clipboard permission needed). Views
  that render only what is in view pass `whole()` (data: highlight every
  chunk into a staging `<pre>` inside `#content`; CSV: the `order` rows).

- `examples/` ships in the release ZIP (symlinks left out). One idea (the user's rule: no grab bag): every file is about the
  fictional Meadow Hill weather station; `sample.<ext>` per format,
  feature files named after the feature. No pages copied from real
  sites. The non-Latin script is Japanese (Shift_JIS, EUC-JP), never
  Cyrillic (the user's choice). `src/tools/check_examples.py` (CI) requires a valid sample for
  every `[Extensions]` type; a new format needs one, and a line in
  `examples/README.md`. Code pages, MIME, PDF and derived data come from
  `src/tools/make_examples.py` (CI `--check`): edit it, not its output. It
  must not depend on the Python build: PNGs use stored deflate blocks
  (zlib-ng compresses differently), MIME is written by hand (the email
  package folds headers differently across versions). The `large.*`
  sizes are set past the viewers' thresholds (CSV `FULL_LIMIT` 3,000
  rows and `RICH_CELLS` 300,000 cells, data `RICH_LIMIT` 2,000,000
  characters): change them together.

## Versions

`X.Y.Z` (TCWebView's own numbering, from 1.0.0), with `-devel` on
`devel` until the release commit drops it (then the next version gets
it), tag `v` + version; set only
in `src/pluginst.inf` (CMake writes it into the version resource),
checked by `src/tools/check-sources.ps1`. Details in
`CONTRIBUTING.md`. Bumping the version is its own commit and
also sets `release-date=` in `pluginst.inf`: the release ZIP's entry
times, as in TCCalCardView (never the commit time, which a rebase
changes).
Every user-visible change goes into `CHANGELOG.md` (Keep a Changelog,
in the commit that makes it). The release ZIP ships it, with the other
root Markdown files.

## Reproducible build

`build.cmd` (like TCCalCardView's: vswhere, VsDevCmd per bitness,
CMake with NMake into `build\x86` / `build\x64`, kept between runs so
only changed files compile, ctest, `build-fingerprint.ps1`; it clears
the tools' own environment variables and refuses a window that already
ran VsDevCmd) with `src/tools/check-sources.ps1`, `package-release.ps1`
and `make-release-zip.ps1` (Windows PowerShell 5.1; no Python), the
same locally and in CI; described in `CONTRIBUTING.md`. Header
dependencies come from CMake's scanner (`CMAKE_DEPENDS_USE_COMPILER
FALSE`): with a localised cl, /showIncludes lines flooded the log
depending on the console code page, and VSLANG does nothing without
VS's English language pack.
CI (`build.yml`) only shows that a foreign machine gives the same ZIP
hash; it must never publish anything: releases are built and
GPG-signed by the user on their machine and uploaded by hand. It
downloads nothing and must keep it so: the user builds with the Visual
Studio already installed, with no vcpkg or other installs. The C++
libraries are committed in `src/third_party/` the way npm assets are
(`src/tools/fetch_native_deps.py`, `src/third_party/manifest.json`, `-text`,
CI `--verify`; archive SHA-512 = vcpkg port's) wired in by
`src/CMakeLists.txt` (never through a vcpkg toolchain).
Bumping Visual Studio, a library, or an action is
its own commit: update URL and SHA-256 together (VS fixed
bootstrappers: the "Fixed version bootstrappers" table of the VS 2026
release history; the SHA-256 is also the second-to-last URL segment).

The plugin builds with the same Visual Studio as the user's other Total
Commander plugins (TCCalCardView): VS 2026 Build Tools 18.13.1, MSVC
14.51 (v145). Bump them together with those plugins. The pin lives in
`.vsconfig`, `build.cmd`, `build.yml` and
`setup-build-environment-example.cmd`. MSVC 14.50+ cannot target
Windows 7, so the plugin needs Windows 10 or later (EdgeViewer stays on
VS 2022 for Windows 7).

The release ZIP is packed from git (`make-release-zip.ps1`), so a build
needs a clone with Git, never a source archive; `setup-build-environment-example.cmd`
clones for that reason.

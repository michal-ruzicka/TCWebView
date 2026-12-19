# Manual testing checklist

Human verification matrix for the parts of the plugin that the autotests do not
reach. The Catch2 suite (`src/tests`, see `src/tests/readme.md`)
covers only pure/mock-testable units — character conversion, ini parsing, path
helpers, `window.find()`/zoom/print script builders, the `BaseFileProcessor`
loader substitution and the `OfflineMode` URI classifier. **Every row below
requires a real file manager + a real web engine**, so it must be exercised by
hand against a freshly built plugin.

Each row records what to do, the expected result and, where it helps, a note
on how it works. Most rows reference a fixture under the `examples/` folder
that ships with the repo.

Test in Total Commander with both the 32-bit `EdgeViewer.wlx` **and** the
64-bit `EdgeViewer.wlx64`; the WebView2 Runtime is required. Unless stated
otherwise, a row SHALL pass with both builds.

---

## 1. Core rendering (per format)

Autotests verify the processor → `IWebView` call sequence and loader template
substitution, but NOT the actual rendered pixels. Verify each format actually
displays a correct document.

| # | Action (F3 the file) | Expected | Notes |
|---|----------------------|----------|-------|
| 1.1 | `examples/tutorial #1.md` | Headings, fenced code blocks highlighted by highlight.js, GitHub-flavoured tables via marked.js, in-viewer same-folder navigation UI if `[Markdown] NavigationUI=1` | covers link nav debug; keep `NavigationUI` at shipped `0` for baseline |
| 1.2 | A `.md` with a fenced code block containing `##`-style headings | `highlight.js` does not mis-parse the code as markdown headings | |
| 1.3 | `examples/asciidoc.adoc` | Rendered AsciiDoc (Asciidoctor.js) | |
| 1.4 | `examples/ReStructuredText.rst` | Rendered RST (rst-compiler) with any in-file `.. _anchor:` links, KaTeX maths, and a link to a sibling `.rst` | |
| 1.5 | `examples/RstNavTarget.rst` | The sibling-navigation target from 1.4 opens | |
| 1.6 | `examples/encoding-shift-jis.html` | Japanese **auto-detected** as Shift_JIS (see §5 for the full encoding matrix) | |
| 1.7 | `examples/encoding-euc-jp.html` | Japanese **auto-detected** as EUC-JP | |
| 1.8 | `examples/sample.xhtml` | Rendered as a styled HTML page (red `<h1>`, sans-serif body) — **not** an XML tree | served in place via `evh://` custom scheme handler (no temp copy) |
| 1.9 | `examples/sample.xml` | Rendered as HTML, per `[Extensions] ForcedHtmlExt=xml\|xhtml` | |
| 1.10 | `examples/fileformatinfo.mht` | Rendered MHT (mhtml2html), layout preserved | |
| 1.11 | `examples/encoding-wrong-charset.mht` | Japanese auto-corrected over the transfer-decoded payload (see §5.3) | |
| 1.12 | `examples/multipart-sample.eml` | EML body rendered (postal-mime); HTML part preferred over plain | |
| 1.13 | `examples/encoding-shift-jis.eml` | Japanese EML body decodes correctly (see §5.5) | |
| 1.14 | `examples/google.url` | Browser-safe: generic `.url` targeting a public site; on a network-restricted host the page may not load — the **plugin contract** is "navigates to the URL line, not blank/error of its own doing". See Row 5.7 for the offline interaction | |
| 1.15 | `examples/sample-local.url` | Navigates to the local file target | |
| 1.16 | `examples/sample.pdf` | Chromium's built-in PDF viewer chrome + rendered first page | |
| 1.17 | A `.docx`, `.xlsx`, `.odt`, `.epub`, `.zip` | Chromium attempts native treatment (viewer/download) rather than raw binary | |

## 2. Images (`imgview`)

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 2.1 | F3 `examples/Genaille_division_rods.svg` | SVG renders via thumbnail-viewer, zoom + pan work, `[Images] FitToScreen=1` starts it fitted | |
| 2.2 | A large `.png`/`.jpg` | Renders fitted; wheel / buttons zoom and pan | |
| 2.3 | Press `F` while the image has focus | Toggles between `full-screen` and `real-size`, host zoom synchronizes | |
| 2.4 | Press `Esc` after toggling fullscreen | Lister closes, focus back to file panel | |
| 2.5 | Zoom the image then open another image | `[WebView] KeepZoom` restores zoom across files of the same format | |

## 3. Directory view (`dirviewer`)

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 3.1 | F3 a folder with subdirectories and `examples/images/*.jpg` + a `.txt` | Subdirs listed before files, alphabetical; image files shown as clickable image thumbnails; `.txt` uses the static `file.png`; a `.docx` (matches neither `DirImageExt` nor `DirOtherExt`) is hidden | |
| 3.2 | Click an image thumbnail | That image opens in the Lister | |
| 3.3 | `Ctrl+H` | Toggles `ShowNames` (hide/unhide names) | |
| 3.4 | `Ctrl+G` | Toggles `ShowFolders` (hide/unhide folders) | |
| 3.5 | `F` | Toggles `FitToScreen` thumbnail sizing | |
| 3.6 | `PageUp`/`PageDown`/`Left`/`Right` | Navigate between thumbnail tiles | |
| 3.7 | Open a folder containing several `.jpg` with `[Directory] GenDirThumbs=1` | Live shell thumbnail for image files; folder entries get a shell folder thumbnail (256 px) | real shell thumbnails |
| 3.8 | A path like `\\server\share\dir` | Directory is **not** rendered by the directory processor (UNC unsupported — documented) | |
| 3.9 | F3 a `.md` **file** on an SMB/UNC share (`\\server\share\...\doc.md`) whose folder contains relative images | Renders; relative images/CSS resolve against the real share folder (no temp copy; issue #77) | served via `evh://` host-side scheme; verify on a real share |
| 3.10 | F3 an `.html` **file** on an SMB/UNC share with relative sub-resources | Page renders with its relative images/CSS/links, like VSCode | served via `evh://`; verify on a real share |
| 3.11 | `[Directory] TruncateNames=1`, `NamesUnderThumbnails=1` | Names are truncated to fit and sit under each thumbnail | |

## 4. HTML family specifics

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 4.1 | F3 a plain `.html` with relative links to sibling files | Relative links resolve within the same folder | |
| 4.1a | F3 `examples/anchors.html`, click each link | Each file opens in the viewer at the link's anchor: Formulas, November, Troubleshooting, Reading the data again, the PDF's page 2; the missing anchor opens the handbook at the top | `#fragment` via `SetPendingFragment` |
| 4.1b | In 4.1a: after each link Alt+Left, then Alt+Right; in `sample.md` a `#formulas` link, a contents entry and `navigation.md`, then Alt+Left and the mouse's back button | Back returns to `anchors.html` where it was scrolled, forward to the target again; within `sample.md` back undoes the jump and the in-place file first; F3 on another file forgets it all | `ViewHistory`, `history.js` |
| 4.2 | F3 an `.html` declaring `<meta charset>` with non-ASCII | Renders correctly (real navigation, no byte-mapping) | |
| 4.3 | Set `[HTML] CSSDark=style-dark.css`, reopen an `.html` in dark mode | Lister-injected stylesheet applies page chrome; light mode shows `none.css` | |
| 4.4 | Browser hotkeys on an HTML view: `Ctrl+F`, `F5`, `F12` | Do **not** trigger the browser's own find/reload/devtools | engine accelerators disabled |

## 5. Encoding / charset (HTML, MHT, EML)

The autotests only cover `TranscodeBytes` for a handful of labels (Win32-only
`charset_override.cpp`); **all** of the menu/detection/round-trip behaviour here
is manual.

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 5.1 | F3 `examples/encoding-shift-jis.html` (no declaration) | Shown as Shift_JIS (no mojibake); Encoding submenu checks "Auto: shift_jis" | host-side `MultiByteToWideChar` |
| 5.2 | F3 `examples/encoding-shift-jis-wrongmeta.html` (declares utf-8) | With shipped `[HTML] ForceDetectEncoding=1`, still auto-corrected to Shift_JIS; with `ForceDetectEncoding=0`, left at the wrong utf-8 decode | |
| 5.3 | F3 `examples/encoding-wrong-charset.mht` | Auto-corrected to Shift_JIS over the transfer-decoded payload; "Auto: shift_jis" checked | |
| 5.4 | Right-click an HTML or MHT view → **Encoding** submenu | Submenu present with "Auto-detect" + curated code pages; picking one re-renders; submenu **absent** on markdown/image/dir/PDF views | |
| 5.5 | F3 `examples/encoding-shift-jis.eml` and `encoding-wrong-charset.eml` | Japanese body decodes (no charset, and UTF-8 declared wrongly) | |
| 5.6 | F3 `examples/sample.html` (declared charset) | Renders per its declared charset; auto-detect agrees so no re-render | |
| 5.7 | With `[WebView] OfflineMode=1`, F3 an `.html` embedding a remote image | Remote image blocked (renders as broken/empty), local content still loads | WebResourceRequested 403 |
| 5.8 | Pick an unappliable encoding ("UTF-16LE") on a UTF-8 `.html` | Pick fails, view reverts to engine sniffing, menu re-arms to "Auto:" state — never blank | |
| 5.9 | Pick an unappliable encoding on an MHT view | Previous render kept, `CMD_ENCODING_APPLY_FAILED` → re-runs detector, Auto-detect re-checked | |

## 6. ESC / close / window lifecycle

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 6.1 | F3 any file, press `Esc` | Lister closes, file panel regains focus | TC posts `WM_CLOSE` to the lister HWND |
| 6.2 | Open several files in sequence (F3 → navigation, or Quick View) then close | No leftover plugin windows, no crash, `gs_Views` fully cleaned up | |
| 6.3 | Set `[WebView] CleanupOnExit=1`, close Total Commander | Browser cache / temp files removed on unload | keyboard short-cut: verify |
| 6.4 | F3 one file, then F3 a second into the same view (`ListLoadNext`) | Re-renders in place, no window churn | |

## 7. Text search / find (invoked from the host's search dialog)

Autotests verify the *script builders* (`BuildFindScript`); the actual
`window.find()` interaction in a rendered doc is manual.

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 7.1 | Search forward for a word in a rendered doc | Highlight/scroll to first match | TC search dialog → `ListSearchTextW` → `window.find` |
| 7.2 | Case-sensitive, whole-word, backwards search | Respects the flags | |
| 7.3 | "Find first" (reset to beginning) | Repeats backwards until start, next search starts at document top | |

## 8. Printing

Autotests only assert `BuildPrintScript()`; the actual print dialog is manual.

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 8.1 | Print the current view from the host | Browser print dialog / page renders to printer for the *current* document only | TC print command (`ListPrintW`) |
| 8.2 | Verify only the loaded document prints (not other fixtures) | Print output matches the active view | |

## 9. Zoom

Autotests cover `ZoomHotkeyHandled` (the pure key→factor math) — **not** the
host wiring or persistence.

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 9.1 | `Ctrl`+`+`, `Ctrl`+`-`, `Ctrl`+`0` (and numpad `+ - 0`) in a rendered doc | Zoom in/out/reset through fixed steps 0.25–5.0 | |
| 9.2 | `Ctrl`+wheel | Zoom changes by fixed steps | |
| 9.3 | `[WebView] KeepZoom=1`: zoom doc A to ~150%, open doc B (same format), reopen A | A's zoom restored to 150% | per-processor |
| 9.4 | Zoom hotkeys are NOT forwarded to the file manager | Zoom does not also trigger the file manager's own zoom | keys consumed by plugin |

## 10. Context menus

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 10.1 | Right-click a file entry in an **HTTP/HTML** view, a **Markdown** view, an **image** view | Standard web context menu (plus Encoding submenu on HTML/MHT per §5.4); **no** Explorer shell menu | |
| 10.2 | Right-click inside the **directory** view | Explorer shell context menu for the clicked entry (Open/Copy/Properties etc.); selecting a verb acts on the file; `Esc`/outside-click cancels with no action | real `SH*`/COM menu (Win + x64) |

## 11. Configuration parsing (option toggles)

The autotests read the keys; only the behavioural effect of each toggle is
manual.

| # | Action | Expected | Notes |
|---|--------|----------|-------|
| 11.1 | Add `[WebView] Switches=--disable-smooth-scrolling` | Flag is applied to the engine (compare against unset) | |
| 11.2 | Set `--disable-gpu` (or `QT_WEBENGINE_CHROMIUM_FLAGS`) | Renders with GPU disabled, no visual regression | |
| 11.3 | Change `[Markdown] CSS` to another bundled stylesheet | Next markdown load uses the new theme | |
| 11.4 | Toggle `[Images] FitToScreen` `1`↔`0` | Image opens fitted vs real-size | |
| 11.5 | Toggle `[Directory] GenDirThumbs` `1`↔`0` | Live vs static icons (Row 3.7) | |
| 11.6 | `[Extensions] Dirs=0`, F3 a folder | Folder is **not** claimed (no directory listing) | |
| 11.7 | Remove `ForcedHtmlExt` (or clear it), F3 `sample.xml` | XML is no longer forced to HTML | |
| 11.8 | `[WebView] ShowErrorBoxes=0` + break WebView2 (uninstall runtime) | No error dialog on failure | |

## Suggested run order

1. Smoke: §1.1, §1.8, §1.16, §2.1, §3.1 — confirm the five loader families + image + dir + PDF all open.
2. Encoding: §5 (the highest regression surface after the charset changes; pairs with the `examples/encoding-*` fixtures).
3. Keyboard/lifecycle: §6, §7, §9, §10.
4. Config toggles: §11.

Use a fresh `TCWebView.ini` from `src/TCWebView.sample.ini` for the baseline pass; only
introduce the key tweaks listed in §11 as their own pass so default behaviour
is verified first.

## See also

- `src/tests/readme.md` — what the autotests DO cover (read this first to
  avoid re-testing covered units).

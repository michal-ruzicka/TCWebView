# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v1.1.0] – 2026-12-26

### Security

- **An e-mail can no longer pass off another sender's address as its own**
  with a malformed `From`: the view showed `ceo@victim.example` for
  `ceo@victim.example` + a no-break space + `.evil.example`. Such a header is
  now shown whole (postal-mime 4.3.0, GHSA-mj7g-3mmm-m3wc).

### Added

- **Any file as plain text or hex.** A file of a type no viewer knows is
  shown as plain text, with line numbers and its encoding detected, or as a
  hex dump when it is not text: when you pick TCWebView for it by hand, and
  when an internet shortcut (`.url`) leads to it. Of a large file only the
  start (4 MB) is read, and "Copy" then copies only what is selected, so
  that a part is not taken for the whole file. `[Data] AnyFile=0` turns it
  off.
- **A bar above the plain text and hex view** switches between the two and
  sets the encoding and the line breaks. It also names the file (for a
  shortcut its target): a right click on the path opens the file's Windows
  menu with the "Show in Total Commander" commands, as for a linked file,
  and "Copy path" copies it.

### Fixed

- An internet shortcut to a local file of a type without a viewer, or to a
  missing file, left the view blank. The first is now shown as plain text or
  hex, for the second a page says that the file does not exist.
- An internet shortcut that points to itself, or to another shortcut that
  points back, no longer crashes Total Commander.
- A file or folder with `$&`, `$$` or `$1` in its name got a wrong address in
  the page, so what it links to beside it did not load.
- A file in a folder that Windows shows as something other than files, such
  as `C:\Windows\Fonts`, got no menu.
- A data file with one line of millions of characters and many spaces took
  many seconds to appear while indent guides or whitespace were drawn. They
  are left out of such a line.

## [v1.0.0] – 2026-12-21

The first release of TCWebView. It is based on
[EdgeViewer](https://github.com/rg-software/wlx-edge-viewer) 1.2.13 by
Maxim Mozgovoy; the entries below are what differs from it.

### Upgrading from EdgeViewer

TCWebView is a plugin of its own, with its own file names, so it does not
replace EdgeViewer when installed. Remove EdgeViewer in Configuration →
Plugins → Lister (otherwise whichever of the two is higher in the list
gets the files both claim), then install TCWebView. Its settings are in
`TCWebView.ini`, which starts out as the sample, with the current
defaults; settings of your own from `edgeviewer.ini` can be copied over,
but compare them with `TCWebView.sample.ini` first, as some sections and
keys have changed. Total Commander asks a newly added plugin for its
detect string, so the file types listed are the current ones.

### Security

- **Documents can no longer drive the plugin's privileged commands.**
  Reading files, opening the shell context menu and saving attachments are
  accepted only from the plugin's own loader pages, and only by the views
  that need them. The context menu opens only for files of the folder on
  display, so a page can no longer make Windows connect to a remote SMB
  share (which leaked the user's NTLM hash). Malformed messages from a
  page no longer crash Total Commander.

- **A document sees its own folder, not the whole drive.** Pages are served
  from the document's folder (`[WebView] DocumentRoot=folder`, the new
  default; `drive` restores the old behaviour), and `..` can no longer
  escape it.

- **Rendered Markdown, reStructuredText, AsciiDoc, e-mails and MHT files are
  sanitised** with DOMPurify before they are shown, so script in a document
  no longer runs with the loader's privileges. File names in the folder
  view are escaped.

- **`OfflineMode` blocks everything that leaves the machine:** pop-ups,
  navigations, DNS lookups, WebSocket and WebRTC, external protocol
  handlers and SmartScreen reputation checks, not just page requests.

- **Saved e-mail attachments carry the Mark of the Web** (Windows treats
  them as downloaded, as Outlook does) and never overwrite an existing file
  (a second copy is saved as `name (2).ext`). A name Windows reserves for
  a device (`CON`, `NUL`, `COM1`, ...) gets a leading `_`, so the file is
  not written to the device.
  Bidi control characters are dropped from attachment names and from the
  e-mail's headers, so `invoice` + U+202E + `fdp.exe` is no longer shown
  (and saved) as `invoiceexe.pdf`.

- **A viewed page can no longer ask for permissions or show dialogs:**
  camera, microphone, location, notification and other permission
  requests are refused without a prompt; `alert()`, `confirm()` and
  `prompt()` show nothing; forms are not autofilled and passwords are not
  offered for saving; a file dropped on the view is not opened in it.
  The developer tools ("Inspect") are off. Every download asks where to
  save it ("Save as") or does not happen, so a page cannot put a file on
  the disk by itself.
  Crash dumps of the engine, which hold the viewed document, stay on the
  computer instead of going to Microsoft.

- **`.url` shortcuts open only local files and web pages**, not network
  paths or other protocols. The browser profile defaults to
  `%LOCALAPPDATA%\TCWebView` (`UserDir`).

- **A large page can no longer read other files in `%TEMP%`.** A page
  too large to pass to the web engine directly (over about 1 MB, e.g. a
  big Markdown or JSON file) was written to `%TEMP%` and served from
  there, with the whole folder visible to it. Every temporary file now
  gets a folder of its own with a random name, inside the plugin's own
  `%TEMP%\TCWebView-<random>` folder, and only that folder is served;
  the plugin's folder is removed when Total Commander exits.

- **Libraries with known vulnerabilities are updated:** postal-mime 4.2.1
  (a crafted e-mail header no longer takes quadratic CPU time) and
  Mermaid 13.0.0 (a diagram could inject HTML or CSS, pollute
  prototypes or hang the view). KaTeX 0.16 (prototype pollution could
  bypass its `trust` setting in reStructuredText maths) is no longer
  shipped: MathJax typesets that maths too.

### Added

- **Links to other files in the document's folder do something.** A link in a
  web page, e-mail or Markdown document to another file did nothing unless it
  was a web page. A file the plugin shows (PDF, Markdown, tables, images, ...)
  now opens in the viewer, at the link's anchor (`guide.md#setup`,
  `manual.pdf#page=5`); any other (a Word document, an archive, a folder) opens
  the file's Windows context menu, with "Show in Total Commander" on top: in a
  new background tab, in the current tab (in quick view it then shows that
  file), or in the current tab closing the viewer; the cursor lands on the file.
  A missing file is reported.

- **Back and forward.** Alt+Left and Alt+Right, and the mouse's back and
  forward buttons, did nothing. They now go back through jumps within a
  document (an anchor link, the contents sidebar, a Markdown or
  reStructuredText file shown in place), then through the files that
  links opened, each at the place it was left; the next file from Total
  Commander starts afresh. With `NavigationUI=1` in `[Markdown]` or
  `[RST]` the buttons
  at the top right take the same steps, and Copy sits at the end of
  their bar instead of on top of it. Anchor links in AsciiDoc
  documents now scroll within the page.

- **Web links open in the default browser in offline mode.** With
  `OfflineMode` on, a click on an `http`/`https` link in a web page, an
  e-mail or a Markdown, reStructuredText or AsciiDoc document did nothing;
  it now hands the link to the default browser. Only clicks count: a
  page's own scripts and redirects stay blocked. `[WebView]
  OfflineLinksInBrowser=0` turns it off.

- **Column filters in tables**: a box under each CSV/TSV column header
  filters by that column: text it contains, `=` equal, `!` not
  containing, `!=` not equal, `>` `>=` `<` `<=` by the column's numbers
  or dates; several joined with `|` (`=a|=b` keeps both, `!=a|!=b` drops
  both). The ▾ beside a box lists the column's values with their counts
  to check the ones to keep. A box widens while it is typed in. All of
  them and the Filter box apply together.

- **Copy formatted**: a flat Copy button at the top right of every
  rendered view (Markdown, AsciiDoc, reStructuredText, notebooks, the
  data viewer, diffs, CSV tables, MHT, e-mail) copies the selection, or
  the whole document, with its colours, fonts and tables written into
  the HTML, for pasting into mail or Word, plus plain text (for a whole
  Markdown, AsciiDoc or reStructuredText document, its source; for a
  selection across Markdown blocks, their Markdown). The data
  viewer copies the whole file highlighted, and as plain text as shown
  with the file's own line breaks; a table copies the rows
  marked by a click on their number (Shift+click for the rows between,
  a click on `#` for all rows shown or none, Esc clears), or else the
  rows shown, sorted and filtered, with the header row when there is
  one, as a table for Word and as the file's own CSV lines for a text
  editor; maths goes as MathML. Links to files next
  to the document paste as relative paths, not the viewer's internal
  addresses. Very large files are copied as text only.

- **Contents sidebar for Markdown, AsciiDoc and reStructuredText**: the
  document's headings (three levels) in a sidebar that marks the section
  being read and scrolls to one on a click, also after following a link
  to another document in the viewer. The button at the top left shows
  and hides it; it opens by itself in a window at least 900 pixels wide
  (`[Markdown]`, `[AsciiDoc]`, `[RST]` `TOC=0` starts it closed). It is
  left out of printing and copying.

- **Jupyter notebooks (`.ipynb`)** open in a notebook view: Markdown
  cells (with maths), code highlighted in the kernel's language, and the
  outputs saved with it (text, streams, tables, images, errors without
  terminal colour codes). Nothing in a notebook is run; HTML outputs and
  Markdown are sanitised like every other document. `[Extensions]
  Notebook` (default `IPYNB`, also for an existing `TCWebView.ini`)
  turns it off. nbformat 3 notebooks open too.

- **Diffs and patches (`.diff`, `.patch`) are shown highlighted** in the
  data viewer, as written and with line numbers: added and removed lines
  on a green and red tint, hunk and file headers marked, file names in
  their own colour (in headers and the diffstat), and for
  `git format-patch` files the mail headers, subject and diffstat too.
  Unified (`diff -u`, `git diff`), context (`diff -c`) and normal
  (`diff`) output are all understood, as are `diff -r`'s `Only in` lines.
  Lines are read by the hunk headers' line counts, so a commit message's
  `- item` or a `-- ` signature is not taken for a removed line. The code
  in the hunks is highlighted in the language of its file, and the words
  that changed between a removed line and the added line replacing it
  are marked. With several files, a list at the top leads to each and
  collapses or expands them all, and so does a click on a path in a
  diffstat; every file's header collapses it. Indent
  guides stay off for diffs. Like the other data types, an existing
  `TCWebView.ini` with its own `Data` list needs `DIFF,PATCH` added.

- **An internet shortcut shows its address in offline mode** instead of
  a blank page: the address (as a link to copy or send to VirusTotal from
  the context menu), its host, path and decoded query parameters, the
  shortcut's modification time, icon and hotkey, and the file as
  written. A target the viewer does not open (another scheme, a network
  path) gets the same page.

- **An open view follows Total Commander's dark mode.** Switching between
  dark and normal mode exchanges the view's stylesheets at once; before,
  the view kept its colours until the lister was closed and opened again
  (Ctrl+R reloaded the same colours). The file is not read again.

- **ICO, SVG and WebP files open in TCWebView**, other images stay in Total
  Commander's own viewer. Total Commander showed every image it claims
  (PNG, JPG, ICO, ...) in its own viewer and never asked the plugin, so
  an `.ico` it could not draw stayed blank, "without plugin". The detect
  string is now `MULTIMEDIA & (EXT="..." | ...)`, which puts the plugin
  first, and lists only the image types of the new `[Images]
  InsteadOfTC` (default `ICO,SVG,WEBP`; `*` for all; WebP needs a codec
  Windows does not always have, so Total Commander's viewer may show
  nothing).

- **JSON Lines, TOML, INI, Java properties and `.env` files** (`.jsonl`,
  `.ndjson`, `.toml`, `.ini`, `.properties`, `.env`) open in the data
  viewer, highlighted as written with line numbers. Every JSON Lines
  record is checked, and the first invalid one is named; INI and TOML
  sections fold. A name that only starts with a dot, such as `.env`,
  counts as its extension, as in Total Commander. Like the other data
  types, an existing `TCWebView.ini` with its own `Data` list needs them
  added; `INI` there also takes `.ini` files from Total Commander's own
  lister.

- **Blocks fold in the data viewer** (JSON, YAML, XML, XSLT, XSD): a
  click on the marker next to a line number folds the lines indented
  below it, and shows how many are hidden; another click unfolds them.
  Folded lines are left out of copied text; nothing is folded when a
  file opens.

- **Indent guides in the data viewer**: faint vertical lines at each
  level of indentation, continuing through blank lines inside a block
  (`[Data] IndentGuides`, on by default). `[Data] ShowWhitespace=1`
  shows spaces as dots, tabs as lines and tints trailing whitespace.

- **Wrapped lines in the data viewer.** The data viewer follows
  Lister's "Wrap text" (the W key or Options > Wrap text): lines longer
  than the window wrap, each row a line goes on from ends in a ↵, the
  rest keeps the line's indent, and the line number stands on the first
  row. Copying and find-in-page see the file's lines unchanged. In quick
  view, W switches it for the viewer alone.

- **The data viewer numbers the empty last line** of a YAML, XSLT or
  XSD file (or one that does not parse) that ends in a line break, as an
  editor does. Copying still gives the file's text.

- **Images are shown at their actual size unless larger than the
  window** (`[Images] FitToScreen=2`, the new default, also when the key
  is missing): only an image that does not fit is scaled down, by
  whichever side reaches the window's edge first. `1` still scales every
  image to the window, small ones up; `0` shows every image at its
  actual size, and a larger one can now be scrolled instead of being cut
  off on all sides. An SVG without a size of its own fits the window.
  F switches between actual size and filling the window, whatever the
  setting, so a small image can be enlarged.

- **"Save all" saves every attachment of an e-mail** into one folder,
  chosen once. As with a single attachment, an existing file is never
  replaced (`name (2).ext`), and every file is marked as downloaded from
  the internet.

- **The browser profile is removed when Total Commander exits**
  (`[WebView] CleanupOnExit=1`, now the default, also when the key is
  missing): the cache, cookies and storage of the pages viewed do not
  stay on disk. If the browser still holds the profile at exit, it is
  removed before the next session's first view; a profile another Total
  Commander instance uses is left alone. Temporary copies of viewed
  documents are always removed on exit, and a cleanup error no longer
  throws while the plugin unloads. An empty `UserDir=` now means the
  plugin's folder, as a missing `UserDir` does, and a relative one is
  below it; before, both were taken relative to Total Commander's
  current directory (the panel's folder), where the cleanup would then
  have removed an `EBWebView` folder.

- **`[Data] FontSize`** sets the data viewer's font size in pixels
  (6 to 72, default 13).

- **The detect string lists the extensions alphabetically**, in upper
  case and each once, so one is easy to find in Total Commander's plugin
  settings. Spaces around the commas in `[Extensions]` no longer end up
  in it.

- **A file type the plugin knows opens when chosen by hand**, even if
  your `TCWebView.ini` does not list its extension (one an older ini
  predates, such as `.xsl`): when you pick TCWebView for a file in the
  lister (for example with the number keys), the extensions in
  `TCWebView.sample.ini` count too. Files opened automatically still
  follow your ini, and Total Commander's detect string decides which
  files it offers to the plugin.

- **JSON, XML, YAML, XSLT and XSD are shown as highlighted source**
  (`[Extensions] Data`, on by default, also with an existing `TCWebView.ini`
  that has no `Data` key). JSON and XML are re-indented without changing what
  they say: numbers, key order and duplicate keys, attributes and text stay as
  written. YAML, XSLT (`.xsl`, `.xslt`) and XML Schema (`.xsd`) are shown as
  written. Every view has line numbers (for re-indented JSON, those of the lines
  shown). Keys, values, numbers and comments have clearly distinct colours. A
  file that does not parse is shown unchanged under the parser's message; JSON
  that only breaks the rules between values (several values separated by commas,
  a trailing comma) is re-indented anyway, with a hint where one applies. Large
  files open quickly: only the visible part is laid out and coloured. Moving
  `XML` from `Data` to `HTML` brings back the engine's collapsible tree.

- **The release ZIP includes `examples/`:** a valid sample of every
  supported format, described in `examples/README.md`. They are all
  about one fictional weather station and refer to each other (the
  notebook reads the TSV, the e-mail attaches the PDF, the XSLT turns
  the XML into a table); each format's example is `sample.<ext>`, and
  files that show one feature are named after it (`navigation.*`,
  `encoding-*`, `large.*`: a year of readings as CSV, JSON, YAML, XML,
  a patch, a notebook and an MHT, past the size where each viewer
  switches to its large-file handling). The pages saved from third-party web
  sites that the examples used to include are gone.

- **CSV and TSV files are shown as a sortable table** (`[Extensions] CSV`).
  The encoding (BOM, UTF-8, otherwise the detected code page, see
  *Fixed*), the separator and the header row are detected and can be
  switched in a bar above the table. A click on a column header sorts by
  its values: numbers in either decimal notation, Czech and ISO dates,
  text with numbers in natural order; empty cells last. A filter keeps
  the rows that contain a text. Columns start as wide as their content
  (at most 60 characters); dragging a header's right edge sets a
  column's width, as in a spreadsheet, and a double click there fits it
  to its content. A value wider than its column wraps: every value is
  always shown whole, also multi-line ones in large files.
  Files of 100,000 rows open in seconds:
  beyond 3,000 rows only the rows in view are laid out.

### Fixed

- **Legacy code pages are detected far more reliably** (jschardet 4).
  HTML, e-mails and MHT files without a usable charset, and CSV files,
  are now recognised in Central European, Cyrillic, Greek, Turkish,
  Hebrew, Arabic, Baltic, Thai and East Asian code pages, including
  short texts. The old detector refused many of them and read Czech,
  Polish, Turkish and Baltic text as Western European (Windows-1252)
  even when it claimed to be sure.
  A CSV file is read in the detected code page; the system's ANSI code
  page is kept only where it gives the same text.

- **Markdown, AsciiDoc and reStructuredText files and the data formats
  in a legacy code page are readable.** Any byte above ASCII made them
  read as UTF-8, so a Windows-1250 or Shift_JIS document showed
  replacement characters. They are now read like the other formats: BOM, valid
  UTF-8, otherwise the detected code page, with the system's own where
  it is a close second.

- **INI keys are coloured whole.** The data viewer coloured INI files
  with highlight.js's TOML grammar, so a key such as
  `user@host.example=...` or `host:22:ssh=...` was coloured only in part,
  and numbers and words like `on` or `yes` were coloured anywhere inside
  a value (`agent-runner-on-x`, `%20255%20`). A key is now everything
  before the first `=`, and a value is coloured as a number or a literal
  only as a whole; quoted parts stay strings. TOML keeps its grammar.

- **Inline maths in Markdown is rendered.** `$...$` stayed LaTeX source
  (MathJax only knows `\(...\)` by default) and Markdown changed the TeX
  inside dollars (`\,` lost its backslash, `_a_` became emphasis). `$...$`
  and `$$...$$` now go to MathJax as written, by GitHub's rules: `$5 and
  $10` stays text.

- **Typing digits or Q into a text field stays in the page.** The keys
  1–8 (Lister's view modes) and Q (close) were passed on to Total
  Commander even from a text field, so a 3 typed into a table filter
  switched Lister to hex. They are passed on only when no text field,
  list box or editable area has the focus.

- **Files whose names contain `&` or `'` open correctly.**
  A name like `a&amp;b.png` reached the viewer as `a&b.png`. These
  characters are now percent-encoded in the viewer's URLs.

- **XML on network shares and long paths** was always rendered as HTML;
  it now follows `ForcedHtmlExt` as local files do.

- **HTML pages on network drives** (such as a NAS share mapped as `N:\`)
  stayed blank: WebView2 inherited Total Commander's current folder; it now
  starts from the system folder.

- **Files and folders on paths of 260 characters or more** open (local and
  network paths alike), and e-mail attachments can be saved there. The
  context menu and folder thumbnails still need shorter paths.

- **An extension listed with spaces around it opens.** In
  `[Extensions]`, `Images=PNG, ICO` put `ICO` in the detect string, so
  Total Commander sent `.ico` files, but the plugin compared ` ICO` and
  refused them: Total Commander then showed a blank page "without
  plugin". The plugin now reads the lists as the detect string does.

- **MHT archives saved by Internet Explorer or Outlook keep their
  stylesheets.** A stylesheet part whose type carries a charset on a
  continuation line (`text/css;` + `charset=...`) was dropped, so such
  pages were shown unstyled.

- **A meeting invitation lists its `.ics` attachment once.** Outlook
  and Gmail send the event twice, as an unnamed calendar part of the
  message body and as `invite.ics`; the unnamed copy is no longer listed
  as `attachment`. A part without a file name is listed and saved with
  the extension of its type (`attachment.ics`, `attachment.pdf`).

- **AsciiDoc callouts in code listings are badges again.** Highlighting
  a listing replaced its markup with plain text, so a callout showed as
  a bare `(1)` while the list under the listing had the round badge.

### Changed

- **Maths in reStructuredText is typeset by MathJax**, as in Markdown
  and notebooks, instead of KaTeX: one maths engine for every format,
  with MathJax's wider TeX, and KaTeX with its 20 font files is no
  longer shipped. Copy now hands Word reStructuredText maths as MathML
  too.

- **MHT archives are read by TCWebView's own code** (`mhtml/mht.js`)
  instead of mhtml2html, of which only a minified build without its
  source was shipped. Pages look the same; the reader also follows
  nested multiparts, `cid:` references, `srcset` and stylesheets
  brought in by `@import`.

- Text in MHT and e-mail views is decoded by the browser's own
  decoders. Our tables for single-byte code pages, written for the Qt
  WebEngine port, are gone: Big5 from the **Encoding** menu did
  nothing in an MHT view and failed in an e-mail.

- **The folder view is off by default** (`[Extensions] Dirs=0`): quick
  view of a folder shows Total Commander's own information. `Dirs=1`
  turns the thumbnail view on.

- **`TCWebView.ini` is looked for where the other Total Commander plugins
  keep theirs:** the folder of `wincmd.ini`, then `%APPDATA%\GHISLER`,
  then the plugin folder; the first one found is used. The plugin never
  creates it (EdgeViewer created `edgeviewer.ini` next to itself, which
  Total Commander redirected to `%APPDATA%\GHISLER\redirect\...` under
  `Program Files`) and ships `TCWebView.sample.ini`.
  Sections missing from your file come from the sample, so new viewers
  work with an older file. A path with non-ASCII letters (a user name
  with diacritics) no longer stops the file from being read.

- **XML files are shown by the data viewer** by default (see above).
  With `XML` under `HTML`, they show as the engine's collapsible tree
  (`ForcedHtmlExt=xhtml`); add `xml` back to `ForcedHtmlExt` to render
  them as HTML text as before.

- **Windows 10 or later is required.** The plugin is built with Visual
  Studio 2026 Build Tools 18.13.1 (MSVC 14.51), which cannot target older
  Windows; the WebView2 runtime no longer supports them either.

- **Releases are reproducible:** the toolchain, every dependency and
  every GitHub Action are pinned by hash, and anyone can rebuild a release
  bit for bit (`CONTRIBUTING.md`, Reproducible Builds); CI rebuilds every commit
  on a fresh machine to show it. Releases are built and signed by hand,
  never published by CI, and ship a GPG signature.

- **Third-party JavaScript is shipped unminified where its authors publish
  it so** (DOMPurify, Mermaid, Asciidoctor.js, highlight.js, postal-mime,
  jschardet and Font Awesome CSS). Every third-party file is
  exactly what its npm release contains, pinned by hash, and each release
  build checks that it still is. `assets/THIRD-PARTY.md` lists every
  component, and every license text is included, also for the libraries
  linked into the plugin.

- **`build.cmd` builds the plugin with the Visual Studio already
  installed**, downloading and installing nothing: no vcpkg, no Python.
  CMake builds each bitness incrementally, compiling only what changed.
  The C++ libraries (WIL, WebView2 SDK, mINI, Catch2) are committed in
  `src/third_party/` exactly as their releases ship them, pinned by hash
  like the JavaScript libraries, and checked by every build.

- Updated libraries linked into the plugin: WebView2 SDK 1.0.4402.50,
  WIL 1.0.260126.7, mINI 0.9.20.

- Updated JavaScript libraries: postal-mime 4.2.1, Mermaid 13.0.0,
  highlight.js 11.13.0, MathJax 4.1.3, PapaParse 5.7.2, marked
  18.4.2, jschardet 4.1.0, Asciidoctor.js 4.4.0.

- **The plugin is TCWebView** (`TCWebView.wlx` / `.wlx64`,
  `TCWebView.ini`, version 1.0.0), developed independently of
  EdgeViewer; see *Upgrading from EdgeViewer* above.

### Removed

- Linux (Double Commander) support: TCWebView is a Total Commander
  plugin only, and its sources no longer contain the Qt WebEngine port.

- The Markdown stylesheets that no setting named (`air.css`,
  `modest.css`, `splendor.css`, `retro.css`, `github.dimmed.css` and
  the three `github.retro*.css`). Three of them loaded fonts from
  Google over plain HTTP each time a document was shown; none had its
  licence shipped. `[Markdown] CSS` can still name a stylesheet of your
  own placed in the `markdown` folder.


[v1.1.0]: https://github.com/michal-ruzicka/TCWebView/compare/v1.0.0...v1.1.0
[v1.0.0]: https://github.com/michal-ruzicka/TCWebView/releases/tag/v1.0.0

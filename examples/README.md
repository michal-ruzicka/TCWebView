# TCWebView examples

One example for every format the plugin shows, all about the same thing:
the **Meadow Hill weather station**, a fictional hobby station. Its
handbook, configuration, readings, logs, code changes, web pages and mail
each show one format, so the files can be compared and refer to each
other (the notebook reads `sample.tsv`, the e-mail attaches `sample.pdf`,
`sample.xslt` turns `sample.xml` into a table).

Open this folder in Total Commander and press F3 (or Ctrl+Q) on a file.
The folder itself shows the folder view. In every rendered view, Copy at
the top right copies the selection or the whole file formatted: try
pasting `sample.patch` or `sample.md` into an e-mail.

## Names

- `sample.<ext>`: the example of a format.
- `<feature>…`: a file that shows one feature beyond the format:
  `navigation.*` (links followed in the viewer), `anchors.html` (links
  to a place in another file), `encoding-*` (code page
  detection), `large.*` (size), `local-file*.url`, `link-to-sample.md`
  and the file with a difficult name.
- `images/sample.<ext>`: the same tile in every image format.

The files with legacy code pages, MIME parts, a PDF or derived data are
written by `src/tools/make_examples.py` (marked † below): change that script,
not the files. The rest are edited by hand.

## Documents

| File | Format | What to look for |
|------|--------|------------------|
| `sample.md` → `navigation.md` | Markdown | contents sidebar, tables with alignment, task list, code highlighting, Mermaid, maths, alerts, footnotes, a relative image; links between the pages open in the viewer, also written with `.\` |
| `sample.adoc` | AsciiDoc | contents sidebar, admonitions of all five kinds, a table, a checklist, a highlighted listing with a callout; `:icons: font` draws the admonitions, checkboxes and status lights with Font Awesome |
| `sample.rst` → `navigation.rst` | reStructuredText | contents sidebar, grid and simple tables, code, maths, a figure, admonitions, cross references; the link opens the second file in the viewer |
| `sample.ipynb` † | Jupyter notebook | Markdown with maths, highlighted code, saved outputs: text, a table, a chart, an error without terminal colours |
| `sample.pdf` † | PDF | the web engine's PDF viewer; two pages, the second one a link target |
| `README.md` | Markdown | this file |

## Data

| File | Format | What to look for |
|------|--------|------------------|
| `sample.json` | JSON | written on one line, shown re-indented; the large number, `1013.20`, escapes and key order stay as written; blocks fold |
| `sample.yaml` | YAML | as written, with anchors, flow mappings and a block scalar; blocks fold |
| `sample.xml`, `sample.xsd`, `sample.xslt` | XML, XML Schema, XSLT | the XML is written on one line and shown re-indented, with CDATA and a comment; the schema and stylesheet as written. With `XML` under `[Extensions] HTML` instead of `Data`, the engine's XML tree; as HTML (`ForcedHtmlExt=xml`) the stylesheet's table |
| `sample.jsonl` | JSON Lines | one record a line; line 5 was cut short by a power cut, and the bar above names it |
| `sample.toml`, `sample.ini` | TOML, INI | sections fold, and so does the multi-line array |
| `sample.properties`, `sample.env` | Java properties, `.env` | escapes, continued lines, `export` |
| `sample.patch` | patch | a `git format-patch` file: mail headers, commit message, diffstat, a new file, a missing final line break; the message's `- ` and `-- ` lines stay plain; Python code highlighted, changed words marked, files listed and collapsible |
| `sample.diff` | diff | `diff -ru` of two folders: file list, file headers with dates |
| `sample.csv` † | CSV | a table: Windows-1250, semicolons, Czech numbers and dates, a quoted line break and quotes; click a column header to sort; Filter; column filters such as `>5` under Teplota; click row numbers (Shift+click) to mark rows for Copy |
| `sample.tsv` † | TSV | UTF-8, tabs, 168 hourly readings: ISO times, decimal points, notes that sort naturally (`gust 9` before `gust 12`) and empty cells last; try `gust` under note and `>4` under wind |

## Web pages and mail

| File | Format | What to look for |
|------|--------|------------------|
| `sample.html` | HTML | the page's own styles, image and script |
| `anchors.html` | HTML | links to a place in another file (`sample.md#formulas`, `sample.pdf#page=2`, AsciiDoc and RST): each opens in the viewer at that place |
| `special name #1 & 'čeština' ファイル.html` | HTML | a name with a space, `#`, `&`, `'`, Czech and Japanese letters; the page and its image load |
| `sample.xhtml` | XHTML | shown as a page through `ForcedHtmlExt` |
| `encoding-*.html` † | HTML | Japanese in Shift_JIS and EUC-JP without a declared charset, and Shift_JIS with a wrong one; right-click for the Encoding menu |
| `sample.mhtml` † | MHTML | a page saved by a Chromium browser: its stylesheet, a chart, links within the page |
| `sample.mht` † | MHT | a page saved by Internet Explorer: Windows-1252, a stylesheet and a logo |
| `encoding-wrong-charset.mht` † | MHT | Shift_JIS declared as UTF-8 |
| `sample.eml` † | e-mail | text and HTML bodies, an inline chart, three attachments (save one with a click, or all) |
| `encoding-*.eml` † | e-mail | Shift_JIS without a charset, and declared as UTF-8 |
| `sample.url` | internet shortcut | a web page (blocked while `OfflineMode=1`: then a page with the address) |
| `local-file.url` | internet shortcut | a local file outside this folder (Windows' default wallpaper) |
| `local-file-text.url` | internet shortcut | a local file of a type without a viewer, as plain text (Windows' list of network services, a file without an extension): right-click the path in the bar, try Encoding and Line breaks, switch to Hex |
| `local-file-hex.url` | internet shortcut | the same for a file that is not text, as a hex dump (Windows' own font) |
| `local-file-missing.url` | internet shortcut | a local file that does not exist: a page says so and shows the address |

## Large files

How each viewer copes with size: open one and scroll, fold, sort, filter, copy. All of them are a year of the station, written by `src/tools/make_examples.py`.

| File | Format | What to look for |
|------|--------|------------------|
| `large.csv` † | CSV | 40,000 ten-minute readings, 2.5 MB: only the rows near the view are in the page; sorting and the column filters on all of them (`heated` and `valid` are true/false, ▾ under `sky` lists ten values); Copy of everything is plain text, of a filtered part formatted |
| `large.json` † | JSON | a year on one line, 1.9 MB, nested month > day > hour > sensor > quality, with a calibration history 300 levels deep: 6.7 MB once indented; fold, follow the indent guides; Copy is plain text |
| `large.yaml` † | YAML | the same year, 1.2 MB: nested blocks, anchors and aliases, flow collections, block scalars, a 150-level history; fold them |
| `large.xml` † | XML | the same year, 2 MB: two namespaces, seven levels of elements, comments, CDATA, mixed content and a 300-level history; fold them; Copy is plain text |
| `large.patch` † | patch | one commit over 500 Python files, 1.4 MB: the file list, highlighted code, changed words |
| `large.ipynb` † | Jupyter notebook | 850 cells, a section a day cycling through tables, lists, display maths, attachments, styled HTML tables, PNG and SVG charts, LaTeX, Markdown and JSON outputs, warnings on stderr, tracebacks, raw cells, and one output of 5,000 lines; 2.8 MB |
| `large.mht` † | MHT | a 4,400-row hourly archive over 1 MB, every byte quoted-printable-escaped |

## Images and the rest

| File | Format | What to look for |
|------|--------|------------------|
| `images/` | PNG, GIF, JPG, JPEG, BMP, ICO, WebP, SVG | zoom, pan, full screen (F); the folder as thumbnails |
| `link-to-sample.md` | symbolic link | opens its target (not in the release ZIP, which cannot hold links) |

## Before a release

Open every file above with F3 in both `TCWebView.wlx` and `.wlx64`,
with the shipped `TCWebView.sample.ini`, in light and dark mode. Then
what no single file shows:

- **Encoding menu**: in an HTML, MHT and e-mail view pick Windows-1252,
  then Big5, then Auto-detect: each re-renders, Auto brings the right
  text back. UTF-16LE on a UTF-8 page is refused, never blank. Other
  views have no Encoding menu. A Markdown file in Windows-1250 without
  a BOM reads right on a Czech Windows.
- **Links and history**: every link in `anchors.html`, then Alt+Left,
  Alt+Right and the mouse's back and forward buttons; F3 on another
  file forgets the history. A link to a `.docx` gives its shell menu;
  a web link opens the default browser.
- **Lister**: find (F7) with its options, print, zoom
  (`Ctrl` + `+` / `-` / `0`, `Ctrl`+wheel, kept per format), `W` in
  `large.json`, `1`–`8` and `Q` (typed, not passed on, in the CSV
  filter field), `Tab` in quick view, Total Commander's dark mode
  switched with a file open; `Ctrl+F`, `F5`, `F12` do nothing.
- **Copy** from `sample.md`, `sample.patch` and `sample.csv` into Word
  (maths as an equation) and Notepad (the markup, the file's lines).
- **Places**: a `.md` and an `.html` with relative images on a UNC
  share and below a path longer than 260 characters.
- **Settings**: a `TCWebView.ini` next to `wincmd.ini` with one key
  (the rest comes from the sample), `[Images] FitToScreen` 0/1/2,
  `[Extensions] Dirs=1` on this folder, `CleanupOnExit=1` (the
  `EBWebView` folder goes on exit), many files in a row then closing
  (no crash, no `msedgewebview2.exe` left).

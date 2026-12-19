# EdgeViewer examples

One or more files for every format the plugin shows. Open this folder in
Total Commander and press F3 (or Ctrl+Q) on a file. The folder itself
shows the folder view.

| Format | Files | What to look for |
|--------|-------|------------------|
| Markdown | `tutorial #1.md`, `page-a.md` → `page-b.md` → `page-c.md`, this file | rendering, code highlighting, maths, diagrams; links between the pages open in the viewer |
| AsciiDoc | `asciidoc.adoc` | rendering with the Asciidoctor stylesheet |
| reStructuredText | `ReStructuredText.rst` → `RstNavTarget.rst` | rendering; the link opens the second file in the viewer |
| HTML | `encoding-*.html`, `Ôàéë-hoedown.html` | encoding detection and the Encoding menu (right-click); a non-ASCII file name |
| XHTML | `sample.xhtml` | rendered as HTML |
| XML | `sample.xml` | re-indented, highlighted source with line numbers; with `XML` under `[Extensions] HTML` instead, the collapsible XML tree (as a page with `ForcedHtmlExt=xml\|xhtml`) |
| JSON, YAML | `sample.json`, `sample.yaml` | indented, highlighted source with line numbers; large numbers and key order stay as written |
| XSLT | `sample.xslt` | highlighted source as written, with line numbers (also `.xsl`, `.xsd`) |
| Patch | `sample.patch` | a `git format-patch` file: mail headers, commit message, diffstat and hunks; the message's `- ` and `-- ` lines stay plain (also `.diff`) |
| CSV, TSV | `sample.csv` (Windows-1250, semicolons, Czech numbers and dates), `sample.tsv` (UTF-8, tabs) | encoding, separator and header row detected and changeable in the bar; click a column header to sort by numbers, dates or text; Filter |
| Jupyter notebook | `sample.ipynb` | Markdown with maths, highlighted code, saved outputs: text, a table, a chart, an error |
| MHT / MHTML | `decoo.mhtml`, `fileformatinfo.mht`, `large-page.mht`, `encoding-wrong-charset.mht` | saved web pages with their images; a page larger than 1 MB; a wrong declared charset |
| E-mail | `multipart-sample.eml`, `encoding-*.eml` | headers, HTML body, attachments (save with a click); Windows-1251 and wrong declared charsets |
| Images | `images/` (PNG, GIF, JPG, JPEG, BMP, ICO, WebP), `Genaille_division_rods.svg` | zoom, pan, full screen |
| PDF | `sample.pdf` | the engine's PDF viewer |
| Internet shortcut | `google.url`, `sample-local.url` | a web page (blocked while `OfflineMode=1`); a local file (Windows' default wallpaper) |
| Link | `symlink-to-tutorial.md` | a symbolic link opens its target (not in the release ZIP, which cannot hold links) |

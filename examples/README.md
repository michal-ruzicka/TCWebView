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
| XML | `sample.xml` | the collapsible XML tree; as a page with `ForcedHtmlExt=xml\|xhtml`, as re-indented source with `XML` under `[Extensions] Data` |
| JSON, YAML | `sample.json`, `sample.yaml` | indented, highlighted source; large numbers and key order stay as written |
| MHT / MHTML | `decoo.mhtml`, `fileformatinfo.mht`, `large-page.mht`, `encoding-wrong-charset.mht` | saved web pages with their images; a page larger than 1 MB; a wrong declared charset |
| E-mail | `multipart-sample.eml`, `encoding-*.eml` | headers, HTML body, attachments (save with a click); Windows-1251 and wrong declared charsets |
| Images | `images/` (PNG, GIF, JPG, JPEG, BMP, ICO, WebP), `Genaille_division_rods.svg` | zoom, pan, full screen |
| PDF | `sample.pdf` | the engine's PDF viewer |
| Internet shortcut | `google.url`, `sample-local.url` | a web page (blocked while `OfflineMode=1`); a local file (Windows' default wallpaper) |
| Link | `symlink-to-tutorial.md` | a symbolic link opens its target (not in the release ZIP, which cannot hold links) |

# TCWebView: a Total Commander Lister Plugin for Documents (HTML, PDF, Markdown, Jupyter Notebooks, ...), Data (XML, JSON, YAML, CSV, ...) and Pictures (SVG, WebP, ...)

[![Build](https://github.com/michal-ruzicka/TCWebView/actions/workflows/build.yml/badge.svg)](https://github.com/michal-ruzicka/TCWebView/actions/workflows/build.yml)
[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?style=flat&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/michal-ruzicka)
[![Ko-fi](https://img.shields.io/badge/Tip-Ko--fi-FF5E5B?style=flat&logo=kofi&logoColor=white)](https://ko-fi.com/michal_ruzicka)
[![Revolut](https://img.shields.io/badge/Pay-Revolut-191C1F?style=flat&logo=revolut&logoColor=white)](https://revolut.me/ruzicka_michal)

> **Based on [EdgeViewer](https://github.com/rg-software/wlx-edge-viewer)
> by Maxim Mozgovoy ([rg-software](https://github.com/rg-software)).** The
> plugin's design — one Lister plugin that shows many kinds of documents
> through a real web engine, with a loader page per format — and much of
> what it shows are his work, and many thanks to him for it.
>
> **TCWebView is developed independently of EdgeViewer.** It started as a
> **security-hardened fork** that also made **reproducible builds** possible:
> the same source and the pinned toolchain give a byte-identical release ZIP, so
> anyone can check that a published binary was built from the published source —
> see [Reproducible Builds](#reproducible-builds). **No minified code or binary
> blobs** whenever possible. External third-party dependencies are **SHA-pinned
> from official releases**. It grew from there into a plugin of its own: a data
> viewer for JSON, XML, YAML, INI and diffs, CSV tables, Jupyter notebooks,
> formatted copy, and more, Total Commander only (EdgeViewer also runs in Double
> Commander on Linux).
>
> The **full list** of differences, with notes for EdgeViewer users, is
> **in the [CHANGELOG.md](CHANGELOG.md)**.

**A [Total Commander](https://www.ghisler.com/) Lister plugin (WLX) that shows
documents, data files and pictures in Lister (`F3`) and Quick View (`Ctrl+Q`)
rendered formatted and highlighted as web page through [Microsoft's
WebView2](https://developer.microsoft.com/microsoft-edge/webview2/), the
Chromium engine of Microsoft Edge bundled with Windows**, instead of as plain
text. Among others supports **Markdown**, AsciiDoc and reStructuredText rendered
with highlighted code, **maths and diagrams**; **HTML**, MHTML and e-mails;
**JSON, XML, YAML**, INI, TOML and diffs highlighted, **foldable** and wrapped
as Lister's "Wrap text" says; **CSV tables to sort and filter**; **Jupyter
notebooks; PDF**, images and folders. **Dark mode**, zoom, find and print work
as in Lister. **Offline by default.** Documents cannot run script in the viewer,
and in offline mode (the default) nothing is fetched from the network: web links
open in your browser. **Copy function:** copy **full** document / **selected
part** into clipboard form the rendered view as **both formatted HTML** (for
pasting to Word, Outlook, ...) **and original plaintext source** (Markdown, CSV,
...) to easily paste original plaintext code into VS Code, Notepad, GitHub, ...

![TCWebView shown on sample files](TCWebView.gif)

## Why “TCWebView”

- **TC** — like its siblings
  [TCCalCardView](https://github.com/michal-ruzicka/TCCalCardView),
  [TCOfficeView](https://github.com/michal-ruzicka/TCOfficeView),
  [TCNewPlus](https://github.com/michal-ruzicka/TCNewPlus) and
  [TCResticBrowser](https://github.com/michal-ruzicka/TCResticBrowser),
  the name starts with the host it plugs into: Total Commander.
- **WebView** — everything it shows is a web page in Microsoft's WebView2
  component, rendered by the plugin's own pages for each format. It is a
  read-only viewer: it never changes the files it shows.

## Supported Formats

| Format | Rendered with |
|--------|---------------|
| **HTML**/XHTML (`.html`, `.htm`, `.xhtml`) | rendered natively by the web engine |
| **PDF** | loaded directly by Chromium's built-in PDF viewer |
| **Markdown** (`.md`, `.markdown`) | [marked.js](https://github.com/markedjs/marked), [highlight.js](https://highlightjs.org), [MathJax](https://www.mathjax.org), [Mermaid](https://mermaid.js.org) |
| **CSV**, TSV (`.csv`, `.tsv`) | a table with [PapaParse](https://www.papaparse.com): encoding, separator and header row are detected and can be changed in the bar above it; a click on a column header sorts by its values (numbers with decimal point or comma, dates, text); Filter keeps the rows that contain a text, and the box under each column header filters by that column (`text` contains, `=text` equals, `!text` does not contain, `!=text` differs, `=` alone empty cells, `!` alone non-empty ones, `>x` `>=x` `<x` `<=x` compare as the column's numbers or dates, `a|b` either of them; the ▾ beside a box lists the column's values to check the ones to keep; ✕ clears them); dragging a column header's right edge sets the column's width, a double click there fits it to the content; a value wider than its column wraps, so every value is shown whole; a click on a row's number marks it for Copy (Shift+click marks the rows between, a click on `#` marks all rows shown or, when they all are, none; Esc clears the marks). Large files show only the rows near the view |
| **Jupyter Notebooks** (`.ipynb`) | Markdown cells with [marked.js](https://github.com/markedjs/marked) and [MathJax](https://www.mathjax.org), code highlighted with [highlight.js](https://highlightjs.org), and the outputs saved in the notebook: text, tables, images, errors (without terminal colour codes). Nothing is run, and HTML outputs are sanitised like every document |
| **JSON**, **XML**, **YAML**, XSLT, XML Schema (`.json`, `.xml`, `.yaml`, `.yml`, `.xsl`, `.xslt`, `.xsd`) | highlighted source with [highlight.js](https://highlightjs.org) and line numbers: JSON and XML re-indented without changing their content; YAML, XSLT and XSD as written (numbered as in the file); blocks fold with the marker next to their line number; a file that does not parse is shown as is with the parser's message. XML listed under `HTML` instead of `Data` shows as the web engine's collapsible XML tree (or as HTML with `ForcedHtmlExt`) |
| **JSON Lines**, **TOML**, **INI**, **Java properties**, **`.env`** (`.jsonl`, `.ndjson`, `.toml`, `.ini`, `.properties`, `.env`) | highlighted source as written, with line numbers; every JSON Lines record is checked and the first invalid one named; INI and TOML sections fold |
| **Diffs** and **patches** (`.diff`, `.patch`) | unified (`diff -u`, `git diff`), context (`diff -c`) and normal `diff` output, as written with line numbers; added and removed lines, hunk and file headers highlighted, and for `git format-patch` files the mail headers, subject and diffstat (read by the hunk headers' line counts, so a commit message's `- item` is not a removed line); code highlighted in its file's language, changed words marked, a list of the files and diffstat paths that lead to them, and every file collapsible |
| **AsciiDoc** (`.adoc`, `.asciidoc`) | [Asciidoctor.js](https://docs.asciidoctor.org/asciidoctor.js/latest/) |
| **reStructuredText** (`.rst`) | [rst-compiler](https://github.com/Trinovantes/rst-compiler), [highlight.js](https://highlightjs.org), [MathJax](https://www.mathjax.org) |
| MHT/**MHTML** (`.mht`, `.mhtml`) | own MIME reader (`mhtml/mht.js`) |
| **E-mail** (`.eml`) | [postal-mime](https://github.com/postalsys/postal-mime); a click on an attachment saves it, "Save all" saves every attachment into one folder |
| **Images** (`.png`, `.gif`, `.bmp`, `.jpg`, `.jpeg`, `.ico`, `.webp`, `.svg`) | built-in `<img>` rendering with the [thumbnail viewer](https://github.com/rg-contributions/thumbnail-viewer) (zoom, pan, fullscreen); `[Images] FitToScreen` chooses actual size, shrinking only images larger than the window (default), or fitting every image to the window; F switches between actual size and filling the window |
| Directories | thumbnail listing with the shell's thumbnails (`[Directory] GenDirThumbs`; static icons with `0`); off unless `[Extensions] Dirs=1` |
| **`.url`** internet / local files **shortcuts** | navigates to the target page, or shows the local file in the viewer of its type (any other file as plain text or hex); in offline mode, and for a target the viewer does not open (missing, on a network path, another shortcut), a page that says why, with the address (host, path, decoded query parameters) and the shortcut's details |
| **Any other file**, when you pick TCWebView for it by hand or a `.url` shortcut leads to it | plain text as written, with line numbers and the encoding detected, or a hex dump when it is not text; of a large file the first 4 MB. A bar at the top switches between text and hex and sets the encoding and the line breaks; the file's path in it (a shortcut's target) is a link whose right click opens the same menu as a [linked file](#links-to-other-files) without a viewer, and **Copy path** copies it. When only the start is shown, **Copy** copies a selection only. Off with `[Data] AnyFile=0` |


**Copy** (the flat button at the top right of every rendered view: documents, notebooks, data, diffs, tables, MHT and e-mail) puts the selection, or the whole document when nothing is selected, on the clipboard formatted, with colours, fonts and tables written into the HTML itself, so they survive a paste into an e-mail or a Word document; plain text goes along for programs that take no formatting: for a whole Markdown, AsciiDoc or reStructuredText document that is its source, so a text editor gets the markup and Word the rendering. A selection in a Markdown document copies, as plain text, the Markdown of the blocks it covers (headings, tables, lists, code fences); a selection within one paragraph copies just the words selected. The data viewer copies the whole file highlighted, also the parts not scrolled to yet, and as plain text as shown (re-indented JSON and XML stay re-indented) with the file's own line breaks; a table copies the rows marked by their numbers, or else the rows shown, sorted and filtered, with the header row when there is one: as a table for Word or mail, and as the file's own lines (separator, quotes and all) for a text editor. Links to other files paste as paths relative to the document, as written in it; links to the web and e-mail addresses as they are. Maths goes as MathML (Word makes an equation of it); pictures the page cannot read back are left as their description. HTML pages, images and PDF have no button: there the page or the engine's own viewer decides what is copied.

Markdown, AsciiDoc, reStructuredText, Jupyter notebooks, MHT and HTML e-mail bodies are rendered to HTML and passed through [DOMPurify](https://github.com/cure53/DOMPurify) before they are shown, so a viewed file cannot run script in the viewer. Pages viewed as HTML files run their own scripts as before.

## Installation

The recommended way is the **Total Commander auto-installer:**

1. **Download** `TCWebView.vX.Y.Z.zip` from the [**latest release**](https://github.com/michal-ruzicka/TCWebView/releases).
2. In Total Commander, **navigate to the ZIP** file and press **Enter**.
3. TC detects the bundled `pluginst.inf` and asks whether to install the
   plugin — **confirm**.
4. Press **F3** or **Ctrl+Q** on a supported file to verify: the
   [`examples`](examples/README.md) folder, installed with the plugin, has
   a sample of every supported format.

If you prefer to install manually, unzip the archive into a persistent
folder (for example `C:\Tools\TCWebView\`) and add `TCWebView.wlx`
(32-bit TC) or `TCWebView.wlx64` (64-bit TC) under **Configuration →
Options → Plugins → Lister plugins → Configure → Add**.

Total Commander asks the plugin for its detect string (which files to offer it) only when the plugin is added, and keeps it in `wincmd.ini` (`[ListerPlugins]`, `<n>_detect=`). After an update that changes the detect string, or after editing `[Extensions]` in `TCWebView.ini`, remove the plugin in Configuration → Plugins → Lister and add it again, or edit the string there by hand. The string starts with `MULTIMEDIA &`, which makes Total Commander offer the listed files to the plugin before its own image viewer. Of the `[Extensions] Images` types, it lists only those in `[Images] InsteadOfTC` (default `ICO,SVG,WEBP`, `*` for all): the other images stay in Total Commander's viewer, and TCWebView shows them when you choose it in the lister.

### Moving from EdgeViewer

TCWebView installs next to EdgeViewer, not over it: its files, its
settings (`TCWebView.ini`) and its browser profile have names of their
own. Remove EdgeViewer under **Configuration → Options → Plugins → Lister
plugins** first; with both installed, whichever is higher in the list gets
the files both claim. `TCWebView.ini` starts from the current defaults;
copy settings of your own over from `edgeviewer.ini` after comparing
them with `TCWebView.sample.ini`, as some sections and keys have changed
(see [CHANGELOG.md](CHANGELOG.md)).

### Requirements

- Windows 10 or 11 and Total Commander (32- or 64-bit).
- The **Microsoft Edge WebView2 Runtime**. It is part of Windows 11, was
  delivered to Windows 10 through Windows Update, and is also installed by
  Microsoft 365 / Office; on the rare system without it, Microsoft offers
  the [Evergreen Runtime installer](https://developer.microsoft.com/microsoft-edge/webview2/).
  The plugin installs nothing: the WebView2 loader is compiled into
  `TCWebView.wlx` / `.wlx64`.

### Verifying Releases

Each release ZIP is accompanied by a detached GPG signature file
(`TCWebView.vX.Y.Z.zip.asc`). Before installing, verify that the
archive has not been tampered with:

```
gpg --keyserver keys.openpgp.org --recv-keys 489C5EC80FD62BE89E59B4F719C13E8CE0F5DB61
gpg --verify TCWebView.vX.Y.Z.zip.asc TCWebView.vX.Y.Z.zip
```

GPG should report `Good signature from "Michal Růžička <ruzicka.mich@gmail.com>"`.
The full fingerprint of the signing key is `489C 5EC8 0FD6 2BE8 9E59  B4F7 19C1 3E8C E0F5 DB61`.

#### Reproducible Builds

Every release is built from a pinned, identical toolchain, so the same
source code always produces byte-for-byte identical binaries. This means
you are not just trusting the GPG signature — you can independently confirm
that the published binary matches the published source code by building it
yourself and comparing the SHA-256 of the ZIP against the released ZIP archive
or the [CI build log](https://github.com/michal-ruzicka/TCWebView/actions)
for the release commit.

Full details — how the build achieves this, and how to run a verification
build yourself — are in
[Reproducible Builds](CONTRIBUTING.md#reproducible-builds) in the developer
documentation.

## Usage

Press **F3** (or use Quick View, **Ctrl+Q**) on a supported file. Moving to
another file in the panel shows it in the same Lister window.

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Ctrl`+`+` / `Ctrl`+`-` / `Ctrl`+`0` / `Ctrl`+Wheel | Zoom in / out through fixed steps / reset |
| `F` | Toggle fullscreen in the Image viewer |
| `W` | Lister's "Wrap text" (also in its Options menu): the data viewer (JSON, XML, INI, ...) wraps lines longer than the window, with a ↵ where a line goes on; copying and find-in-page still see the file's lines. In quick view it switches the viewer only |
| `Ctrl+H` / `Ctrl+G` / `F` and `Shift+F` | Show/hide names, show/hide folders, fit thumbnail to screen in Directory viewer|

### Encoding

The code page of legacy text is autodetected with [jschardet](https://github.com/aadsm/jschardet): HTML and e-mails without a usable charset, MHT files, CSV tables, Markdown, AsciiDoc, reStructuredText and the data formats. A file with a BOM, or one that is valid UTF-8, is read as such; otherwise the system's ANSI code page wins where it reads the same or is nearly as likely as the guess. It is always possible to right-click inside an HTML, MHT or e-mail view and choose another code page from the **Encoding** submenu. `[HTML] ForceDetectEncoding=1` (as in the sample settings) also corrects HTML files that *declare* a wrong charset; `0` trusts the declaration.

### Links to Other Files

A link in a document to another file of its folder opens it in this viewer when the plugin shows that type (a PDF, a Markdown file, a table), at the link's anchor if it has one (`guide.md#setup`, `manual.pdf#page=5`); any other file (a `.docx`, a `.zip`, a folder) gets its Windows context menu, with three commands on top that put Total Commander's cursor on the file in the active panel: **Show in Total Commander (background tab)** (a new tab the current one stays in front of), **(this tab)** (in quick view, Ctrl+Q, the quick view then shows that file, through whichever lister plugin takes it) and **and close viewer** (this tab, then the viewer closes as on Q); nothing is opened until you pick a command. A link to a file that does not exist says so.

### Back and Forward

**Alt+Left** and **Alt+Right** (or the mouse's back and forward buttons) go back and forward: first through the jumps within a document (an `#anchor` link, the contents sidebar, a Markdown or reStructuredText file of the same folder shown in place), then through the files links opened, each where you left it. A file Total Commander opens (F3, the next file, quick view) starts a new history. In a PDF only the keys work.

## Configuration

The plugin works without any configuration: it ships `TCWebView.sample.ini`, which documents every key and is used as it is. To change something, copy it to `TCWebView.ini` in one of these folders and edit the copy; the plugin uses the **first one that exists**:

1. the folder of Total Commander's `wincmd.ini` (`cd %COMMANDER_INI%\..` in Total Commander's command line takes you there; in a portable install it travels with Total Commander),
2. `%APPDATA%\GHISLER`,
3. the plugin folder.

In a standard installation the first two are the same folder. Files are never merged: the one found is used in full, except that a section it does not have at all (for example `[CSV]` from a newer version) is taken from the sample, so a viewer added by an update works with an older `TCWebView.ini`. The plugin never creates or changes `TCWebView.ini`, and updates replace only the sample. Changes take effect after restarting Total Commander.

Highlights:

- Per-format styling: each `[<Format>]` section accepts `CSS` and `CSSDark` stylesheet overrides picked from the bundled stylesheets.
- `[WebView] Switches`: extra command-line flags for the web engine (e.g. `--disable-gpu`).
- `[WebView] BrowserExecutableX86Folder` / `BrowserExecutableX64Folder`: use a specific WebView2 Runtime instead of the installed one.
- `[WebView] CleanupOnExit`: remove the browser profile (the `EBWebView` folder below `UserDir`: cache, cookies and storage of the pages viewed) when Total Commander exits, or before the next session's first view if its browser still holds it then (default `1`, also when the key is missing; `0` keeps it). A profile another Total Commander instance is using is left alone. Temporary copies of viewed documents are always removed on exit.
- `[WebView] KeepZoom`: remember the zoom factor per format across files.
- `[Images] FitToScreen`: `2` (default, also when the key is missing) shows an image at its actual size unless it is larger than the window, which scales it down until it fits, whichever side reaches the edge first; `1` scales every image to the window, enlarging small ones; `0` always shows the actual size, scrollable. An SVG without a width or height of its own always fits the window. The setting chooses how an image is first shown; F then switches between its actual size and filling the window, small images enlarged.
- `[WebView] DocumentRoot`: what a viewed document may load from disk. `folder` (default) serves its own folder and the folders below it; `drive` serves the whole drive, for pages that link into parent folders (`../img.png`), and lets them read any file on that drive.
- `[WebView] OfflineMode`: every request that does not resolve to plugin-local content (e.g., remote images and styles) is blocked before any network access. This also covers pop-up windows, navigations, DNS lookups, WebSocket and WebRTC traffic, external protocol handlers (`mailto:` etc.) and SmartScreen URL reputation checks.
- `[WebView] OfflineLinksInBrowser`: with `OfflineMode`, a web link (`http`, `https`) you click opens in the default browser instead of doing nothing; navigations a page starts by itself (scripts, redirects) stay blocked. `0` ignores the click.
- `[Extensions] Data`: extensions shown by the data viewer (default `JSON,XML,YAML,YML,XSL,XSLT,XSD,DIFF,PATCH,JSONL,NDJSON,TOML,INI,PROPERTIES,ENV`, also when an older `TCWebView.ini` lacks the key). When you pick TCWebView for a file by hand, the extensions of `TCWebView.sample.ini` count too, so a type your own ini predates still opens; add it to your ini to have it open automatically. `[Data] FontSize` sets the font size of the source text in pixels (6 to 72, default 13). An extension listed here and under `HTML` goes to the data viewer. `Data=` turns the viewer off.
- `[Data] IndentGuides`: faint vertical lines at each level of indentation, as in VS Code (default `1`; `0` turns them off). The step is the file's own, the most frequent increase in indentation.
- `[Data] ShowWhitespace`: spaces as dots, tabs as lines and trailing whitespace tinted, as in Notepad++ (default `0`). Both are drawn only: copying and find-in-page see the file's text.
- `[Data] AnyFile`: a file of a type no viewer knows is shown as plain text or hex when you pick TCWebView for it by hand, or when an internet shortcut leads to it (default `1`; `0` leaves such files to Total Commander and its other plugins). Total Commander never offers such files to the plugin by itself.
- `[Markdown] NavigationUI`, `[RST] NavigationUI`: back and forward buttons at the top right, which take the same steps as Alt+Left and Alt+Right (default `0`).
- `[Markdown] TOC`, `[AsciiDoc] TOC`, `[RST] TOC`: the document's headings in a sidebar, which marks the section being read and scrolls to one on a click; the button at the top left shows and hides it. `1` (default, also when the key is missing) opens it when the window is at least 900 pixels wide, `0` starts with it closed. Documents with fewer than two headings get none.
- `[Extensions] Notebook`: extensions shown as a Jupyter notebook (default `IPYNB`, also when an older `TCWebView.ini` lacks the key; empty turns it off).
- `[Extensions] CSV`: extensions shown as a table (default `CSV,TSV`, also when an older `TCWebView.ini` lacks the key); any other delimited text can be added. `[CSV] Encoding` sets the code page of files that are neither UTF-8 nor carry a BOM (default: detected, with Windows' ANSI code page, as Excel uses, wherever it gives the same text), `Delimiter` (`,` `;` `|` or `tab`; default: detect) and `Header` (`1`, `0`, `auto`) the defaults for the bar.
- `[Extensions] ForcedHtmlExt`: extensions whose content should be treated as HTML even when their extension says otherwise (e.g., `xml`, `xhtml`).
- `[QuickView] PassTabToTC`: in quick view (`Ctrl+Q`), `Tab` is forwarded to Total Commander for panel switching instead of cycling page links. The standalone F3 lister always keeps in-page `Tab` navigation.

## Known Limitations

- **Switching dark mode changes the styles, not the document.**
  When Total Commander switches between dark and normal mode, an open view exchanges its stylesheets (the format's `CSS` / `CSSDark` and the code highlighting theme) without reading the file again. What a page has already drawn in colours of its own keeps them until the file is opened again: Mermaid diagrams in Markdown, the card of an internet shortcut. For plain HTML pages, plugin-side dark styling is opt-in via `[HTML] CSSDark=style-dark.css` (use `none.css` to switch off custom styling).

## Project Page and Support

**Project page:** <https://github.com/michal-ruzicka/TCWebView> — source
code, releases and issue tracker.

**Binary releases:** <https://github.com/michal-ruzicka/TCWebView/releases>

**Support:** If you find this plugin useful, consider supporting its development.

- <https://github.com/sponsors/michal-ruzicka> — GitHub Sponsors (GitHub account needed).

  [![GitHub Sponsors](https://img.shields.io/github/sponsors/michal-ruzicka)](https://github.com/sponsors/michal-ruzicka)

- <https://ko-fi.com/michal_ruzicka> — Buy me a coffee with no specific account needed, card payment is possible.

  [![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/michal_ruzicka)

- <https://revolut.me/ruzicka_michal> — Donate via Revolut, debit/credit card or Apple Pay.

  [![Revolut.Me](Revolut.Me.png)](https://revolut.me/ruzicka_michal)

## Third-Party Components

Everything the plugin ships that TCWebView did not write. Versions,
licenses and hashes: [`src/assets/THIRD-PARTY.md`](src/assets/THIRD-PARTY.md)
(generated from the pinned manifest) and
[`src/third_party/README.md`](src/third_party/README.md).

| Component | Used for | Shipped as |
|-----------|----------|------------|
| [marked](https://github.com/markedjs/marked), [marked-footnote](https://github.com/bent10/marked-extensions) | Markdown, notebook Markdown cells | marked: its official release, minified (no readable build is published); marked-footnote: readable |
| [MathJax](https://www.mathjax.org) | maths in Markdown, notebooks, reStructuredText | its official release, minified (no readable build is published) |
| [Mermaid](https://mermaid.js.org) | diagrams in Markdown | readable |
| [highlight.js](https://highlightjs.org) | code in documents, data, diffs, notebooks | readable, with its stylesheets |
| [Asciidoctor.js](https://docs.asciidoctor.org/asciidoctor.js/latest/), [Font Awesome](https://fontawesome.com/v4/) 4.7 | AsciiDoc, its admonition icons | readable; Font Awesome's fonts are binary |
| [rst-compiler](https://github.com/Trinovantes/rst-compiler) | reStructuredText | readable |
| [PapaParse](https://www.papaparse.com) | CSV and TSV | readable |
| [postal-mime](https://github.com/postalsys/postal-mime) | e-mail | readable |
| [DOMPurify](https://github.com/cure53/DOMPurify) | sanitising every rendered document | readable |
| [jschardet](https://github.com/aadsm/jschardet) | code page detection | readable code; its statistical model is a data blob |
| [thumbnail viewer](https://github.com/rg-contributions/thumbnail-viewer) | images, folder view | readable, re-indented from EdgeViewer's minified copy (no source is published) |
| GitHub Markdown stylesheets | Markdown's look | readable |
| [WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2) | the web engine's API | headers, and Microsoft's static loader library (binary), linked into the plugin |
| [WIL](https://github.com/microsoft/wil), [mINI](https://github.com/metayeti/mINI) | COM helpers, the ini file | headers, compiled into the plugin |
| [Catch2](https://github.com/catchorg/Catch2) | tests only | not shipped |

Each comes from its official release (npm, GitHub or NuGet), pinned by
hash and checked on every build. marked and MathJax are the only
minified code.

## Contributing

Build instructions, repo layout, tests and the release process for
developers live in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

This project is licensed under the MIT License, like EdgeViewer, on which
it is based — see [LICENSE.md](LICENSE.md) for the full text. The
third-party components and their licenses are listed under
[Third-Party Components](#third-party-components). Release notes are
in [CHANGELOG.md](CHANGELOG.md).

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

### Added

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

### Fixed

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

### Changed

- **`TCWebView.ini` is looked for where the other Total Commander plugins
  keep theirs:** the folder of `wincmd.ini`, then `%APPDATA%\GHISLER`,
  then the plugin folder; the first one found is used. The plugin never
  creates it (EdgeViewer created `edgeviewer.ini` next to itself, which
  Total Commander redirected to `%APPDATA%\GHISLER\redirect\...` under
  `Program Files`) and ships `TCWebView.sample.ini`.
  Sections missing from your file come from the sample, so new viewers
  work with an older file. A path with non-ASCII letters (a user name
  with diacritics) no longer stops the file from being read.

- **Windows 10 or later is required.** The plugin is built with Visual
  Studio 2026 Build Tools 18.13.1 (MSVC 14.51), which cannot target older
  Windows; the WebView2 runtime no longer supports them either.

- **Releases are reproducible:** the toolchain, every dependency and
  every GitHub Action are pinned by hash, and anyone can rebuild a release
  bit for bit (`CONTRIBUTING.md`, Reproducible Builds); CI rebuilds every commit
  on a fresh machine to show it. Releases are built and signed by hand,
  never published by CI, and ship a GPG signature.

- **`build.cmd` builds the plugin with the Visual Studio already
  installed**, downloading and installing nothing: no vcpkg, no Python.
  CMake builds each bitness incrementally, compiling only what changed.
  The C++ libraries (WIL, WebView2 SDK, mINI, Catch2) are committed in
  `src/third_party/` exactly as their releases ship them, pinned by hash
  like the JavaScript libraries, and checked by every build.
- Updated libraries linked into the plugin: WebView2 SDK 1.0.4402.50,
  WIL 1.0.260126.7, mINI 0.9.20.
- **The plugin is TCWebView** (`TCWebView.wlx` / `.wlx64`,
  `TCWebView.ini`, version 1.0.0), developed independently of
  EdgeViewer; see *Upgrading from EdgeViewer* above.

### Removed

- Linux (Double Commander) support: TCWebView is a Total Commander
  plugin only, and its sources no longer contain the Qt WebEngine port.

[Unreleased]: https://github.com/michal-ruzicka/TCWebView/commits/HEAD

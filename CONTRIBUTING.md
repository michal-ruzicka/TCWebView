# For Contributors

**This document is for developers who want to build, modify or extend the plugin.**

The project lives at <https://github.com/michal-ruzicka/TCWebView>. Bug
reports and patches are welcome via the project's
[issue tracker](https://github.com/michal-ruzicka/TCWebView/issues) and
[pull requests](https://github.com/michal-ruzicka/TCWebView/pulls).

## Prerequisites

- [**Visual Studio 2026 Build Tools**](https://visualstudio.microsoft.com/)
  with the components listed in [`.vsconfig`](.vsconfig): the MSVC 14.51
  toolset, the Windows SDK 10.0.26100.0 and CMake. For a build that matches
  the CI build byte for byte, use the pinned release, 18.13.1 (see
  [Reproducible Builds](#reproducible-builds)). Installing with
  `vs_buildtools.exe --config .vsconfig` (as
  `setup-build-environment-example.cmd` and the CI workflow do) selects
  exactly those. The full Visual Studio IDE works too, but is not required.
- **Git**: the release ZIP is packed from the files under version control.

Nothing else: no vcpkg, NuGet, Python or other download. The C++ libraries
(WIL, the WebView2 SDK, mINI and Catch2) are committed in `src\third_party`,
the JavaScript, CSS and fonts the loader pages use in `src\assets`, each
exactly as its release ships it and pinned by hash (see
[Third-Party Code](#third-party-code)).

## Repo Layout

| Path | Description |
|---|---|
| `.github\` | GitHub Actions workflows (`workflows\build.yml`, `workflows\codeql.yml` with `codeql\codeql-config.yml`), Dependabot and funding configuration |
| `build\` | CMake out-of-source build trees, one per bitness, and the build's fingerprints (gitignored) |
| `dist\` | Released ZIP bundles (gitignored) |
| `examples\` | A sample file of every supported format and feature, all about one fictional weather station; also test input (see [`examples/README.md`](examples/README.md)); shipped in the ZIP |
| `src\plugin\` | The Lister plugin: the exports (`DllMain.cpp`), the Lister window, the WebView2 host (`WebView\`), one processor per format (`Processors\`), settings, detect string and the navigation and security policy (`WebPolicy.cpp`) |
| `src\assets\` | The loader page of every format, which renders the file in the browser, and the third-party libraries they use; shipped in the ZIP as `assets\` |
| `src\tests\` | C++ unit tests (Catch2) of everything but the WebView2 host, and the loaders' JavaScript tests (`js\`); see [`src/tests/readme.md`](src/tests/readme.md) |
| `src\tools\` | The scripts `build.cmd` runs (sources check, JavaScript tests, packaging) and the maintenance tools that fetch third-party code and write the generated examples |
| `src\third_party\` | The committed C++ libraries and their manifest |
| `src\CMakeLists.txt` | The build of the plugin and the tests |
| `src\pluginst.inf`, `src\TCWebView.sample.ini` | Total Commander's install metadata and the sample settings, both shipped in the ZIP |
| `src\third-party-assets.json` | The npm releases the third-party files in `src\assets` come from, pinned by hash |
| `.gitattributes` | Line-ending rules; keeps the example files' and third-party files' bytes exactly as committed |
| `.vsconfig` | Visual Studio component selection; pins the MSVC toolset and Windows SDK versions for the CI workflow and `setup-build-environment-example.cmd` |
| `build.cmd` | Top-level build driver: checks the sources, runs the JavaScript tests, builds and tests both bitnesses, packages the ZIP |
| `build-fingerprint.ps1` | Describes one build for comparing two of them (see [When the hashes differ](#when-the-hashes-differ)); called by `build.cmd` |
| `CHANGELOG.md` | Release notes in Keep a Changelog format; bundled in every release ZIP |
| `CLAUDE.md` | Project notes for Claude Code; bundled in every release ZIP |
| `CONTRIBUTING.md` | Developer documentation (this file); bundled in every release ZIP |
| `LICENSE.md` | MIT License; bundled in every release ZIP |
| `README.md` | End-user documentation; bundled in every release ZIP |
| `setup-build-environment-example.cmd` | One-shot script: clones the sources from GitHub (needs Git), installs Visual Studio Build Tools, and runs `build.cmd`; designed for VMs and Windows Sandbox |

## Build

From a plain Command Prompt (not a Developer Command Prompt, which the
script refuses):

```cmd
build.cmd
```

The script locates Visual Studio via `vswhere` and activates the compiler
environment itself, for each bitness in turn. It clears the variables
the compiler, linker, NMake and CMake read by themselves (`CL`,
`INCLUDE`, `CMAKE_GENERATOR` and the like), so the build depends on the
repository alone. It

1. checks that the version in `src\pluginst.inf` is well formed and that
   every third-party file is the one its manifest pins
   (`src\tools\check-sources.ps1`),
2. runs the loaders' JavaScript tests in headless Edge
   (`src\tools\run-js-tests.ps1`),
3. builds each bitness with CMake's NMake generator into `build\x86` and
   `build\x64`, runs its tests (`ctest`) and writes its fingerprint,
4. packs the plugin, the assets, the examples, the sample settings, the
   Markdown documents and the license texts of the linked libraries into
   `dist\TCWebView.v<version>.zip` — the auto-install bundle described in
   the README's *Installation* (`src\tools\package-release.ps1`).

The build folders are kept between runs, so the next build compiles only
what changed; delete `build\` for a clean one. The version is read from
`src\pluginst.inf` as the single source of truth; CMake generates the
`version.h` behind the DLL's version resource from it.

Uncommitted changes are built and packed with a warning (and a line in
`build\buildinfo.txt`); in CI (`CI` is set) they fail the build.

To set up a build environment from scratch on a fresh Windows installation
(VM, [Windows Sandbox](https://learn.microsoft.com/windows/security/application-security/application-isolation/windows-sandbox/),
or similar), `setup-build-environment-example.cmd` in the repo root
downloads the sources, installs the required toolchain, and runs
`build.cmd` automatically. Open it in a text editor before running — it is
intentionally readable so you can see and trust every step.

The same `build.cmd` is what the GitHub Actions CI workflow runs on every
push and pull request. The workflow uploads the resulting ZIP, the build
information and the fingerprints as downloadable artifacts but does **not**
publish GitHub Releases — that step is done locally after GPG-signing the
artifact (see [Release Process](#release-process)). A second job downloads
every third-party file again from its pinned release and compares it with
the committed one, and checks the examples.

`codeql.yml` runs GitHub's code scanning on the plugin's own C++,
JavaScript and workflows. It is an advanced setup, not the repository's
default one (which must stay off), because only its configuration file can
leave out the third-party libraries: an alert in a library can only be
fixed by updating it, and the plugin's own code already sanitises what
reaches them. `.github\codeql\codeql-config.yml` explains each exclusion.

All actions in the workflows are pinned to a full commit SHA. Dependabot is
configured to open monthly PRs that bump those SHAs when upstream actions
release new versions — do not update the SHAs by hand.

## Tests

- **C++** (`src\tests`, [Catch2](https://github.com/catchorg/Catch2)):
  `webviewtests.exe`, built next to the plugin from the same core library
  (everything but the WebView2 host and the exports). `build.cmd` runs it
  for both bitnesses; after a build, run `build\x64\webviewtests.exe` alone
  (add `"[smoke]"` for the quick subset). The tiers and what they cover are
  in [`src/tests/readme.md`](src/tests/readme.md).
- **JavaScript** (`src\tests\js`): the logic of the loader pages (data
  viewer formatting, folding and wrapping, diffs, CSV, notebooks, copy,
  contents, history), run in a headless browser. `build.cmd` runs them
  with Edge (`src\tools\run-js-tests.ps1`), `python3
  src/tools/run_js_tests.py` with Chromium or Chrome elsewhere. If a
  redirector such as MSEdgeRedirect hooks `msedge.exe`, the script goes
  around it (its `msedge_IFEO.exe`) or falls back to Chrome;
  `TCWV_JS_BROWSER` (or `-Browser`) names the browser outright. Opening
  `src/tests/js/index.html` in a browser shows the result too.
- **By hand**: rendering and everything interactive need a real Total
  Commander and WebView2; [`examples/README.md`](examples/README.md)
  lists what to check, file by file and before a release.

The C++ tests also build with [llvm-mingw](https://github.com/mstorsjo/llvm-mingw)
and run under Wine, for work on other systems (tests only: the WebView2
static loader is an MSVC library); see `CLAUDE.md`.

## Reproducible Builds

Every build from the same source commit with the pinned toolchain produces
byte-identical binaries and a byte-identical ZIP, regardless of when or
where the build runs. Users can therefore independently verify that a
published ZIP was built from the published source code without having to
trust the build infrastructure.

### What is pinned

| Input | Pinned by | Where |
|---|---|---|
| Compiler, linker, STL | Visual Studio 2026 Build Tools 18.13.1, fixed-version bootstrapper and its SHA-256; MSVC toolset 14.51 (`cl.exe` 19.51.36263) | `build.cmd`, `.vsconfig`, `.github\workflows\build.yml`, `setup-build-environment-example.cmd` |
| Windows SDK | 10.0.26100.0 (`CMAKE_SYSTEM_VERSION` passed to CMake) | `build.cmd`, `.vsconfig` |
| CMake | the one that comes with the pinned Build Tools | `.vsconfig` |
| WIL, WebView2 SDK, mINI, Catch2 | committed as taken from their release archives (GitHub, nuget.org): archive by SHA-512, every file by SHA-256, checked by the build | `src\third_party\manifest.json`, `src\third_party\` |
| JavaScript, CSS and fonts | committed as taken from the npm releases: tarball by its SHA-512 integrity, every file by SHA-256, checked by the build | `src\third-party-assets.json`, `src\assets\` |
| GitHub Actions | full commit SHAs | `.github\workflows\build.yml`, `.github\workflows\codeql.yml` |

The Visual Studio release matters on its own: an update can service the
toolset libraries (`libcmt.lib`, `libcpmt.lib`, `libvcruntime.lib`) and the
Windows SDK (`libucrt.lib`, headers) without changing the `cl.exe` version or
the folder names. The CI workflow therefore installs Build Tools with the
fixed-version bootstrapper of the pinned release (its SHA-256 is checked),
not the latest one. Locally, keep Visual Studio at that release, or install
the pinned Build Tools next to it with the same bootstrapper and point
`build.cmd` at them:

```
set TCWV_VSINSTALL=C:\BuildTools
build.cmd
```

Without `TCWV_VSINSTALL`, `build.cmd` uses the newest Visual Studio that
`vswhere` reports. It warns when its version or the `cl.exe` version is not
the pinned one; the build continues, but its binaries can differ from the
release's.

### What makes the build deterministic

- Compiler: `/Brepro /experimental:deterministic` (no timestamps, an
  error on `__DATE__`/`__TIME__`), and `/pathmap:` so the checkout
  location does not end up in the binary (`src\CMakeLists.txt`).
- Linker: `/BREPRO` (the PE timestamp becomes a content hash); a Release
  build writes no PDB.
- Each bitness is built in its own folder, kept between runs. An
  incremental build is meant to give the same bytes as a clean one:
  nothing in the binaries depends on build order or time. For a release,
  delete `build\` first anyway.
- The C++ libraries are headers compiled with the plugin, except the
  WebView2 loader, which Microsoft publishes only as a static library
  (`WebView2LoaderStatic.lib`), linked by its path in `src\third_party`.
  CMake is never given a vcpkg toolchain file, so a user-wide vcpkg cannot
  link other copies.
- `.gitattributes` fixes the line endings of every checkout (CRLF for
  text, whatever `core.autocrlf` says), so raw string literals carry the
  same bytes into the binary on every machine.
- `src\tools\make-release-zip.ps1` (Windows PowerShell 5.1, .NET Framework's
  ZIP writer, as the other Total Commander plugins) packs only committed
  files, gives every entry the `release-date` of `pluginst.inf` (midnight;
  a commit time would change with every rebase) and a sorted position, and
  adds `sha256sums.txt` for the contents. Another .NET may compress
  differently: if only the ZIP hashes differ, compare `sha256sums.txt`.

### Verifying a build

The independent reference point is the SHA-256 of the ZIP itself, not files
inside it — `sha256sums.txt` is bundled inside the same archive, so it is
only as trustworthy as the ZIP it came from.

To verify a release:

1. Check out the release tag and run `build.cmd` with no changes in the
   tree:
   ```
   git clone https://github.com/michal-ruzicka/TCWebView.git
   cd TCWebView
   git checkout vX.Y.Z
   build.cmd
   ```
2. Compare the SHA-256 of `dist\TCWebView.vX.Y.Z.zip`
   (`certutil -hashfile dist\TCWebView.vX.Y.Z.zip SHA256`) with the one
   printed in the *Hashes to compare* step of the
   [GitHub Actions run](https://github.com/michal-ruzicka/TCWebView/actions)
   for the tag, and with the published release ZIP's.

If all three match, the released ZIP is identical to what the source builds.

### When the hashes differ

`build\buildinfo.txt` records the commit, the Visual Studio, MSVC,
`cl.exe` and SDK versions actually used, and the hash of
`src\third_party\manifest.json`; a different toolchain explains most
differences. For the rest, after each bitness `build.cmd` runs
`build-fingerprint.ps1`, which writes `build\fingerprint-x64.txt` and
`build\fingerprint-x86.txt` and prints them into the log; the CI workflow
also uploads them with the ZIP. A fingerprint lists everything that decides
the bytes of the plugin DLL, with machine-specific folders replaced by
placeholders (`<VS>`, `<VCTools>`, `<WindowsSdkDir>`, `<src>`, `<build>`),
so two builds of the same commit should have identical fingerprints apart
from the lines marked *informational*. Compare a local one with the one
from CI:

```
fc build\fingerprint-x64.txt %USERPROFILE%\Downloads\windows-build\build\fingerprint-x64.txt
```

Read the differences from the top; the first section that differs is usually
the cause:

| Section | What a difference means |
|---|---|
| `[toolchain]` | Another Visual Studio, MSVC toolset or Windows SDK build. The same version number with another hash of `cl.exe`, `c1xx.dll`, `c2.dll` or `link.exe` means a serviced toolset. Install the same Visual Studio version on both sides; a Visual Studio update can update the Windows SDK too. |
| `[libraries]` | The static C/C++ runtime (`libcmt.lib`, `libcpmt.lib` and `libvcruntime.lib` from the toolset, `libucrt.lib` from the Windows SDK), an import library or the committed WebView2 loader differs, and their code is linked in. `libucrt.lib` changes with the SDK revision (10.0.26100.*x*), which the SDK folder name `10.0.26100.0` does not show; the SDK is installed machine-wide, so another product (or a newer Visual Studio instance) can update it under a pinned Visual Studio. |
| `[options]` | CMake generated other compiler, resource compiler or linker options: another CMake version, or a changed `CMakeLists.txt`. |
| `[objects]` | The toolchain and options are the same but an object file is not: the headers differ (another SDK revision) or the sources do. |
| `[binary]` | Only the linked result differs: the linker or a library. The section hashes narrow it down (`.text` code, `.rdata` constants and the import table, `.rsrc` the resources). The `rich:` lines (the Rich header) list, per tool build, how many linked-in objects it produced: a library built by another compiler shows up as another `build` number. |

### Upgrading the pinned toolchain

Bumping Visual Studio, the toolset or the SDK is a commit of its own, made
together with the author's other Total Commander plugins, which build with
the same toolchain.

#### Visual Studio release

Take the new release's *Build Tools* fixed-version bootstrapper from the
[Visual Studio 2026 release history](https://learn.microsoft.com/visualstudio/releases/2026/release-history).
The long hexadecimal folder in its URL is the SHA-256 of the file; check it
after downloading (`certutil -hashfile vs_BuildTools.exe SHA256`), and check
that the file's *Product version* (Properties, Details) is the release.
Update, in one commit:

1. **`build.cmd`** — `set EXPECTED_VS=18.XX.Y`
2. **`.github\workflows\build.yml`** — `VS_BUILDTOOLS_VERSION`,
   `VS_BOOTSTRAPPER_URL`, `VS_BOOTSTRAPPER_SHA256`
3. **`setup-build-environment-example.cmd`** — `VS_BUILDTOOLS_URL`,
   `VS_BUILDTOOLS_SHA256`

Then update your local Visual Studio to the same release. A new release can
bring a new `cl.exe`, so check the toolset below as well.

#### MSVC toolset

`cl.exe /Bv` shows the toolset directory (`...\VC\Tools\MSVC\`**`14.51`**`.36231\bin\...`)
and the exact compiler version. Update:

1. **`build.cmd`** — `EXPECTED_CL` (the full `cl.exe` version, e.g.
   `19.51.36263`) and `MSVC_TOOLSET` (`14.XX`);
2. **`.vsconfig`** — the `Microsoft.VisualStudio.Component.VC.14.XX.x86.x64`
   component (this also covers the CI workflow and the setup script).

#### Windows SDK

Update `WINDOWS_SDK` in **`build.cmd`** and the
`Microsoft.VisualStudio.Component.Windows11SDK.NNNNN` component in
**`.vsconfig`**.

#### After any toolchain change

Delete the stale CMake build trees so CMake picks up the new selection on the
next run:

```
rmdir /S /Q build\x64 build\x86
build.cmd
```

Note that MSVC 14.50 and later cannot target Windows 7, 8 or 8.1, so the
plugin needs Windows 10 or later (as does the WebView2 Runtime).

## Third-Party Code

Third-party code is committed exactly as its releases ship it, never edited
by hand, and pinned by hash; builds use it offline.

- **JavaScript, CSS and fonts** (`src\assets`): `src\third-party-assets.json`
  lists, for every file, the npm package it comes from (tarball URL and the
  registry's SHA-512 integrity) and the SHA-256 of the file. Libraries are
  taken in their unminified form wherever the package ships one.
  Two packages publish only minified builds, marked (`marked.umd.js`)
  and MathJax (`tex-svg.js`); they are the accepted exceptions, kept
  for their long record, and only ever as the file of the official npm
  release, pinned like every other file, never a build of our own or
  of a third party. No other minified file is added.
  highlight.js and postal-mime are assembled from their unchanged CommonJS
  files, and the ES modules of Asciidoctor.js and marked-footnote become
  classic scripts (only the final export list changes). [`src/assets/THIRD-PARTY.md`](src/assets/THIRD-PARTY.md) lists
  every component and its license, and is generated from the manifest.
  Builds with no published source (the re-indented thumbnail viewer)
  are listed there as committed.
- **C++ libraries** (`src\third_party`): `src\third_party\manifest.json`
  pins each release archive by SHA-512 and every committed file by SHA-256;
  [`src/third_party/README.md`](src/third_party/README.md) lists them.

`build.cmd` checks every committed file against its manifest, and CI
rebuilds all of them from their pinned releases. To add or update a
library, change its entry in the manifest, run the tool (Python 3, standard
library only), review the diff and commit it as its own change:

```
python3 src/tools/fetch_assets.py --update
python3 src/tools/fetch_native_deps.py --update
```

Every file they write must be `-text` in `.gitattributes`, or a checkout
would change its bytes; the tools check that. A new or removed JavaScript
library also goes into, or out of, `paths-ignore` in
`.github\codeql\codeql-config.yml`; `fetch_assets.py` checks that too.

## Example Files

`examples\` holds a sample of every format the plugin shows, shipped in the
release ZIP. `src/tools/check_examples.py` (run by CI) requires a valid
sample for every type in the sample settings' `[Extensions]`, so a new
format needs one, and a line in [`examples/README.md`](examples/README.md).
Code-page samples, MIME, PDF and derived data are written by
`src/tools/make_examples.py` (CI checks them with `--check`): edit the
script, not its output.

## Release Process

Releases are built and signed locally; no private key ever leaves the
developer's machine.

1. Set `version=X.Y.Z` (dropping the `-devel` suffix) and `release-date=`
   in `src\pluginst.inf`, and turn the `[Unreleased]` section of
   `CHANGELOG.md` into `## [vX.Y.Z] – YYYY-MM-DD` (and update the link
   references at its end), in a final “Bump plugin version to vX.Y.Z”
   commit. Development after a release continues as `X.Y.Z-devel` of the
   next version.
2. Tag that commit and push it:
   ```
   git tag -s vX.Y.Z -m "Release X.Y.Z"
   git push origin vX.Y.Z
   ```
3. Run `build.cmd` locally on the tag, with no changes in the tree, to
   produce `dist\TCWebView.vX.Y.Z.zip`; check that CI's run for the tag
   shows the same SHA-256.
4. GPG-sign the ZIP:
   ```
   gpg --detach-sign --armor dist\TCWebView.vX.Y.Z.zip
   ```
   This creates `dist\TCWebView.vX.Y.Z.zip.asc`.
5. On the GitHub repository page, go to **Releases → Draft a new release**,
   select the `vX.Y.Z` tag, paste the CHANGELOG entry as the description,
   and attach both files (`.zip` and `.zip.asc`).

The CI workflow also produces the ZIP as a downloadable Actions artifact,
but that copy is unsigned and is intended for comparison and testing only.
In CI, `src\tools\check-sources.ps1` refuses to build a tag that does not
match the version, or the tag of a `-devel` version.

### GPG signing of release ZIPs

The distributable ZIP is signed with a GPG key to produce a detached `.asc`
signature that end users can verify without having to trust GitHub's
infrastructure. The signing key fingerprint is
`489C 5EC8 0FD6 2BE8 9E59  B4F7 19C1 3E8C E0F5 DB61` (available on
<https://keys.openpgp.org/>).

## License

This project is licensed under the MIT License — see
[LICENSE.md](LICENSE.md) for the full text. Release notes are in
[CHANGELOG.md](CHANGELOG.md).

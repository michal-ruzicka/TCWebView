# Reproducible builds

A release of EdgeViewer for Windows can be rebuilt by anyone from the
tagged source, and the rebuilt `EdgeViewer.wlx` / `EdgeViewer.wlx64` and
release ZIP are meant to be byte-for-byte identical to the published
ones. That makes it possible to check that a release contains exactly
the public source and nothing else.

## What is pinned

| Input | Pinned by | Where |
|---|---|---|
| Compiler, linker, STL | Visual Studio 2026 Build Tools 18.13.1, fixed-version bootstrapper and its SHA-256; MSVC toolset 14.51 (`cl.exe` 19.51.36263) | `.github/workflows/build.yml`, `.vsconfig`, `build.cmd` |
| Windows SDK | 10.0.26100.0 (`CMAKE_SYSTEM_VERSION` passed to CMake) | `build.cmd` |
| CMake | the one that comes with the pinned Build Tools (`.vsconfig`) | `.vsconfig` |
| WIL, WebView2 SDK, mINI, Catch2 | committed as taken from their release archives (GitHub, nuget.org): archive by SHA-512, the same pin as vcpkg's ports, every file by SHA-256, checked by the build; CI rebuilds them from the archives (`src/tools/fetch_native_deps.py --verify`) | `src/third_party/manifest.json`, `src/third_party/` |
| GitHub Actions | full commit SHAs | `.github/workflows/build.yml` |
| JavaScript libraries | committed under `Resources/assets/` | the repository |

## What makes the output deterministic

- Compiler: `/Brepro /experimental:deterministic` (no timestamps, an
  error on `__DATE__`/`__TIME__`), and `/pathmap:` so the checkout
  location does not end up in the binary (`src/CMakeLists.txt`).
- Linker: `/BREPRO` (the PE timestamp becomes a content hash); a
  Release build writes no PDB.
- Each bitness is built in its own folder (`build\x86`, `build\x64`),
  kept between runs so a rebuild compiles only what changed. An
  incremental build is meant to give the same bytes as a clean one: nothing in
  the binaries depends on build order or time. For a release, delete
  `build\` first anyway.
- The C++ libraries are headers compiled with the plugin, except the
  WebView2 loader, which Microsoft publishes only as a static library
  (`WebView2LoaderStatic.lib`, as vcpkg's port also takes it), linked
  by its path in `src/third_party`. CMake is never given a vcpkg
  toolchain file, so a user-wide vcpkg cannot link other copies.
- `.gitattributes` fixes the line endings of every checkout (CRLF for
  text, whatever `core.autocrlf` says), so raw string literals carry the
  same bytes into the binary on every machine.
- `tools/make_release_zip.py` takes the files under version control from
  the git object store, gives every entry the commit time of `HEAD`,
  a warning), gives every entry the
  `release-date` of `pluginst.inf` (midnight; a commit time would change
  fixed attributes and a sorted position, and adds `sha256sums.txt` for
  the contents.
- `build\buildinfo.txt` records the commit, the Visual
  Studio, MSVC, cl.exe and SDK versions actually used, and the hash of
  `src/third_party/manifest.json`.
- `build\fingerprint-x86.txt` and `fingerprint-x64.txt`
  (`build-fingerprint.ps1`, as in TCCalCardView) list everything that
  decides the binaries' bytes, with machine-specific folders hidden:
  the hash and version of every tool (cl.exe, c1xx.dll, c2.dll,
  link.exe, rc.exe, ...), of the libraries the linker finds, the
  options CMake generated, the hash of every object file, and the
  plugin's Rich header and PE sections. The first line that differs
  between two builds' fingerprints shows where they part.

## Version numbers

A release of this fork is `X.Y.Z.hardened-A`: `X.Y.Z` is the upstream
release it is based on, `A` the fork's own revision on top of it,
starting at 1 and reset to 1 when the fork moves to a new upstream
release. Tags are `v` + version (`v1.2.13.hardened-1`).

Between releases, `devel` carries the version being worked on with a
`-devel` suffix (`1.2.13.hardened-1-devel`), as the author's other Total
Commander plugins do: a ZIP built from it is named and installed as a
development build, never mistaken for the release. The release commit
drops the suffix (and sets `release-date=`); after the release, `devel`
continues as the next revision with the suffix
(`1.2.13.hardened-2-devel`). `src/tools/check-sources.ps1` refuses to build a
tag of a `-devel` version.

The version is written once, in `src/pluginst.inf`:
`version=1.2.13.hardened-1` (or `1.2.13.hardened-1-devel`; Total
Commander shows it when installing the plugin), with
`release-date=yyyy-MM-dd`, the time of every entry in the release ZIP,
set with each version bump. CMake writes it into the version resource
(`src/plugin/version.h.in`); `src/tools/check-sources.ps1` checks its
form and that a tag matches it.

The form is not SemVer on purpose: `1.2.13-hardened.1` would be a
pre-release and sort before upstream's `1.2.13`.

## Rebuilding a release

On Windows 10/11 x64 with Git and Python 3:

```powershell
git clone <URL of this fork> wlx-edge-viewer-hardened
cd wlx-edge-viewer-hardened
git checkout vX.Y.Z.hardened-A

# Visual Studio 2026 Build Tools 18.13.1 (URL and SHA-256 in build.yml);
# an installed Visual Studio 2026 18.13.1 with .vsconfig's components
# gives the same toolchain
Invoke-WebRequest <VS_BOOTSTRAPPER_URL> -OutFile vs_BuildTools.exe
(Get-FileHash vs_BuildTools.exe).Hash   # must equal VS_BOOTSTRAPPER_SHA256
.\vs_BuildTools.exe --wait --norestart --installPath C:\BuildTools --config "$PWD\.vsconfig"

$env:EV_VSINSTALL = "C:\BuildTools"   # only with several Visual Studio installs
.\build.cmd
```

Then compare the SHA-256 of `dist\*.zip` with that of the release's
ZIP (or the `sha256sums.txt` inside them). If they differ, compare
`build\buildinfo.txt` with CI's for the tag first: a different toolchain or SDK version explains
most differences. Then compare the fingerprints (`fc build\fingerprint-x64.txt
<CI's copy>`): the first differing line names the tool, library, option
or object file that differs.

## Continuous integration

`.github/workflows/build.yml` publishes nothing. On every push it runs
`build.cmd` on a fresh GitHub runner with the pinned Build Tools and
prints, also in the run's summary, the ZIP's SHA-256, `buildinfo.txt`
and `sha256sums.txt`; the ZIP, `buildinfo.txt` and the fingerprints stay as artifacts
for 90 days. The ZIP is named by the version
(`wlx-edge-viewer.vX.Y.Z.hardened-A.zip`) in both places. The same hash as a local `build.cmd` of the same commit
shows that the build is reproducible on a computer that is not the
maintainer's. A second job rebuilds
the C++ libraries from their pinned releases.

## Releasing

Releases are built and signed on the maintainer's computer; no key is
ever given to CI, and the CI artifact is unsigned and for comparison only.

1. In one commit, set `version=` and `release-date=` in
   `src/pluginst.inf`, and turn the unreleased section of `CHANGELOG.md` into the release's.
2. Tag that commit (`git tag -s vX.Y.Z.hardened-A`) and push it.
3. Run `build.cmd` on the tagged commit with no changes in the tree.
4. Check that CI's run for the tag shows the same ZIP SHA-256.
5. Sign the ZIP: `gpg --detach-sign --armor dist\<zip>`.
6. Create the GitHub release by hand from the tag and attach the ZIP
   and its `.asc` signature.

## Limits

- This fork releases the Windows plugin only. The Linux (Double
  Commander, Qt WebEngine) sources are kept as upstream has them, with
  the security fixes applied, but they are neither built nor released
  here.
- A local `build.cmd` uses whatever Visual Studio is installed; with
  another version than the pinned one it warns, and its binaries differ.
- MSVC 14.50 and later cannot target Windows 7, 8 or 8.1, so these
  binaries need Windows 10 or later (upstream stays on Visual Studio
  2022 for Windows 7).

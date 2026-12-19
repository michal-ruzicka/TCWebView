# Third-party C++ libraries

The libraries the plugin is compiled and linked with, committed exactly as
their releases ship them, so that `build.cmd` needs nothing but Visual
Studio: no vcpkg, NuGet or download.

| Library | Version | License | Used for | Taken from |
|---|---|---|---|---|
| [WIL](https://github.com/microsoft/wil) | 1.0.260126.7 | MIT | COM and error helpers (headers) | GitHub release archive, `include/wil` |
| [WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2) | 1.0.4402.50 | BSD-3-Clause | WebView2 headers and the static loader `WebView2LoaderStatic.lib` (x86, x64), linked into the plugin | nuget.org package, `build/native` |
| [mINI](https://github.com/metayeti/mINI) | 0.9.20 | MIT | INI parser (one header) | GitHub release archive |
| [Catch2](https://github.com/catchorg/Catch2) | 3.16.1 | BSL-1.0 | Unit tests only, not shipped | GitHub release archive, `extras/catch_amalgamated.*` |

These are the versions vcpkg's ports pinned before the fork dropped vcpkg,
and `manifest.json` pins each archive by the same SHA-512 as those ports,
plus every committed file by SHA-256. `build.cmd` checks the files against
the manifest before it compiles; CI downloads the archives again and
compares (`src/tools/fetch_native_deps.py --verify`). The license texts of the
libraries linked into the plugin ship in the release ZIP under `licenses/`.

Never edit these files by hand. To update a library, change its version,
URL, SHA-512 and archive paths in `manifest.json`, run
`python3 src/tools/fetch_native_deps.py --update`, review the diff and commit
it as its own change.

# Third-party notice

## jschardet (charset auto-detection)

- Source: https://github.com/aadsm/jschardet
- Version: 3.1.4
- License: GNU Lesser General Public License v2.1 or later (LGPL-2.1+)
- File: `jschardet.js`, license text in `LICENSE-jschardet.txt`

Both files are not committed: src/tools/fetch_assets.py takes them unmodified
from the npm release (`dist/jschardet.js`, the unminified build, and
`LICENSE`), pinned by hash in `src/third-party-assets.json`, and the
release ZIP ships them here. The plugin serves `jschardet.js` at runtime
(loaded as a browser script by the HTML charset auto-detection glue,
`autodetect.js`). In compliance with LGPL v2.1 section 6, the complete
license text is distributed alongside, and the library is shipped as its
own replaceable, unminified file.

`autodetect.js` is the plugin's own glue and carries no third-party license.

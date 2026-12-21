#!/usr/bin/env python3
"""Fetch and update the third-party JavaScript, CSS and fonts the loaders use.

This is a maintenance tool, not a build step: the files it writes are
committed, and builds use them as they are in the repository, offline.

src/third-party-assets.json lists, for every file below
src/assets that comes from a third party, the npm package it is
taken from (tarball URL and the registry's SHA-512 "integrity") and the
SHA-256 of the file. The script downloads each tarball once into
build/npm-cache, refuses it unless its SHA-512 matches, takes the files
out of it in memory, and refuses any result whose SHA-256 differs from
the manifest.

Libraries are taken in their full, unminified form wherever the package
ships one. Two packages ship their browser code only as CommonJS modules
(highlight.js, postal-mime); for them the script assembles one classic
script from the package's files, unmodified, each wrapped in a function
and joined by a small require() (see cjs_bundle). Asciidoctor.js ships
its browser build only as one ES module; its text is wrapped likewise
and its final export list becomes a global (see esm_global). Both are
deterministic, so their SHA-256 is pinned like any other file.

Usage:
  fetch_assets.py              write the files into src/assets
  fetch_assets.py --verify     rebuild every file from npm and check that
                               the manifest and the committed file agree
                               (CI does this for each release)
  fetch_assets.py --check      check the files on disk against the
                               manifest, no network
  fetch_assets.py --update     after a deliberate version bump: recompute
                               the SHA-256 of every file, write them into
                               the manifest and the files into
                               src/assets; review and commit both

Every mode first checks that .github/codeql/codeql-config.yml leaves out
exactly the JavaScript files the manifest produces.

Only the Python standard library is used. The Windows build does not need
Python: src/tools/check-sources.ps1 (run by build.cmd) checks the committed
files itself.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import posixpath
import re
import subprocess
import sys
import tarfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MANIFEST = os.path.join(ROOT, "src", "third-party-assets.json")
ASSETS = os.path.join(ROOT, "src", "assets")
CACHE = os.path.join(ROOT, "build", "npm-cache")
CODEQL_CONFIG = os.path.join(ROOT, ".github", "codeql", "codeql-config.yml")


def die(msg):
    sys.exit(f"fetch_assets: {msg}")


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def tarball(pkg, offline):
    """The verified bytes of a package tarball, from the cache or the registry."""
    url, integrity = pkg["tarball"], pkg["integrity"]
    algo, _, expected = integrity.partition("-")
    if algo != "sha512" or not url.startswith("https://registry.npmjs.org/"):
        die(f"{url}: only sha512-pinned tarballs from registry.npmjs.org are accepted")
    path = os.path.join(CACHE, url.rsplit("/", 1)[1])
    data = None
    if os.path.exists(path):
        with open(path, "rb") as f:
            data = f.read()
    if data is None or base64.b64encode(hashlib.sha512(data).digest()).decode() != expected:
        if offline:
            die(f"{url} is not in {CACHE}")
        with urllib.request.urlopen(url, timeout=120) as r:
            data = r.read()
        if base64.b64encode(hashlib.sha512(data).digest()).decode() != expected:
            die(f"{url}: SHA-512 does not match the manifest's integrity {integrity}")
        os.makedirs(CACHE, exist_ok=True)
        with open(path + ".tmp", "wb") as f:
            f.write(data)
        os.replace(path + ".tmp", path)
    return data


class Package:
    """Regular files of a tarball, by path below its top folder ("package/")."""

    def __init__(self, data):
        self.files = {}
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
            for m in tar.getmembers():
                if m.isfile():
                    name = m.name.split("/", 1)[1] if "/" in m.name else m.name
                    self.files[posixpath.normpath(name)] = tar.extractfile(m).read()

    def get(self, path):
        if path not in self.files:
            die(f"{path} is not in the package")
        return self.files[path]


REQUIRE = re.compile(r"""\brequire\(\s*(['"])(\.{1,2}/[^'"]+)\1\s*\)""")


def cjs_bundle(pkg, entry, global_name, header):
    """One classic script from the CommonJS module `entry` and everything it
    require()s by relative path, each module's text unchanged.

    The modules are emitted in path order, each as a function taking
    (module, exports, require); a 20-line loader runs the entry and assigns
    its exports to `global_name`. Non-relative require() (node built-ins,
    other packages) is refused, so the result cannot depend on anything
    outside the pinned package."""
    modules, todo = {}, [entry]
    while todo:
        path = todo.pop()
        if path in modules:
            continue
        text = pkg.get(path).decode("utf-8")
        deps = {}
        for m in REQUIRE.finditer(text):
            spec = m.group(2)
            target = posixpath.normpath(posixpath.join(posixpath.dirname(path), spec))
            if target not in pkg.files:
                target += ".js"
            pkg.get(target)
            deps[spec] = target
            todo.append(target)
        if re.search(r"""\brequire\(\s*['"][^.]""", text):
            die(f"{path}: requires a module outside the package")
        modules[path] = (text, deps)
    out = [header, f"var {global_name} = (function () {{",
           "  var definitions = {}, cache = {};",
           "  function load(path) {",
           "    if (!cache[path]) {",
           "      var module = cache[path] = { exports: {} };",
           "      var deps = definitions[path][1];",
           "      definitions[path][0].call(module.exports, module, module.exports, function (spec) {",
           "        if (!(spec in deps)) throw new Error('cannot require ' + spec + ' from ' + path);",
           "        return load(deps[spec]);",
           "      });",
           "    }",
           "    return cache[path].exports;",
           "  }"]
    for path in sorted(modules):
        text, deps = modules[path]
        out.append("")
        out.append(f"  // ---- {path} " + "-" * max(4, 66 - len(path)))
        out.append(f"  definitions[{json.dumps(path)}] = [function (module, exports, require) {{")
        out.append(text.rstrip("\n"))
        out.append(f"  }}, {json.dumps(deps, sort_keys=True)}];")
    out += ["", f"  return load({json.dumps(entry)});", "})();", ""]
    return "\n".join(out).encode("utf-8")


EXPORT_LIST = re.compile(r"^export \{([^{}]*)\};\n?(?://# sourceMappingURL=\S+\n?)?\Z", re.M)
EXPORT_NAME = re.compile(r"^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$")


def esm_global(pkg, path, global_name, header):
    """One classic script from a self-contained ES module bundle.

    The module's text is kept unchanged, wrapped in a strict-mode function
    (a module's own mode), except its one export statement: it must end
    the file (but for a source map comment, dropped: the map is not
    shipped) and be a plain `export { a, b as c };` list, and becomes the
    object the function returns, assigned to `global_name`; a module whose
    one export is its default gives that value itself. Anything else a
    classic script cannot run (another export, a static import,
    import.meta) is refused."""
    text = pkg.get(path).decode("utf-8")
    m = EXPORT_LIST.search(text)
    if not m:
        die(f"{path}: does not end with one export list")
    body = text[:m.start()]
    if re.search(r"^\s*(?:export|import)\b(?!\s*\()", body, re.M) or "import.meta" in body:
        die(f"{path}: has module syntax besides its final export list")
    members = []
    for item in m.group(1).split(","):
        n = EXPORT_NAME.match(item.strip())
        if not n:
            die(f"{path}: cannot read export '{item.strip()}'")
        members.append(f"    {n.group(2) or n.group(1)}: {n.group(1)}")
    if len(members) == 1 and members[0].startswith("    default: "):
        result = ["  return " + members[0].split(": ", 1)[1] + ";"]
    else:
        result = ["  return {", ",\n".join(members), "  };"]
    out = [header, f"var {global_name} = (function () {{", "'use strict'; // as in the module", body.rstrip("\n"), "",
           *result, "})();", ""]
    return "\n".join(out).encode("utf-8")


def build(entry, pkgs, name, meta):
    """The bytes of one manifest entry."""
    pkg = pkgs[name]
    kind = entry.get("build", "copy")
    if kind == "copy":
        return pkg.get(entry["path"])
    if kind == "cjs-bundle":
        header = (f"/* {name} {meta['version']} ({meta['license']}), assembled by "
                  f"src/tools/fetch_assets.py from the npm package's CommonJS files,\n"
                  f"   each unchanged; see src/third-party-assets.json. */")
        return cjs_bundle(pkg, entry["entry"], entry["global"], header)
    if kind == "esm-global":
        header = (f"/* {name} {meta['version']} ({meta['license']}): {entry['path']} of the npm package,\n"
                  f"   unchanged but for its final export list, which src/tools/fetch_assets.py\n"
                  f"   turns into the {entry['global']} global; see src/third-party-assets.json. */")
        return esm_global(pkg, entry["path"], entry["global"], header)
    die(f"{entry['dest']}: unknown build '{kind}'")


def third_party_notice(manifest):
    lines = ["# Third-party components", "",
             "Generated by src/tools/fetch_assets.py from src/third-party-assets.json.",
             "Each package is the npm release below, checked against the registry's",
             "SHA-512 integrity; license texts are next to the files that use them.", ""]
    for name in sorted(manifest["packages"]):
        p = manifest["packages"][name]
        dests = sorted(e["dest"] for e in manifest["files"] if e["package"] == name)
        lines += [f"## {name} {p['version']}", "",
                  f"- License: {p['license']}",
                  f"- Source: {p['source']}",
                  f"- Tarball: {p['tarball']}",
                  f"- Integrity: `{p['integrity']}`",
                  "- Files: " + ", ".join(f"`{d}`" for d in dests), ""]
    lines += ["# Committed with the plugin's own sources", "",
              "Third-party code or license texts that cannot be fetched from a",
              "published release and are therefore kept in the repository.", ""]
    for c in manifest.get("committed", []):
        lines += [f"## {c['name']}", "", f"- License: {c['license']}",
                  "- Files: " + ", ".join(f"`{f}`" for f in c["files"]), f"- {c['note']}", ""]
    lines += ["# Linked into TCWebView.wlx / TCWebView.wlx64", "",
              "WIL (MIT), the WebView2 SDK loader (BSD-3-Clause) and mINI (MIT),",
              "committed in src/third_party/ as their releases ship them and pinned in",
              "src/third_party/manifest.json; their license texts are in licenses/ of the",
              "release ZIP.", ""]
    return "\n".join(lines).encode("utf-8")


def check_codeql_config(manifest):
    """Code scanning leaves the libraries out (.github/codeql/codeql-config.yml):
    its paths-ignore must name exactly the JavaScript files the manifest
    produces, or a new library is scanned and a removed one still listed."""
    with open(CODEQL_CONFIG, encoding="utf-8") as f:
        listed = set(re.findall(r"^  - (src/assets/\S+\.js)\s*$", f.read(), re.M))
    produced = {posixpath.join("src", "assets", e["dest"]) for e in manifest["files"] if e["dest"].endswith(".js")}
    if listed != produced:
        problems = [f"not in paths-ignore: {p}" for p in sorted(produced - listed)]
        problems += [f"in paths-ignore but not a library: {p}" for p in sorted(listed - produced)]
        die(".github/codeql/codeql-config.yml: " + "; ".join(problems))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--update", action="store_true")
    mode.add_argument("--verify", action="store_true")
    args = ap.parse_args()

    with open(MANIFEST, encoding="utf-8") as f:
        manifest = json.load(f)
    check_codeql_config(manifest)

    if args.check:
        bad = []
        for e in manifest["files"] + [{"dest": manifest["notice"]["dest"], "sha256": manifest["notice"]["sha256"]}]:
            path = os.path.join(ASSETS, e["dest"])
            if not os.path.exists(path):
                bad.append(f"missing {e['dest']}")
            else:
                with open(path, "rb") as f:
                    if sha256(f.read()) != e["sha256"]:
                        bad.append(f"changed {e['dest']}")
        if bad:
            die("; ".join(bad))
        print(f"fetch_assets: {len(manifest['files']) + 1} files verified")
        return

    pkgs = {name: Package(tarball(meta, False)) for name, meta in manifest["packages"].items()}
    outputs = []
    for e in manifest["files"]:
        data = build(e, pkgs, e["package"], manifest["packages"][e["package"]])
        if args.update:
            e["sha256"] = sha256(data)
        elif sha256(data) != e.get("sha256"):
            die(f"{e['dest']}: SHA-256 {sha256(data)} differs from the manifest")
        outputs.append((e["dest"], data))
    notice = third_party_notice(manifest)
    if args.update:
        manifest["notice"]["sha256"] = sha256(notice)
    elif sha256(notice) != manifest["notice"]["sha256"]:
        die(f"{manifest['notice']['dest']}: SHA-256 {sha256(notice)} differs from the manifest")
    outputs.append((manifest["notice"]["dest"], notice))

    # The files must reach git, and every checkout, byte for byte: each one
    # needs the -text attribute, or eol=crlf would rewrite it.
    dests = [posixpath.join("src", "assets", d) for d, _ in outputs]
    attrs = subprocess.run(["git", "-C", ROOT, "check-attr", "--stdin", "text"],
                           input="\n".join(dests) + "\n", capture_output=True, text=True, check=True).stdout
    missing = [line.split(": ")[0] for line in attrs.splitlines() if not line.endswith(": text: unset")]
    if missing:
        die("not -text in .gitattributes: " + ", ".join(missing))

    if args.verify:
        bad = []
        for dest, data in outputs:
            path = os.path.join(ASSETS, *dest.split("/"))
            if not os.path.exists(path) or open(path, "rb").read() != data:
                bad.append(dest)
        if bad:
            die("committed files differ from the npm releases: " + ", ".join(bad))
        print(f"fetch_assets: {len(outputs)} files match the npm releases")
        return

    for dest, data in outputs:
        path = os.path.join(ASSETS, *dest.split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        old = None
        if os.path.exists(path):
            with open(path, "rb") as f:
                old = f.read()
        if old != data:
            with open(path + ".tmp", "wb") as f:
                f.write(data)
            os.replace(path + ".tmp", path)

    if args.update:
        with open(MANIFEST, "w", encoding="utf-8", newline="\n") as f:
            json.dump(manifest, f, indent=2)
            f.write("\n")
    print(f"fetch_assets: {len(outputs)} files in src/assets")


if __name__ == "__main__":
    main()

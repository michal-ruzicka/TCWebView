#!/usr/bin/env python3
"""Fetch and update the C++ libraries the plugin is built with.

This is a maintenance tool, not a build step: the files it writes into
src/third_party/ are committed, and build.cmd uses them as they are in the
repository, without vcpkg, NuGet or any download.

src/third_party/manifest.json lists, for every library, the archive it is
taken from (URL and SHA-512, the same pin vcpkg's port uses), which parts
of the archive are kept and where, and the SHA-256 of every kept file.
The script downloads each archive once into build/native-cache, refuses
it unless its SHA-512 matches, takes the files out of it in memory and
refuses any result whose SHA-256 differs from the manifest.

Usage:
  fetch_native_deps.py             write the files into src/third_party/
  fetch_native_deps.py --verify    rebuild every file from its archive and
                                   check that the manifest and the
                                   committed file agree (CI)
  fetch_native_deps.py --check     check the files on disk against the
                                   manifest, no network
  fetch_native_deps.py --update    after a deliberate version bump:
                                   recompute the SHA-256 of every file,
                                   write them into the manifest and the
                                   files into src/third_party/; review and
                                   commit both

Only the Python standard library is used. The Windows build does not need
Python: build.cmd checks the committed files itself.
"""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
THIRD_PARTY = os.path.join(ROOT, "src", "third_party")
MANIFEST = os.path.join(THIRD_PARTY, "manifest.json")
CACHE = os.path.join(ROOT, "build", "native-cache")
ALLOWED_HOSTS = ("https://github.com/", "https://www.nuget.org/api/v2/package/")


def die(msg):
    sys.exit(f"fetch_native_deps: {msg}")


def archive(lib, offline):
    """The verified bytes of a library's archive, from the cache or its host."""
    url, expected = lib["url"], lib["sha512"]
    if not url.startswith(ALLOWED_HOSTS):
        die(f"{url}: only GitHub and nuget.org archives are accepted")
    path = os.path.join(CACHE, f"{lib['name']}-{lib['version']}.{lib['format']}")
    data = None
    if os.path.exists(path):
        with open(path, "rb") as f:
            data = f.read()
    if data is None or hashlib.sha512(data).hexdigest() != expected:
        if offline:
            die(f"{url} is not in {CACHE}")
        with urllib.request.urlopen(url, timeout=300) as r:
            data = r.read()
        if hashlib.sha512(data).hexdigest() != expected:
            die(f"{url}: SHA-512 does not match the manifest")
        os.makedirs(CACHE, exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
    return data


def members(lib, data):
    """(name, bytes) of every regular file in the archive."""
    if lib["format"] == "zip":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for info in z.infolist():
                if not info.is_dir():
                    yield info.filename, z.read(info)
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
            for m in t.getmembers():
                if m.isfile():
                    yield m.name, t.extractfile(m).read()


def outputs(lib, data):
    """{destination below third_party: bytes} for one library.

    Each "take" entry maps an archive path to a destination; a path ending
    in "/" takes every file below it, keeping the relative layout.
    """
    out = {}
    for name, content in members(lib, data):
        for src, dest in lib["take"].items():
            if src.endswith("/"):
                if name.startswith(src):
                    rel = name[len(src):]
                    if ".." in rel.split("/"):
                        die(f"{name}: path escapes its folder")
                    out[dest + rel] = content
            elif name == src:
                out[dest] = content
    for src in lib["take"]:
        if not any(n == src or (src.endswith("/") and n.startswith(src)) for n, _ in members(lib, data)):
            die(f"{lib['name']}: {src} is not in the archive")
    return out


def check_attributes(paths):
    """Every output must keep its bytes (-text), or a checkout changes them."""
    rel = [os.path.relpath(os.path.join(THIRD_PARTY, p), ROOT).replace(os.sep, "/") for p in paths]
    res = subprocess.run(["git", "check-attr", "text", "--stdin"], cwd=ROOT,
                         input="\n".join(rel), capture_output=True, text=True, check=True)
    bad = [l.split(":")[0] for l in res.stdout.splitlines() if not l.endswith(": text: unset")]
    if bad:
        die("not -text in .gitattributes: " + ", ".join(bad[:5]))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--verify", action="store_true")
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--update", action="store_true")
    args = ap.parse_args()

    with open(MANIFEST, encoding="utf-8") as f:
        manifest = json.load(f)

    if args.check:
        bad = []
        for lib in manifest["libraries"]:
            for dest, digest in lib["sha256"].items():
                path = os.path.join(THIRD_PARTY, dest)
                if not os.path.exists(path):
                    bad.append(f"{dest} is missing")
                    continue
                with open(path, "rb") as f:
                    if hashlib.sha256(f.read()).hexdigest() != digest:
                        bad.append(f"{dest} differs from the manifest")
        check_attributes([d for lib in manifest["libraries"] for d in lib["sha256"]])
        if bad:
            die("\n  ".join(["src/third_party/ does not match its manifest:"] + bad))
        print(f"fetch_native_deps: {sum(len(l['sha256']) for l in manifest['libraries'])} files match the manifest")
        return

    problems = []
    for lib in manifest["libraries"]:
        out = outputs(lib, archive(lib, offline=False))
        digests = {d: hashlib.sha256(b).hexdigest() for d, b in sorted(out.items())}
        if args.update:
            lib["sha256"] = digests
        elif digests != lib["sha256"]:
            problems.append(f"{lib['name']}: the archive gives other files than the manifest lists")
            continue
        for dest, content in out.items():
            path = os.path.join(THIRD_PARTY, dest)
            if args.verify:
                if not os.path.exists(path):
                    problems.append(f"{dest} is not committed")
                    continue
                with open(path, "rb") as f:
                    if f.read() != content:
                        problems.append(f"{dest} differs from {lib['url']}")
            else:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "wb") as f:
                    f.write(content)
    if problems:
        die("\n  ".join(["src/third_party/ is not what its archives give:"] + problems))
    if args.update:
        with open(MANIFEST, "w", encoding="utf-8", newline="\n") as f:
            json.dump(manifest, f, indent=2)
            f.write("\n")
    check_attributes([d for lib in manifest["libraries"] for d in lib["sha256"]])
    print("fetch_native_deps: " + ("verified" if args.verify else "written"))


if __name__ == "__main__":
    main()

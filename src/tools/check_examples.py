#!/usr/bin/env python3
"""Check that examples/ holds a valid sample of every format the plugin shows.

Every type in src/TCWebView.sample.ini's [Extensions] (and the folder view)
must have at least one example, and every example must parse as what its
extension says. The release ZIP ships examples/ as examples/, so a broken
sample would reach users. Standard library only; CI runs it.
"""
import configparser
import csv
import email
import io
import json
import os
import re
import struct
import sys
import tomllib
import xml.dom.minidom

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXAMPLES = os.path.join(ROOT, "examples")

MAGIC = {
    "png": [b"\x89PNG\r\n\x1a\n"], "gif": [b"GIF87a", b"GIF89a"], "jpg": [b"\xff\xd8\xff"],
    "jpeg": [b"\xff\xd8\xff"], "bmp": [b"BM"], "ico": [b"\0\0\1\0"], "pdf": [b"%PDF-"],
}


def check(path, ext):
    data = open(path, "rb").read()
    if not data:
        raise ValueError("empty")
    if ext in ("xml", "xhtml", "svg", "xsl", "xslt", "xsd"):
        xml.dom.minidom.parseString(data)
    elif ext in ("diff", "patch"):
        if not re.search(rb"^@@ -\d+(,\d+)? \+\d+(,\d+)? @@", data, re.M):
            raise ValueError("no hunk header")
        data.decode("utf-8")
    elif ext == "json":
        json.loads(data.decode("utf-8-sig"))
    elif ext == "ipynb":
        nb = json.loads(data.decode("utf-8"))
        if not isinstance(nb.get("cells"), list) or nb.get("nbformat") != 4:
            raise ValueError("not an nbformat 4 notebook")
    elif ext in ("eml", "mht", "mhtml"):
        msg = email.message_from_bytes(data)
        if not msg.get("Content-Type"):
            raise ValueError("no Content-Type header")
        defects = [d for part in msg.walk() for d in part.defects]
        if defects:
            raise ValueError(f"MIME defects: {defects}")
    elif ext == "toml":
        tomllib.loads(data.decode("utf-8"))
    elif ext == "ini":
        configparser.ConfigParser(interpolation=None, strict=True).read_string(data.decode("utf-8-sig"))
    elif ext == "url":
        ini = configparser.ConfigParser(interpolation=None)
        ini.read_string(data.decode("utf-8"))
        if not ini.get("InternetShortcut", "URL", fallback=""):
            raise ValueError("no [InternetShortcut] URL")
    elif ext in ("csv", "tsv"):
        # Legacy code pages are part of what the sample shows; any
        # single-byte decoding keeps the separators and quotes in place.
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = data.decode("latin-1")
        # Some delimiter must split every row into the same number of
        # fields, more than one. Not csv.Sniffer: its guesses differ between
        # Python releases (3.12.3, CI's ubuntu-24.04 Python, gives up on
        # sample.csv).
        def even(delimiter):
            widths = {len(row) for row in csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)}
            return len(widths) == 1 and widths != {1}
        if not any(map(even, ("\t",) if ext == "tsv" else (",", ";", "|", "\t"))):
            raise ValueError("no delimiter splits every row into the same number of fields")
    elif ext == "webp":
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise ValueError("not a WebP file")
    elif ext in MAGIC:
        if not any(data.startswith(m) for m in MAGIC[ext]):
            raise ValueError(f"not a {ext.upper()} file")
        if ext == "pdf" and b"%%EOF" not in data[-1024:]:
            raise ValueError("no %%EOF")
        if ext == "ico" and struct.unpack("<H", data[4:6])[0] < 1:
            raise ValueError("no images in icon")
    else:
        # Markup and text formats: they must at least decode as UTF-8,
        # or carry a declared legacy encoding the viewer detects.
        if not os.path.basename(path).startswith("encoding-"):
            data.decode("utf-8-sig")


def main():
    ini = configparser.ConfigParser(interpolation=None)
    ini.optionxform = str
    ini.read(os.path.join(ROOT, "src", "TCWebView.sample.ini"), encoding="utf-8")
    types = {k: [e.strip().lower() for e in v.split(",") if e.strip()]
             for k, v in ini["Extensions"].items() if k not in ("Dirs", "ForcedHtmlExt")}

    errors, seen = [], set()
    for folder, _, files in os.walk(EXAMPLES):
        for name in files:
            path = os.path.join(folder, name)
            if os.path.islink(path):
                if not os.path.exists(path):
                    errors.append(f"{name}: link to a missing file")
                continue
            ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
            seen.add(ext)
            try:
                check(path, ext)
            except Exception as e:  # noqa: BLE001 - report every failure
                errors.append(f"{os.path.relpath(path, EXAMPLES)}: {e}")

    for kind, exts in types.items():
        if exts and not seen & set(exts):
            errors.append(f"no example for [Extensions] {kind} ({', '.join(exts)})")

    for e in errors:
        print("check_examples:", e, file=sys.stderr)
    if errors:
        sys.exit(1)
    print(f"check_examples: {len(types)} types covered, every example valid")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Carry a dark theme over to a new release of the light stylesheet it adapts.

src/assets/asciidoctor/asciidoctor-dark.css is the plugin's own dark version
of Asciidoctor's default stylesheet: the same rules with other colours, plus
a few rules of its own in front. When a new Asciidoctor release changes the
default stylesheet, this script writes the dark theme for it:

  derive_dark_css.py OLD_LIGHT OLD_DARK NEW_LIGHT OUT

OLD_LIGHT and OLD_DARK are the pair as committed before the update (e.g. from
`git show HEAD:...`), NEW_LIGHT the new release's stylesheet. Each declaration
of NEW_LIGHT that also exists, in the same rule, in OLD_LIGHT takes the dark
value it had in OLD_DARK; any other colour takes the dark colour that its light
value most often became. Colours the old pair never had are reported, left as
they are, and must be chosen by hand. The dark theme's header comment and its
leading rules of its own are kept.

Run with OLD_LIGHT as NEW_LIGHT, it must reproduce OLD_DARK exactly; it does
for the committed pair. Review the result in the viewer, light and dark side
by side, before committing it.
"""
import collections
import difflib
import re
import sys

COLOUR = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:transparent|white|black|silver|gray)\b")
RULE_BODY = re.compile(r"([^{}]+)\{([^{}]*)\}")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read().replace("\r\n", "\n")


def rules(css):
    """Top-level rules (an @media block is one rule)."""
    out, depth, cur = [], 0, ""
    for ch in css:
        cur += ch
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                out.append(cur.strip())
                cur = ""
    if cur.strip():
        out.append(cur.strip())
    return out


def declarations(rule):
    """(selector, declaration) pairs, also inside an @media block."""
    return [(m.group(1).strip(), d.strip())
            for m in RULE_BODY.finditer(rule) for d in m.group(2).split(";") if d.strip()]


def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    old_light, old_dark, new_light, out = sys.argv[1:]
    dark = read(old_dark)
    end = dark.index("*/") + 2
    header, dark_rules = dark[:end], rules(dark[end:].lstrip("\n"))
    light_rules = rules(read(old_light))

    same_place, most_often, own = {}, collections.defaultdict(collections.Counter), []
    matcher = difflib.SequenceMatcher(None, light_rules, dark_rules, autojunk=False)
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "insert":
            own += dark_rules[j1:j2]
            continue
        if op == "delete" or i2 - i1 != j2 - j1:
            sys.exit(f"derive_dark_css: the old pair differs in more than colours near {light_rules[i1][:60]!r}")
        for light, dark_rule in zip(light_rules[i1:i2], dark_rules[j1:j2]):
            ld, dd = declarations(light), declarations(dark_rule)
            if len(ld) != len(dd):
                sys.exit(f"derive_dark_css: the old pair differs in more than colours in {light[:60]!r}")
            for (sel, decl), (_, dark_decl) in zip(ld, dd):
                same_place[(sel, decl)] = dark_decl
                for a, b in zip(COLOUR.findall(decl), COLOUR.findall(dark_decl)):
                    most_often[a][b] += 1
    colour_map = {k: v.most_common(1)[0][0] for k, v in most_often.items()}

    unknown = collections.Counter()

    def darken(rule):
        def body(m):
            sel, decls = m.group(1).strip(), []
            for d in m.group(2).split(";"):
                d = d.strip()
                if not d:
                    continue
                if (sel, d) in same_place:
                    decls.append(same_place[(sel, d)])
                    continue

                def colour(c):
                    if c.group(0) not in colour_map:
                        unknown[c.group(0)] += 1
                    return colour_map.get(c.group(0), c.group(0))
                decls.append(COLOUR.sub(colour, d))
            return m.group(1) + "{" + ";".join(decls) + "}"
        return RULE_BODY.sub(body, rule) if "{" in rule else rule

    result = header + "\n" + "\n".join(own) + "\n" + "\n".join(darken(r) for r in rules(read(new_light))) + "\n"
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(result)
    if unknown:
        print("derive_dark_css: colours to choose by hand: " + ", ".join(sorted(unknown)), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()

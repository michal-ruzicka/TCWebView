#include "pch.h"
#include "Globals.h"
#include "WlxDetect.h"
#include "ZoomHotkey.h"
#include "Navigator.h"
#include "TestHelpers/IniBuilder.h"
#include <utility>

TEST_CASE("BuildDetectString matches full shipped ini format", "[t4][smoke]") {
    auto ini = IniBuilder()
        .with("Extensions", "HTML", "HTM,HTML,XHTML,XML")
        .with("Extensions", "Markdown", "MD,MARKDOWN")
        .with("Extensions", "AsciiDoc", "ADOC,ASCIIDOC")
        .with("Extensions", "URL", "URL")
        .with("Extensions", "MHTML", "MHT,MHTML")
        .with("Extensions", "EML", "EML")
        .with("Extensions", "RST", "RST")
        .with("Extensions", "Images", "PNG,GIF,BMP,JPG,JPEG,ICO,WEBP,SVG")
        .with("Extensions", "Other", "PDF")
        .with("Extensions", "Data", "JSON,YAML,YML")
        .with("Extensions", "CSV", "CSV,TSV")
        .with("Extensions", "Notebook", "IPYNB")
        .with("Extensions", "Dirs", "1")
        .build();

    auto expected = std::string(
        "EXT=\"ADOC\"|EXT=\"ASCIIDOC\"|EXT=\"CSV\"|EXT=\"EML\""
        "|EXT=\"HTM\"|EXT=\"HTML\"|EXT=\"ICO\"|EXT=\"IPYNB\"|EXT=\"JSON\""
        "|EXT=\"MARKDOWN\"|EXT=\"MD\"|EXT=\"MHT\"|EXT=\"MHTML\"|EXT=\"PDF\""
        "|EXT=\"RST\"|EXT=\"SVG\"|EXT=\"TSV\"|EXT=\"URL\"|EXT=\"WEBP\"|EXT=\"XHTML\""
        "|EXT=\"XML\"|EXT=\"YAML\"|EXT=\"YML\""
        "|EXT=\"\""
    );

    REQUIRE(BuildDetectString(ini) == expected);
}

TEST_CASE("BuildDetectString Dirs controls trailing empty ext", "[t4][smoke]") {
    auto ini_dirson = IniBuilder()
        .with("Extensions", "HTML", "HTM,HTML")
        .with("Extensions", "Markdown", "MD")
        .with("Extensions", "Dirs", "1")
        .build();
    auto ini_dirsoff = IniBuilder()
        .with("Extensions", "HTML", "HTM,HTML")
        .with("Extensions", "Markdown", "MD")
        .with("Extensions", "Dirs", "0")
        .build();

    SECTION("Dirs=1 produces one more empty extension than Dirs=0") {
        auto with_dirs = BuildDetectString(ini_dirson);
        auto without_dirs = BuildDetectString(ini_dirsoff);
        REQUIRE(with_dirs == without_dirs + "|EXT=\"\"");
    }
}

TEST_CASE("BuildDetectString sorts, upper-cases and merges extensions", "[t4][smoke]") {
    auto ini = IniBuilder().with("Extensions", "HTML", "htm, XML").with("Extensions", "Data", "json,xml,,")
        .with("Extensions", "CSV", "").with("Extensions", "Notebook", "").with("Extensions", "Dirs", "0").build();
    REQUIRE(BuildDetectString(ini) == "EXT=\"HTM\"|EXT=\"JSON\"|EXT=\"XML\"");
}

TEST_CASE("BuildDetectString: Data defaults, missing types add nothing", "[t4][smoke]") {
    SECTION("an ini without a Data key gets the built-in data extensions") {
        auto ini = IniBuilder().with("Extensions", "HTML", "HTM").with("Extensions", "Dirs", "0").build();
        REQUIRE(BuildDetectString(ini) == "EXT=\"CSV\"|EXT=\"DIFF\"|EXT=\"ENV\"|EXT=\"HTM\"|EXT=\"INI\"|EXT=\"IPYNB\"|EXT=\"JSON\"|EXT=\"JSONL\"|"
            "EXT=\"NDJSON\"|EXT=\"PATCH\"|EXT=\"PROPERTIES\"|EXT=\"TOML\"|EXT=\"TSV\"|EXT=\"XML\"|EXT=\"XSD\"|"
            "EXT=\"XSL\"|EXT=\"XSLT\"|EXT=\"YAML\"|EXT=\"YML\"");
    }
    SECTION("an empty Data key turns the data viewer off; no empty token for directories") {
        auto ini = IniBuilder().with("Extensions", "HTML", "HTM").with("Extensions", "Data", "").with("Extensions", "CSV", "")
            .with("Extensions", "Notebook", "").with("Extensions", "Dirs", "0").build();
        REQUIRE(BuildDetectString(ini) == "EXT=\"HTM\"");
    }
}

TEST_CASE("ExtensionInList reads the list as the detect string does", "[t4][smoke]") {
    // Total Commander sends what the detect string lists; the plugin must
    // accept it. "PNG, ICO" lists "ICO", so ".ico" must open.
    REQUIRE(ExtensionInList("PNG, ICO", ".ico"));
    REQUIRE(ExtensionInList("PNG,\tICO ,SVG", ".ICO"));
    REQUIRE(ExtensionInList("png,ico", "ICO"));
    REQUIRE(ExtensionInList("JSON,XML", ".json"));
    REQUIRE_FALSE(ExtensionInList("PNG, ICO", ".ic"));
    REQUIRE_FALSE(ExtensionInList("PNG,,ICO", "."));
    REQUIRE_FALSE(ExtensionInList("PNG,,ICO", ""));
    REQUIRE_FALSE(ExtensionInList("", ".png"));
    REQUIRE_FALSE(ExtensionInList("TAR.GZ", ".gz"));
}

TEST_CASE("ListerExtension: a name that only starts with a dot is its own extension", "[t4][smoke]") {
    namespace fs = std::filesystem;
    REQUIRE(ListerExtension(fs::path(L"C:\\x\\.env")) == fs::path(L".env"));
    REQUIRE(ListerExtension(fs::path(L".gitignore")) == fs::path(L".gitignore"));
    REQUIRE(ListerExtension(fs::path(L"app.env")) == fs::path(L".env"));
    REQUIRE(ListerExtension(fs::path(L".config.json")) == fs::path(L".json"));
    REQUIRE(ListerExtension(fs::path(L"README")).empty());
    REQUIRE(ListerExtension(fs::path(L".")).empty());
    REQUIRE(ExtensionInList("JSON,ENV", to_utf8(ListerExtension(fs::path(L".env")).wstring())));
}

TEST_CASE("ZoomHotkeyHandled pure function", "[t4][smoke]") {
    double newZoom = -1.0;

    SECTION("Ctrl+VK_OEM_PLUS at zoom 1.0 snaps up to 1.1") {
        REQUIRE(ZoomHotkeyHandled(VK_OEM_PLUS, true, 1.0, newZoom));
        REQUIRE(newZoom == 1.1);
    }
    SECTION("Ctrl+VK_OEM_MINUS at zoom 1.0 snaps down to 0.9") {
        REQUIRE(ZoomHotkeyHandled(VK_OEM_MINUS, true, 1.0, newZoom));
        REQUIRE(newZoom == 0.9);
    }
    SECTION("Ctrl+'0' resets to 1.0 from any zoom") {
        REQUIRE(ZoomHotkeyHandled('0', true, 2.5, newZoom));
        REQUIRE(newZoom == 1.0);
        REQUIRE(ZoomHotkeyHandled(VK_NUMPAD0, true, 0.33, newZoom));
        REQUIRE(newZoom == 1.0);
    }
    SECTION("ceiling at 5.0 snaps no further up") {
        REQUIRE(ZoomHotkeyHandled(VK_OEM_PLUS, true, 5.0, newZoom));
        REQUIRE(newZoom == 5.0);
    }
    SECTION("floor at 0.25 snaps no further down") {
        REQUIRE(ZoomHotkeyHandled(VK_OEM_MINUS, true, 0.25, newZoom));
        REQUIRE(newZoom == 0.25);
    }
    SECTION("VK_ADD and VK_SUBTRACT are also zoom hotkeys") {
        REQUIRE(ZoomHotkeyHandled(VK_ADD, true, 1.0, newZoom));
        REQUIRE(newZoom == 1.1);
        REQUIRE(ZoomHotkeyHandled(VK_SUBTRACT, true, 1.0, newZoom));
        REQUIRE(newZoom == 0.9);
    }
    SECTION("non-zoom key returns false and leaves zoom untouched") {
        newZoom = 3.14;
        REQUIRE_FALSE(ZoomHotkeyHandled('A', true, 1.0, newZoom));
        REQUIRE(newZoom == 3.14);
    }
    SECTION("zoom keys without Ctrl return false") {
        REQUIRE_FALSE(ZoomHotkeyHandled(VK_OEM_PLUS, false, 1.0, newZoom));
        REQUIRE_FALSE(ZoomHotkeyHandled('0', false, 1.0, newZoom));
        REQUIRE_FALSE(ZoomHotkeyHandled(VK_OEM_MINUS, false, 1.0, newZoom));
    }
}

TEST_CASE("BuildFindScript default no flags", "[t4][smoke]") {
    auto script = BuildFindScript(L"hello", 0);
    REQUIRE(script == L"window.find('hello', false, false, false, false, false, false);");
}

TEST_CASE("BuildFindScript matchcase flag", "[t4][smoke]") {
    auto script = BuildFindScript(L"x", lcs_matchcase);
    REQUIRE(script == L"window.find('x', true, false, false, false, false, false);");
}

TEST_CASE("BuildFindScript backwards flag", "[t4][smoke]") {
    auto script = BuildFindScript(L"x", lcs_backwards);
    REQUIRE(script == L"window.find('x', false, true, false, false, false, false);");
}

TEST_CASE("BuildFindScript wholewords flag", "[t4][smoke]") {
    auto script = BuildFindScript(L"x", lcs_wholewords);
    REQUIRE(script == L"window.find('x', false, false, false, true, false, false);");
}

TEST_CASE("BuildFindScript all three flags combined", "[t4][smoke]") {
    auto script = BuildFindScript(L"x", lcs_matchcase | lcs_backwards | lcs_wholewords);
    REQUIRE(script == L"window.find('x', true, true, false, true, false, false);");
}

TEST_CASE("BuildFindScript findfirst loop form", "[t4][smoke]") {
    SECTION("findfirst alone produces while-backwards script") {
        auto script = BuildFindScript(L"x", lcs_findfirst);
        REQUIRE(script.find(L"while(window.find(") == 0);
        // findfirst uses !backwards (JS negation of the literal)
        REQUIRE(script == L"while(window.find('x', false, !false, false, false, false, false));");
    }
    SECTION("findfirst + matchcase keeps case sensitivity in while loop") {
        auto script = BuildFindScript(L"x", lcs_findfirst | lcs_matchcase);
        REQUIRE(script == L"while(window.find('x', true, !false, false, false, false, false));");
    }
}

TEST_CASE("BuildFindScript findfirst escapes special characters (regression: original code was unescaped)", "[t4][smoke]") {
    // Regression: before the extraction, the findfirst branch used `pattern` instead of
    // `jsEscape(pattern)`, producing invalid JS for any pattern containing ' or \.
    // E.g. searching for `don't` yielded `while(window.find('don't', ...));` — a syntax error.
    SECTION("single quote in pattern is escaped in the while(...) form") {
        auto script = BuildFindScript(L"don't", lcs_findfirst);
        REQUIRE(script.find(L"don\\'t") != std::wstring::npos);
    }
    SECTION("backslash in pattern is escaped in the while(...) form") {
        auto script = BuildFindScript(L"C:\\path", lcs_findfirst);
        REQUIRE(script.find(L"C:\\\\path") != std::wstring::npos);
    }
    SECTION("both characters interleaved are both escaped in the while(...) form") {
        auto script = BuildFindScript(L"it's C:\\", lcs_findfirst);
        REQUIRE(script.find(L"it\\'s C:\\\\") != std::wstring::npos);
    }
}

TEST_CASE("BuildFindScript escapes special characters in pattern", "[t4][smoke]") {
    SECTION("single quote in pattern is escaped") {
        auto script = BuildFindScript(L"don't", 0);
        REQUIRE(script.find(L"don\\'t") != std::wstring::npos);
    }
    SECTION("backslash in pattern is escaped (default form)") {
        auto script = BuildFindScript(L"C:\\path", 0);
        REQUIRE(script.find(L"C:\\\\path") != std::wstring::npos);
    }
    SECTION("both characters interleaved are both escaped") {
        auto script = BuildFindScript(L"it's C:\\", 0);
        REQUIRE(script.find(L"it\\'s C:\\\\") != std::wstring::npos);
    }
}

TEST_CASE("BuildPrintScript returns literal window.print()", "[t4][smoke]") {
    REQUIRE(BuildPrintScript() == L"window.print();");
}

namespace {
// Copy str into a small buffer via CopyDetectStringBounded and return the
// buffer contents as a string plus the copy's return value.
std::pair<std::string, bool> BoundedCopy(const std::string& str, int maxlen) {
    std::vector<char> buf(maxlen > 0 ? maxlen : 1);
    bool ok = CopyDetectStringBounded(str, buf.data(), maxlen);
    return { std::string(buf.data()), ok };
}
}

TEST_CASE("CopyDetectStringBounded fits the whole string when it fits", "[t4][smoke]") {
    auto [out, ok] = BoundedCopy("EXT=\"MD\"|EXT=\"PDF\"", 64);
    REQUIRE(ok);
    REQUIRE(out == "EXT=\"MD\"|EXT=\"PDF\"");
}

TEST_CASE("CopyDetectStringBounded stops at a whole-token boundary", "[t4][smoke]") {
    auto [out, ok] = BoundedCopy("EXT=\"MD\"|EXT=\"MARKDOWN\"|EXT=\"PDF\"", 20);
    REQUIRE_FALSE(ok);
    // The last '|' before the limit is after "EXT=\"MD\"" (17 chars);
    // "EXT=\"MARKDOWN\"" would overflow, so only the first token survives.
    REQUIRE(out == "EXT=\"MD\"");
}

TEST_CASE("CopyDetectStringBounded never writes a partial extension", "[t4][smoke]") {
    // maxlen cuts inside the second token's literal name — must not produce
    // EXT=\"MAR\" etc.
    auto [out, ok] = BoundedCopy("EXT=\"MD\"|EXT=\"MARKDOWN\"|EXT=\"PDF\"", 22);
    REQUIRE_FALSE(ok);
    REQUIRE(out == "EXT=\"MD\"");

    // Larger boundary allows both whole tokens, but the third is still omitted.
    auto [out2, ok2] = BoundedCopy("EXT=\"MD\"|EXT=\"MARKDOWN\"|EXT=\"PDF\"", 27);
    REQUIRE_FALSE(ok2);
    REQUIRE(out2 == "EXT=\"MD\"|EXT=\"MARKDOWN\"");
}

TEST_CASE("BuildDetectString for Total Commander lists only [Images] InsteadOfTC", "[t4][smoke]") {
    auto base = [] {
        return IniBuilder().with("Extensions", "Images", "PNG,GIF,ICO,SVG,WEBP").with("Extensions", "HTML", "HTM")
            .with("Extensions", "Data", "").with("Extensions", "CSV", "").with("Extensions", "Notebook", "")
            .with("Extensions", "Dirs", "0");
    };
    SECTION("without the key: ICO, SVG and WebP") {
        auto ini = base().build();
        REQUIRE(BuildDetectString(ini) == "EXT=\"HTM\"|EXT=\"ICO\"|EXT=\"SVG\"|EXT=\"WEBP\"");
    }
    SECTION("a list, trimmed, case ignored; only Images types count") {
        auto ini = base().with("Images", "InsteadOfTC", " ico , htm").build();
        REQUIRE(BuildDetectString(ini) == "EXT=\"HTM\"|EXT=\"ICO\"");
    }
    SECTION("* for every image, empty for none") {
        REQUIRE(BuildDetectString(base().with("Images", "InsteadOfTC", "*").build()) ==
                "EXT=\"GIF\"|EXT=\"HTM\"|EXT=\"ICO\"|EXT=\"PNG\"|EXT=\"SVG\"|EXT=\"WEBP\"");
        REQUIRE(BuildDetectString(base().with("Images", "InsteadOfTC", "").build()) == "EXT=\"HTM\"");
    }
}

TEST_CASE("CopyMultimediaDetectString wraps whole tokens", "[t4][smoke]") {
    auto copy = [](const std::string& s, int maxlen) {
        std::string buf(static_cast<size_t>(maxlen), '#');
        const bool ok = CopyMultimediaDetectString(s, buf.data(), maxlen);
        return std::make_pair(std::string(buf.c_str()), ok);
    };
    {
        auto [out, ok] = copy("EXT=\"ICO\"|EXT=\"PNG\"", 256);
        REQUIRE(ok);
        REQUIRE(out == "MULTIMEDIA & (EXT=\"ICO\"|EXT=\"PNG\")");
    }
    {
        // Room for the first token only (CopyDetectStringBounded keeps a
        // token when the '|' after it is within the limit).
        auto [out, ok] = copy("EXT=\"ICO\"|EXT=\"PNG\"", 26);
        REQUIRE_FALSE(ok);
        REQUIRE(out == "MULTIMEDIA & (EXT=\"ICO\")");
        REQUIRE(out.size() < 26);
    }
    {
        auto [out, ok] = copy("EXT=\"ICO\"", 20);
        REQUIRE_FALSE(ok);
        REQUIRE(out.empty());
    }
    {
        // No extensions: nothing, never MULTIMEDIA alone.
        auto [out, ok] = copy("", 64);
        REQUIRE(ok);
        REQUIRE(out.empty());
    }
}

TEST_CASE("CopyDetectStringBounded empty string edge cases", "[t4][smoke]") {
    SECTION("empty string fits regardless of maxlen") {
        auto [out, ok] = BoundedCopy("", 4);
        REQUIRE(ok);
        REQUIRE(out.empty());
    }
    SECTION("tiny buffer degrades to empty but still NUL-terminates") {
        auto [out, ok] = BoundedCopy("EXT=\"MD\"", 1);
        REQUIRE_FALSE(ok);
        REQUIRE(out.empty());
    }
    SECTION("non-positive maxlen copies nothing") {
        char c = 'X';
        REQUIRE_FALSE(CopyDetectStringBounded("EXT=\"MD\"", &c, 0));
        REQUIRE(c == 'X'); // untouched
    }
}
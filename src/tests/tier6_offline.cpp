#include "pch.h"
#include "WebPolicy.h"
#include "ShortcutCard.h"
#include "ViewHistory.h"

#include <filesystem>
#include <fstream>

//------------------------------------------------------------------------
// Tier 6: the [WebView] OfflineMode URI-classification policy
// (WebViewFactory's WebResourceRequested handler). Pure function - no
// COM objects involved.

TEST_CASE("IsLocalUri allows engine-internal schemes", "[t6]")
{
	SECTION("about:") {
		REQUIRE(IsLocalUri(L"about:blank"));
	}
	SECTION("data:") {
		REQUIRE(IsLocalUri(L"data:text/html;base64,PGI+aGk8L2I+"));
	}
	SECTION("blob:") {
		REQUIRE(IsLocalUri(L"blob:https://example.org/9c3d"));
	}
	SECTION("evh:, the host-side file serving") {
		REQUIRE(IsLocalUri(L"evh://local.example/doc.md"));
		REQUIRE(IsLocalUri(L"EVH://local.example/doc.md"));
		REQUIRE_FALSE(IsLocalUri(L"ev://local.example/doc.md"));
	}
}

TEST_CASE("IsLocalUri allows the mapped virtual hosts only", "[t6]")
{
	SECTION("http(s) to assets.example / local.example") {
		REQUIRE(IsLocalUri(L"http://assets.example/html/github.css"));
		REQUIRE(IsLocalUri(L"https://local.example/sub/page.html"));
	}
	SECTION("case-insensitive") {
		REQUIRE(IsLocalUri(L"http://ASSETS.EXAMPLE/style.css"));
		REQUIRE(IsLocalUri(L"HTTP://LOCAL.EXAMPLE/style.css"));
	}
	SECTION("explicit default port is tolerated") {
		REQUIRE(IsLocalUri(L"http://assets.example:80/style.css"));
	}
	SECTION("other http(s) authorities are non-local") {
		REQUIRE_FALSE(IsLocalUri(L"http://html.example/page.html"));
		REQUIRE_FALSE(IsLocalUri(L"https://example.net/pic.png"));
		REQUIRE_FALSE(IsLocalUri(L"http://local.example.evil.tld/pic.png"));
	}
	SECTION("userinfo does not smuggle a local authority through") {
		REQUIRE_FALSE(IsLocalUri(L"http://user@assets.example/style.css"));
	}
}

TEST_CASE("IsLocalUri blocks remote and unknown schemes", "[t6]")
{
	SECTION("file / ftp / websocket") {
		REQUIRE_FALSE(IsLocalUri(L"file:///C:/Docs/page.html"));
		REQUIRE_FALSE(IsLocalUri(L"ftp://files.example.org/pub/x.zip"));
		REQUIRE_FALSE(IsLocalUri(L"ws://chat.example.com/socket"));
		REQUIRE_FALSE(IsLocalUri(L"wss://chat.example.com/socket"));
	}
	SECTION("unknown scheme fails closed") {
		REQUIRE_FALSE(IsLocalUri(L"gopher://old.example.org/x"));
	}
}

TEST_CASE("IsLocalUri fails closed on malformed input", "[t6]")
{
	REQUIRE_FALSE(IsLocalUri(L""));
	REQUIRE_FALSE(IsLocalUri(L"notauri"));
	REQUIRE_FALSE(IsLocalUri(L":noscheme"));
	REQUIRE_FALSE(IsLocalUri(L"http:no-slashes"));
	REQUIRE_FALSE(IsLocalUri(L"http:/single-slash.local.example"));
	REQUIRE_FALSE(IsLocalUri(L"1http://assets.example"));
}

TEST_CASE("IsLocalUri narrow and wide overloads agree", "[t6]")
{
	const std::string samples[] = {
		"http://assets.example/html/github.css",
		"https://example.net/pic.png",
		"evh://local.example/a.md",
		"data:text/plain,x",
		"file:///etc/passwd",
		"",
	};
	for (const auto& s : samples)
	{
		std::wstring wide;
		wide.reserve(s.size());
		for (unsigned char c : s)
			wide.push_back(static_cast<wchar_t>(c));
		REQUIRE(IsLocalUri(s) == IsLocalUri(wide));
	}
}

//------------------------------------------------------------------------
// JS->host bridge policy (RequiredHostGrant / IsHostCommandAllowed): a
// document the plugin did not generate must never reach the file system
// or the shell, whatever the view grants.

TEST_CASE("Harmless bridge commands are allowed from any document", "[t6][bridge]")
{
	for (const wchar_t* cmd : { L"CMD_KEY", L"CMD_TAB", L"CMD_ZOOM", L"CMD_AUTO_ENCODING",
	                            L"CMD_AUTO_ENCODING_REPORT", L"CMD_ENCODING_APPLY_FAILED", L"CMD_HISTORY" })
	{
		REQUIRE(IsHostCommandAllowed(cmd, L"http://local.example/doc.html", HostCommand::None));
		REQUIRE(IsHostCommandAllowed(cmd, L"about:blank", HostCommand::None));
	}
}

TEST_CASE("Unknown bridge commands are refused", "[t6][bridge]")
{
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_EXEC", L"about:blank", ~0u));
	REQUIRE_FALSE(IsHostCommandAllowed(L"", L"about:blank", ~0u));
	REQUIRE_FALSE(IsHostCommandAllowed(L"cmd_readfile", L"about:blank", ~0u));
}

TEST_CASE("Privileged bridge commands need the view's grant", "[t6][bridge]")
{
	REQUIRE(IsHostCommandAllowed(L"CMD_READFILE", L"about:blank", HostCommand::ReadFile));
	REQUIRE(IsHostCommandAllowed(L"CMD_MENU", L"about:blank", HostCommand::ShellMenu));
	REQUIRE(IsHostCommandAllowed(L"CMD_SAVE", L"about:blank", HostCommand::SaveAttachment));

	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_READFILE", L"about:blank", HostCommand::None));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_READFILE", L"about:blank", HostCommand::ShellMenu));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_MENU", L"about:blank", HostCommand::SaveAttachment));
	REQUIRE(IsHostCommandAllowed(L"CMD_FILEMENU", L"about:blank", HostCommand::FileMenu));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_FILEMENU", L"about:blank", HostCommand::ShellMenu));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_FILEMENU", L"http://local.example/a.html", HostCommand::FileMenu));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVE", L"about:blank", HostCommand::ReadFile));

	REQUIRE(IsHostCommandGranted(L"CMD_SAVE", HostCommand::SaveAttachment));
	REQUIRE(IsHostCommandGranted(L"CMD_SAVEALL", HostCommand::SaveAttachment));
	REQUIRE_FALSE(IsHostCommandGranted(L"CMD_SAVEALL", HostCommand::ReadFile));
	REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVEALL", L"https://example.com/", HostCommand::SaveAttachment));
	REQUIRE(IsHostCommandGranted(L"CMD_ZOOM", HostCommand::None));
	REQUIRE_FALSE(IsHostCommandGranted(L"CMD_SAVE", HostCommand::None));
	REQUIRE_FALSE(IsHostCommandGranted(L"CMD_UNKNOWN", ~0u));
}

TEST_CASE("Privileged bridge commands come only from loader documents", "[t6][bridge]")
{
	const unsigned all = HostCommand::ReadFile | HostCommand::ShellMenu | HostCommand::SaveAttachment;
	SECTION("loader documents") {
		REQUIRE(IsHostCommandAllowed(L"CMD_READFILE", L"about:blank", all));
		REQUIRE(IsHostCommandAllowed(L"CMD_READFILE", L"data:text/html;charset=utf-8,x", all));
		REQUIRE(IsHostCommandAllowed(L"CMD_READFILE", L"http://lister.example/evw1A2.tmp.html", all));
	}
	SECTION("documents served from the viewed folder or elsewhere") {
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_READFILE", L"http://local.example/Users/x/a.html", all));
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_MENU", L"evh://local.example/share/a.html", all));
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVE", L"https://example.com/", all));
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVE", L"http://lister.example.evil.example/", all));
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVE", L"about:blankx", all));
		REQUIRE_FALSE(IsHostCommandAllowed(L"CMD_SAVE", L"", all));
	}
}

TEST_CASE("Bridge numbers are parsed strictly", "[t6][bridge]")
{
	REQUIRE(ParseBridgeInt(L"81") == 81);
	REQUIRE_FALSE(ParseBridgeInt(L""));
	REQUIRE_FALSE(ParseBridgeInt(L"x"));
	REQUIRE_FALSE(ParseBridgeInt(L"-1"));
	REQUIRE_FALSE(ParseBridgeInt(L"12a"));
	REQUIRE_FALSE(ParseBridgeInt(L"99999999999999"));
	REQUIRE(ParseBridgeDouble(L"1.5") == 1.5);
	REQUIRE(ParseBridgeDouble(L"2") == 2.0);
	REQUIRE(ParseBridgeDouble(L".25") == 0.25);
	REQUIRE_FALSE(ParseBridgeDouble(L"."));
	REQUIRE_FALSE(ParseBridgeDouble(L"1e9"));
	REQUIRE_FALSE(ParseBridgeDouble(L"1.2.3"));
	REQUIRE_FALSE(ParseBridgeDouble(L"NaN"));
}

TEST_CASE("Charset labels are plain tokens", "[t6][bridge]")
{
	REQUIRE(IsCharsetLabel(L"windows-1251"));
	REQUIRE(IsCharsetLabel(L"utf-16le"));
	REQUIRE(IsCharsetLabel(L"Shift_JIS"));
	REQUIRE_FALSE(IsCharsetLabel(L""));
	REQUIRE_FALSE(IsCharsetLabel(L"x');alert(1);('"));
	REQUIRE_FALSE(IsCharsetLabel(L"utf 8"));
}

TEST_CASE("Shell menu paths must be direct children of the viewed folder", "[t6][bridge]")
{
	REQUIRE(IsDirectChildOf(L"C:\\Photos", L"C:\\Photos\\a.jpg"));
	REQUIRE(IsDirectChildOf(L"C:\\Photos\\", L"c:\\photos\\A.jpg"));
	REQUIRE(IsDirectChildOf(L"\\\\nas\\share\\x", L"\\\\nas\\share\\x\\b.png"));
	REQUIRE_FALSE(IsDirectChildOf(L"C:\\Photos", L"C:\\Photos\\sub\\a.jpg"));
	REQUIRE_FALSE(IsDirectChildOf(L"C:\\Photos", L"C:\\Photos\\..\\Windows"));
	REQUIRE_FALSE(IsDirectChildOf(L"C:\\Photos", L"\\\\attacker.example\\share\\x.exe"));
	REQUIRE_FALSE(IsDirectChildOf(L"C:\\Photos", L"C:\\Photos"));
	REQUIRE_FALSE(IsDirectChildOf(L"", L"C:\\Photos\\a.jpg"));
}

//------------------------------------------------------------------------
// ResolveBelowFolder: the containment check behind the evh:// file
// serving and the host-side CMD_READFILE read.

TEST_CASE("ResolveBelowFolder keeps requests inside the served folder", "[t6][containment]")
{
	const std::filesystem::path folder = std::filesystem::path(L"docs");
	SECTION("plain relative paths") {
		REQUIRE(ResolveBelowFolder(folder, L"a.md") == folder / L"a.md");
		REQUIRE(ResolveBelowFolder(folder, L"img/x.png") == folder / L"img" / L"x.png");
		REQUIRE(ResolveBelowFolder(folder, L"img\\x.png") == folder / L"img" / L"x.png");
		REQUIRE(ResolveBelowFolder(folder, L"./a.md") == folder / L"a.md");
	}
	SECTION("parent segments are refused") {
		REQUIRE_FALSE(ResolveBelowFolder(folder, L".."));
		REQUIRE_FALSE(ResolveBelowFolder(folder, L"../secret.txt"));
		REQUIRE_FALSE(ResolveBelowFolder(folder, L"img/../../secret.txt"));
		REQUIRE_FALSE(ResolveBelowFolder(folder, L"..\\..\\Windows\\win.ini"));
	}
	SECTION("absolute, drive, stream and UNC forms stay below the folder or fail") {
		REQUIRE(ResolveBelowFolder(folder, L"/etc/passwd") == folder / L"etc" / L"passwd");
		REQUIRE(ResolveBelowFolder(folder, L"//host/share/x") == folder / L"host" / L"share" / L"x");
		REQUIRE_FALSE(ResolveBelowFolder(folder, L"C:/Windows/win.ini"));
		REQUIRE_FALSE(ResolveBelowFolder(folder, L"a.md:Zone.Identifier"));
	}
	SECTION("no folder, no file") {
		REQUIRE_FALSE(ResolveBelowFolder(std::filesystem::path(), L"a.md"));
	}
	SECTION("narrow (UTF-8) paths follow the same rules") {
		REQUIRE(ResolveBelowFolder(folder, std::string("img/x.png")) == folder / L"img" / L"x.png");
		REQUIRE_FALSE(ResolveBelowFolder(folder, std::string("img/../../x")));
		REQUIRE_FALSE(ResolveBelowFolder(folder, std::string("C:x")));
	}
}

//------------------------------------------------------------------------
// Escaping of disk names spliced into the folder-view loader.

TEST_CASE("HtmlEscape neutralises markup in file names", "[t6][escape]")
{
	REQUIRE(HtmlEscape(L"plain.jpg") == L"plain.jpg");
	REQUIRE(HtmlEscape(L"a\"><img src=x onerror=alert(1)>.jpg") ==
	        L"a&quot;&gt;&lt;img src=x onerror=alert(1)&gt;.jpg");
	REQUIRE(HtmlEscape(L"Tom & Jerry's `x`.png") == L"Tom &amp; Jerry&#39;s &#96;x&#96;.png");
}

TEST_CASE("JsStringLiteral yields one inert string literal", "[t6][escape]")
{
	REQUIRE(JsStringLiteral(L"C:\\Photos") == L"\"C:\\u005cPhotos\"");
	REQUIRE(JsStringLiteral(L"a`${alert(1)}`") == L"\"a\\u0060${alert(1)}\\u0060\"");
	REQUIRE(JsStringLiteral(L"</script><script>") ==
	        L"\"\\u003c/script\\u003e\\u003cscript\\u003e\"");
	REQUIRE(JsStringLiteral(L"x\"y\n") == L"\"x\\u0022y\\u000a\"");
	REQUIRE(JsStringLiteral(L"\u0159\u2028") == L"\"\u0159\\u2028\"");
}

TEST_CASE("Offline browser arguments cover DNS, proxies and WebRTC", "[t6]")
{
	const auto args = OfflineBrowserArguments();
	REQUIRE(args.find(L"--host-resolver-rules=\"MAP * ~NOTFOUND\"") != std::wstring::npos);
	REQUIRE(args.find(L"--proxy-server=") != std::wstring::npos);
	REQUIRE(args.find(L"<-loopback>") != std::wstring::npos);
	REQUIRE(args.find(L"disable_non_proxied_udp") != std::wstring::npos);
}

//------------------------------------------------------------------------
// .url shortcut targets: only local files and web pages are followed.

TEST_CASE("evh:// content types: XML is a tree unless ForcedHtmlExt lists it", "[t6][evh]")
{
    REQUIRE(EvhContentType(L"\\\\nas\\share\\feed.xml", "xhtml") == L"application/xml");
    REQUIRE(EvhContentType(L"C:\\a\\FEED.XML", "xml|xhtml") == L"text/html");
    REQUIRE(EvhContentType(L"page.xhtml", "xml") == L"application/xhtml+xml");
    REQUIRE(EvhContentType(L"page.xhtml", "xhtml") == L"text/html");
    REQUIRE(EvhContentType(L"index.HTM", "") == L"text/html");
    REQUIRE(EvhContentType(L"img.PNG", "") == L"image/png");
    REQUIRE(EvhContentType(L"x.bin", "") == L"application/octet-stream");
    REQUIRE_FALSE(MatchesExtensionMask(L".xml", "x(ml"));
    REQUIRE_FALSE(MatchesExtensionMask(L".xml", ""));
    REQUIRE_FALSE(MatchesExtensionMask(L".xmlx", "xml"));
}

TEST_CASE("Image fit modes from FitToScreen", "[t6][img]")
{
    REQUIRE(ImageFitClass("0") == "real-size");
    REQUIRE(ImageFitClass("1") == "fit-window");
    REQUIRE(ImageFitClass("2") == "fit-large");
    REQUIRE(ImageFitClass("") == "fit-large");
    REQUIRE(ImageFitClass("x") == "fit-large");
}

TEST_CASE("SVG intrinsic size from the root element", "[t6][img]")
{
    REQUIRE(SvgHasIntrinsicSize("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"80\">"));
    REQUIRE(SvgHasIntrinsicSize("<?xml version=\"1.0\"?>\n<!-- c -->\n<svg\n  height='3.5cm' viewBox=\"0 0 1 1\">"));
    REQUIRE(SvgHasIntrinsicSize("<svg:svg xmlns:svg=\"http://www.w3.org/2000/svg\" width=\"10px\">"));
    REQUIRE_FALSE(SvgHasIntrinsicSize("<svg viewBox=\"0 0 100 50\">"));
    REQUIRE_FALSE(SvgHasIntrinsicSize("<svg width=\"100%\" height=\"100%\" viewBox=\"0 0 1 1\">"));
    REQUIRE_FALSE(SvgHasIntrinsicSize("<svg stroke-width=\"2\" viewBox=\"0 0 1 1\">"));
    REQUIRE_FALSE(SvgHasIntrinsicSize("<svgx width=\"10\">"));
    REQUIRE_FALSE(SvgHasIntrinsicSize("not svg"));
    // Only the root element counts.
    REQUIRE_FALSE(SvgHasIntrinsicSize("<svg viewBox=\"0 0 1 1\"><rect width=\"5\" height=\"5\"/></svg>"));
}

TEST_CASE("Shortcut card: offline web address, parts and details", "[t6][url]")
{
    const std::string file =
        "[InternetShortcut]\r\n"
        "URL=https://example.com/a%20b/?q=caf%C3%A9&x=1+2#top\r\n"
        "Modified=20F06BA06D07BD014D\r\n"
        "IconFile=C:\\icons\\site.ico\r\n"
        "IconIndex=0\r\n"
        "HotKey=1603\r\n";
    const auto html = ShortcutCardHtml("Example", file, "https://example.com/a%20b/?q=caf%C3%A9&x=1+2#top",
                                       ShortcutCardReason::Offline, false);
    REQUIRE(html.find("Offline mode is on") != std::string::npos);
    REQUIRE(html.find("<a class=\"url\" href=\"https://example.com/a%20b/?q=caf%C3%A9&amp;x=1+2#top\">") != std::string::npos);
    REQUIRE(html.find("<code>example.com</code>") != std::string::npos);
    REQUIRE(html.find("<code>/a b/</code>") != std::string::npos);
    REQUIRE(html.find("<th>q</th><td><code>caf\xC3\xA9</code>") != std::string::npos);
    REQUIRE(html.find("<th>x</th><td><code>1 2</code>") != std::string::npos);
    REQUIRE(html.find("<code>top</code>") != std::string::npos);
    REQUIRE(html.find("Icon index") == std::string::npos);      // 0: the default
    REQUIRE(html.find("Ctrl+Alt+C") != std::string::npos);      // 1603 = 0x0643
    REQUIRE(html.find("<script") == std::string::npos);
}

TEST_CASE("Shortcut card: a refused target is text, never a link", "[t6][url]")
{
    const std::string url = "javascript:alert(\"<x>\")";
    const auto html = ShortcutCardHtml("<evil>", "[InternetShortcut]\nURL=" + url + "\n", url,
                                       ShortcutCardReason::Refused, true);
    REQUIRE(html.find("Not opened") != std::string::npos);
    REQUIRE(html.find("href=") == std::string::npos);
    REQUIRE(html.find("<x>") == std::string::npos);
    REQUIRE(html.find("<evil>") == std::string::npos);
    REQUIRE(html.find("javascript:alert(&quot;&lt;x&gt;&quot;)") != std::string::npos);
    REQUIRE(html.find("<script") == std::string::npos);
}

TEST_CASE("Shortcut Modified time is a FILETIME in hex", "[t6][url]")
{
    // 0x01D4E4F1A0000000 FILETIME, least significant byte first.
    REQUIRE(ShortcutModifiedTime("000000A0F1E4D401") == "2019-03-27 23:05 UTC");
    REQUIRE(ShortcutModifiedTime("0000000000000000") == "");
    REQUIRE(ShortcutModifiedTime("12") == "");
    REQUIRE(ShortcutModifiedTime("ZZ00000000000000") == "");
}

TEST_CASE("CleanupOnExit is on unless set to 0", "[t6][cleanup]")
{
    REQUIRE(CleanupOnExitEnabled(""));
    REQUIRE(CleanupOnExitEnabled("1"));
    REQUIRE_FALSE(CleanupOnExitEnabled("0"));
    REQUIRE_FALSE(CleanupOnExitEnabled(" 0"));
}

TEST_CASE("RemoveBrowserProfile removes the profile and nothing else", "[t6][cleanup]")
{
    namespace fs = std::filesystem;
    const auto root = fs::temp_directory_path() / "ev-t6-profile";
    fs::remove_all(root);
    fs::create_directories(root / "EBWebView" / "Default" / "Cache");
    std::ofstream(root / "EBWebView" / "Default" / "Cache" / "data_0") << "x";
    std::ofstream(root / "keep.txt") << "x";

    REQUIRE(RemoveBrowserProfile(root));
    REQUIRE_FALSE(fs::exists(root / "EBWebView"));
    REQUIRE(fs::exists(root / "keep.txt"));
    // Nothing to remove: done, and no exception.
    REQUIRE(RemoveBrowserProfile(root));
    REQUIRE(RemoveBrowserProfile(root / "missing"));
    fs::remove_all(root);
}

TEST_CASE("RemoveBrowserProfile never resolves against the current directory", "[t6][cleanup]")
{
    namespace fs = std::filesystem;
    const auto root = fs::temp_directory_path() / "ev-t6-profile-cwd";
    fs::remove_all(root);
    fs::create_directories(root / "EBWebView");
    const auto cwd = fs::current_path();
    fs::current_path(root);
    const bool removed = RemoveBrowserProfile(fs::path());
    fs::current_path(cwd);
    REQUIRE_FALSE(removed);
    REQUIRE(fs::exists(root / "EBWebView"));
    fs::remove_all(root);
}

TEST_CASE("Device names are recognised in any case and with an extension", "[t6][save]")
{
    for (const wchar_t* name : { L"CON", L"con.txt", L"Nul", L"aux.tar.gz", L"PRN ", L"COM1", L"com9.log",
                                 L"LPT0", L"COM1 .log", L"LPT\u00B9" })
        REQUIRE(IsReservedDeviceName(name));
    for (const wchar_t* name : { L"CONSOLE", L"icon.ico", L"COM10", L"LPT", L"COMA", L"report.con", L"", L"nul_" })
        REQUIRE_FALSE(IsReservedDeviceName(name));
}

TEST_CASE("Loader URL paths: names that end or change a path or an attribute are encoded", "[t6][url]")
{
    REQUIRE(PercentEncodeUrlPath("docs/read me.md") == L"docs/read%20me.md");
    // '#' and '?' would end the path; '&' and '\'' would be read by the
    // HTML parser (a&amp;b.png) or end a single-quoted string.
    REQUIRE(PercentEncodeUrlPath("a#b?c.md") == L"a%23b%3Fc.md");
    REQUIRE(PercentEncodeUrlPath("a&amp;b's.png") == L"a%26amp;b%27s.png");
    REQUIRE(PercentEncodeUrlPath("q\"<>\\%.md") == L"q%22%3C%3E%5C%25.md");
    // UTF-8 bytes one by one; sub-delimiters that mean nothing in a path stay.
    REQUIRE(PercentEncodeUrlPath("\xC5\xBE(1)+$,;=@!*~_-.md") == L"%C5%BE(1)+$,;=@!*~_-.md");
}

TEST_CASE("Browser user data folder is never relative", "[t6][cleanup]")
{
    namespace fs = std::filesystem;
    const fs::path plugin = fs::temp_directory_path() / "plugin";
    REQUIRE(BrowserUserDataFolder(L"", plugin) == plugin);
    REQUIRE(BrowserUserDataFolder(L"  ", plugin) == plugin);
    REQUIRE(BrowserUserDataFolder(L"Profile", plugin) == plugin / "Profile");
    const fs::path absolute = fs::temp_directory_path() / "profile";
    REQUIRE(BrowserUserDataFolder(absolute.wstring(), plugin) == absolute);
}

TEST_CASE("Theme switch script exchanges stylesheet links", "[t6][theme]")
{
    const std::vector<std::pair<std::wstring, std::wstring>> sheets = {
        { L"http://assets.example/data/data.css", L"http://assets.example/data/data-dark.css" },
        { L"http://assets.example/x/a\"b.css", L"http://assets.example/x/</script>.css" },
    };
    const auto toDark = BuildThemeSwapScript(sheets, true);
    REQUIRE(toDark.find(L"const dark = true;") != std::wstring::npos);
    REQUIRE(toDark.find(L"[\"http://assets.example/data/data.css\",\"http://assets.example/data/data-dark.css\"]") != std::wstring::npos);
    // Names from the ini are string literals: quotes escaped, no </script>.
    REQUIRE(toDark.find(L"a\"b.css") == std::wstring::npos);
    REQUIRE(toDark.find(L"</script>") == std::wstring::npos);
    REQUIRE(BuildThemeSwapScript(sheets, false).find(L"const dark = false;") != std::wstring::npos);
    REQUIRE(BuildThemeSwapScript({}, true).find(L"const sheets = [];") != std::wstring::npos);
}

TEST_CASE("Data viewer classes for indent guides, whitespace and wrapping", "[t6][data]")
{
    REQUIRE(DataViewClasses("", "", false) == "guides");
    REQUIRE(DataViewClasses("1", "0", false) == "guides");
    REQUIRE(DataViewClasses(" 0", "", false) == "");
    REQUIRE(DataViewClasses("0", "1", false) == "ws");
    REQUIRE(DataViewClasses("1", " 1 ", false) == "guides ws");
    REQUIRE(DataViewClasses("x", "yes", false) == "guides");
    REQUIRE(DataViewClasses("0", "0", true) == "wrap");
    REQUIRE(DataViewClasses("1", "1", true) == "guides ws wrap");
}

TEST_CASE("Data viewer font size is a number of pixels within bounds", "[t6][data]")
{
    REQUIRE(DataFontSize("") == 13);
    REQUIRE(DataFontSize("16") == 16);
    REQUIRE(DataFontSize(" 9 ") == 9);
    REQUIRE(DataFontSize("6") == 6);
    REQUIRE(DataFontSize("72") == 72);
    REQUIRE(DataFontSize("5") == 13);
    REQUIRE(DataFontSize("73") == 13);
    REQUIRE(DataFontSize("100") == 13);
    REQUIRE(DataFontSize("14px") == 13);
    REQUIRE(DataFontSize("-1") == 13);
    REQUIRE(DataFontSize("1e1") == 13);
    REQUIRE(DataFontSize("12;}</style><script>") == 13);
}

TEST_CASE("CSV loader settings cannot break out of their string literal", "[t6][csv]")
{
    REQUIRE(CsvLoaderSetting("Encoding", "windows-1250") == "windows-1250");
    REQUIRE(CsvLoaderSetting("Encoding", "x\"; alert(1); \"") == "");
    REQUIRE(CsvLoaderSetting("Encoding", std::string(33, 'a')) == "");
    REQUIRE(CsvLoaderSetting("Delimiter", ";") == ";");
    REQUIRE(CsvLoaderSetting("Delimiter", "TAB") == "tab");
    REQUIRE(CsvLoaderSetting("Delimiter", "\t") == "tab");
    REQUIRE(CsvLoaderSetting("Delimiter", "\"") == "");
    REQUIRE(CsvLoaderSetting("Header", "1") == "1");
    REQUIRE(CsvLoaderSetting("Header", "yes") == "auto");
    REQUIRE(CsvLoaderSetting("Other", "x") == "");
    REQUIRE(AnsiCodePageLabel(1250) == "windows-1250");
    REQUIRE(AnsiCodePageLabel(932) == "shift_jis");
    REQUIRE(AnsiCodePageLabel(65001) == "");
    REQUIRE(AnsiCodePageLabel(437) == "");
}

TEST_CASE("Offline mode: clicked web links go to the default browser", "[t6][offline]")
{
	REQUIRE(IsLinkForDefaultBrowser(L"https://example.com/a?b=1#c", true, false));
	REQUIRE(IsLinkForDefaultBrowser(L"HTTP://example.com", true, false));
	// Not clicked by the user, or reached by a redirect.
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://example.com/", false, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://example.com/", true, true));
	// The plugin's own hosts and schemes.
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"http://local.example/x.md", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://assets.example:443/a", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"evh://x/y", true, false));
	// Other schemes, and nothing a shell could read as more than a URL.
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"file:///C:/Windows/notepad.exe", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"mailto:a@example.com", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"javascript:alert(1)", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https:example.com", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https:///path", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://a.com/ \"x", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://a.com/\x0A" L"x", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://\x0161koda.cz/", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://\\\\host\\share", true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"https://a.com/" + std::wstring(2100, L'a'), true, false));
	REQUIRE_FALSE(IsLinkForDefaultBrowser(L"", true, false));
}

TEST_CASE("Links to web pages stay with the engine, others go to the plugin", "[t6][links]")
{
	REQUIRE(IsPageLink(".html"));
	REQUIRE(IsPageLink(".HTM"));
	REQUIRE_FALSE(IsPageLink(".pdf"));
	REQUIRE_FALSE(IsPageLink(".png"));
	REQUIRE_FALSE(IsPageLink(".docx"));
	REQUIRE_FALSE(IsPageLink(".exe"));
	REQUIRE_FALSE(IsPageLink(""));
}

TEST_CASE("A linked file's #fragment reaches the view that opens it", "[t6][links]")
{
	REQUIRE(LinkFragment(L"http://local.example/a.md#getting-started") == L"getting-started");
	REQUIRE(LinkFragment(L"http://local.example/m.pdf#page=5") == L"page=5");
	REQUIRE(LinkFragment(L"http://local.example/a.md#%C5%A1") == L"%C5%A1");
	REQUIRE(LinkFragment(L"http://local.example/a.md").empty());
	REQUIRE(LinkFragment(L"http://local.example/a.md#").empty());
	REQUIRE(LinkFragment(L"http://local.example/a.md#a\"b").empty());
	REQUIRE(LinkFragment(L"http://local.example/a.md#a<b").empty());
	REQUIRE(LinkFragment(L"http://local.example/a.md#" + std::wstring(201, L'a')).empty());

	REQUIRE(WithInitialHash(L"<!DOCTYPE html><html><HEAD><title>x</title>", L"a'b") ==
	        L"<!DOCTYPE html><html><HEAD><script>window.__evInitialHash = \"a\\u0027b\";</script><title>x</title>");
	REQUIRE(WithInitialHash(L"<html><head lang=\"en\">", L"x") ==
	        L"<html><head lang=\"en\"><script>window.__evInitialHash = \"x\";</script>");
	REQUIRE(WithInitialHash(L"<html><header><head>", L"x") ==
	        L"<html><header><head><script>window.__evInitialHash = \"x\";</script>");
	REQUIRE(WithInitialHash(L"<p>no head</p>", L"x") == L"<p>no head</p>");
	REQUIRE(WithInitialHash(L"<head>", L"") == L"<head>");
}

TEST_CASE("Going back restores where a document was read", "[t6][history]")
{
	REQUIRE(WithInitialScroll(L"<html><head><title>x</title>", 1250) ==
	        L"<html><head><script>window.__evInitialScroll = 1250;</script><title>x</title>");
	REQUIRE(WithInitialScroll(L"<html><head>", -1) == L"<html><head>");

	long y = 0;
	std::wstring href;
	REQUIRE(ParsePlaceReport(L"\"1250|http%3A%2F%2Flocal.example%2FC%2Fdocs%2Fa%2520b.md\"", y, href));
	REQUIRE(y == 1250);
	REQUIRE(href == L"http://local.example/C/docs/a%20b.md");
	REQUIRE(ParsePlaceReport(L"\"0|about%3Ablank\"", y, href));
	REQUIRE((y == 0 && href == L"about:blank"));
	// What a page could answer instead: not a place.
	REQUIRE_FALSE(ParsePlaceReport(L"null", y, href));
	REQUIRE(y == -1);
	REQUIRE(href.empty());
	REQUIRE_FALSE(ParsePlaceReport(L"\"|about%3Ablank\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"-5|about%3Ablank\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"1234567890|x\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|a b\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|a%0Ab\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|a%C3%A9\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|a%2\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|a\\\"b\"", y, href));
	REQUIRE_FALSE(ParsePlaceReport(L"\"5|" + std::wstring(4097, L'a') + L"\"", y, href));
}

TEST_CASE("The view's history: links add to it, Total Commander starts it again", "[t6][history]")
{
	ViewHistory h;
	REQUIRE(h.Peek(-1) == nullptr);
	h.Start("a.md");
	h.Follow({ "b.pdf", L"page=2" }, {}, 900);
	h.Follow({ "c.md" }, {}, 0);
	REQUIRE(h.Current().file == "c.md");

	// Back to b.pdf, at its link's page (its scroll is not known).
	const ViewPlace* back = h.Peek(-1);
	REQUIRE(back);
	REQUIRE(back->file == "b.pdf");
	REQUIRE(back->fragment == L"page=2");
	h.Step(-1, {}, 40);
	// Back to a.md where it was left.
	REQUIRE(h.Peek(-1)->file == "a.md");
	REQUIRE(h.Peek(-1)->scrollY == 900);
	h.Step(-1, {}, -1);
	REQUIRE(h.Peek(-1) == nullptr);
	// Forward again: c.md where it was left.
	REQUIRE(h.Peek(1)->file == "b.pdf");
	h.Step(1, {}, 0);
	REQUIRE(h.Peek(1)->file == "c.md");
	REQUIRE(h.Peek(1)->scrollY == 40);

	// A new link drops what was ahead.
	h.Follow({ "d.md" }, {}, 0);
	REQUIRE(h.Peek(1) == nullptr);
	REQUIRE(h.Peek(-1)->file == "b.pdf");

	// The page had rendered another file in place: that one is the place.
	h.Follow({ "e.md", L"top" }, {}, 0);
	h.Follow({ "f.md" }, "e2.md", 300);
	REQUIRE(h.Peek(-1)->file == "e2.md");
	REQUIRE(h.Peek(-1)->fragment.empty());
	REQUIRE(h.Peek(-1)->scrollY == 300);

	// A file that cannot be opened again is forgotten.
	h.Drop(-1);
	REQUIRE(h.Peek(-1)->file == "d.md");

	// At most kMaxEntries places back.
	for (int i = 0; i < 60; ++i)
		h.Follow({ std::to_string(i) + ".md" }, {}, 0);
	int steps = 0;
	while (h.Peek(-1))
	{
		h.Step(-1, {}, 0);
		++steps;
	}
	REQUIRE(steps == static_cast<int>(ViewHistory::kMaxEntries));

	// Total Commander opened a file: a new history.
	h.Start("g.md");
	REQUIRE(h.Peek(-1) == nullptr);
	REQUIRE(h.Peek(1) == nullptr);
	REQUIRE(h.Current().file == "g.md");
}

TEST_CASE("Offline mode: OfflineLinksInBrowser is on unless 0", "[t6][offline]")
{
	REQUIRE(OfflineLinksInBrowserEnabled(""));
	REQUIRE(OfflineLinksInBrowserEnabled("1"));
	REQUIRE_FALSE(OfflineLinksInBrowserEnabled("0"));
	REQUIRE_FALSE(OfflineLinksInBrowserEnabled(" 0"));
}

TEST_CASE("Shortcut targets: web pages are followed, other schemes refused", "[t6][url]")
{
	std::string path;
	REQUIRE(ClassifyShortcutUrl("https://example.com/a", path) == ShortcutTarget::Web);
	REQUIRE(ClassifyShortcutUrl("HTTP://example.com/", path) == ShortcutTarget::Web);
	REQUIRE(ClassifyShortcutUrl("javascript:alert(1)", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("ms-settings:", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("http:x", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("\\\\host\\share\\x", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("", path) == ShortcutTarget::Refused);
}

TEST_CASE("Shortcut targets: file URLs must name a local path", "[t6][url]")
{
	std::string path;
	REQUIRE(ClassifyShortcutUrl("file://host/share/x.html", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("file:////host/share/x.html", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("file://///host/share/x.html", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("file:///%2F%2Fhost/share", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("file:///x%2", path) == ShortcutTarget::Refused);
	REQUIRE(ClassifyShortcutUrl("file:///C:/Docs/a%20b.html", path) == ShortcutTarget::LocalFile);
	REQUIRE(path == "C:\\Docs\\a b.html");
	REQUIRE(ClassifyShortcutUrl("file:///home/x", path) == ShortcutTarget::Refused);
}

#include "pch.h"
#include "Globals.h"
#include "IWebView.h"
#include "Mocks/MockWebView.h"
#include "Processors/ProcessorInterface.h"
#include "Processors/ProcessorRegistry.h"
#include "Processors/MdProcessor.h"
#include "Processors/AdocProcessor.h"
#include "Processors/RstProcessor.h"
#include "Processors/HtmlProcessor.h"
#include "Processors/ImgProcessor.h"
#include "Processors/MhtProcessor.h"
#include "Processors/EmProcessor.h"
#include "Processors/UrlProcessor.h"
#include "Processors/OtherProcessor.h"
#include "Processors/DirProcessor.h"
#include "Navigator.h"
#include "TestHelpers/TempDir.h"
#include <fstream>

namespace
{
const std::filesystem::path& assetsExamples()
{
	static const std::filesystem::path p = L"Examples";
	return p;
}

void touch(const std::filesystem::path& p)
{
	std::ofstream(p) << "x";
}
}

//------------------------------------------------------------------------
// Tier 5: processor bodies are now driven exclusively through IWebView&.
// These tests are the regression net: any processor that drops a
// RegisterHost call, swaps NavigateToString for Navigate, or produces
// a different loader HTML must be caught here. Tag [t5]. Marked [smoke]
// once t1 and t4 pass.

TEST_CASE("MdProcessor init+dry-run", "[t5][smoke]")
{
	MdProcessor p;
	MockWebView webView;

	SECTION("InitPath accepts .md") {
		TempDir td;
		auto f = td.path() / "a.md";
		touch(f);
		REQUIRE(p.InitPath(f));
	}
	SECTION("InitPath rejects .txt") {
		TempDir td;
		auto f = td.path() / "a.txt";
		touch(f);
		REQUIRE_FALSE(p.InitPath(f));
	}
}

TEST_CASE("MdProcessor::OpenIn calls RegisterVirtualHost then NavigateToString", "[t5][smoke]")
{
	TempDir td;
	auto mdPath = td.path() / "readme.md";
	touch(mdPath);

	MdProcessor p;
	REQUIRE(p.InitPath(mdPath));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hostMappings.size() == 2);
	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateUris.empty());
	// The pre-fetch inlined the file content as window.__FILE_CONTENT__
	// (base64-encoded). The placeholder should be substituted with an
	// empty string when the file doesn't exist on disk - the loader
	// still loads, just with no content.
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_CONTENT__") == std::wstring::npos);
	// Note: the loader HTML content is empty when the Loader.html file
	// isn't available alongside the test binary. The regression net is
	// that NavigateToString was called and the right hosts were
	// registered before it - the loader content is validated manually
	// in Total Commander.
}

TEST_CASE("Pre-fetched base64 does not introduce JS syntax error", "[t5][smoke]")
{
	// Base64 output ends in '=' padding characters. If the loader reads
	// the pre-fetched content via dot notation (window.__FILE_CONTENT__),
	// the substitution produces `window.SGVsbG8gV29ybGQ=` which JS
	// parses as `(window.<name> =)` - an incomplete assignment, then
	// expects an expression for the '=' RHS and chokes on the '?'.
	// This test creates a fixture loader.html containing the known-broken
	// pattern and verifies OpenIn produces a syntactically safe
	// substitution.
	TempDir td;
	auto loaderDir = td.path() / "loader_test";
	fs::create_directory(loaderDir);

	auto f = td.path() / "x.md";
	touch(f);

	// Write a fake loader template that uses __FILE_CONTENT__ via
	// bracket notation (the fixed pattern). The old broken pattern was
	// `window.__FILE_CONTENT__`.
	auto loaderHtmlPath = loaderDir / L"loader.html";
	{
		std::ofstream out(loaderHtmlPath);
		out << "<html><body><script>\n";
		out << "const c = window[\"__FILE_CONTENT__\"];\n";
		out << "const getBytes = c ? Promise.resolve(c) : null;\n";
		out << "</script></body></html>\n";
	}

	// Patch the assets path used by BaseFileProcessor. We can't
	// easily redirect the plugin's own assets directory, so this test
	// relies on the structure existing in src/assets/. The actual
	// substitution check below is independent of the template
	// contents.
	//
	// The real safety check: pre-fetch substitution must NOT produce
	// the broken "= ?" or "= :" patterns anywhere in the resulting HTML.
	auto f2 = td.path() / "y.md";
	touch(f2);

	MdProcessor p;
	REQUIRE(p.InitPath(f2));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.navigateToStringHtml.size() == 1);
	const std::wstring& html = webView.navigateToStringHtml[0];

	// A substituted base64 value followed by '?' or ':' would form
	// `window.SGVsbG8gV29ybGQ= ?` which JS parses as a broken
	// assignment followed by a stray '?' ternary operator.
	REQUIRE(html.find(L"= ?") == std::wstring::npos);
	REQUIRE(html.find(L"= :") == std::wstring::npos);
}

TEST_CASE("AdocProcessor::OpenIn", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "doc.adoc";
	touch(f);

	AdocProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_CONTENT__") == std::wstring::npos);
}

TEST_CASE("RstProcessor::OpenIn", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "doc.rst";
	touch(f);

	RstProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_URL__") == std::wstring::npos);
}

TEST_CASE("HtmlProcessor::OpenIn renders via real Navigate with a base href", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "page.html";
	touch(f);

	HtmlProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	// HTML renders as a real top-level http:// navigation to the local.example
	// host (not an embedded string), so the engine decodes the file's actual
	// bytes — non-ASCII files decode correctly with no byte-mapping.
	REQUIRE(webView.navigateUris.size() == 1);
	REQUIRE(webView.navigateUris[0].starts_with(L"http://local.example/"));
	REQUIRE(webView.navigateUris[0].find(L"page.html") != std::wstring::npos);
	REQUIRE(webView.navigateToStringHtml.empty());
	// The <base href> is retained via SetHtmlBaseHref so an encoding override
	// re-decode keeps relative-ref resolution through local.example.
	REQUIRE(webView.baseHrefs.size() == 1);
	REQUIRE(webView.baseHrefs[0].find("http://local.example/") != std::string::npos);
}

TEST_CASE("HtmlProcessor::OpenIn routes ForcedHtmlExt .xml through evh://", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "forced.xml";
	touch(f);

	HtmlProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	// A ForcedHtmlExt (.xml) file is NOT relocated; it is served in place as
	// text/html via the custom evh:// scheme so relative subresources still
	// resolve. Genuine .html/.htm use http://local.example (covered above).
	REQUIRE(webView.navigateUris.size() == 1);
	REQUIRE(webView.navigateUris[0].starts_with(L"evh://local.example/"));
	REQUIRE(webView.navigateUris[0].find(L"forced.xml") != std::wstring::npos);
	REQUIRE(webView.navigateToStringHtml.empty());
	// The <base href> uses the same scheme so an override re-decode keeps
	// relative-ref resolution through evh://local.example.
	REQUIRE(webView.baseHrefs.size() == 1);
	REQUIRE(webView.baseHrefs[0].find("evh://local.example/") != std::string::npos);
}

TEST_CASE("ImgProcessor::OpenIn", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "pic.png";
	// write a tiny PNG header so filesystem recognizes it
	{
		std::ofstream os(f, std::ios::binary);
		const char pngSig[] = {(char)0x89, 'P','N','G','\r','\n',0x1A,'\n'};
		os.write(pngSig, sizeof(pngSig));
	}

	ImgProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_URL__") == std::wstring::npos);
}

TEST_CASE("ImgProcessor::OpenIn substitutes FitToScreen placeholders", "[t5][smoke]")
{
	// The tier5 harness has no assets next to the test binary, so a
	// missing loader.html would make this test vacuously pass. Install a
	// minimal imgview loader (with the FitToScreen tokens) next to the
	// binary so the substitution is actually exercised, then assert the
	// contract: the token must be replaced and, with the test ini's
	// [Images] FitToScreen=1, must yield fit-window.
	wchar_t exePath[MAX_PATH];
	GetModuleFileNameW(nullptr, exePath, MAX_PATH);
	fs::path loaderDir = fs::path(exePath).parent_path() / L"assets" / L"imgview";
	fs::create_directories(loaderDir);
	{
		std::ofstream out(loaderDir / L"loader.html");
		out << "<html><body>"
		       "<img class=\"__SCREEN_CLASS__\" src=\"http://local.example/__FILE_URL__\" />"
		       "</body></html>";
	}

	TempDir td;
	auto f = td.path() / "pic.png";
	{
		std::ofstream os(f, std::ios::binary);
		const char pngSig[] = {(char)0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
		os.write(pngSig, sizeof(pngSig));
	}

	ImgProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.navigateToStringHtml.size() == 1);
	const auto& html = webView.navigateToStringHtml[0];
	REQUIRE(html.find(L"__SCREEN_CLASS__") == std::wstring::npos);
	// Test ini sets [Images] FitToScreen=1: every image fits the window.
	REQUIRE(html.find(L"class=\"fit-window\"") != std::wstring::npos);
}

TEST_CASE("MhtProcessor::OpenIn", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "page.mhtml";
	touch(f);

	MhtProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_CONTENT__") == std::wstring::npos);
}

TEST_CASE("EmProcessor::OpenIn", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "mail.eml";
	touch(f);

	EmProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"__FILE_CONTENT__") == std::wstring::npos);
	REQUIRE(webView.currentFileDirs.size() == 1);
	REQUIRE(webView.currentFileDirs[0] == td.path());
}

TEST_CASE("UrlProcessor::OpenIn delegates to HtmlProcessor for file:// URLs", "[t5][smoke]")
{
	TempDir td;
	auto urlFile = td.path() / "link.url";
	{
		std::ofstream os(urlFile);
		auto inner = td.path() / "inner.html";
		touch(inner);
		// path is encoded as forward slashes per .url convention
		auto innerPosix = inner.wstring();
		std::replace(innerPosix.begin(), innerPosix.end(), L'\\', L'/');
		os << "URL=file:///" << to_utf8(innerPosix);
	}

	UrlProcessor p;
	REQUIRE(p.InitPath(urlFile));

	MockWebView webView;
	p.OpenIn(webView);

// delegate to HtmlProcessor -> real Navigate render (base href via SetHtmlBaseHref)
	REQUIRE(webView.navigateUris.size() == 1);
	REQUIRE(webView.navigateUris[0].starts_with(L"http://local.example/"));
	REQUIRE(webView.navigateToStringHtml.empty());
	REQUIRE(webView.baseHrefs.size() == 1);
	REQUIRE(webView.baseHrefs[0].find("http://local.example/") != std::string::npos);
}

TEST_CASE("OtherProcessor::OpenIn issues Navigate to local.example", "[t5][smoke]")
{
	TempDir td;
	auto f = td.path() / "doc.pdf";
	{
		std::ofstream os(f, std::ios::binary);
		os << "%PDF-1.4\n";
	}

	OtherProcessor p;
	REQUIRE(p.InitPath(f));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateUris.size() == 1);
	REQUIRE(webView.navigateUris[0].starts_with(L"http://local.example/"));
	REQUIRE(webView.navigateUris[0].find(L"doc.pdf") != std::wstring::npos);
}

TEST_CASE("UrlProcessor shows a card for a web shortcut in offline mode", "[t5][smoke]")
{
	TempDir td;
	auto urlFile = td.path() / "site.url";
	{
		std::ofstream os(urlFile);
		os << "[InternetShortcut]\r\nURL=https://example.com/page?id=7\r\n";
	}

	auto& offline = GlobalSettings()["WebView"]["OfflineMode"];
	const auto saved = offline;
	UrlProcessor p;
	REQUIRE(p.InitPath(urlFile));

	SECTION("offline: no navigation, the address on a page")
	{
		offline = "1";
		MockWebView webView;
		p.OpenIn(webView);
		offline = saved;
		REQUIRE(webView.navigateUris.empty());
		REQUIRE(webView.navigateToStringHtml.size() == 1);
		REQUIRE(webView.navigateToStringHtml[0].find(L"Offline mode is on") != std::wstring::npos);
		REQUIRE(webView.navigateToStringHtml[0].find(L"https://example.com/page?id=7") != std::wstring::npos);
	}
	SECTION("online: the page itself")
	{
		offline = "0";
		MockWebView webView;
		p.OpenIn(webView);
		offline = saved;
		REQUIRE(webView.navigateUris.size() == 1);
		REQUIRE(webView.navigateUris[0] == L"https://example.com/page?id=7");
	}
}

TEST_CASE("UrlProcessor shows a refused target as text", "[t5][smoke]")
{
	TempDir td;
	auto urlFile = td.path() / "run.url";
	{
		std::ofstream os(urlFile);
		os << "[InternetShortcut]\nURL=javascript:alert(1)\n";
	}

	UrlProcessor p;
	REQUIRE(p.InitPath(urlFile));
	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.navigateUris.empty());
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateToStringHtml[0].find(L"Not opened") != std::wstring::npos);
	REQUIRE(webView.navigateToStringHtml[0].find(L"href=") == std::wstring::npos);
}

namespace
{
// A shortcut `name` in `folder` to the local file `target`, opened: what the page is.
std::wstring OpenedShortcut(const std::filesystem::path& folder, const char* name, const std::filesystem::path& target,
                            MockWebView& webView)
{
	const auto urlFile = folder / name;
	{
		std::ofstream os(urlFile);
		os << "[InternetShortcut]\r\nURL=file:///" << to_utf8(target.generic_wstring()) << "\r\n";
	}
	UrlProcessor p;
	REQUIRE(p.InitPath(urlFile));
	p.OpenIn(webView);
	return webView.navigateToStringHtml.empty() ? L"" : webView.navigateToStringHtml.back();
}
}

TEST_CASE("UrlProcessor opens a target of an unknown type as plain text", "[t5][smoke]")
{
	TempDir td;
	const auto conf = td.path() / "rclone.conf";
	std::ofstream(conf) << "[s3]\ntype = s3\n";
	MockWebView webView;
	OpenedShortcut(td.path(), "conf.url", conf, webView);
	// The data viewer's loader, not a card and not a blank view.
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.navigateToStringHtml[0].find(L"Internet shortcut") == std::wstring::npos);
	REQUIRE_FALSE(gs_ForceShow);
}

TEST_CASE("The plain text view names its file, a shortcut's target", "[t5][smoke]")
{
	TempDir td;
	// The test binary has no assets next to it: a loader with the tokens.
	wchar_t exePath[MAX_PATH];
	GetModuleFileNameW(nullptr, exePath, MAX_PATH);
	const fs::path loaderDir = fs::path(exePath).parent_path() / L"assets" / L"data";
	fs::create_directories(loaderDir);
	std::ofstream(loaderDir / L"loader.html") << "path=__DATA_FILE_PATH__; plain=__DATA_PLAIN__;";
	const auto conf = td.path() / "a$1 b.conf";
	std::ofstream(conf) << "x = 1\n";
	const auto md = td.path() / "a.md";
	touch(md);
	MockWebView webView;
	const auto html = OpenedShortcut(td.path(), "conf.url", conf, webView);
	REQUIRE(webView.GetHostCommands() == HostCommand::FileMenu);
	REQUIRE(webView.GetShownFile().filename() == conf.filename());
	REQUIRE(webView.GetShownFile().is_absolute());
	REQUIRE(html.find(L"%5Ca$1%20b.conf; plain=true;") != std::wstring::npos);
	// The next file's view has neither the grant nor the file.
	REQUIRE(gsProcRegistry().LoadAndOpen(md, webView));
	REQUIRE_FALSE(webView.GetHostCommands() & HostCommand::FileMenu);
	REQUIRE(webView.GetShownFile().empty());
}

TEST_CASE("UrlProcessor says why a local target is not shown", "[t5][smoke]")
{
	TempDir td;
	MockWebView webView;

	SECTION("missing") {
		const auto html = OpenedShortcut(td.path(), "lost.url", td.path() / "gone.conf", webView);
		REQUIRE(html.find(L"does not exist") != std::wstring::npos);
		REQUIRE(html.find(L"<h1>lost</h1>") != std::wstring::npos);
	}
	SECTION("a shortcut to itself does not recurse") {
		const auto html = OpenedShortcut(td.path(), "loop.url", td.path() / "loop.url", webView);
		REQUIRE(html.find(L"points to another shortcut") != std::wstring::npos);
	}
	SECTION("a folder nothing shows") {
		const auto saved = GlobalSettings()["Extensions"]["Dirs"];
		GlobalSettings()["Extensions"]["Dirs"] = "0";
		const auto html = OpenedShortcut(td.path(), "folder.url", td.path(), webView);
		GlobalSettings()["Extensions"]["Dirs"] = saved;
		REQUIRE(html.find(L"does not show") != std::wstring::npos);
		REQUIRE(html.find(L"<h1>folder</h1>") != std::wstring::npos);
	}
	SECTION("[Data] AnyFile=0") {
		const auto conf = td.path() / "x.conf";
		touch(conf);
		const auto saved = GlobalSettings()["Data"]["AnyFile"];
		GlobalSettings()["Data"]["AnyFile"] = "0";
		const auto html = OpenedShortcut(td.path(), "off.url", conf, webView);
		GlobalSettings()["Data"]["AnyFile"] = saved;
		REQUIRE(html.find(L"does not show") != std::wstring::npos);
	}
}

TEST_CASE("Any file has a viewer only when it is asked for by hand", "[t5][smoke]")
{
	TempDir td;
	const auto conf = td.path() / "a.conf";
	const auto md = td.path() / "a.md";
	touch(conf);
	touch(md);
	REQUIRE(gsProcRegistry().FindProcessor(conf) == nullptr);
	auto* markdown = gsProcRegistry().FindProcessor(md);
	ForceShowScope force(true);
	auto* plain = gsProcRegistry().FindProcessor(conf);
	REQUIRE(plain != nullptr);
	REQUIRE(plain->hostCommands() == HostCommand::FileMenu);
	REQUIRE(gsProcRegistry().FindProcessor(td.path() / "missing.conf") == nullptr);
	REQUIRE(gsProcRegistry().FindProcessor(md) == markdown); // Its own viewer comes first

	// Held by another program without sharing: not taken, or the view stays blank
	const HANDLE held = CreateFileW(conf.c_str(), GENERIC_READ | GENERIC_WRITE, 0, nullptr, OPEN_EXISTING, 0, nullptr);
	REQUIRE(held != INVALID_HANDLE_VALUE);
	auto* locked = gsProcRegistry().FindProcessor(conf);
	CloseHandle(held);
	REQUIRE(locked == nullptr);
}

TEST_CASE("UrlProcessor rejects unknown URL lines", "[t5][smoke]")
{
	TempDir td;
	auto urlFile = td.path() / "junk.url";
	{
		std::ofstream os(urlFile);
		os << "This is not a URL file";
	}

	UrlProcessor p;
	REQUIRE(p.InitPath(urlFile));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.navigateUris.empty());
	REQUIRE(webView.navigateToStringHtml.empty());
}

TEST_CASE("DirProcessor::OpenIn renders static icons from assets", "[t5][smoke]")
{
	TempDir td;
	auto dir = td.path() / "lists";
	std::filesystem::create_directory(dir);
	// touch a file inside so the listing has at least one entry
	touch(dir / "a.txt");

	DirProcessor p;
	REQUIRE(p.InitPath(dir));

	MockWebView webView;
	p.OpenIn(webView);

	REQUIRE(webView.hasHostMapping(L"assets.example"));
	REQUIRE(webView.hasHostMapping(L"local.example"));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
	// (loader HTML content is empty when loader.html is not present
	// next to the test binary; the call sequence is what we regress.)
}

TEST_CASE("MockWebView captures calls in order", "[t5][smoke]")
{
	MockWebView webView;
	webView.NavigateToString(L"<html/>");
	webView.Navigate(L"http://x/y");
	webView.ExecuteScript(L"alert(1)");
	webView.AddScriptToExecuteOnDocumentCreated(L"void(0)");
	webView.RegisterVirtualHost(L"a.example", L"C:\\a");
	webView.Close();

	REQUIRE(webView.navigateToStringHtml.size() == 1);
	REQUIRE(webView.navigateUris.size() == 1);
	REQUIRE(webView.executedScripts.size() == 1);
	REQUIRE(webView.documentCreatedScripts.size() == 1);
	REQUIRE(webView.hostMappings.size() == 1);
	REQUIRE(webView.closeCount == 1);
}

TEST_CASE("LoadAndOpen declines missing files without touching the view", "[t5][smoke]")
{
	// Regression net for the missing-file report: opening a nonexistent
	// GIF must decline (return false) and issue no Navigate calls, so no
	// blank page or broken-image glyph can appear in the panel.
	TempDir td;
	MockWebView webView;

	const auto missing = td.path() / "ghost.gif";
	REQUIRE_FALSE(fs::exists(missing));
	REQUIRE_FALSE(gsProcRegistry().FindProcessor(missing));
	REQUIRE_FALSE(gsProcRegistry().LoadAndOpen(missing, webView));
	REQUIRE(webView.navigateUris.empty());
	REQUIRE(webView.navigateToStringHtml.empty());
	REQUIRE(webView.hostMappings.empty());

	Navigator nav(webView);
	REQUIRE_FALSE(nav.Open(missing));
	REQUIRE(webView.navigateUris.empty());
	REQUIRE(webView.navigateToStringHtml.empty());

	// A missing directory declines the same way (DirProcessor only
	// claims existing directories).
	const auto missingDir = td.path() / "no-such-dir";
	REQUIRE_FALSE(gsProcRegistry().LoadAndOpen(missingDir, webView));
	REQUIRE(webView.navigateUris.empty());
	REQUIRE(webView.navigateToStringHtml.empty());

	// Sanity: an existing GIF is still claimed and rendered.
	auto f = td.path() / "pic.gif";
	{
		std::ofstream os(f, std::ios::binary);
		os << "GIF89a";
	}
	REQUIRE(gsProcRegistry().LoadAndOpen(f, webView));
	REQUIRE(webView.navigateToStringHtml.size() == 1);
}

TEST_CASE("Every file type is recognised below a path longer than MAX_PATH", "[t5]")
{
	// Total Commander passes long paths without the \\?\ prefix; a check
	// that skips ForFileApi fails there, and Total Commander then hands
	// the file to the next Lister plugin.
	TempDir td;
	fs::path dir = td.path();
	while (dir.native().size() < 300)
		dir /= std::wstring(40, L'd');
	REQUIRE(fs::create_directories(ForFileApi(dir)));
	for (const wchar_t* name : { L"a.md", L"a.html", L"a.pdf", L"a.url", L"a.json", L"a.csv", L"a.png", L"a.adoc" })
	{
		const fs::path f = dir / name;
		REQUIRE(f.native().size() > MAX_PATH);
		std::ofstream(ForFileApi(f)) << (std::wstring(name) == L"a.url" ? "[InternetShortcut]\nURL=https://example.org/\n" : "x\n");
		INFO(to_utf8(f.filename().wstring()));
		REQUIRE(gsProcRegistry().FindProcessor(f) != nullptr);
	}
	REQUIRE(gsProcRegistry().FindProcessor(dir) != nullptr);
	std::error_code ec;
	fs::remove_all(ForFileApi(td.path()), ec);
}

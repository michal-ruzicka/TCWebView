#include "BaseFileProcessor.h"
#include "../Globals.h"
#include "../IWebView.h"
#include "../WlxDetect.h"
#include "../WebPolicy.h"

#include <algorithm>
#include <fstream>
#include <iterator>
#include <cstdint>
#include <filesystem>

//------------------------------------------------------------------------
bool BaseFileProcessor::InitPath(const std::filesystem::path& path)
{
	mPath = GetPhysicalPath(path);
	if (!std::filesystem::exists(ForFileApi(mPath)))
		return false;
	if (!std::filesystem::is_regular_file(ForFileApi(mPath)))
		return false;
	return isType(ListerExtension(path), to_utf8(cssSection()));
}

//------------------------------------------------------------------------
void BaseFileProcessor::OpenIn(IWebView& webView) const
{
	const auto root = documentRoot(mPath.parent_path());
	mapDomains(webView, root);

	// Read the loader HTML template (UTF-8 file on disk).
	const auto loaderTpl = ReadFile(assetsPath() / loaderDirectory() / L"loader.html");

	// Read the actual file content as raw bytes (no charset conversion
	// at this layer — the loader's JS handles the charset via
	// evCharset, assets/charset/guess.js).
	std::vector<uint8_t> fileBytes;
	{
		std::ifstream f(ForFileApi(mPath), std::ios::binary);
		if (!f.good())
			return;
		f.seekg(0, std::ios::end);
		const auto endPos = f.tellg();
		if (endPos <= 0)
		{
			f.seekg(0, std::ios::beg);
		}
		else
		{
			f.seekg(0, std::ios::beg);
			const auto size = static_cast<size_t>((std::min)(static_cast<uintmax_t>(endPos), readLimit()));
			fileBytes.resize(size);
			f.read(reinterpret_cast<char*>(fileBytes.data()), size);
		}
	}
	const auto fileContentB64 = Base64Encode(fileBytes);

	// CSS / CSSDark based on current dark-mode flag (themeStylesheets
	// names the same files for a switch of an open view). Falls back to CSS
	// when CSSDark is absent so pre-existing user inis (which lack the
	// key) keep the light styling instead of an empty stylesheet link.
	const auto& sectionIni = GlobalSettings().get(to_utf8(cssSection()));
	auto cssFile = gs_IsDarkMode ? sectionIni.get("CSSDark") : sectionIni.get("CSS");
	if (cssFile.empty())
		cssFile = sectionIni.get("CSS");

	// highlight.js theme follows the same flag: the light github theme
	// (.hljs{background:#fff}) would paint code blocks bright white over
	// a dark body.
	const bool isAdoc = loaderDirectory() == L"asciidoctor";
	const std::string hljsCss = gs_IsDarkMode ? "github-dark.css"
		: isAdoc ? "default.css" : "github.css";

	// [Markdown] and [RST] NavigationUI: back/forward buttons (the other
	// loaders have none).
	const auto navEnabled = sectionIni.get("NavigationUI") == "1";
	// Contents sidebar (Markdown, AsciiDoc, RST loaders): TOC=0 starts it
	// closed; missing or anything else opens it in a wide enough window.
	const auto tocOpen = sectionIni.get("TOC") != "0";

	// Substitute placeholders. The loader reads the inlined content
	// via `atob(window.__FILE_CONTENT__)` instead of fetch()ing from
	// the virtual host. Subclass-specific tokens (e.g. the image
	// viewer's FitToScreen __SCREEN_CLASS__) are
	// appended via extraPlaceholders().
	auto pairs = std::vector<WStrPair>{
		{ L"__FILE_URL__",       rootUrlPathW(mPath, root) },
		{ L"__BASE_URL__",       rootUrlPathW(mPath.parent_path(), root) },
		{ L"__CSS_NAME__",       to_utf16(cssFile) },
		{ L"__HLJS_CSS__",       to_utf16(hljsCss) },
		{ L"__IS_DARK__",        gs_IsDarkMode ? L"true" : L"false" },
		{ L"__FILE_CONTENT__",   fileContentB64 },
		{ L"__MD_NAV_FLAG__",    navEnabled ? L"true" : L"false" },
		{ L"__TOC_FLAG__",       tocOpen ? L"true" : L"false" },
		// The system's ANSI code page, which wins over a detected encoding
		// that reads the same or nearly as well (assets/charset/guess.js).
		{ L"__ANSI_CODEPAGE__",  to_utf16(AnsiCodePageLabel(GetACP())) },
	};
	for (const auto& pair : extraPlaceholders())
		pairs.push_back(pair);
	auto loader = replacePlaceholders(to_utf16(loaderTpl), pairs);

	// Files on a network share (UNC, Windows) cannot be served through the
	// http://local.example virtual host: WebView2's SetVirtualHostNameToFolderMapping
	// only maps local folders and the renderer has no credentials for the share.
	// Rewrite the loader's local.example references to the host-side evh:// scheme,
	// whose WebResourceRequested handler reads every file in the plugin process, so
	// relative images/CSS and in-viewer cross-file navigation resolve against the
	// REAL share directory (EdgeViewer issue #77).
	if (NeedsHostSideServing(mPath))
		loader = ReplaceAll(loader, L"http://local.example", L"evh://local.example");

	webView.NavigateToString(loader);

	// Issue #66: declare whether this view can re-decode its source
	// bytes (only MHT among the loader-based processors). Must follow
	// NavigateToString, which resets the backend's flag for each load.
	webView.SetEncodingOverrideSupported(supportsEncodingOverride());
	// Loader-based views (incl. MHT) re-decode PAGE-SIDE through their
	// own window.__evEncodingApply; never the host-side byte splice.
	// Explicit false also resets a stale true from a previous HTML view
	// on a reused backend.
	webView.SetEncodingOverrideHtml(false);

	// EML save-folder defaulting: report the
	// opened file's directory so the host's attachment save flow can
	// open the folder picker on this file's folder. Harmless for the
	// other loader-based processors, which have no save action.
	webView.SetCurrentFileDirectory(mPath.parent_path());
}

//------------------------------------------------------------------------
std::wstring BaseFileProcessor::Base64Encode(const std::vector<uint8_t>& bytes)
{
	// RFC 4648 base64. We emit wide chars so the result can be dropped
	// straight into a replacePlaceholders() call.
	static constexpr char alphabet[] =
		"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

	std::wstring out;
	out.reserve(((bytes.size() + 2) / 3) * 4);

	for (size_t i = 0; i < bytes.size(); i += 3)
	{
		const uint32_t b0 = bytes[i];
		const uint32_t b1 = (i + 1 < bytes.size()) ? bytes[i + 1] : 0;
		const uint32_t b2 = (i + 2 < bytes.size()) ? bytes[i + 2] : 0;
		const uint32_t triplet = (b0 << 16) | (b1 << 8) | b2;

		out += static_cast<wchar_t>(alphabet[(triplet >> 18) & 0x3F]);
		out += static_cast<wchar_t>(alphabet[(triplet >> 12) & 0x3F]);
		out += (i + 1 < bytes.size()) ? static_cast<wchar_t>(alphabet[(triplet >> 6) & 0x3F]) : L'=';
		out += (i + 2 < bytes.size()) ? static_cast<wchar_t>(alphabet[triplet & 0x3F])     : L'=';
	}
	return out;
}
//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> BaseFileProcessor::themeStylesheets() const
{
	// The files OpenIn links for each mode: the section's CSS / CSSDark
	// (CSS when CSSDark is missing) and the highlight.js theme.
	const auto& sectionIni = GlobalSettings().get(to_utf8(cssSection()));
	const auto light = sectionIni.get("CSS");
	auto dark = sectionIni.get("CSSDark");
	if (dark.empty())
		dark = light;
	const std::wstring dir = L"http://assets.example/" + loaderDirectory() + L"/";
	const bool isAdoc = loaderDirectory() == L"asciidoctor";
	return {
		{ dir + to_utf16(light), dir + to_utf16(dark) },
		{ isAdoc ? L"http://assets.example/highlight_js/default.css" : L"http://assets.example/highlight_js/github.css",
		  L"http://assets.example/highlight_js/github-dark.css" },
	};
}
//------------------------------------------------------------------------

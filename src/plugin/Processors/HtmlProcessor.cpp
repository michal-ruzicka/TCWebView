#include "HtmlProcessor.h"
#include "../Globals.h"
#include <cctype>
#include <format>
#include <fstream>
#include <regex>
#include <vector>
#include <filesystem>

//------------------------------------------------------------------------
namespace
{
HtmlProcessor html;

// True when `ext` (e.g. ".xml") is listed in [Extensions] ForcedHtmlExt,
// so the processor routes the file through the scheme that serves it as
// text/html instead of the raw-mime local.example virtual host.
bool IsForcedHtmlExt(const std::filesystem::path& ext)
{
	return MatchesExtensionMask(ext, GlobalSettings()["Extensions"]["ForcedHtmlExt"]);
}
}
//------------------------------------------------------------------------
bool HtmlProcessor::InitPath(const std::filesystem::path& path)
{
	mPath = GetPhysicalPath(path);
	if (!std::filesystem::exists(ForFileApi(mPath)))
		return false;
	if (!std::filesystem::is_regular_file(ForFileApi(mPath)))
		return false;
	// An extension listed for both (XML in an older TCWebView.ini) goes
	// to the data viewer: processors register in no fixed order.
	if (isType(path.extension(), "Data"))
		return false;
	return isType(path.extension(), "HTML");
}
//------------------------------------------------------------------------
void HtmlProcessor::OpenIn(IWebView& webView) const
{
	if (!std::filesystem::exists(ForFileApi(mPath)) || !std::filesystem::is_regular_file(ForFileApi(mPath)))
		return;

	const auto root = documentRoot(mPath.parent_path());
	mapDomains(webView, root);

	// The default HTML render is a REAL navigation to the local.example
	// virtual host (mirroring OtherProcessor), so the engine fetches the
	// file's actual bytes and applies its own BOM / <meta charset> /
	// content sniffing — non-ASCII files (e.g. UTF-8) decode correctly
	// with no byte-mapping. The embedded (NavigateToString) path is
	// reserved for the encoding override / auto-detect re-decode, which
	// operate host-side over the pristine bytes cached below.

	// Cache the pristine bytes so the encoding override JS and host-side
	// re-decode can work from memory (SetRawFileBytes injects the
	// DocumentCreation script that exposes window.__evRawFileBytesB64;
	// it must be registered BEFORE navigation to survive into the load).
	std::vector<uint8_t> fileBytes;
	{
		std::ifstream f(ForFileApi(mPath), std::ios::binary);
		if (f.good())
		{
			f.seekg(0, std::ios::end);
			const auto endPos = f.tellg();
			if (endPos > 0)
			{
				f.seekg(0, std::ios::beg);
				const auto size = static_cast<size_t>(endPos);
				fileBytes.resize(size);
				f.read(reinterpret_cast<char*>(fileBytes.data()), size);
			}
		}
		else
		{
			return;
		}
	}

	if (!fileBytes.empty())
		webView.SetRawFileBytes(fileBytes);

	// A ForcedHtmlExt file (e.g. .xml) must still render as HTML. It is no
	// longer relocated; it is served in place with Content-Type: text/html.
	// The local.example virtual host would serve .xml as application/xml
	// and never raises WebResourceRequested, so forced files navigate
	// through the custom "evh://" scheme whose handler emits text/html.
	// Genuine .html/.htm keep the plain local.example URL.
	const bool forced = IsForcedHtmlExt(mPath.extension());
	// Files on a network share cannot use the local.example virtual host
	// (it cannot map UNC folders); route them through the host-side evh://
	// scheme whose handler reads the share in the plugin process, exactly
	// like a forced .xml/.xhtml file. Relative subresources then resolve
	// against the real share directory (EdgeViewer issue #77).
	const bool network = NeedsHostSideServing(mPath);
	const std::wstring scheme = (forced || network) ? L"evh://local.example/" : L"http://local.example/";

	// Retain the HTML file's base so the encoding-override / auto-detect
	// re-decode (embedded re-render) can resolve relative subresources
	// through the same host mapping (see IWebView::SetHtmlBaseHref).
	{
		auto dirUrl = rootUrlPath(mPath.parent_path(), root);
		std::string base = to_utf8(scheme) + dirUrl;
		if (!base.empty() && base.back() != '/')
			base += '/';
		webView.SetHtmlBaseHref(base);
	}

	auto urlNoHost = rootUrlPath(mPath, root);
	auto urlFull = to_utf16(urlNoHost);
	std::wstring nav = scheme + urlFull;
	webView.Navigate(nav.c_str());

	// Issue #66: HTML views can re-decode their source bytes. Must
	// follow Navigate, which resets the backend's flag for each load.
	webView.SetEncodingOverrideSupported(supportsEncodingOverride());
	// HTML re-decodes HOST-SIDE (byte splice in ApplyCharsetOverride),
	// unlike the loader-based MHT path which stays page-side.
	webView.SetEncodingOverrideHtml(true);
}

//------------------------------------------------------------------------

//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> HtmlProcessor::themeStylesheets() const
{
	return { htmlStylesheets() };
}
//------------------------------------------------------------------------
ProcessorInterface::WStrPair HtmlProcessor::htmlStylesheets()
{
	const auto& htmlIni = GlobalSettings().get("HTML");
	const auto light = htmlIni.get("CSS");
	auto dark = htmlIni.get("CSSDark");
	if (dark.empty())
		dark = light;
	const std::wstring dir = L"http://assets.example/html/";
	return { dir + to_utf16(light), dir + to_utf16(dark) };
}
//------------------------------------------------------------------------

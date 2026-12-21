#include "UrlProcessor.h"
#include "../Globals.h"
#include "ProcessorRegistry.h"
#include "../WebPolicy.h"
#include "../ShortcutCard.h"
#include <iterator>
#include <regex>
#include <sstream>
#include <filesystem>
//------------------------------------------------------------------------
namespace { UrlProcessor url; }
//------------------------------------------------------------------------
bool UrlProcessor::InitPath(const std::filesystem::path& path)
{
	mPath = GetPhysicalPath(path);
	if (!std::filesystem::exists(ForFileApi(mPath)))
		return false;
	if (!std::filesystem::is_regular_file(ForFileApi(mPath)))
		return false;
	return isType(path.extension(), "URL");
}
//------------------------------------------------------------------------
// The card shown instead of a target that is not loaded (ShortcutCard.h).
std::wstring UrlProcessor::cardPage(const std::string& fileText, const std::string& url, bool offline) const
{
	return to_utf16(ShortcutCardHtml(to_utf8(mPath.stem().wstring()), fileText, url,
		offline ? ShortcutCardReason::Offline : ShortcutCardReason::Refused, gs_IsDarkMode));
}
//------------------------------------------------------------------------
void UrlProcessor::OpenIn(IWebView& webView) const
{ 
	if (!std::filesystem::exists(ForFileApi(mPath)) || !std::filesystem::is_regular_file(ForFileApi(mPath)))
		return;
	std::ifstream file(ForFileApi(mPath), std::ios::binary);
	if (!file.good())
		return;
	// A shortcut is a few lines; anything past 64 KiB is not shown.
	std::string text;
	text.resize(64 * 1024);
	file.read(text.data(), static_cast<std::streamsize>(text.size()));
	text.resize(static_cast<size_t>(file.gcount()));
	if (text.starts_with("\xEF\xBB\xBF"))
		text.erase(0, 3);

	std::istringstream lines(text);
	for(std::string line; std::getline(lines, line); )
		if (line.starts_with("URL="))
		{
			auto url = line.substr(4);
			// Strip trailing \r (Windows-style \r\n line endings in
			// .url files — std::getline strips \n but leaves \r).
			while (!url.empty() && url.back() == '\r')
				url.pop_back();

			// The target comes from a possibly downloaded file and is opened
			// on selection: follow local files and web pages only
			// (ClassifyShortcutUrl), never a network path or another scheme.
			std::string localPath;
			switch (ClassifyShortcutUrl(url, localPath))
			{
			case ShortcutTarget::LocalFile:
				gsProcRegistry().LoadAndOpen(std::filesystem::path(to_utf16(localPath)), webView);
				break;
			case ShortcutTarget::Web:
				// Offline mode would cancel the navigation and leave a
				// blank view: say so, and show the address instead.
				if (to_int(GlobalSettings()["WebView"]["OfflineMode"]))
				{
					webView.NavigateToString(cardPage(text, url, true));
					break;
				}
				mapDomains(webView, documentRoot(mPath.parent_path()));
				webView.Navigate(to_utf16(url).c_str());
				break;
			case ShortcutTarget::Refused:
				webView.NavigateToString(cardPage(text, url, false));
				break;
			}

			return;
		}
}
//------------------------------------------------------------------------

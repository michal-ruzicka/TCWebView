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
std::wstring UrlProcessor::cardPage(const std::string& fileText, const std::string& url, ShortcutCardReason reason) const
{
	return to_utf16(ShortcutCardHtml(to_utf8(mPath.stem().wstring()), fileText, url, reason, gs_IsDarkMode));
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
			{
				const std::filesystem::path target(to_utf16(localPath));
				// Looking for its viewer asks every processor, this one too:
				// it then holds the target's path. The shortcut's, for a card.
				const auto shortcut = mPath;
				std::error_code ec;
				auto reason = ShortcutCardReason::NoViewer;
				if (!std::filesystem::exists(ForFileApi(target), ec))
					reason = ShortcutCardReason::Missing;
				// Never followed: two shortcuts leading to each other (or one
				// to itself) would recurse until the stack is used up.
				else if (isType(target.extension(), "URL"))
					reason = ShortcutCardReason::Shortcut;
				else
				{
					// The shortcut asks for this very file: one of a type no
					// viewer knows is shown as plain text or hex.
					ForceShowScope force(true);
					if (gsProcRegistry().LoadAndOpen(target, webView))
						break;
				}
				webView.NavigateToString(to_utf16(ShortcutCardHtml(to_utf8(shortcut.stem().wstring()), text, url,
				                                                   reason, gs_IsDarkMode)));
				break;
			}
			case ShortcutTarget::Web:
				// Offline mode would cancel the navigation and leave a
				// blank view: say so, and show the address instead.
				if (to_int(GlobalSettings()["WebView"]["OfflineMode"]))
				{
					webView.NavigateToString(cardPage(text, url, ShortcutCardReason::Offline));
					break;
				}
				mapDomains(webView, documentRoot(mPath.parent_path()));
				webView.Navigate(to_utf16(url).c_str());
				break;
			case ShortcutTarget::Refused:
				webView.NavigateToString(cardPage(text, url, ShortcutCardReason::Refused));
				break;
			}

			return;
		}
}
//------------------------------------------------------------------------

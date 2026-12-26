#pragma once

#include <filesystem>

#include "ProcessorInterface.h"
#include "../ShortcutCard.h"

// URL shortcut: a text file containing a line like
// URL=https://my-website.com/document.html
// 
// Find the URL target, then:
// - open it as a local file if it is a file: URL naming a local path: in the
//   viewer of its type, or as plain text or hex (PlainProcessor)
// - navigate to it if it is an http/https URL, unless OfflineMode is on
// - otherwise show a card with the target and the shortcut's details
//   (ShortcutCard.h, ClassifyShortcutUrl)
//------------------------------------------------------------------------
class UrlProcessor : public ProcessorInterface
{
public:
	virtual bool InitPath(const std::filesystem::path& path);
	virtual void OpenIn(IWebView& webView) const;

private:
	std::wstring cardPage(const std::string& fileText, const std::string& url, ShortcutCardReason reason) const;
	std::filesystem::path mPath;
};
//------------------------------------------------------------------------

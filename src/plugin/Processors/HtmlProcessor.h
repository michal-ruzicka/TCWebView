#pragma once

#include <filesystem>

#include "ProcessorInterface.h"
#include <string>

// HTML file:
// navigate to the specified location in the browser
//------------------------------------------------------------------------
class HtmlProcessor : public ProcessorInterface
{
public:
	virtual bool InitPath(const std::filesystem::path& path);
	virtual void OpenIn(IWebView& webView) const;
	virtual bool supportsEncodingOverride() const override { return true; }
	std::vector<WStrPair> themeStylesheets() const override;
	// The [HTML] CSS and CSSDark URLs (CSS when CSSDark is missing) linked
	// into pages of local files (AddApplyStyleScript).
	static WStrPair htmlStylesheets();

private:
	std::filesystem::path mPath;
};
//------------------------------------------------------------------------

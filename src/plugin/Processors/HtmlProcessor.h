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
	bool InitPath(const std::filesystem::path& path) override;
	void OpenIn(IWebView& webView) const override;
	bool supportsEncodingOverride() const override { return true; }
	std::vector<WStrPair> themeStylesheets() const override;
	// The [HTML] CSS and CSSDark URLs (CSS when CSSDark is missing) linked
	// into pages of local files (AddApplyStyleScript).
	static WStrPair htmlStylesheets();

private:
	std::filesystem::path mPath;
};
//------------------------------------------------------------------------

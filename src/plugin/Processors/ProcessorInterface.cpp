#include "ProcessorInterface.h"
#include "ProcessorRegistry.h"
#include "../Globals.h"
#include "../WlxDetect.h"
#include "../WebPolicy.h"
#include <regex>
#include <string>
#include <cctype>
#include <algorithm>

//------------------------------------------------------------------------
ProcessorInterface::ProcessorInterface()
{
	gsProcRegistry().Add(this);
}
//------------------------------------------------------------------------
ProcessorInterface::~ProcessorInterface()
{
	gsProcRegistry().Remove(this);
}
//------------------------------------------------------------------------
bool ProcessorInterface::isType(const std::filesystem::path& ext, const std::string& type) const
{
	std::string list = ExtensionList(GlobalSettings(), type);
	if (gs_ForceShow)
		list += "," + ExtensionList(SampleSettings(), type);
	// An extension without a dot ("file.") or none at all never matches.
	// to_utf8, not string(): that converts to the ANSI code page and
	// throws for an extension it cannot represent.
	const std::string dotted = to_utf8(ext.wstring());
	if (dotted.size() < 2)
		return false;
	return ExtensionInList(list, dotted);
}
//------------------------------------------------------------------------
std::wstring ProcessorInterface::urlPathW(const std::filesystem::path& path) const
{
	std::wstring pathWithSlashes = path.wstring();
	std::replace(pathWithSlashes.begin(), pathWithSlashes.end(), L'\\', L'/');	// prevent escaping
	return PercentEncodeUrlPath(to_utf8(pathWithSlashes));
}
//------------------------------------------------------------------------
std::wstring ProcessorInterface::replacePlaceholders(const std::wstring& tpl, const std::vector<WStrPair>& pairs) const
{
	auto result = tpl;
	for (const auto& pair : pairs)
		result = std::regex_replace(result, std::wregex(pair.first), ReplaceAll(pair.second, L"$", L"$$"));
	return result;
}
//------------------------------------------------------------------------
std::string ProcessorInterface::urlPath(const std::filesystem::path& path) const
{
	return to_utf8(urlPathW(path));
}
//------------------------------------------------------------------------
std::filesystem::path ProcessorInterface::assetsPath() const
{
	return std::filesystem::path(GetModulePath()) / L"assets";
}
//------------------------------------------------------------------------
std::filesystem::path ProcessorInterface::documentRoot(const std::filesystem::path& folder) const
{
	std::string mode = GlobalSettings()["WebView"]["DocumentRoot"];
	std::transform(mode.begin(), mode.end(), mode.begin(),
		[](unsigned char c) { return static_cast<char>(std::tolower(c)); });
	if (mode == "drive")
		return folder.root_path();
	return folder;
}
//------------------------------------------------------------------------
std::wstring ProcessorInterface::rootUrlPathW(const std::filesystem::path& path, const std::filesystem::path& root) const
{
	const auto rel = path.lexically_relative(root);
	if (rel.empty() || rel == L".")
		return L".";
	return urlPathW(rel);
}
//------------------------------------------------------------------------
std::string ProcessorInterface::rootUrlPath(const std::filesystem::path& path, const std::filesystem::path& root) const
{
	return to_utf8(rootUrlPathW(path, root));
}
//------------------------------------------------------------------------
void ProcessorInterface::mapDomains(IWebView& webView, const std::filesystem::path& rootPath) const
{
	webView.RegisterVirtualHost(L"assets.example", assetsPath());
	webView.RegisterVirtualHost(L"local.example", rootPath);
}
//------------------------------------------------------------------------

#include "PlainProcessor.h"
#include "ProcessorRegistry.h"
#include "../Globals.h"
#include "../WebPolicy.h"
#include <fstream>
//------------------------------------------------------------------------
namespace { PlainProcessor plain; }
//------------------------------------------------------------------------
PlainProcessor::PlainProcessor()
{
	gsProcRegistry().SetFallback(this);
}
//------------------------------------------------------------------------
bool PlainProcessor::InitPath(const std::filesystem::path& path)
{
	if (!gs_ForceShow || GlobalSettings().get("Data").get("AnyFile") == "0")
		return false;
	mPath = GetPhysicalPath(path);
	std::error_code ec;
	if (!std::filesystem::is_regular_file(ForFileApi(mPath), ec) || ec)
		return false;
	// One that cannot be read (locked, no permission) is not taken: the
	// view would stay blank.
	return std::ifstream(ForFileApi(mPath), std::ios::binary).good();
}
//------------------------------------------------------------------------
void PlainProcessor::OpenIn(IWebView& webView) const
{
	webView.SetShownFile(mPath);
	DataProcessor::OpenIn(webView);
}
//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> PlainProcessor::extraPlaceholders() const
{
	std::error_code ec;
	const auto size = std::filesystem::file_size(ForFileApi(mPath), ec);
	auto pairs = DataProcessor::extraPlaceholders();
	for (auto& [token, value] : pairs)
	{
		if (token == L"__DATA_PLAIN__")
			value = L"true";
		else if (token == L"__DATA_FILE_SIZE__")
			value = std::to_wstring(ec ? 0 : size);
		else if (token == L"__DATA_FILE_PATH__")
			value = PercentEncodeUrlPath(to_utf8(mPath.wstring()));
	}
	return pairs;
}
//------------------------------------------------------------------------

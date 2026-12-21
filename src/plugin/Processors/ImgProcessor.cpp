#include "ImgProcessor.h"
#include "../Globals.h"
#include "../WebPolicy.h"
#include <filesystem>
#include <fstream>
//------------------------------------------------------------------------
namespace { ImgProcessor img; }
//------------------------------------------------------------------------
bool ImgProcessor::InitPath(const std::filesystem::path& path)
{
	mPath = GetPhysicalPath(path);
	if (!std::filesystem::exists(ForFileApi(mPath)))
		return false;
	if (!std::filesystem::is_regular_file(ForFileApi(mPath)))
		return false;
	return isType(path.extension(), to_utf8(cssSection()));
}
//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> ImgProcessor::extraPlaceholders() const
{
	// FitToScreen gives the loader's initial class (ImageFitClass); F
	// then switches between actual size and filling the window.
	auto fit = ImageFitClass(GlobalSettings().get("Images").get("FitToScreen"));

	// An SVG without a size of its own has no 1:1: it fits the window.
	std::string ext = to_utf8(mPath.extension().wstring());
	for (auto& c : ext)
		c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
	if (ext == ".svg")
	{
		std::string head(64 * 1024, '\0');
		std::ifstream f(ForFileApi(mPath), std::ios::binary);
		f.read(head.data(), static_cast<std::streamsize>(head.size()));
		head.resize(static_cast<size_t>(f.gcount()));
		if (!SvgHasIntrinsicSize(head))
			fit = "fit-window";
	}
	return {
		{L"__SCREEN_CLASS__", to_utf16(fit)},
	};
}
//------------------------------------------------------------------------
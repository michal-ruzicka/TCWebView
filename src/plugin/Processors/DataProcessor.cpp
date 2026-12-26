#include "DataProcessor.h"
#include "../Globals.h"
#include "../WebPolicy.h"
//------------------------------------------------------------------------
namespace { DataProcessor data; }
//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> DataProcessor::extraPlaceholders() const
{
	return {
		{ L"__DATA_FONT_SIZE__", std::to_wstring(DataFontSize(GlobalSettings().get("Data").get("FontSize"))) },
		{ L"__DATA_VIEW_CLASSES__", to_utf16(DataViewClasses(GlobalSettings().get("Data").get("IndentGuides"),
		                                                     GlobalSettings().get("Data").get("ShowWhitespace"),
		                                                     gs_WrapText)) },
		// Set by PlainProcessor only.
		{ L"__DATA_PLAIN__", L"false" },
		{ L"__DATA_FILE_SIZE__", L"0" },
		{ L"__DATA_FILE_PATH__", L"" },
	};
}
//------------------------------------------------------------------------

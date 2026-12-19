#include "CsvProcessor.h"
#include "../Globals.h"
#include "../WebPolicy.h"
#include <windows.h>
//------------------------------------------------------------------------
namespace { CsvProcessor csv; }
//------------------------------------------------------------------------
std::vector<ProcessorInterface::WStrPair> CsvProcessor::extraPlaceholders() const
{
	const auto& ini = GlobalSettings().get("CSV");
	return {
		{ L"__CSV_ENCODING__",  to_utf16(CsvLoaderSetting("Encoding", ini.get("Encoding"))) },
		{ L"__CSV_DELIMITER__", to_utf16(CsvLoaderSetting("Delimiter", ini.get("Delimiter"))) },
		{ L"__CSV_HEADER__",    to_utf16(CsvLoaderSetting("Header", ini.get("Header"))) },
		{ L"__CSV_ANSI__",      to_utf16(AnsiCodePageLabel(GetACP())) },
	};
}
//------------------------------------------------------------------------

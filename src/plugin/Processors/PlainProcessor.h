#pragma once

#include "DataProcessor.h"

// Any other file, as plain text or, when it is not text, as hex: shown by
// the data viewer's page without highlighting (evPretty.formatPlain). Only
// for a file asked for although no viewer knows its type: the plugin was
// picked for it by hand (lcp_forceshow), or an internet shortcut leads to
// it. ProcessorRegistry asks it after all others. [Data] AnyFile=0 turns it
// off. Of a large file only the start is read and shown, with a note.
//------------------------------------------------------------------------
class PlainProcessor : public DataProcessor
{
public:
	PlainProcessor();
	bool InitPath(const std::filesystem::path& path) override;

	// The same for text and hex. The page needs about a second for this much (measured: 4 MB
	// 0.9 s as text, 1.4 s as hex; 8 MB 1.9 s and 2.4 s; 16 MB over 5 s).
	static constexpr uintmax_t kReadLimit = 4 * 1024 * 1024;

private:
	std::vector<WStrPair> extraPlaceholders() const override;
	uintmax_t readLimit() const override { return kReadLimit; }
};
//------------------------------------------------------------------------

#pragma once

#include "BaseFileProcessor.h"

// JSON, YAML, XML and diffs ([Extensions] Data): shown as indented or
// as-written, highlighted source by src/assets/data/loader.html. The loader only formats
// text, so it gets no host commands.
//------------------------------------------------------------------------
class DataProcessor : public BaseFileProcessor
{
protected:
	const std::wstring& cssSection() const override
	{
		static const std::wstring s = L"Data";
		return s;
	}
	const std::wstring& loaderDirectory() const override
	{
		static const std::wstring s = L"data";
		return s;
	}
	// [Data] FontSize, reduced to a number of pixels (DataFontSize).
	std::vector<WStrPair> extraPlaceholders() const override;
};
//------------------------------------------------------------------------

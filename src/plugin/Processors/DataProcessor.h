#pragma once

#include "BaseFileProcessor.h"

// JSON, YAML and XML ([Extensions] Data): shown as indented, highlighted
// source by Resources/assets/data/loader.html. The loader only formats
// text, so it gets no host commands.
//------------------------------------------------------------------------
class DataProcessor : public BaseFileProcessor
{
private:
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

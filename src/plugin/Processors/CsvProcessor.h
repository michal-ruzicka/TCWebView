#pragma once

#include "BaseFileProcessor.h"

// CSV and TSV ([Extensions] CSV): a sortable table built by
// src/assets/csv/loader.html. The loader only reads the inlined
// file, so it gets no host commands.
//------------------------------------------------------------------------
class CsvProcessor : public BaseFileProcessor
{
private:
	const std::wstring& cssSection() const override
	{
		static const std::wstring s = L"CSV";
		return s;
	}
	const std::wstring& loaderDirectory() const override
	{
		static const std::wstring s = L"csv";
		return s;
	}
	// [CSV] Encoding, Delimiter and Header, reduced to values that are safe
	// inside the loader's JavaScript string literals (CsvLoaderSetting).
	std::vector<WStrPair> extraPlaceholders() const override;
};
//------------------------------------------------------------------------

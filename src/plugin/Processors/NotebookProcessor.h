#pragma once

#include "BaseFileProcessor.h"

// Jupyter notebooks ([Extensions] Notebook): cells rendered by
// src/assets/notebook/loader.html - Markdown, highlighted code and
// the outputs saved with it. The loader only reads the inlined file, so
// it gets no host commands; nothing in a notebook is ever run.
//------------------------------------------------------------------------
class NotebookProcessor : public BaseFileProcessor
{
private:
	const std::wstring& cssSection() const override
	{
		static const std::wstring s = L"Notebook";
		return s;
	}
	const std::wstring& loaderDirectory() const override
	{
		static const std::wstring s = L"notebook";
		return s;
	}
};
//------------------------------------------------------------------------

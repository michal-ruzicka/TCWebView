#include "ProcessorRegistry.h"
#include "../Globals.h"
//------------------------------------------------------------------------
ProcessorRegistry& gsProcRegistry()
{
	static ProcessorRegistry registry;
	return registry;
}
//------------------------------------------------------------------------
void ProcessorRegistry::Add(ProcessorInterface* processor)
{
	mRegistry.push_back(processor);
}
//------------------------------------------------------------------------
void ProcessorRegistry::Remove(ProcessorInterface* processor)
{
	std::erase(mRegistry, processor);
	if (mFallback == processor)
		mFallback = nullptr;
}
//------------------------------------------------------------------------
void ProcessorRegistry::SetFallback(ProcessorInterface* processor)
{
	std::erase(mRegistry, processor);	// its constructor registered it
	mFallback = processor;
}
//------------------------------------------------------------------------
bool ProcessorRegistry::LoadAndOpen(const std::filesystem::path& path, IWebView& webView) const
{
	const auto p = FindProcessor(path);
	if (p == nullptr)
		return false;
	// Grants follow the processor that opens the view, never the previous one.
	webView.SetHostCommands(p->hostCommands());
	webView.SetShownFile({});
	p->OpenIn(webView);
	return true;
}
//------------------------------------------------------------------------
ProcessorInterface* ProcessorRegistry::FindProcessor(const std::filesystem::path& path) const
{
	for (const auto& p : mRegistry)
		if (p->InitPath(path))
			return p;
	if (gs_ForceShow && mFallback && mFallback->InitPath(path))
		return mFallback;
	return nullptr;
}
//------------------------------------------------------------------------

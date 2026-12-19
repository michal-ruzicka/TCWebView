#include "Globals.h"
#include "Navigator.h"
#include "Processors/ProcessorRegistry.h"
#include "WebLister.h"
#include "WlxDetect.h"
#include "WebPolicy.h"

#include <string>
#include <cstdio>
#include <cstring>
#include <cstdint>
#include <format>
#include <map>
#include <memory>
#include <filesystem>

#include "WebView/WebViewFactory.h"

#include <windows.h>
#include <tchar.h>
#include <fstream>
#include <regex>

//------------------------------------------------------------------------
ListDefaultParamStruct gs_Config;
//------------------------------------------------------------------------

BOOL APIENTRY DllMain(HINSTANCE hinst, unsigned long reason, void* lpReserved)
{
	if (reason == DLL_PROCESS_ATTACH)
	{
		gs_PluginInstance = hinst;
		WebLister::RegisterClass(hinst);
	}
	else if (reason == DLL_PROCESS_DETACH)
	{
		// Copies of viewed documents (network shares, large pages) never
		// outlive the session, whatever CleanupOnExit says.
		RemoveTempFiles();
		// Best effort: the browser processes are often still exiting now
		// and keep the profile locked; it is then removed before the
		// next session's first view (QueueConfigureWebView2).
		if (CleanupOnExitEnabled(GlobalSettings()["WebView"]["CleanupOnExit"]))
			RemoveBrowserProfile(BrowserUserDataFolder(
				ExpandEnv(to_utf16(GlobalSettings()["WebView"]["UserDir"])), GetModulePath()));
	}

	return TRUE;
}
//------------------------------------------------------------------------
// Returns the IWebView* registered for a lister handle, or nullptr if
// the lister has been closed (its entry already erased from gs_Views).
// TC's WLX callbacks fire on the
// same thread that owns the lister — we can call Navigator directly
// without the WM_COPYDATA indirection.
static IWebView* FindBackend(void* ListWin)
{
	auto it = gs_Views.find(ListWin);
	return it != gs_Views.end() ? it->second.get() : nullptr;
}
//------------------------------------------------------------------------
//------------------------------------------------------------------------
// TOTAL COMMANDER FUNCTIONS
//------------------------------------------------------------------------
// The processor of the file each lister window shows and whether it is
// shown in dark mode: when Total Commander switches between dark and
// normal mode, ListSendCommand exchanges the page's stylesheets for the
// processor's other ones. Per window: TC tells each lister in turn, and
// gs_IsDarkMode changes with the first one.
struct ListerView
{
	const ProcessorInterface* processor = nullptr;
	bool dark = false;
};
static std::map<HWND, ListerView> gs_ListerViews;
//------------------------------------------------------------------------
// The processor for a file Total Commander loads. The sample ini's
// extensions count only when the user picked the plugin by hand
// (lcp_forceshow) and their own TCWebView.ini gives the file to no
// viewer, so a type they assigned keeps its viewer. usedSample tells the
// caller to look again the same way (ForceShowScope) when it navigates.
static ProcessorInterface* FindForLoad(const wchar_t* file, int showFlags, bool& usedSample)
{
	usedSample = false;
	if (auto* p = gsProcRegistry().FindProcessor(file))
		return p;
	if (!(showFlags & lcp_forceshow))
		return nullptr;
	ForceShowScope force(true);
	auto* p = gsProcRegistry().FindProcessor(file);
	usedSample = p != nullptr;
	return p;
}
//------------------------------------------------------------------------
HWND __stdcall ListLoadW(HWND ParentWin, const wchar_t* FileToLoad, int ShowFlags)
{
	if (!FileToLoad || !FileToLoad[0])
		return nullptr;

	std::error_code ec;
	if (!std::filesystem::exists(ForFileApi(FileToLoad), ec) || ec)
		return nullptr;

	bool forceShow = false;
	ProcessorInterface* processor = FindForLoad(FileToLoad, ShowFlags, forceShow);

	if (!processor)
		return nullptr;

	gs_IsDarkMode = ShowFlags & lcp_darkmode;
	gs_WrapText = ShowFlags & lcp_wraptext;
	HWND hWnd = CreateWindowExA(0, EDGE_LISTER_CLASS, nullptr, WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN,
								0, 0, 0, 0, ParentWin, nullptr, gs_PluginInstance, nullptr);

	if (!hWnd)
		return nullptr;

	// Quick-view detection (no ShowFlags bit exists for this): a WS_CHILD
	// ParentWin means the embedded Ctrl+Q panel, a top-level ParentWin means
	// the standalone F3 lister. Recorded synchronously so the async WebView2
	// callback below sees it; per-view so mixed F3 + quick-view windows
	// coexist.
	gs_QuickView[hWnd] = ParentWin != nullptr && (GetWindowLong(ParentWin, GWL_STYLE) & WS_CHILD) != 0;

	// Queue WebView2 init. The synchronous return is whether the call was
	// queued; the async callback either populates gs_Views[hWnd] on
	// success or DestroyWindow(hWnd) on failure. Either way we return
	// the HWND to TC.
	HRESULT hr = CreateWebView(hWnd, FileToLoad, processor, forceShow);
	if (FAILED(hr))
	{
		if (to_int(GlobalSettings()["WebView"]["ShowErrorBoxes"]))
		{
			wchar_t fullMsg[1024];
			swprintf_s(fullMsg,
				L"WebView2 setup could not be queued. HRESULT: 0x%08lX.",
				static_cast<unsigned long>(hr));
			MessageBoxW(hWnd, fullMsg, L"TCWebView: cannot create WebView2", MB_ICONERROR);
		}
		DestroyWindow(hWnd);
		gs_QuickView.erase(hWnd);
		return nullptr;
	}

	gs_ListerViews[hWnd] = { processor, gs_IsDarkMode };
	return hWnd;
}
//------------------------------------------------------------------------
HWND __stdcall ListLoad(HWND ParentWin, const char* FileToLoad, int ShowFlags)
{
	if (!FileToLoad || !FileToLoad[0])
		return nullptr;
	return ListLoadW(ParentWin, to_utf16(FileToLoad).c_str(), ShowFlags);
}
//------------------------------------------------------------------------
int __stdcall ListLoadNextW(HWND ParentWin, HWND ListWin, const wchar_t* FileToLoad, int ShowFlags)
{
	if (!FileToLoad || !FileToLoad[0])
		return LISTPLUGIN_ERROR;

	std::error_code ec;
	if (!std::filesystem::exists(ForFileApi(FileToLoad), ec) || ec)
		return LISTPLUGIN_ERROR;

	bool usedSample = false;
	const ProcessorInterface* processor = FindForLoad(FileToLoad, ShowFlags, usedSample);
	if (!processor)
		return LISTPLUGIN_ERROR;
	// The navigation below picks the processor again.
	ForceShowScope force(usedSample);

	gs_IsDarkMode = ShowFlags & lcp_darkmode;
	gs_WrapText = ShowFlags & lcp_wraptext;
	gs_QuickView[ListWin] = ParentWin != nullptr && (GetWindowLong(ParentWin, GWL_STYLE) & WS_CHILD) != 0;
	gs_ListerViews[ListWin] = { processor, gs_IsDarkMode };
	if (IWebView* webView = FindBackend(ListWin))
	{
		// The next file is built for ShowFlags' mode; pages that follow the
		// colour scheme (HTML's [HTML] CSS / CSSDark) must agree with it.
		webView->SetPreferredDarkMode(gs_IsDarkMode);
		return Navigator(*webView).Open(FileToLoad) ? LISTPLUGIN_OK : LISTPLUGIN_ERROR;
	}
	// Falls through silently if the lister has been closed — TC may
	// re-invoke ListLoadNextW after ListCloseWindow during teardown.
	return LISTPLUGIN_OK;
}
//------------------------------------------------------------------------
int __stdcall ListLoadNext(HWND ParentWin, HWND ListWin, const char* FileToLoad, int ShowFlags)
{
	if (!FileToLoad || !FileToLoad[0])
		return LISTPLUGIN_ERROR;
	return ListLoadNextW(ParentWin, ListWin, to_utf16(FileToLoad).c_str(), ShowFlags);
}
//------------------------------------------------------------------------
void __stdcall ListCloseWindow(HWND ListWin)
{
	if (gs_Views.find(ListWin) != gs_Views.end())
	{
		gs_Views[ListWin]->Close();
		gs_Views.erase(ListWin);
	}
	gs_QuickView.erase(ListWin);
	gs_ListerViews.erase(ListWin);
	PostMessage(ListWin, WM_CLOSE, 0, 0);
}
//------------------------------------------------------------------------
void __stdcall ListGetDetectString(char* DetectString, int maxlen)
{
	// called after ListSetDefaultParams(), so the ini file should be OK
	// strcpy_s would abort on overflow; copy whole extension tokens and
	// surface omitted ones instead of truncating mid-extension.
	if (maxlen <= 0)
		return;
	// MULTIMEDIA: without it Total Commander shows images (ICO, PNG, ...)
	// in its own viewer and never asks the plugin (WLX SDK,
	// ListGetDetectString); an ICO it cannot draw stays blank. With it the
	// plugin comes first for every listed type, so only the images of
	// [Images] InsteadOfTC are listed: the rest stay with Total Commander.
	const auto str = BuildDetectString(GlobalSettings());
	if (!CopyMultimediaDetectString(str, DetectString, maxlen))
	{
		MessageBoxA(nullptr,
			"Some file extensions were omitted from the Total Commander "
			"detect string because it exceeds the maximum allowed length. "
			"Trim the [Extensions] section in TCWebView.ini to restore them.",
			"TCWebView: detect string truncated", MB_ICONWARNING);
	}
}
//------------------------------------------------------------------------
int __stdcall ListSearchTextW(HWND ListWin, const wchar_t* SearchString, int SearchParameter)
{
	// A null search string (TC resets/cancels the search) means nothing
	// to find. Bail before std::format: formatting a null wchar_t*
	// throws format_error, which would cross the DLL boundary and
	// terminate the host process.
	if (!SearchString || !SearchString[0])
		return LISTPLUGIN_OK;
	// Search parameters arrive after the search string; pack them
	// the same way the loader expects (parameter, then pattern).
	std::wstring toSend = std::format(L"{} {}", SearchParameter, SearchString);
	if (IWebView* webView = FindBackend(ListWin))
	{
		// Inline the parse: the old WM_COPYDATA path produced
		// `toSend` and handed it to Navigator::Search which then
		// re-parsed. Doing the parse here avoids the round-trip.
		size_t i = toSend.find_first_of(L' ');
		int params = std::stoi(toSend.substr(0, i));
		std::wstring pattern = toSend.substr(i + 1);
		Navigator(*webView).Search(pattern, params);
	}
	return LISTPLUGIN_OK;
}
//------------------------------------------------------------------------
int __stdcall ListSearchText(HWND ListWin, const char* SearchString, int SearchParameter)
{
	if (!SearchString || !SearchString[0])
		return LISTPLUGIN_OK;
	return ListSearchTextW(ListWin, to_utf16(SearchString).c_str(), SearchParameter);
}
//------------------------------------------------------------------------
int __stdcall ListPrintW(HWND ListWin, const wchar_t* FileToPrint, const wchar_t* DefPrinter, int PrintFlags, RECT* Margins)
{
	if (IWebView* webView = FindBackend(ListWin))
		Navigator(*webView).Print();
	return LISTPLUGIN_OK;
}
//------------------------------------------------------------------------
int __stdcall ListPrint(HWND ListWin, const char* FileToPrint, const char* DefPrinter, int PrintFlags, RECT* Margins)
{
	// FileToPrint/DefPrinter are unused by the backend (Print() takes no
	// path); forward empty strings for nulls so to_utf16 never sees one.
	return ListPrintW(ListWin,
		FileToPrint ? to_utf16(FileToPrint).c_str() : L"",
		DefPrinter ? to_utf16(DefPrinter).c_str() : L"", PrintFlags, Margins);
}
//------------------------------------------------------------------------
void __stdcall ListSetDefaultParams(ListDefaultParamStruct* dps)
{
	// DefaultIniName is the plugin INI in the folder of wincmd.ini (ANSI);
	// only its folder is used, to find TCWebView.ini there first.
	if (dps == nullptr || dps->size < static_cast<int>(sizeof(ListDefaultParamStruct)))
		return;
	const std::string ansi(dps->DefaultIniName, strnlen(dps->DefaultIniName, sizeof(dps->DefaultIniName)));
	const int n = MultiByteToWideChar(CP_ACP, 0, ansi.data(), static_cast<int>(ansi.size()), nullptr, 0);
	if (n <= 0)
		return;
	std::wstring wide(n, L'\0');
	MultiByteToWideChar(CP_ACP, 0, ansi.data(), static_cast<int>(ansi.size()), wide.data(), n);
	SetTcIniDir(std::filesystem::path(wide).parent_path());
}
//------------------------------------------------------------------------
int __stdcall ListSendCommand(HWND ListWin, int Command, int Parameter)
{
	// lc_newparams (2): Total Commander's parameters changed; since TC 9.50
	// also when it switches between dark and normal mode (lcp_darkmode set
	// or cleared). The page keeps its content: the file is not read again
	// (it may have changed or gone since); only the colour scheme pages
	// see and the stylesheets the processor links for each mode change.
	// A page reload (Ctrl+R) would rebuild the old colours.
	// "Wrap text" (lcp_wraptext, Lister's W key or Options menu) is passed
	// to the page, which wraps long lines in the data viewer and ignores
	// it elsewhere; unchanged, it changes nothing.
	constexpr int lc_newparams = 2;
	if (Command != lc_newparams)
		return LISTPLUGIN_ERROR;
	gs_WrapText = (Parameter & lcp_wraptext) != 0;
	if (IWebView* webView = FindBackend(ListWin))
		webView->ExecuteScript(gs_WrapText ? L"window.__evSetWrap && window.__evSetWrap(true);"
		                                   : L"window.__evSetWrap && window.__evSetWrap(false);");
	const bool dark = (Parameter & lcp_darkmode) != 0;
	gs_IsDarkMode = dark;
	const auto view = gs_ListerViews.find(ListWin);
	if (view == gs_ListerViews.end() || view->second.dark == dark)
		return LISTPLUGIN_OK;
	// Recorded first: a view still being created builds its page from
	// gs_IsDarkMode, so it shows this mode too, and the next switch back
	// must not be taken for no change.
	view->second.dark = dark;
	IWebView* webView = FindBackend(ListWin);
	if (!webView)
		return LISTPLUGIN_OK;
	webView->SetPreferredDarkMode(dark);
	webView->ExecuteScript(BuildThemeSwapScript(view->second.processor->themeStylesheets(), dark));
	return LISTPLUGIN_OK;
}
//------------------------------------------------------------------------


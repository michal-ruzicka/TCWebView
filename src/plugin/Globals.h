#pragma once

#include <mini/ini.h>
#include <windows.h>
#include <cstdint>
#include <filesystem>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#include "Platform.h"
#include "IWebView.h"

// #define lc_copy			1
// #define lc_newparams	2
// #define lc_selectall	3
// #define lc_ieview_paste	0xFFFF0001
// #define lcp_fittowindow 2
// #define lcp_ansi		4
// #define lcp_ascii		8
// #define lcp_variable	12
// #define lcp_darkmodenative 256

#define lcs_findfirst	1
#define lcs_matchcase	2
#define lcs_wholewords	4
#define lcs_backwards	8
#define lcp_wraptext    1	// Lister's "Wrap text" is on
#define lcp_forceshow   16	// the user chose this plugin by hand
#define lcp_darkmode    128

#define WM_WEBVIEW_KEYDOWN WM_USER
#define WM_WEBVIEW_JS_KEYDOWN (WM_USER + 1)
// A link to a local file the engine does not show was clicked: the path
// waits in the view's backend (WebView2Backend::TakeLinkedFile).
#define WM_WEBVIEW_LINKED_FILE (WM_USER + 2)
// Back (wParam 0) or forward (1): Alt+Left/Right, the mouse's buttons.
// lParam 1: the page's own history has been asked already.
#define WM_WEBVIEW_HISTORY (WM_USER + 3)
// The engine wants to download: the requests wait in the view's backend
// (WebView2Backend::TakePendingDownloads) for the "Save as" dialog.
#define WM_WEBVIEW_DOWNLOAD (WM_USER + 4)
// The menu of the viewed file (IWebView::GetShownFile), at the cursor.
#define WM_WEBVIEW_FILE_MENU (WM_USER + 5)
#define CMD_NAVIGATE 0
#define CMD_PRINT 1
#define CMD_SEARCH 2
#define CMD_MENU 3
#define LISTPLUGIN_OK	0
#define LISTPLUGIN_ERROR	1
#define INI_NAME L"TCWebView.ini"
#define INI_SAMPLE_NAME L"TCWebView.sample.ini"
#define EDGE_LISTER_CLASS "TCWebView"
// Per-build ini key pinning a specific browser executable folder
// ([WebView] section); absent key = auto-detect Edge (see WebViewFactory).
#ifdef _WIN64
#define BROWSER_FOLDER_KEY "BrowserExecutableX64Folder"
#else
#define BROWSER_FOLDER_KEY "BrowserExecutableX86Folder"
#endif

namespace fs = std::filesystem;

class IWebView;
class ProcessorInterface;
// gs_Views owns the IWebView backend via shared_ptr so the entry stays
// alive for the lifetime of the lister window. WebLister.cpp's WndProc
// and ListCloseWindow read gs_Views[hwnd] after the WebView2 factory's
// async callback has fired.
//
// The key is the lister window's HWND.
extern std::map<void*, std::shared_ptr<IWebView>> gs_Views;
extern HINSTANCE gs_PluginInstance;
extern bool gs_IsDarkMode;
// Lister's "Wrap text" (lcp_wraptext): one setting for every lister,
// from the last ListLoad / ListLoadNext / lc_newparams. The data viewer
// wraps long lines when it is on.
extern bool gs_WrapText;
// Set while Total Commander loads a file into the plugin the user chose
// by hand (lcp_forceshow) and the user's own ini gives it to no viewer:
// file types are then also matched against the sample's [Extensions], so
// a type the user's ini leaves out (one added in a later version, say)
// can still be viewed on request (FindForLoad in DllMain.cpp).
extern bool gs_ForceShow;
struct ForceShowScope
{
	explicit ForceShowScope(bool on) : mPrev(gs_ForceShow) { gs_ForceShow = on; }
	~ForceShowScope() { gs_ForceShow = mPrev; }
	ForceShowScope(const ForceShowScope&) = delete;
	ForceShowScope& operator=(const ForceShowScope&) = delete;
private:
	bool mPrev;
};
extern std::map<const ProcessorInterface*, double> gs_ZoomFactor;
extern std::vector<std::wstring> gs_tempFiles;
// Per-view quick-view mode: true when the view's ParentWin carried WS_CHILD
// at ListLoad(W) time (embedded Ctrl+Q panel), false for a top-level F3
// lister. Keyed by lister handle like gs_Views (void* keeps the header
// platform-type-free); only written/read on Windows. Set in ListLoadW,
// refreshed in ListLoadNextW, erased in ListCloseWindow.
extern std::map<void*, bool> gs_QuickView;
//------------------------------------------------------------------------
struct ListDefaultParamStruct
{
	int size;
	uint32_t PluginInterfaceVersionLow;
	uint32_t PluginInterfaceVersionHi;
	char DefaultIniName[260];
};
//------------------------------------------------------------------------
std::string to_utf8(const std::wstring& in);
std::wstring to_utf16(const std::string& in);
int to_int(const std::string& in);
// Replace every occurrence of `from` with `to` (case-sensitive). Used to
// rewrite loader-template hosts (http://local.example -> evh://local.example)
// for network paths on Windows (issues #77, #86, #92).
std::wstring ReplaceAll(const std::wstring& in, const std::wstring& from, const std::wstring& to);
mINI::INIStructure& GlobalSettings();
// Configuration, as in the author's other Total Commander plugins
// (TCCalCardView, TCResticBrowser): TCWebView.ini is looked for in
//   1. the folder of Total Commander's wincmd.ini (SetTcIniDir, from
//      ListSetDefaultParams; differs from 2 in portable installs),
//   2. %APPDATA%\GHISLER,
//   3. the plugin's folder,
// and the first usable one is read in full; files are never merged. The
// plugin never creates or changes any of them: it ships only
// TCWebView.sample.ini, which Total Commander's installer may overwrite
// on every update. Sections the chosen file lacks are taken from the
// sample, so a viewer added in an update works with an older ini; with no
// ini at all the sample is the configuration.
void SetTcIniDir(const fs::path& dir);
std::vector<fs::path> ConfigCandidates(const fs::path& tcIniDir, const fs::path& appData, const fs::path& pluginDir);
// The first candidate that exists and parses into at least one section.
fs::path ResolveConfigSource(const std::vector<fs::path>& candidates);
// Copies every section of `sample` that `config` lacks (case-insensitive).
void AddMissingSections(mINI::INIStructure& config, const mINI::INIStructure& sample);
// TCWebView.sample.ini next to the plugin, read once (empty if missing).
const mINI::INIStructure& SampleSettings();
std::string ReadFile(const fs::path& path);
//------------------------------------------------------------------------
// Attachment save support (JS->host CMD_SAVE): decode, file name
// sanitizing and the disk write (the folder picker: Platform.h::PickFolder).
std::vector<uint8_t> DecodeBase64UrlSafe(const std::string& in);
std::wstring SanitizeAttachmentName(const std::wstring& name);
// Writes the attachment under its sanitized name, or "name (2).ext" etc.
// when that file exists (an attachment never replaces a file), and marks
// it as coming from the internet (Windows Mark of the Web, see
// MarkAsFromInternet). Returns the path written, or nullopt on failure
// (empty folder or write error).
std::optional<std::filesystem::path> SaveAttachmentToFolder(const std::wstring& folder, const std::wstring& filename,
                                                            std::vector<uint8_t>& bytes);
// The Zone.Identifier stream content for a file from the internet zone.
std::string ZoneIdentifierInternet();
// Windows: write ZoneIdentifierInternet() to `path`:Zone.Identifier, so
// SmartScreen, Office Protected View and the "blocked" file property
// treat a saved attachment like a download. Returns false where the file
// system has no alternate streams (FAT, some NAS shares). Elsewhere: no-op.
bool MarkAsFromInternet(const std::filesystem::path& path);
// Build the JS that reports a CMD_SAVE result back to the EML loader via
// the loader-registered `window.__emlSaveResult(status, message)` callback.
// The `&&` guard makes it a no-op when the callback is absent. status is
// "ok", "cancel" or "error"; message is shown verbatim in the view.
std::wstring BuildSaveResultScript(const std::wstring& status, const std::wstring& message);
//------------------------------------------------------------------------
